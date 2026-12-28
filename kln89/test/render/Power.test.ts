import {afterEach, describe, expect, it, vi} from 'vitest';
import {FacilityType, HEvent, ICAO} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {HOME, mainPage, nav1Frame, poweredUnit, START_UP_MS} from '../harness/pages';
import {PowerOnPage} from '../../src/pages/PowerOnPage';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {GatedFacilityClient, icaoV2} from '../harness/GatedFacilityClient';
import {testDatabase} from '../harness/navdata';
import {POWER_ON_ROWS} from '../../src/pages/StartupTiming';
import {NullPage} from '../../src/pages/NullPage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {DEFAULT_LVARS} from '../../src/LVars';
import {EVT_INNER_RIGHT, EVT_OUTER_RIGHT, EVT_POWER, EVT_SCAN_RIGHT} from '../../src/HEvents';

afterEach(() => {
    vi.restoreAllMocks();
});

const BLANK = ' '.repeat(23);

/** The frame of a powered unit on NAV 1 with nothing active and the aircraft at rest */
const NAV1_FRAME = nav1Frame('   0kt');
/** The same before the receiver's first fix: the groundspeed dashed */
const NAV1_FRAME_NO_FIX = nav1Frame('  --kt');

/** The dot column of the page bar over NAV on the bezel (docs/font.md) */
const NAV_BAR = 91;

function lvar(name: string): boolean {
    return Boolean(coreSimEnv().sim.get(name, 'bool'));
}

describe('the power knob', () => {
    it('leaves a booted unit off: a dark screen without a bar, and the knob LVar off', async () => {
        const unit = await bootUnit();
        await unit.ticks(4);
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(lvar(DEFAULT_LVARS.POWER)).toBe(false);
    });

    it('starts the start-up when it is turned on: the screen stays dark, and the frame at NAV 1 follows the start-up pages', async () => {
        // The start-up itself is held in PowerOn.test.ts
        const unit = await bootUnit({fastGps: false});
        unit.panel.power();
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(lvar(DEFAULT_LVARS.POWER)).toBe(true);
        await unit.ticks(4);
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        await unit.advance(START_UP_MS - 1000);
        // One ENT per start-up page: Self Test, Initialization, Data Base
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(NAV1_FRAME_NO_FIX);
        expect(unit.screen.pageBarColumn()).toBe(NAV_BAR);
        expect(unit.errors).toEqual([]);
    });

    it('darkens the screen at once when it is turned off, and stops the display ticks', async () => {
        const unit = await bootUnit();
        unit.panel.power();
        await unit.ticks(2);
        const tick = vi.spyOn(unit.core.pageManager, 'tick');
        unit.panel.power();
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(lvar(DEFAULT_LVARS.POWER)).toBe(false);
        await unit.ticks(4);
        expect(tick).not.toHaveBeenCalled();
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
    });

    it('runs one set of display ticks after off and on again inside one tick (Review Focus 3)', async () => {
        const unit = await bootUnit();
        const tick = vi.spyOn(unit.core.pageManager, 'tick');
        unit.panel.power();
        unit.panel.power();
        unit.panel.power();
        await unit.ticks(4);
        expect(tick).toHaveBeenCalledTimes(4);
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        // 1 s into the start-up: the dark screen
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
    });
});

/** The VOR stored as the last active waypoint, whose restore holds the boot */
const KLO = testDatabase().find(f => f.icaoStruct.ident === 'KLO' && ICAO.getFacilityTypeFromValue(f.icaoStruct) === FacilityType.VOR)!;

/** A panel.xml whose Input.ElectricitySimVar is the given name */
function electricityXml(name: string): string {
    return `<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><ElectricitySimVar>${name}</ElectricitySimVar></Input></Instrument></PlaneHTMLConfig>`;
}

function setSim(name: string, value: number): void {
    coreSimEnv().sim.set(name, 'bool', value);
}

/** Whether the unit is off: the NullPage and a dark screen */
function expectOff(unit: HeadlessUnit): void {
    expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(NullPage);
    expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
}

