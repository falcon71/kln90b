import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {DefaultUserSettingManager, EventBus, HEvent, UserSettingManager} from '@microsoft/msfs-sdk';
import {PowerSupply, PowerSupplyOptions, RIDE_THROUGH_TIME} from '../../src/PowerSupply';
import {PowerEvent, PowerEventData, UserMemoryLostEvent} from '../../src/PowerEvent';
import {CoreUserSettingsTypes} from '../../src/settings/CoreUserSettings';
import {coreSimEnv} from '../../testing/sim/install';

const EVENTS = {toggle: 'T', on: 'ON', off: 'OFF'};
const LVAR = 'L:TEST_Power';

interface Rig {
    bus: EventBus;
    supply: PowerSupply;
    settings: UserSettingManager<CoreUserSettingsTypes>;
    /** The callbacks and the bus events in the order they happened; a callback also notes the power cycle count it sees */
    order: string[];
    /** The data of every power-on and power-off callback */
    callbackData: Readonly<PowerEventData>[];
    /** The data of every power event on the bus */
    events: PowerEventData[];
    /** Set true to make the battery fail at the next power-on */
    battery: { failed: boolean };
    cycles: () => number;
}

/** The writes of the power LVar; the fake logs names in upper case */
function lvarWrites(): (number | string)[] {
    return coreSimEnv().sim.writes.filter(w => w.name === LVAR.toUpperCase()).map(w => w.value);
}

function rig(create: (options: PowerSupplyOptions) => PowerSupply = options => new PowerSupply(options)): Rig {
    const bus = new EventBus();
    const settings: UserSettingManager<CoreUserSettingsTypes> = new DefaultUserSettingManager<CoreUserSettingsTypes>(
        bus, [{name: 'powercycles', defaultValue: 0}]);
    const r = {
        bus, settings, order: [] as string[], callbackData: [] as Readonly<PowerEventData>[], events: [] as PowerEventData[],
        battery: {failed: false},
    } as Rig;
    r.cycles = () => settings.getSetting('powercycles').value;

    bus.getSubscriber<UserMemoryLostEvent>().on('userMemoryLost').handle(() => r.order.push('userMemoryLost'));
    bus.getSubscriber<PowerEvent>().on('powerEvent').handle(e => {
        r.order.push(`powerEvent ${e.isPowered}`);
        r.events.push(e);
    });
    const options: PowerSupplyOptions = {
        bus,
        userSettings: settings,
        events: EVENTS,
        powerLVar: LVAR,
        batteryFailed: () => r.battery.failed,
        onPowerOn: e => {
            r.order.push(`onPowerOn cycles=${r.cycles()}`);
            r.callbackData.push(e);
        },
        onPowerOff: e => {
            r.order.push(`onPowerOff cycles=${r.cycles()}`);
            r.callbackData.push(e);
        },
    };
    r.supply = create(options);
    return r;
}

function hEvent(r: Rig, name: string): void {
    r.bus.getPublisher<HEvent>().pub('hEvent', name, true, false);
}

