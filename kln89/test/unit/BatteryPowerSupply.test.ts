import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {DefaultUserSettingManager, EventBus, HEvent, UserSettingManager} from '@microsoft/msfs-sdk';
import {RIDE_THROUGH_TIME} from '@klncore/PowerSupply';
import {PowerEvent} from '@klncore/PowerEvent';
import {CoreUserSettingsTypes} from '@klncore/settings/CoreUserSettings';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {BatteryPowerSupply} from '../../src/BatteryPowerSupply';

/*
 * The power supply with the aircraft's emergency battery (#711; the design of 2026-12-31, section 4.1). The sources are the
 * wiring of IM 2-57 and MNT 1 (IM 2-63), and for the shutdown and the restart the KLN 94 Maintenance Manual, 4-24.
 */

const LVAR = 'L:TEST_Power';

interface Rig {
    bus: EventBus;
    supply: BatteryPowerSupply;
    /** isPowered of every power event on the bus */
    events: boolean[];
    cycles: () => number;
}

function rig(): Rig {
    const bus = new EventBus();
    const settings: UserSettingManager<CoreUserSettingsTypes> = new DefaultUserSettingManager<CoreUserSettingsTypes>(
        bus, [{name: 'powercycles', defaultValue: 0}]);
    const events: boolean[] = [];
    bus.getSubscriber<PowerEvent>().on('powerEvent').handle(e => events.push(e.isPowered));
    const supply = new BatteryPowerSupply({
        bus,
        userSettings: settings,
        events: {toggle: 'T', on: 'ON', off: 'OFF'},
        powerLVar: LVAR,
        batteryFailed: () => false,
        onPowerOn: () => undefined,
        onPowerOff: () => undefined,
    });
    return {bus, supply, events, cycles: () => settings.getSetting('powercycles').value};
}

/** A unit that is on, with both sources there */
function runningRig(): Rig {
    const r = rig();
    r.supply.setSources(true, true);
    r.supply.setPowerSwitch(true);
    expect(r.events).toEqual([true]);
    return r;
}

function lastKnobWrite(): number | string {
    const writes = coreSimEnv().sim.writes.filter(w => w.name === LVAR.toUpperCase());
    return writes[writes.length - 1].value;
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

describe('the two sources', () => {
    it('are the circuit alone until the first reading', () => {
        const r = rig();
        expect(r.supply.circuitOn).toBe(true);
        expect(r.supply.batterySupplies).toBe(false);
        r.supply.setSources(false, true);
        expect(r.supply.circuitOn).toBe(false);
        expect(r.supply.batterySupplies).toBe(true);
    });

    it('the circuit gives way to the battery without a power event, a ride-through or a power cycle, and back', () => {
        const r = runningRig();
        r.supply.setSources(false, true);
        vi.advanceTimersByTime(5000);
        r.supply.setSources(true, true);
        r.supply.setSources(true, false);
        vi.advanceTimersByTime(5000);
        expect(r.supply.isPoweredOn()).toBe(true);
        expect(r.events).toEqual([true]);
        expect(r.cycles()).toBe(1);
    });

    it('both gone: the unit rides through for 1499 ms and is off at 1500 ms', () => {
        const r = runningRig();
        r.supply.setSources(false, false);
        vi.advanceTimersByTime(1499);
        expect(r.events).toEqual([true]);
        vi.advanceTimersByTime(1);
        expect(r.events).toEqual([true, false]);
    });

    it.each([['the circuit', true, false], ['the battery', false, true]] as const)('%s back within the ride-through keeps the unit on', (_name, circuit, battery) => {
        const r = runningRig();
        r.supply.setSources(false, false);
        vi.advanceTimersByTime(1000);
        r.supply.setSources(circuit, battery);
        vi.advanceTimersByTime(5000);
        expect(r.events).toEqual([true]);
    });

    it('the knob switches the unit on with the battery alone', () => {
        const r = rig();
        r.supply.setSources(false, true);
        r.supply.setPowerSwitch(true);
        expect(r.events).toEqual([true]);
    });
});

describe('the shutdown', () => {
    it('switches the unit off at once with the knob still on', () => {
        const r = runningRig();
        r.supply.setSources(false, true);
        r.supply.shutDown();
        expect(r.events).toEqual([true, false]);
        expect(r.supply.isPoweredOn()).toBe(false);
        expect(r.supply.isShutDown).toBe(true);
        expect(lastKnobWrite()).toBe(1); //The fake sim logs a bool as a number
    });

    it('stays off when the sources change', () => {
        const r = runningRig();
        r.supply.shutDown();
        r.supply.setSources(false, false);
        vi.advanceTimersByTime(5000);
        r.supply.setSources(false, true);
        r.supply.setSources(true, true);
        vi.advanceTimersByTime(5000);
        expect(r.events).toEqual([true, false]);
    });

    it('ends when the bus is back', () => {
        const r = runningRig();
        r.supply.setSources(false, true);
        r.supply.shutDown();
        r.supply.setSources(true, true);
        r.supply.busReturned();
        expect(r.events).toEqual([true, false, true]);
        expect(r.supply.isShutDown).toBe(false);
        expect(r.cycles()).toBe(2);
    });

    it('the return of the bus does nothing to a unit that is not shut down', () => {
        const r = runningRig();
        r.supply.busReturned();
        expect(r.events).toEqual([true]);
        r.supply.setPowerSwitch(false);
        r.supply.busReturned();
        expect(r.events).toEqual([true, false]);
    });

    it.each([
        ['by the knob\'s positions', (r: Rig) => r.supply.setPowerSwitch(false), (r: Rig) => r.supply.setPowerSwitch(true)],
        ['by two toggles', (r: Rig) => r.bus.getPublisher<HEvent>().pub('hEvent', 'T', true, false), (r: Rig) => r.bus.getPublisher<HEvent>().pub('hEvent', 'T', true, false)],
    ])('ends when the knob is turned off and on, on the battery alone, %s', (_name, off, on) => {
        const r = runningRig();
        r.supply.setSources(false, true);
        r.supply.shutDown();
        off(r);
        //The unit was off already
        expect(r.events).toEqual([true, false]);
        expect(r.supply.isShutDown).toBe(false);
        on(r);
        expect(r.events).toEqual([true, false, true]);
    });

    it('a knob turned off in the meantime keeps the unit off when the bus is back', () => {
        const r = runningRig();
        r.supply.shutDown();
        r.supply.setPowerSwitch(false);
        r.supply.setSources(true, true);
        r.supply.busReturned();
        expect(r.events).toEqual([true, false]);
    });

    it('during a ride-through is one power-off', () => {
        const r = runningRig();
        r.supply.setSources(false, false);
        vi.advanceTimersByTime(500);
        r.supply.shutDown();
        vi.advanceTimersByTime(RIDE_THROUGH_TIME * 3);
        expect(r.events).toEqual([true, false]);
    });
});
