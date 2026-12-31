import {afterEach, describe, expect, it, vi} from 'vitest';
import {PowerEvent} from '@klncore/PowerEvent';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HOME, mainPage} from '../harness/pages';
import {batteryUnit, batteryXml, BatteryUnit, startedBatteryUnit, untilPrompt} from '../harness/emergencyBattery';
import {HeadlessUnit} from '../harness/boot';
import {testDatabase} from '../harness/navdata';
import {destination} from '../harness/geo';
import {activeIdent, directTo} from '../harness/navigation';
import {showPage} from '../harness/waypointPages';
import {Nav2Page} from '../../src/pages/Nav2Page';
import {NullPage} from '../../src/pages/NullPage';
import {PowerOnPage} from '../../src/pages/PowerOnPage';
import {DEFAULT_LVARS} from '../../src/LVars';

/*
 * The unit in an aircraft with an emergency battery (#711; the design of 2026-12-31, section 4). Sources: IM 2-57 and 2-63 for
 * the wiring and the setting, the KLN 89 trainer (2026-12-31) for the texts and the count, the KLN 94 Maintenance Manual 4-24
 * for the shutdown and the restart; when the message and the prompt start is inferred.
 */

afterEach(() => {
    vi.restoreAllMocks();
});

const IN_USE = 'L:KLN90B_EmergencyBatteryInUse';

function isOff(unit: HeadlessUnit): boolean {
    return unit.core.pageManager.getCurrentPage() instanceof NullPage;
}

/** Advances the clock until the unit has gone off, at most 40 s */
async function untilShutDown(unit: HeadlessUnit): Promise<void> {
    await untilPrompt(unit, 1);
    for (let ms = 0; ms < 2000 && !isOff(unit); ms += 50) {
        await unit.advance(50);
    }
    expect(isOff(unit)).toBe(true);
}

function messages(unit: HeadlessUnit): string[] {
    return unit.props().messageHandler.getMessages().map(m => m.message.join('/'));
}

function lvar(name: string): boolean {
    return Boolean(coreSimEnv().sim.get(name, 'bool'));
}

/** Every power event from now on */
function powerEvents(unit: HeadlessUnit): boolean[] {
    const events: boolean[] = [];
    unit.core.bus.getSubscriber<PowerEvent>().on('powerEvent').handle(e => events.push(e.isPowered));
    events.length = 0; //The bus hands a new subscriber the last event
    return events;
}

/** A unit navigating a Direct To from 1 NM west of HOME, so that the outputs are live */
async function navigatingUnit(): Promise<BatteryUnit> {
    const booted = await batteryUnit({facilities: testDatabase()});
    directTo(booted.props, destination(HOME, 270, 1), testDatabase().find(f => f.icaoStruct.ident === 'ZZSH')!);
    await booted.unit.ticks(8);
    expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.HSI_TF_FLAGS)!.value).toBe(1);
    return booted;
}

/** The last value of every output, but for the knob's position */
function outputs(): Record<string, unknown> {
    const last: Record<string, unknown> = {};
    for (const write of coreSimEnv().sim.writes) {
        if ((write.name.startsWith('GPS ') || write.name.startsWith('L:KLN90B_')) && write.name !== DEFAULT_LVARS.POWER.toUpperCase()) {
            last[write.name] = write.value;
        }
    }
    return last;
}

describe('the circuit is lost', () => {
    it('the unit goes on with its page, its waypoint and its fix, and no power-off', async () => {
        const {unit, props, set} = await navigatingUnit();
        await showPage(unit, 'NAV', 2);
        const events = powerEvents(unit);
        const cycles = props.userSettings.getSetting('powercycles').get();

        set({circuit: false});
        await untilPrompt(unit, 25);
        props.emergencyBattery.answer();
        await unit.advance(60_000);

        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(activeIdent(props)).toBe('ZZSH');
        expect(props.gps.isValid()).toBe(true);
        expect(events).toEqual([]);
        expect(props.userSettings.getSetting('powercycles').get()).toBe(cycles);
        expect(unit.errors).toEqual([]);
    });

    it('lists Using Emergency Battery until the circuit is back', async () => {
        const {unit, set} = await batteryUnit();
        await unit.advance(3000);
        expect(messages(unit)).toEqual([]);
        set({circuit: false});
        await unit.advance(1100);
        expect(messages(unit)).toEqual(['Using Emergency/Battery']);
        unit.props().emergencyBattery.answer();
        unit.panel.msg();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(['*Using Emergency       ', ' Battery               ', ' '.repeat(23), ' '.repeat(23)]);
        set({circuit: true});
        await unit.advance(1100);
        expect(messages(unit)).toEqual([]);
    });

    it('is on the battery at a low bus voltage too, without a prompt', async () => {
        const {unit, props, set} = await batteryUnit();
        set({volts: 9});
        await unit.advance(60_000);
        expect(messages(unit)).toEqual(['Using Emergency/Battery']);
        expect(props.emergencyBattery.promptSeconds).toBeNull();
        expect(isOff(unit)).toBe(false);
    });

    it('SET 10 measures 0 V', async () => {
        const {unit, props, set} = await batteryUnit();
        set({circuit: false});
        await unit.advance(1100);
        expect(props.busMonitor.voltage).toBe(0);
    });
});