beforeEach(() => {
    // The unit stage runs in Node, which has no window; the ride-through timer is window.setTimeout
    vi.stubGlobal('window', globalThis);
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    coreSimEnv().sim.reset();
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('PowerSupply knob and events', () => {
    it('is not powered after construction and writes the LVar false', () => {
        const r = rig();

        expect(r.supply.isPoweredOn()).toBe(false);
        expect(lvarWrites()).toEqual([0]);
        expect(r.order).toEqual([]);
    });

    it('overwrites a power LVar that was 1 before the construction with false', () => {
        coreSimEnv().sim.set(LVAR, 'bool', 1);

        rig();

        expect(coreSimEnv().sim.get(LVAR, 'bool')).toBe(0);
        expect(lvarWrites()).toEqual([0]);
    });

    it('powers on with the toggle event: power cycle counted, callback, then power event; off again leaves the count', () => {
        const r = rig();

        hEvent(r, 'T');

        expect(r.order).toEqual(['onPowerOn cycles=1', 'powerEvent true']);
        expect(r.cycles()).toBe(1);
        expect(r.supply.isPoweredOn()).toBe(true);
        expect(coreSimEnv().sim.get(LVAR, 'bool')).toBe(1);
        expect(r.callbackData[0]).toMatchObject({isPowered: true, memoryLost: false});
        expect(r.events[0]).toMatchObject({isPowered: true, memoryLost: false});

        r.order.length = 0;
        hEvent(r, 'T');

        expect(r.order).toEqual(['onPowerOff cycles=1', 'powerEvent false']);
        expect(r.cycles()).toBe(1);
        expect(r.supply.isPoweredOn()).toBe(false);
        expect(coreSimEnv().sim.get(LVAR, 'bool')).toBe(0);
        expect(r.callbackData[1]).toMatchObject({isPowered: false, memoryLost: false});
        expect(r.events[1]).toMatchObject({isPowered: false, memoryLost: false});
    });

    it('takes the ON event twice as one power-on, and OFF while off as nothing', () => {
        const r = rig();

        hEvent(r, 'OFF');
        expect(r.order).toEqual([]);

        hEvent(r, 'ON');
        hEvent(r, 'ON');

        expect(r.order).toEqual(['onPowerOn cycles=1', 'powerEvent true']);
        expect(r.cycles()).toBe(1);
        expect(r.supply.isPoweredOn()).toBe(true);

        hEvent(r, 'OFF');
        expect(r.order).toEqual(['onPowerOn cycles=1', 'powerEvent true', 'onPowerOff cycles=1', 'powerEvent false']);
        expect(r.supply.isPoweredOn()).toBe(false);
    });

    it('ignores H events that are not its own', () => {
        const r = rig();

        hEvent(r, 'SOMETHING_ELSE');

        expect(r.order).toEqual([]);
        expect(r.supply.isPoweredOn()).toBe(false);
    });

    it('reports a lost battery memory before the power-on callback, in both the callback and the event', () => {
        const r = rig();
        r.battery.failed = true;

        hEvent(r, 'T');

        expect(r.order).toEqual(['userMemoryLost', 'onPowerOn cycles=1', 'powerEvent true']);
        expect(r.callbackData[0].memoryLost).toBe(true);
        expect(r.events[0].memoryLost).toBe(true);
    });

    it('asks the battery only at a power-on, and never reports memory lost at a power-off', () => {
        const r = rig();
        hEvent(r, 'T');
        r.battery.failed = true;

        hEvent(r, 'T');

        expect(r.order).not.toContain('userMemoryLost');
        expect(r.events[1].memoryLost).toBe(false);
    });

    it('gives the time between two power changes, in the callback as in the event', () => {
        const r = rig();
        hEvent(r, 'T');
        vi.advanceTimersByTime(12345);

        hEvent(r, 'T');

        expect(r.callbackData[1].timeSincePowerChange).toBe(12345);
        expect(r.events[1].timeSincePowerChange).toBe(12345);
    });

    it('counts the first power-on as an hour after the last change', () => {
        const r = rig();

        hEvent(r, 'T');

        expect(r.events[0].timeSincePowerChange).toBe(3600 * 1000);
    });

    it('forceReadyToUse powers on with a time since the power change of about zero', () => {
        const r = rig();

        r.supply.forceReadyToUse();

        expect(r.supply.isPoweredOn()).toBe(true);
        expect(r.callbackData[0].timeSincePowerChange).toBe(0);
        expect(r.events[0].timeSincePowerChange).toBe(0);
        expect(r.order).toEqual(['onPowerOn cycles=1', 'powerEvent true']);
    });
});

describe('PowerSupply aircraft power and ride-through', () => {
    it('applies the first reading of a loss at once, also while the unit runs, without a ride-through', () => {
        const r = rig();
        r.supply.forceReadyToUse();
        r.order.length = 0;

        r.supply.setElectricityAvailable(false);

        expect(r.supply.isPoweredOn()).toBe(false);
        expect(r.order).toEqual(['onPowerOff cycles=1', 'powerEvent false']);
    });

    it('leaves the unit off with the knob on after a first reading of a loss, until power is there', () => {
        const r = rig();

        r.supply.setElectricityAvailable(false);
        hEvent(r, 'ON');

        expect(r.supply.isPoweredOn()).toBe(false);
        expect(r.order).toEqual([]);
        expect(r.cycles()).toBe(0);

        r.supply.setElectricityAvailable(true);

        expect(r.supply.isPoweredOn()).toBe(true);
        expect(r.order).toEqual(['onPowerOn cycles=1', 'powerEvent true']);
    });

    it('carries a loss while powered for the ride-through time, then powers off', () => {
        const r = rig();
        r.supply.setElectricityAvailable(true);
        hEvent(r, 'ON');
        r.order.length = 0;

        r.supply.setElectricityAvailable(false);
        vi.advanceTimersByTime(RIDE_THROUGH_TIME - 1);

        expect(r.supply.isPoweredOn()).toBe(true);
        expect(r.order).toEqual([]);

        vi.advanceTimersByTime(1);

        expect(r.supply.isPoweredOn()).toBe(false);
        expect(r.order).toEqual(['onPowerOff cycles=1', 'powerEvent false']);
        expect(r.events[1].timeSincePowerChange).toBe(RIDE_THROUGH_TIME);
    });

    it('does not start a second ride-through for a second loss reading', () => {
        const r = rig();
        r.supply.setElectricityAvailable(true);
        hEvent(r, 'ON');
        r.order.length = 0;

        r.supply.setElectricityAvailable(false);
        vi.advanceTimersByTime(1000);
        r.supply.setElectricityAvailable(false);
        vi.advanceTimersByTime(200);
        r.supply.setElectricityAvailable(true);
        vi.advanceTimersByTime(RIDE_THROUGH_TIME * 2);

        expect(r.supply.isPoweredOn()).toBe(true);
        expect(r.order).toEqual([]);
    });

    it('takes power back inside the ride-through as nothing: no callback, no event, no power cycle', () => {
        const r = rig();
        r.supply.setElectricityAvailable(true);
        hEvent(r, 'ON');
        r.order.length = 0;

        r.supply.setElectricityAvailable(false);
        vi.advanceTimersByTime(RIDE_THROUGH_TIME - 1);
        r.supply.setElectricityAvailable(true);
        vi.advanceTimersByTime(RIDE_THROUGH_TIME * 2);

        expect(r.supply.isPoweredOn()).toBe(true);
        expect(r.order).toEqual([]);
        expect(r.cycles()).toBe(1);
    });

    it('gives every loss the full ride-through time', () => {
        const r = rig();
        r.supply.setElectricityAvailable(true);
        hEvent(r, 'ON');

        r.supply.setElectricityAvailable(false);
        vi.advanceTimersByTime(RIDE_THROUGH_TIME - 1);
        r.supply.setElectricityAvailable(true);
        r.supply.setElectricityAvailable(false);
        vi.advanceTimersByTime(RIDE_THROUGH_TIME - 1);

        expect(r.supply.isPoweredOn()).toBe(true);
    });

    it('applies a loss at once while the knob is off, and power back with the knob on powers on', () => {
        const r = rig();
        r.supply.setElectricityAvailable(true);

        r.supply.setElectricityAvailable(false);
        hEvent(r, 'ON');

        expect(r.supply.isPoweredOn()).toBe(false);

        r.supply.setElectricityAvailable(true);

        expect(r.supply.isPoweredOn()).toBe(true);
    });

    it('turns off at once with the knob during a ride-through, and the knob on again leaves it off until power is back', () => {
        const r = rig();
        r.supply.setElectricityAvailable(true);
        hEvent(r, 'ON');
        r.order.length = 0;

        r.supply.setElectricityAvailable(false);
        vi.advanceTimersByTime(500);
        hEvent(r, 'OFF');

        expect(r.supply.isPoweredOn()).toBe(false);
        expect(r.order).toEqual(['onPowerOff cycles=1', 'powerEvent false']);

        hEvent(r, 'ON');

        expect(r.supply.isPoweredOn()).toBe(false);

        vi.advanceTimersByTime(RIDE_THROUGH_TIME * 2);
        expect(r.order).toEqual(['onPowerOff cycles=1', 'powerEvent false']);

        r.supply.setElectricityAvailable(true);

        expect(r.supply.isPoweredOn()).toBe(true);
        expect(r.order).toEqual(['onPowerOff cycles=1', 'powerEvent false', 'onPowerOn cycles=2', 'powerEvent true']);
    });
});

/** A unit's supply with a reason of its own to be off (PowerSupply.shouldBePowered) */
class HeldSupply extends PowerSupply {
    public held = false;

    public refresh(): void {
        this.refreshPowerState();
    }

    protected override shouldBePowered(): boolean {
        return !this.held && super.shouldBePowered();
    }
}

describe('PowerSupply and its subclasses', () => {
    // Source: a call of the design of 2026-12-31 (#711): the one point a unit's own power rules hook into
    it('a subclass can hold the unit off although knob and power are on, and let it on again', () => {
        const r = rig(options => new HeldSupply(options));
        const supply = r.supply as HeldSupply;
        supply.setPowerSwitch(true);
        expect(r.events.map(e => e.isPowered)).toEqual([true]);

        supply.held = true;
        supply.refresh();
        expect(supply.isPoweredOn()).toBe(false);
        expect(r.events.map(e => e.isPowered)).toEqual([true, false]);

        supply.held = false;
        supply.refresh();
        expect(supply.isPoweredOn()).toBe(true);
        expect(r.events.map(e => e.isPowered)).toEqual([true, false, true]);
        expect(r.cycles()).toBe(2);
    });

    // Source: a call of the design of 2026-12-31 (#711)
    it('asks the subclass at the knob and at a change of the aircraft power too', () => {
        const r = rig(options => new HeldSupply(options));
        const supply = r.supply as HeldSupply;
        supply.held = true;
        supply.setPowerSwitch(true);
        supply.setElectricityAvailable(false);
        supply.setElectricityAvailable(true);
        expect(r.events).toEqual([]);
    });
});