// An aircraft built for the KLN 90B takes the unit's LVars as its state. The names here are the aircraft's, written out,
// not the unit's constants: they are the aircraft's side of the contract (kln89/CLAUDE.md, borrowed from the KLN 90B)
describe('in an aircraft built for the KLN 90B', () => {
    it('stays on at a start with the engine running, when the aircraft\'s startup code toggles the power of a unit that reads off', async () => {
        // The Black Square Duke, a few seconds after it has loaded: (L:KLN90B_Power, bool) ! if{ (>H:KLN90B_Power_Toggle) }.
        // With the unit's power under another name that turns a running unit off (read in the aircraft's model file on
        // 2026-12-08, not seen in the sim)
        const {unit} = await poweredUnit();
        expect(unit.screen.text()).toEqual(NAV1_FRAME);
        if (!lvar('L:KLN90B_Power')) {
            unit.panel.power();
        }
        await unit.ticks(4);
        expect(unit.core.pageManager.getCurrentPage()).not.toBeInstanceOf(NullPage);
        expect(unit.screen.text()).toEqual(NAV1_FRAME);
    });

    it('is switched on by that startup code at a cold start, and tells the aircraft so', async () => {
        const unit = await bootUnit();
        expect(lvar('L:KLN90B_Power')).toBe(false);
        if (!lvar('L:KLN90B_Power')) {
            unit.panel.power();
        }
        expect(lvar('L:KLN90B_Power')).toBe(true);
        expect(unit.core.pageManager.getCurrentPage()).not.toBeInstanceOf(NullPage);
    });

    it('is taken out by the aircraft\'s hot swap: L:KLN90B_Disabled stops it, and 0 puts it back', async () => {
        const {unit, props} = await poweredUnit();
        setSim('L:KLN90B_Disabled', 1);
        await unit.advance(200);
        expect(props.hardware.isDisabled).toBe(true);
        setSim('L:KLN90B_Disabled', 0);
        await unit.advance(200);
        expect(props.hardware.isDisabled).toBe(false);
    });
});

// The aircraft's power on P892-19 (IM 1-1, 2-7) through Input.ElectricitySimVar, polled every 100 ms from the end of the
// boot (spec of session 9, section 7.1). A loss is carried for the battery module's ride-through of 1500 ms (PowerSupply)
describe('the aircraft\'s power', () => {
    it('the unit follows the electricity SimVar: off after the ride-through, on again with it', async () => {
        const unit = await bootUnit({panelXml: electricityXml('L:TEST_POWER')});
        setSim('L:TEST_POWER', 1);
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);

        setSim('L:TEST_POWER', 0);
        await unit.advance(1400);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        await unit.advance(200);
        expectOff(unit);
        // The knob stays on: the power alone switched the unit
        expect(lvar(DEFAULT_LVARS.POWER)).toBe(true);

        setSim('L:TEST_POWER', 1);
        await unit.advance(100);
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        expect(unit.errors).toEqual([]);
    });

    // Left for later in the spec of session 8b: a short loss during the start-up
    it('a short loss of power during the start-up rides through', async () => {
        const unit = await bootUnit({panelXml: electricityXml('L:TEST_POWER')});
        setSim('L:TEST_POWER', 1);
        unit.panel.power();
        await unit.advance(5000);
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);

        setSim('L:TEST_POWER', 0);
        await unit.advance(1000);
        setSim('L:TEST_POWER', 1);
        await unit.advance(START_UP_MS - 6000);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.errors).toEqual([]);
    });

    it('the index override switches the circuit', async () => {
        const unit = await bootUnit({panelXml: electricityXml('L:TEST_BUS:1')});
        // The parser seeded the override with the index of panel.xml
        expect(coreSimEnv().sim.get(DEFAULT_LVARS.ELECTRICITY_INDEX, 'number')).toBe(1);
        setSim('L:TEST_BUS:1', 1);
        setSim('L:TEST_BUS:2', 0);
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);

        coreSimEnv().sim.set(DEFAULT_LVARS.ELECTRICITY_INDEX, 'number', 2);
        await unit.advance(1400);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        await unit.advance(200);
        expectOff(unit);

        setSim('L:TEST_BUS:2', 1);
        await unit.advance(100);
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
    });

    // 1e21 is a whole number, but its text is "1e+21", which is no index either
    it.each([-1, 1.5, 1e21])('ignores the index %d and goes on reading the override (#629)', async (badIndex) => {
        const unit = await bootUnit({panelXml: electricityXml('L:TEST_BUS:1')});
        setSim('L:TEST_BUS:0', 0);
        setSim('L:TEST_BUS:1', 1);
        setSim('L:TEST_BUS:2', 1);
        unit.panel.power();
        await unit.advance(START_UP_MS);
        coreSimEnv().sim.set(DEFAULT_LVARS.ELECTRICITY_INDEX, 'number', 2);
        await unit.advance(100);

        // The last valid index stays, not the one of panel.xml
        setSim('L:TEST_BUS:1', 0);
        coreSimEnv().sim.set(DEFAULT_LVARS.ELECTRICITY_INDEX, 'number', badIndex);
        await unit.advance(3000);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);

        // 0 is the lowest index the unit takes
        coreSimEnv().sim.set(DEFAULT_LVARS.ELECTRICITY_INDEX, 'number', 0);
        await unit.advance(1600);
        expectOff(unit);
        expect(unit.errors).toEqual([]);
    });

    // Spec 7.1: the poll starts when the boot is done. A boot held by the restore of the last active waypoint: a power
    // lost for longer than the ride-through while it waits changes nothing, and the first poll after it takes the unit
    // out, at once, since a first reading has no ride-through (PowerSupply.setElectricityAvailable)
    it('nothing reads the power while the boot waits; the first poll after it does', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        gate.close();
        const unit = await bootUnit({
            panelXml: electricityXml('L:TEST_POWER'),
            engineRunning: true,
            position: HOME,
            almanac: true,
            storage: {'KLN89.TEST.profile_1.activeWaypoint': icaoV2(KLO)},
            facilityClient: gate.asClient(),
            waitForBoot: false,
        });
        setSim('L:TEST_POWER', 0);
        await unit.advance(3000);
        expect(gate.descriptions()).toContain('get KLO');
        // The engine-running start powered the unit, and it stays on under the Power-On page
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        expect(unit.screen.text()).toEqual(POWER_ON_ROWS);

        gate.release('get KLO');
        await unit.booted;
        await unit.advance(100);
        expectOff(unit);
        expect(unit.errors).toEqual([]);
    });

    // Review Focus 5: the engine-running start powers the unit before the boot is done, and the poll, which starts at the
    // boot's end, takes it out with the first reading, at once and without a ride-through
    it('an electricity SimVar that stays false keeps the unit off, and the boot finishes', async () => {
        const unit = await bootUnit({panelXml: electricityXml('L:TEST_POWER'), engineRunning: true});
        setSim('L:TEST_POWER', 0);
        await unit.booted;
        await unit.advance(100);
        expectOff(unit);
        unit.panel.power();
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expectOff(unit);
        expect(unit.errors).toEqual([]);
    });
});