describe('the count runs out', () => {
    it('the unit goes off after 30 seconds, within a poll of 00, with its knob on and no message left', async () => {
        const {unit, props, set} = await batteryUnit();
        set({circuit: false});
        await untilPrompt(unit, 30);
        const start = Date.now();
        await untilPrompt(unit, 1);
        await unit.advance(900);
        expect(isOff(unit)).toBe(false);
        await unit.advance(250);
        expect(isOff(unit)).toBe(true);
        expect(Date.now() - start).toBeLessThanOrEqual(30_200);
        expect(lvar('L:KLN90B_Power')).toBe(true);
        expect(messages(unit)).toEqual([]);
        expect(props.emergencyBattery.promptSeconds).toBeNull();
        await unit.advance(120_000);
        expect(isOff(unit)).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    // The review of the design: a power-off in the middle of the calculation would let the rest of it write
    it.each([['Leg', false], ['OBS', true]] as const)('leaves the outputs as a power-off by the knob does, from %s mode', async (_name, obs) => {
        const byKnob = await navigatingUnit();
        if (obs) {
            byKnob.unit.panel.obs();
            await byKnob.unit.ticks(8);
        }
        byKnob.unit.panel.power();
        await byKnob.unit.advance(5000);
        const expected = outputs();

        const {unit, props, set} = await navigatingUnit();
        if (obs) {
            unit.panel.obs();
            await unit.ticks(8);
            expect(props.modeController.isObsModeActive()).toBe(true);
        }
        set({circuit: false});
        await untilShutDown(unit);
        const keyEvents = coreSimEnv().sim.keyEvents.map(e => e.name).filter(name => name.startsWith('K:GPS_OBS'));
        expect(keyEvents[keyEvents.length - 1]).not.toBe('K:GPS_OBS_ON');
        await unit.advance(5000);
        expect(outputs()).toEqual(expected);
    });
});

describe('a unit that has shut itself down', () => {
    async function shutDownUnit(): Promise<BatteryUnit> {
        const booted = await batteryUnit();
        booted.set({circuit: false});
        await untilShutDown(booted.unit);
        return booted;
    }

    it('starts again when the circuit is back', async () => {
        const {unit, set} = await shutDownUnit();
        set({circuit: true});
        await unit.advance(200);
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        expect(lvar(DEFAULT_LVARS.POWER)).toBe(true);
    });

    it('stays off with the circuit on at 2 V, and starts at 12 V', async () => {
        const {unit, set} = await shutDownUnit();
        set({circuit: true, volts: 2});
        await unit.advance(5000);
        expect(isOff(unit)).toBe(true);
        set({volts: 12});
        await unit.advance(200);
        expect(isOff(unit)).toBe(false);
    });

    // The voltage that ends the prompt is the one that starts the unit again (the trainer's 3.0 V; the rule is inferred)
    it('stays off at 3.0 V and starts at 3.1 V', async () => {
        const {unit, set} = await shutDownUnit();
        set({circuit: true, volts: 3.0});
        await unit.advance(5000);
        expect(isOff(unit)).toBe(true);
        set({volts: 3.1});
        await unit.advance(200);
        expect(isOff(unit)).toBe(false);
    });

    it('starts by the knob on the battery alone', async () => {
        const {unit} = await shutDownUnit();
        unit.panel.power();
        await unit.advance(1000);
        expect(isOff(unit)).toBe(true);
        expect(lvar(DEFAULT_LVARS.POWER)).toBe(false);
        unit.panel.power();
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        await unit.advance(3000);
        expect(isOff(unit)).toBe(false);
    });
});

describe('a power-on with a lost bus', () => {
    it('counts from 30 once the first start-up page shows', async () => {
        const {unit, props} = await startedBatteryUnit({circuit: false});
        await unit.advance(1100);
        expect(props.emergencyBattery.promptSeconds).toBeGreaterThanOrEqual(29);
        expect(isOff(unit)).toBe(false);
    });
});

describe('the battery', () => {
    it('gone as well: the unit is off after the ride-through', async () => {
        const {unit, set} = await batteryUnit();
        set({circuit: false});
        await unit.advance(5000);
        set({battery: false});
        await unit.advance(1400);
        expect(isOff(unit)).toBe(false);
        await unit.advance(300);
        expect(isOff(unit)).toBe(true);
    });

    // The anti-goal of the design: nothing new in an aircraft without the battery, also not during the ride-through
    it('not installed: the unit goes off after the ride-through as before, without a message or a prompt', async () => {
        const {unit, props, set} = await batteryUnit({panelXml: batteryXml().replace('L:TEST_BATTERY', '')});
        await unit.advance(700);
        set({circuit: false});
        for (let ms = 0; ms < 1400; ms += 50) {
            await unit.advance(50);
            expect(isOff(unit)).toBe(false);
            expect(messages(unit)).toEqual([]);
            expect(props.emergencyBattery.promptSeconds).toBeNull();
        }
        await unit.advance(300);
        expect(isOff(unit)).toBe(true);
        expect(coreSimEnv().sim.writes.filter(w => w.name === IN_USE.toUpperCase() && w.value === 1)).toEqual([]);
    });
});

// Fictional, a call of the design of 2026-12-31, section 9, that the maintainer confirmed: for the load of the aircraft's battery
describe('L:KLN90B_EmergencyBatteryInUse', () => {
    it('is true while the unit runs on the battery, and false when the circuit is back', async () => {
        const {unit, set} = await batteryUnit();
        await unit.advance(1100);
        expect(coreSimEnv().sim.lastWrite(IN_USE)!.value).toBe(0);
        set({circuit: false});
        await unit.advance(1100);
        expect(lvar(IN_USE)).toBe(true);
        set({circuit: true});
        await unit.advance(1100);
        expect(lvar(IN_USE)).toBe(false);
    });

    it.each([
        ['the unit has shut itself down', async (b: BatteryUnit) => untilShutDown(b.unit)],
        ['the knob is turned off', async (b: BatteryUnit) => b.unit.panel.power()],
    ])('is false once %s', async (_name, off) => {
        const booted = await batteryUnit();
        booted.set({circuit: false});
        await booted.unit.advance(1100);
        expect(lvar(IN_USE)).toBe(true);
        await off(booted);
        expect(isOff(booted.unit)).toBe(true);
        expect(lvar(IN_USE)).toBe(false);
    });

    it('is written only at a change', async () => {
        const {unit, set} = await batteryUnit();
        set({circuit: false});
        await unit.advance(1100);
        expect(lvar(IN_USE)).toBe(true);
        const count = coreSimEnv().sim.writeCount(IN_USE);
        await unit.advance(10_000);
        expect(coreSimEnv().sim.writeCount(IN_USE)).toBe(count);
    });
});

describe('hot swapping', () => {
    it('stops the count while the unit is out of the aircraft', async () => {
        const {unit, props, set} = await batteryUnit();
        set({circuit: false});
        await untilPrompt(unit, 20);
        coreSimEnv().sim.set(DEFAULT_LVARS.DISABLE, 'bool', 1);
        await unit.advance(60_000);
        expect(props.emergencyBattery.promptSeconds).toBe(20);
        expect(isOff(unit)).toBe(false);
        coreSimEnv().sim.set(DEFAULT_LVARS.DISABLE, 'bool', 0);
        await unit.advance(1200);
        expect(props.emergencyBattery.promptSeconds).toBe(19);
    });

    // A call: a unit that is out of the aircraft draws nothing from its battery
    it('takes the load off the battery while the unit is out, and puts it back with it', async () => {
        const {unit, set} = await batteryUnit();
        set({circuit: false});
        await unit.advance(1100);
        expect(lvar(IN_USE)).toBe(true);
        coreSimEnv().sim.set(DEFAULT_LVARS.DISABLE, 'bool', 1);
        await unit.advance(100);
        expect(lvar(IN_USE)).toBe(false);
        await unit.advance(5000);
        expect(lvar(IN_USE)).toBe(false);
        coreSimEnv().sim.set(DEFAULT_LVARS.DISABLE, 'bool', 0);
        await unit.advance(1200);
        expect(lvar(IN_USE)).toBe(true);
    });
});