describe('input the unit does not take', () => {
    it('ignores an event before init and the knobs while off, without an error (Review Focus 1)', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const unit = await bootUnit({
            beforeInit: core => {
                core.onInteractionEvent([EVT_POWER]);
                core.onInteractionEvent([EVT_OUTER_RIGHT]);
            },
        });
        // The page manager has no page before init and says so on the console; no event reaches the bus
        expect(error.mock.calls).toEqual([
            [`Event ${EVT_POWER} ignored, the page manager is not initialized`],
            [`Event ${EVT_OUTER_RIGHT} ignored, the page manager is not initialized`],
        ]);
        expect(lvar(DEFAULT_LVARS.POWER)).toBe(false);

        unit.panel.outer(1);
        unit.panel.inner(-1);
        await unit.ticks(4);
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
        expect(error).toHaveBeenCalledTimes(2);
    });

    it.each(['KLN90B_Brt_Inc', 'KLN90B_LeftSmallKnob_Left', 'KLN90B_LeftCursor_Toggle', 'KLN90B_LeftKeyboard_Toggle'])(
        'ignores the KLN 90B event %s, which no control of the KLN 89B sends, while powered (Review Focus 2)', async event => {
            const {unit} = await poweredUnit();
            unit.panel.send(event);
            await unit.ticks();
            expect(unit.screen.text()).toEqual(NAV1_FRAME);
            expect(unit.screen.pageBarColumn()).toBe(NAV_BAR);
            expect(unit.errors).toEqual([]);
        });
});

describe('the inner knob pulled out', () => {
    it('writes the scan LVar, and turns the inner knob into the scan events while it is out', async () => {
        const unit = await bootUnit();
        unit.panel.power();
        const events: string[] = [];
        unit.core.bus.getSubscriber<HEvent>().on('hEvent').handle(e => events.push(e));

        unit.panel.pullScan();
        expect(lvar(DEFAULT_LVARS.SCAN)).toBe(true);
        unit.panel.inner(1);
        unit.panel.pushScan();
        expect(lvar(DEFAULT_LVARS.SCAN)).toBe(false);
        unit.panel.inner(1);
        // EVT_SCAN itself reaches the bus too, as every H event does
        expect(events.filter(e => e === EVT_SCAN_RIGHT || e === EVT_INNER_RIGHT)).toEqual([EVT_SCAN_RIGHT, EVT_INNER_RIGHT]);
        expect(unit.errors).toEqual([]);
    });

    it('sends the pull only when the knob is pushed in, and the push only when it is out', async () => {
        const unit = await bootUnit();
        unit.panel.pullScan();
        unit.panel.pullScan();
        expect(lvar(DEFAULT_LVARS.SCAN)).toBe(true);
        unit.panel.pushScan();
        unit.panel.pushScan();
        expect(lvar(DEFAULT_LVARS.SCAN)).toBe(false);
    });
});
