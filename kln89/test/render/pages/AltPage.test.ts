import {describe, expect, it} from 'vitest';
import {Facility, FixTypeFlags} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {pointFrom} from '@klncore/testing/navdata/geometry';
import {AltAlertState} from '@klncore/services/AltAlert';
import {HeadlessUnit} from '../../harness/boot';
import {flashLooks, HOME, mainPage, powerCycleToFrame, poweredUnit, startedUnit} from '../../harness/pages';
import {clearMessages, directTo, waypointAt} from '../../harness/navigation';
import {setFlightplan} from '../../harness/flightplan';
import {recordSounds} from '../../harness/sounds';
import {PageProps} from '../../../src/pages/Page';
import {Alt1Page, Alt2Page} from '../../../src/pages/AltPage';
import {Nav1Page} from '../../../src/pages/Nav1Page';
import {DirectToPage} from '../../../src/pages/DirectToPage';
import {NearestMenuPage} from '../../../src/pages/NearestMenuPage';
import {MessagePage} from '../../../src/pages/MessagePage';
import {SelfTestPage} from '../../../src/pages/startup/SelfTestPage';
import {Set1Page} from '../../../src/pages/Set1Page';
import {showPage} from '../../harness/waypointPages';
import {VnavState} from '../../../src/data/Vnav';
import {KLNFixType} from '@klncore/data/flightplan/Flightplan';
import {airport, intersection} from '@klncore/testing/navdata/builders';
import {setMsaSectors} from '@klncore/testing/nav/msaGrid';
import {approach, Leg as ProcedureLeg, runwayFix, withProcedures} from '@klncore/testing/navdata/procedures';
import {testDatabase} from '../../harness/navdata';
import {approachLegs, setApproach} from '../../harness/approaches';

/*
 * The ALT button, ALT 1 and ALT 2 (3-58, 3-59, 4-15 to 4-20; design of session 14, sections 7 to 9; the KLN 89
 * trainer, 2026-12-09, docs/kln89-trainer-data/2026-12-09/report-session-14-alt.md, sections A to C).
 */

const KEY = 'KLN89.TEST.profile_1.';
//VFR: an IFR unit without an altitude input lists Altitude Fail (B-1), which this test is not about
const NO_ALTIMETER_IFR = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';
const NO_ALTIMETER = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Approval>VFR</Approval><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';
const WITH_ALTIMETER = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name></Instrument></PlaneHTMLConfig>';
const ALERT_INSTALLED = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output></Instrument></PlaneHTMLConfig>';
const BLANK = ' '.repeat(16);
/** One calculation tick and its display ticks */
const CALC_MS = 1000;

/** The page area's rows, cells 7 to 22 */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** The status column's rows 1 to 3 (row 0 has the distance in large digits) */
function status(unit: HeadlessUnit): string[] {
    return unit.screen.text().slice(1).map(row => row.substring(0, 6));
}

/**
 * The cells the cursor underlines on the lit tick, in screen cells: `r<row> <first>-<last>`, one entry per run. After a
 * calculation tick, so that ALT 1's MSA and ESA, which the tick computes once ALT 1 has asked for them, show steadily
 */
async function cursorCells(unit: HeadlessUnit): Promise<string[]> {
    await unit.advance(CALC_MS);
    const lit = (await flashLooks(unit)).lit;
    const runs: string[] = [];
    lit.forEach((row, index) => {
        for (const match of row.matchAll(/U+/g)) {
            runs.push(`r${index} ${match.index}-${match.index! + match[0].length - 1}`);
        }
    });
    return runs;
}

/** The text of one row of the page area after each click of the inner knob in the given direction */
async function turn(unit: HeadlessUnit, row: number, direction: number, clicks: number): Promise<string[]> {
    const texts: string[] = [];
    for (let i = 0; i < clicks; i++) {
        unit.panel.inner(direction);
        await unit.ticks();
        texts.push(page(unit)[row]);
    }
    return texts;
}

function shownPage(unit: HeadlessUnit) {
    return mainPage(unit).getPage();
}

// ---------------------------------------------------------------------------------------------------------------- ALT 1

/**
 * A test grid with 2800 ft in the aircraft's sector (N 34 W 93) and 3200 ft in the sector north of it (N 35 W 93), so
 * that the trainer's values show (section B)
 */
const ALT1_SECTORS = {'34/-93': 2800, '35/-93': 3200};
const ALT1_POS = {lat: 34.5, lon: -92.5};
const CLI = waypointAt('CLI', {lat: 35.5, lon: -92.5});

/** A powered unit near Little Rock, with a Direct To CLI unless `active` is false, at ALT 1 after its first calculation tick */
async function alt1Unit(active: boolean = true, storage: Record<string, unknown> = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({position: ALT1_POS, storage});
    setMsaSectors(booted.props.msa, ALT1_SECTORS);
    if (active) {
        directTo(booted.props, ALT1_POS, CLI);
    }
    await booted.unit.advance(CALC_MS);
    clearMessages(booted.props);
    booted.unit.panel.alt();
    await booted.unit.ticks();
    // ALT 1 asks for its minimums; the next calculation tick computes them
    await booted.unit.advance(CALC_MS);
    return booted;
}

describe('ALT 1 (3-58, 3-59; the trainer, sections A2 and B)', () => {
    it('shows the barometer, the MSA and the ESA, the active ident in status row 1, no page bar, the cursor on the baro', async () => {
        const {unit} = await alt1Unit();
        expect(page(unit)).toEqual(['  BARO:29.92"   ', BLANK, '  MSA   2800ft  ', '  ESA   3200ft  ']);
        expect(status(unit)).toEqual(['CLI   ', '   Leg', '*CRSR*']);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(await cursorCells(unit)).toEqual(['r0 14-18']);
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        expect(unit.errors).toEqual([]);
    });

    it('dashes the ESA and the status ident with nothing active, and shows the page id with the cursor off', async () => {
        const {unit} = await alt1Unit(false);
        unit.panel.crsr();
        await unit.ticks();
        expect(page(unit)).toEqual(['  BARO:29.92"   ', BLANK, '  MSA   2800ft  ', '  ESA  -----ft  ']);
        expect(status(unit)).toEqual(['------', '   Leg', 'ALT 1 ']);
    });

    it('shows the MSA and the ESA in meters to the nearest 10 m, downward too (the KLN 89 trainer, 2026-12-29)', async () => {
        const {unit} = await alt1Unit(true, {[KEY + 'altitudeUnit']: 'm'});
        // 2800 ft = 853.4 m, 3200 ft = 975.4 m
        expect(page(unit).slice(2)).toEqual(['  MSA    850m   ', '  ESA    980m   ']);
    });

    it('steps the barometer 0.01" a click at once, wrapping between 22.00" and 32.99"', async () => {
        const {unit, props} = await alt1Unit();
        expect(await turn(unit, 0, 1, 1)).toEqual(['  BARO:29.93"   ']);
        expect(props.airdata.barometer).toBe(29.93);
        props.airdata.barometer = 32.99;
        expect(await turn(unit, 0, 1, 1)).toEqual(['  BARO:22.00"   ']);
        expect(await turn(unit, 0, -1, 1)).toEqual(['  BARO:32.99"   ']);
        // The air data's tick saves it
        await unit.advance(CALC_MS);
        expect(unit.storage()[KEY + 'barosetting']).toBe(32.99);
    });

    it('steps the barometer 1 hP a click in hP, stores its inches, and wraps between 745 and 1117 over four cells', async () => {
        const {unit, props} = await alt1Unit(true, {[KEY + 'baroUnit']: 'hP', [KEY + 'barosetting']: 29.91});
        expect(page(unit)[0]).toBe('  BARO: 1013hP  ');
        expect(await cursorCells(unit)).toEqual(['r0 15-18']);
        expect(await turn(unit, 0, 1, 1)).toEqual(['  BARO: 1014hP  ']);
        expect(props.airdata.barometer).toBe(29.94);
        props.airdata.barometer = 22.00;
        await unit.ticks();
        expect(page(unit)[0]).toBe('  BARO:  745hP  ');
        expect(await turn(unit, 0, -1, 1)).toEqual(['  BARO: 1117hP  ']);
        expect(await turn(unit, 0, 1, 1)).toEqual(['  BARO:  745hP  ']);
    });

    it('steps the barometer in mB as in hP', async () => {
        const {unit} = await alt1Unit(true, {[KEY + 'baroUnit']: 'mB', [KEY + 'barosetting']: 29.91});
        expect(await turn(unit, 0, -1, 2)).toEqual(['  BARO: 1012mB  ', '  BARO: 1011mB  ']);
    });

    it('also steps with the inner knob pulled (the trainer, B)', async () => {
        const {unit} = await alt1Unit();
        unit.panel.pullScan();
        expect(await turn(unit, 0, 1, 1)).toEqual(['  BARO:29.93"   ']);
    });

    it('changes nothing on ENT and CLR', async () => {
        const {unit, props} = await alt1Unit();
        const before = unit.screen.text();
        unit.panel.ent();
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(before);
        expect(props.airdata.barometer).toBe(29.92);
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        expect(await cursorCells(unit)).toEqual(['r0 14-18']);
    });

    it('has Leg as a stop before the baro, and the outer knob stops at the baro (A3)', async () => {
        const {unit} = await alt1Unit();
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r0 14-18']);
        unit.panel.outer(-1);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        unit.panel.outer(-1);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
    });
});

/**
 * An airport of ALT 1's ESA tests over a test grid, where the sector N 42 W 88 has 1800 ft, N 43 W 88 2100 ft and N 43
 * W 89 2300 ft: KESA in N 43 W 88, its `RNAV 36` from the IAF ESAIA and the FAF ESAFF in N 42 W 88
 * to the MAP RW36 in N 43 W 88, the missed approach to a hold at ESAMH in N 43 W 89; ENRSS south of ESAIA in N 42 W 88
 */
function esaWorld() {
    const base = airport('KESA', 43.05, -87.5, {runwayHeading: 0});
    const esaia = intersection('ESAIA', 42.70, -87.5);
    const esaff = intersection('ESAFF', 42.85, -87.5);
    const rw36 = runwayFix(base, '36');
    const esamh = intersection('ESAMH', 43.30, -88.30);
    const enrss = intersection('ENRSS', 42.40, -87.5);
    const kesa = withProcedures(base, {
        approaches: [approach({
            type: ApproachType.APPROACH_TYPE_RNAV, runway: '36', name: 'RNAV 36',
            transitions: [{name: 'ESAIA', legs: [ProcedureLeg.IF(esaia, FixTypeFlags.IAF)]}],
            final: [ProcedureLeg.TF(esaff, FixTypeFlags.FAF), ProcedureLeg.TF(rw36, FixTypeFlags.MAP)],
            missed: [ProcedureLeg.DF(esamh), ProcedureLeg.HM(esamh, 0)],
        })],
    });
    return {kesa, esaia, esaff, rw36, esamh, enrss, facilities: [kesa, esaia, esaff, rw36, esamh, enrss] as Facility[]};
}

// ALT 1's ESA with an approach in FPL 0 walks to the MAP and no further (design of session 18, section 10; the KLN 90B's
// NAV 3 by ActiveWaypoint.getFutureLegs). The aircraft is halfway from ENRSS to ESAIA, on the leg to the IAF
describe("ALT 1's ESA with an approach: to the missed approach point (design of session 18, section 10)", () => {
    async function esaUnit() {
        const world = esaWorld();
        const halfway = {lat: 42.55, lon: -87.5};
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: halfway});
        setMsaSectors(props.msa, {'42/-88': 1800, '43/-88': 2100, '43/-89': 2300});
        return {unit, props, world};
    }

    const legIdents = (props: PageProps) => props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident);

    /** ALT 1 after its first calculation tick: its ESA row; the leg to ESAIA checked active */
    async function esaRow(unit: HeadlessUnit, props: PageProps): Promise<string> {
        await unit.advance(CALC_MS);
        clearMessages(props);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('ESAIA');
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        unit.panel.alt();
        await unit.ticks();
        await unit.advance(CALC_MS);
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        return page(unit)[3];
    }

    it('takes the MAP\'s sector and leaves out the missed approach\'s higher one', async () => {
        const {unit, props, world} = await esaUnit();
        setFlightplan(props, 0, [world.enrss, world.kesa]);
        await setApproach(props, world.kesa, 'RNAV 36', 'ESAIA', 1);
        expect(legIdents(props)).toEqual(['ENRSS', 'ESAIA', 'ESAFF', 'RW36', 'ESAMH', 'KESA']);
        expect(await esaRow(unit, props)).toBe('  ESA   2100ft  ');
        expect(unit.errors).toEqual([]);
    });

    it('is the same with the approach without its missed approach legs', async () => {
        const {unit, props, world} = await esaUnit();
        setFlightplan(props, 0, [world.enrss, world.kesa]);
        const legs = await approachLegs(props, world.kesa, 'RNAV 36', 'ESAIA');
        const fpl = props.memory.flightplans[0];
        fpl.startBatchInsert();
        legs.slice(0, legs.findIndex(leg => leg.fixType === KLNFixType.MAP) + 1).forEach((leg, i) => fpl.insertLeg(1 + i, leg));
        fpl.finishBatchInsert();
        expect(legIdents(props)).toEqual(['ENRSS', 'ESAIA', 'ESAFF', 'RW36', 'KESA']);
        expect(await esaRow(unit, props)).toBe('  ESA   2100ft  ');
    });

    it('the same waypoints en route, with no MAP to stop at, take the missed approach\'s sector (the contrast)', async () => {
        const {unit, props, world} = await esaUnit();
        setFlightplan(props, 0, [world.enrss, world.esaia, world.esaff, world.rw36, world.esamh, world.kesa]);
        expect(await esaRow(unit, props)).toBe('  ESA   2300ft  ');
    });
});

/** An air data computer that transmits the barometer from the aircraft's first altimeter setting (Input.Airdata.BaroSource 1) */
const BARO_TRANSMITTED = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><Airdata><IsInterfaced>true</IsInterfaced>'
    + '<BaroSource>1</BaroSource></Airdata></Input></Instrument></PlaneHTMLConfig>';

// Source: design 14 (ALT 1 with an air data computer that sends the barometer); the page's layout is the trainer's (section A2)
describe('ALT 1 with the barometer from the air data computer (design of session 16, section 14)', () => {
    it('shows KOHLSMAN SETTING HG:1 and has Leg as its one stop; the inner knob does not step it', async () => {
        coreSimEnv().sim.set('KOHLSMAN SETTING HG:1', 'inches of mercury', 30.11);
        const {unit, props} = await poweredUnit({position: ALT1_POS, panelXml: BARO_TRANSMITTED});
        await unit.advance(CALC_MS);
        unit.panel.alt();
        await unit.ticks();
        await unit.advance(CALC_MS);
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        expect(page(unit)[0]).toBe('  BARO:30.11"   ');
        // The cursor is on: it stands on Leg, the only stop
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        for (const direction of [1, -1] as const) {
            unit.panel.outer(direction);
            expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        }
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[0]).toBe('  BARO:30.11"   ');
        expect(props.airdata.barometer).toBe(30.11);
        expect(unit.errors).toEqual([]);
    });
});

describe('ALT 1 with the barometer from the air data computer and the course read from the indicator', () => {
    it('has no stop, since Leg is none either: ALT opens it with the cursor off, CRSR does nothing (the maintainer, 2026-12-13)', async () => {
        const {unit, props} = await poweredUnit({position: ALT1_POS, panelXml: BARO_TRANSMITTED});
        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('NAV OBS:1', 'degrees', 123);
        await unit.advance(2 * CALC_MS);
        expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        unit.panel.alt();
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        expect(await cursorCells(unit)).toEqual([]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('ALT 1 ');
        unit.panel.crsr();
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });
});

// ---------------------------------------------------------------------------------------------------------------- ALT 2

/** The waypoint of the Direct To of ALT 2's tests, north of HOME at the distance the test gives */
function kdbq(nm: number): Facility {
    return waypointAt('KDBQ', pointFrom(HOME, 0, nm));
}

interface Alt2Options {
    /** The distance of KDBQ, the Direct To's waypoint, from HOME. Default 18 NM; null for nothing active */
    nm?: number | null;
    storage?: Record<string, unknown>;
    /** Default without an altitude input */
    panelXml?: string;
    /** The selected altitude. Default 1900 */
    selected?: number;
    /** The offset in NM. Default -2 */
    offset?: number;
    /** The sim's pressure altitude, set before the first calculation tick; the altitude input reads it */
    pressureAltitude?: number;
}

/**
 * A powered unit at HOME with a Direct To KDBQ 18 NM north, at ALT 2 with the cursor on the selected altitude: no
 * altitude input, the entered indicated altitude 8000 ft, the selected 1900 ft, the offset -2 NM, the entered
 * groundspeed 130 kt. The target point then lies 16 NM ahead: the required rate is 6100 x 130 / (60 x 16) = 826 fpm
 */
async function alt2Unit(options: Alt2Options = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({
        panelXml: options.panelXml ?? NO_ALTIMETER,
        storage: {[KEY + 'vnavGroundspeed']: 130, [KEY + 'vnavFromAltitude']: 8000, ...options.storage},
    });
    if (options.pressureAltitude !== undefined) {
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', options.pressureAltitude);
    }
    const nm = options.nm === undefined ? 18 : options.nm;
    if (nm !== null) {
        directTo(booted.props, HOME, kdbq(nm));
    }
    booted.props.memory.vnav.selectedAltitude = options.selected ?? 1900;
    booted.props.memory.vnav.offsetNm = options.offset ?? -2;
    await booted.unit.advance(CALC_MS);
    clearMessages(booted.props);
    booted.unit.panel.alt();
    booted.unit.panel.alt();
    await booted.unit.ticks();
    return booted;
}

describe('ALT 2: the page (4-17 to 4-20; design of session 14, sections 9.1, 9.2 and 9.4; the trainer, section C)', () => {
    it('shows VNAV inactive with the required vertical speed, the cursor on the selected altitude', async () => {
        const {unit} = await alt2Unit();
        expect(page(unit)).toEqual(['Vnv Inactive    ', ':08000 to :01900', 'KDBQ  :  -02nm  ', 'GS:130  -0800fpm']);
        expect(status(unit)).toEqual(['KDBQ  ', '   Leg', '*CRSR*']);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(await cursorCells(unit)).toEqual(['r1 18-22']);
        expect(shownPage(unit)).toBeInstanceOf(Alt2Page);
        unit.panel.crsr();
        await unit.ticks();
        expect(status(unit)[2]).toBe('ALT 2 ');
    });

    it('underlines each field in the trainer\'s cells, in the order of the trainer, stopping at both ends (A3)', async () => {
        const {unit, props} = await alt2Unit();
        // Nothing may start on the way: VNAV starts when the cursor reaches the vertical speed (below)
        const cells: string[][] = [];
        unit.panel.outer(-1);
        cells.push(await cursorCells(unit));
        unit.panel.outer(-1);
        cells.push(await cursorCells(unit));
        unit.panel.outer(-1);
        cells.push(await cursorCells(unit));
        for (let i = 0; i < 5; i++) {
            unit.panel.outer(1);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([
            ['r1 8-12'], ['r2 3-5'], ['r2 3-5'], ['r1 8-12'], ['r1 18-22'], ['r2 7-12'], ['r2 16-18'], ['r3 10-12'],
        ]);
        expect(props.memory.vnav.state).toBe(VnavState.Inactive);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r3 15-19']);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r3 15-19']);
    });

    it('puts CRSR from off on the indicated altitude while it is a field (A4)', async () => {
        const {unit} = await alt2Unit();
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r1 8-12']);
    });

    it('starts VNAV when the cursor moves onto the vertical speed: active at once at the from altitude (4-18 figure 4-63)', async () => {
        const {unit, props} = await alt2Unit();
        unit.panel.outer(4);
        await unit.ticks();
        expect(props.memory.vnav.state).toBe(VnavState.Active);
        expect(page(unit)).toEqual(["Vnv Alt 08000'  ", ' 08000 to :01900', 'KDBQ  :  -02nm  ', 'GS:130  -0800fpm']);
        // The entered indicated altitude is no stop while VNAV runs: CRSR off and on lands on the selected altitude
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r1 18-22']);
        unit.panel.outer(-1);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
    });

    it('steepens the vertical speed counter-clockwise in a descent, 100 fpm a click, and ends VNAV turned to 0', async () => {
        const {unit, props} = await alt2Unit();
        unit.panel.outer(4);
        await unit.ticks();
        expect(await turn(unit, 3, -1, 2)).toEqual(['GS:130  -0900fpm', 'GS:130  -1000fpm']);
        expect(await turn(unit, 3, 1, 10)).toEqual([
            'GS:130  -0900fpm', 'GS:130  -0800fpm', 'GS:130  -0700fpm', 'GS:130  -0600fpm', 'GS:130  -0500fpm',
            'GS:130  -0400fpm', 'GS:130  -0300fpm', 'GS:130  -0200fpm', 'GS:130  -0100fpm', 'GS:130  +0000fpm',
        ]);
        expect(props.memory.vnav.state).toBe(VnavState.Inactive);
        expect(page(unit)[0]).toBe('Vnv Inactive    ');
        // At 0 it turns no further: no positive rate in a descent
        expect(await turn(unit, 3, 1, 1)).toEqual(['GS:130  +0000fpm']);
        expect(props.memory.vnav.state).toBe(VnavState.Inactive);
    });

    it('stops the vertical speed at 9900 fpm', async () => {
        const {unit, props} = await alt2Unit();
        unit.panel.outer(4);
        await unit.ticks();
        props.vnav.setVerticalSpeed(9800);
        await unit.ticks();
        expect(await turn(unit, 3, -1, 2)).toEqual(['GS:130  -9900fpm', 'GS:130  -9900fpm']);
    });

    it('shows Vnv Armed while the start lies more than 60 minutes ahead (the GPS at rest)', async () => {
        const {unit, props} = await alt2Unit();
        props.vnav.setVerticalSpeed(1000);
        await unit.ticks();
        // 1000 fpm at 130 kt is 461.5 ft/NM: the start lies 13.2 NM before the target point, 2.8 NM ahead, at 0 kt
        expect(props.memory.vnav.state).toBe(VnavState.Armed);
        expect(page(unit)).toEqual(['Vnv Armed       ', ' 08000 to :01900', 'KDBQ  :  -02nm  ', 'GS:130  -1000fpm']);
    });

    it('counts down to the start, zero padded, at the GPS groundspeed', async () => {
        // 2000 ft selected, 8000 entered, 1000 fpm at 120 kt: 500 ft/NM, the start 12 NM before the target point. The
        // target 30.5667 NM ahead at 120 kt: 18.5667 NM to the start is 557 s
        const {unit, props} = await alt2Unit({nm: 30.5666667, offset: 0, selected: 2000, storage: {[KEY + 'vnavGroundspeed']: 120}});
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        props.vnav.setVerticalSpeed(1000);
        await unit.advance(CALC_MS);
        expect(props.memory.vnav.state).toBe(VnavState.Armed);
        expect(page(unit)[0]).toBe('Vnv in 09:17    ');
    });

    it('shows Vnv Armed from a time that would round to 60:00 (the trainer, C3: 59:55 at 100 kt, Armed at 99)', async () => {
        // 500 ft/NM as above, the target 131.8333 NM ahead: 119.8333 NM to the start, 3595 s at 120 kt, 3601 s at 119.8
        const {unit, props} = await alt2Unit({nm: 131.8333333, offset: 0, selected: 2000, storage: {[KEY + 'vnavGroundspeed']: 120}});
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        props.vnav.setVerticalSpeed(1000);
        await unit.advance(CALC_MS);
        expect(page(unit)[0]).toBe('Vnv in 59:55    ');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 119.8);
        await unit.advance(CALC_MS);
        expect(props.vnav.timeToStart).toBeCloseTo(3601, 0);
        expect(page(unit)[0]).toBe('Vnv Armed       ');
    });

    it('gives the advisory altitude, rounded to 100 ft, five digits zero padded and the apostrophe', async () => {
        // The target 5 NM ahead, 500 ft/NM: the start lies behind, active at once at 2000 + 5 x 500 = 4500 ft
        const {unit, props} = await alt2Unit({nm: 5, offset: 0, selected: 2000, storage: {[KEY + 'vnavGroundspeed']: 120}});
        props.vnav.setVerticalSpeed(1000);
        await unit.ticks();
        expect(props.memory.vnav.state).toBe(VnavState.Active);
        expect(page(unit)[0]).toBe("Vnv Alt 04500'  ");
    });

    it('shows the indicated altitude of the altitude input without its colon, and it is no stop', async () => {
        const {unit} = await alt2Unit({panelXml: WITH_ALTIMETER, pressureAltitude: 6000});
        expect(page(unit)[1]).toBe(' 06000 to :01900');
        unit.panel.outer(-1);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
    });

    it('shows a blank waypoint with nothing active, still a stop, the knob doing nothing; dashes for the vertical speed', async () => {
        const {unit, props} = await alt2Unit({nm: null});
        expect(page(unit)).toEqual(['Vnv Inactive    ', ':08000 to :01900', '      :  -02nm  ', 'GS:130  -----fpm']);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r2 7-12']);
        expect(await turn(unit, 2, 1, 1)).toEqual(['      :  -02nm  ']);
        // The cursor on dashes shows +0000, which the knob cannot change, and nothing starts
        unit.panel.outer(3);
        await unit.ticks();
        expect(page(unit)[3]).toBe('GS:130  +0000fpm');
        expect(await turn(unit, 3, -1, 1)).toEqual(['GS:130  +0000fpm']);
        expect(await turn(unit, 3, 1, 1)).toEqual(['GS:130  +0000fpm']);
        expect(props.memory.vnav.state).toBe(VnavState.Inactive);
        // Back off the field it shows dashes again
        unit.panel.outer(-1);
        await unit.ticks();
        expect(page(unit)[3]).toBe('GS:130  -----fpm');
    });

    it('shows +0000 at an entered groundspeed of 0, which the knob cannot change, and nothing starts', async () => {
        const {unit, props} = await alt2Unit({storage: {[KEY + 'vnavGroundspeed']: 0}});
        expect(page(unit)[3]).toBe('GS:000  +0000fpm');
        unit.panel.outer(4);
        await unit.ticks();
        expect(await turn(unit, 3, -1, 1)).toEqual(['GS:000  +0000fpm']);
        expect(props.memory.vnav.state).toBe(VnavState.Inactive);
    });

    it('does nothing on ENT and CLR on any field', async () => {
        const {unit, props} = await alt2Unit();
        unit.panel.outer(-1);
        for (let stop = 0; stop < 5; stop++) {
            await unit.ticks();
            const before = unit.screen.text();
            unit.panel.ent();
            await unit.ticks();
            unit.panel.clr();
            await unit.ticks();
            expect(unit.screen.text()).toEqual(before);
            unit.panel.outer(1);
        }
        expect(props.memory.vnav.state).toBe(VnavState.Inactive);
    });
});

describe('ALT 2: the steps, floors and limits of the fields (section 9.1; the trainer, C2)', () => {
    it('steps the entered indicated altitude 100 ft a click, floor 0, and keeps it in vnavFromAltitude', async () => {
        const {unit} = await alt2Unit({storage: {[KEY + 'vnavFromAltitude']: 100}});
        unit.panel.outer(-1);
        expect(await turn(unit, 1, 1, 1)).toEqual([':00200 to :01900']);
        expect(await turn(unit, 1, -1, 3)).toEqual([':00100 to :01900', ':00000 to :01900', ':00000 to :01900']);
        expect(unit.storage()[KEY + 'vnavFromAltitude']).toBe(0);
    });

    it('steps the selected altitude 100 ft a click, floor 0 and top 99900', async () => {
        const {unit, props} = await alt2Unit({selected: 100});
        expect(await turn(unit, 1, -1, 2)).toEqual([':08000 to :00000', ':08000 to :00000']);
        props.memory.vnav.selectedAltitude = 99800;
        expect(await turn(unit, 1, 1, 2)).toEqual([':08000 to :99900', ':08000 to :99900']);
        expect(props.memory.vnav.selectedAltitude).toBe(99900);
    });

    it('steps an altitude off the 100 ft grid to the next hundred in the direction of the click', async () => {
        // 1969 ft, stored from 600 m with SET 8 then back in feet: the rule is the next whole hundred in the direction,
        // up from floor(ft / 100) * 100 and down from ceil(ft / 100) * 100, so 1969 gives 2000 and 1900, not 2069 and 1869
        const {unit, props} = await alt2Unit({selected: 1969});
        expect(page(unit)[1]).toBe(':08000 to :01969');
        expect(await turn(unit, 1, 1, 1)).toEqual([':08000 to :02000']);
        expect(await turn(unit, 1, -1, 1)).toEqual([':08000 to :01900']);
        props.memory.vnav.selectedAltitude = 1969;
        expect(await turn(unit, 1, -1, 1)).toEqual([':08000 to :01900']);
    });

    it('steps the offset 1 NM a click, +00 at 0, from -99 to +99 on a Direct To', async () => {
        const {unit, props} = await alt2Unit({offset: 1});
        unit.panel.outer(2);
        expect(await turn(unit, 2, -1, 2)).toEqual(['KDBQ  :  +00nm  ', 'KDBQ  :  -01nm  ']);
        props.memory.vnav.offsetNm = -98;
        expect(await turn(unit, 2, -1, 2)).toEqual(['KDBQ  :  -99nm  ', 'KDBQ  :  -99nm  ']);
        props.memory.vnav.offsetNm = 98;
        expect(await turn(unit, 2, 1, 2)).toEqual(['KDBQ  :  +99nm  ', 'KDBQ  :  +99nm  ']);
    });

    it('caps the positive offset by the leg after the waypoint (the trainer, medium; ruling R6)', async () => {
        const {unit, props} = await alt2Unit({nm: null, offset: 8});
        // FPL 0 BEHND, KDBQ, AFTER: the leg KDBQ to AFTER is 10.4 NM, so the cap is 10 - 1 = 9
        const behind = waypointAt('BEHND', pointFrom(HOME, 180, 10));
        const kdbqWpt = kdbq(18);
        const after = waypointAt('AFTER', pointFrom(kdbqWpt, 0, 10.4));
        setFlightplan(props, 0, [behind, kdbqWpt, after]);
        await unit.advance(2 * CALC_MS);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('KDBQ');
        unit.panel.outer(2);
        expect(await turn(unit, 2, 1, 2)).toEqual(['KDBQ  :  +09nm  ', 'KDBQ  :  +09nm  ']);
        // The waypoint field walks to AFTER, the last waypoint, whose cap is 99
        unit.panel.outer(-1);
        expect(await turn(unit, 2, 1, 2)).toEqual(['AFTER :  +09nm  ', 'AFTER :  +09nm  ']);
        unit.panel.outer(1);
        expect(await turn(unit, 2, 1, 1)).toEqual(['AFTER :  +10nm  ']);
        // Back to KDBQ the offset clamps to its cap
        unit.panel.outer(-1);
        expect(await turn(unit, 2, -1, 1)).toEqual(['KDBQ  :  +09nm  ']);
    });

    it('steps the groundspeed 1 kt a click, floor 0 and top 999, kept in vnavGroundspeed', async () => {
        const {unit} = await alt2Unit({storage: {[KEY + 'vnavGroundspeed']: 1}});
        unit.panel.outer(3);
        expect(await turn(unit, 3, -1, 2)).toEqual(['GS:000  +0000fpm', 'GS:000  +0000fpm']);
        expect(unit.storage()[KEY + 'vnavGroundspeed']).toBe(0);
        unit.props().userSettings.getSetting('vnavGroundspeed').set(998);
        expect((await turn(unit, 3, 1, 2)).map(row => row.substring(0, 6))).toEqual(['GS:999', 'GS:999']);
    });

    it('rescales the shown vertical speed after a new groundspeed and keeps the path (4-20; the trainer, C2)', async () => {
        const {unit, props} = await alt2Unit();
        props.vnav.setVerticalSpeed(1000);
        await unit.ticks();
        const slope = props.memory.vnav.slopeFtPerNm;
        unit.panel.outer(3);
        // 1000 fpm at 130 kt, at 104 kt: 800 fpm
        for (let i = 0; i < 26; i++) {
            unit.panel.inner(-1);
        }
        await unit.ticks();
        expect(page(unit)[3]).toBe('GS:104  -0800fpm');
        expect(props.memory.vnav.state).toBe(VnavState.Armed);
        expect(props.memory.vnav.slopeFtPerNm).toBe(slope);
    });
});

describe('ALT 2 in the metric units of SET 8 (4-15, 4-18; the trainer, 2026-12-05; Review Focus 2)', () => {
    const METRIC = {[KEY + 'altitudeUnit']: 'm', [KEY + 'distanceUnit']: 'km'};

    it('shows meters, km and meters a minute', async () => {
        const {unit} = await alt2Unit({storage: {...METRIC, [KEY + 'vnavFromAltitude']: 0, [KEY + 'vnavGroundspeed']: 0}, selected: 0, offset: 0});
        expect(page(unit)).toEqual(['Vnv Inactive    ', ':00000 to :00000', 'KDBQ  :  +00km  ', 'GS:000  +0000mpm']);
    });

    it('steps the altitudes 10 m a click, stores their feet, and never stalls on a rounding', async () => {
        const {unit, props} = await alt2Unit({storage: METRIC, selected: 0});
        const shown = await turn(unit, 1, 1, 60);
        expect(shown.map(row => row.substring(10))).toEqual(Array.from({length: 60}, (_, i) => ':' + String((i + 1) * 10).padStart(5, '0')));
        // 600 m in feet
        expect(props.memory.vnav.selectedAltitude).toBe(1969);
        expect(await turn(unit, 1, -1, 1)).toEqual([':02440 to :00590']);
    });

    it('stops the altitudes at 30440 m, the largest 10 m within 99900 ft (a call)', async () => {
        // 99860 ft is 30437 m, shown 30440
        const {unit, props} = await alt2Unit({storage: METRIC, selected: 99860});
        expect(await turn(unit, 1, 1, 2)).toEqual([':02440 to :30440', ':02440 to :30440']);
        expect(props.memory.vnav.selectedAltitude).toBeLessThanOrEqual(99900);
    });

    it('caps the offset in km by the whole km of the cap, and stops it at -99 km (a call)', async () => {
        const {unit, props} = await alt2Unit({nm: null, offset: 0, storage: METRIC});
        // The cap of 9 NM (KDBQ's next leg of 10.4 NM, as in feet above) is 16.7 km
        const kdbqWpt = kdbq(18);
        setFlightplan(props, 0, [waypointAt('BEHND', pointFrom(HOME, 180, 10)), kdbqWpt, waypointAt('AFTER', pointFrom(kdbqWpt, 0, 10.4))]);
        await unit.advance(2 * CALC_MS);
        props.memory.vnav.offsetNm = 15 / 1.852;
        unit.panel.outer(2);
        expect(await turn(unit, 2, 1, 2)).toEqual(['KDBQ  :  +16km  ', 'KDBQ  :  +16km  ']);
        props.memory.vnav.offsetNm = -98 / 1.852;
        expect(await turn(unit, 2, -1, 2)).toEqual(['KDBQ  :  -99km  ', 'KDBQ  :  -99km  ']);
    });

    it('steps the offset 1 km a click and the groundspeed 1 k/h a click', async () => {
        const {unit, props} = await alt2Unit({storage: {...METRIC, [KEY + 'vnavGroundspeed']: 0}, offset: 0});
        unit.panel.outer(2);
        expect(await turn(unit, 2, 1, 3)).toEqual(['KDBQ  :  +01km  ', 'KDBQ  :  +02km  ', 'KDBQ  :  +03km  ']);
        expect(props.memory.vnav.offsetNm).toBeCloseTo(3 / 1.852, 9);
        unit.panel.outer(1);
        expect((await turn(unit, 3, 1, 3)).map(row => row.substring(0, 6))).toEqual(['GS:001', 'GS:002', 'GS:003']);
        expect(unit.props().userSettings.getSetting('vnavGroundspeed').get()).toBeCloseTo(3 / 1.852, 9);
    });

    it('steps the vertical speed 10 m a minute a click and never stalls on a rounding', async () => {
        const {unit, props} = await alt2Unit({storage: METRIC});
        unit.panel.outer(4);
        await unit.ticks();
        // The path from the cursor: 826 fpm at 130 kt (241 k/h) is 251.8 m a minute, shown rounded to 10
        expect(page(unit)[3]).toBe('GS:241  -0250mpm');
        expect(props.memory.vnav.state).toBe(VnavState.Active);
        const shown = await turn(unit, 3, -1, 30);
        expect(shown.map(row => row.substring(8))).toEqual(Array.from({length: 30}, (_, i) => '-' + String(260 + i * 10).padStart(4, '0') + 'mpm'));
        expect(await turn(unit, 3, 1, 2)).toEqual(['GS:241  -0540mpm', 'GS:241  -0530mpm']);
    });

    it('gives the advisory altitude in meters, rounded to 10 m, with m in place of the apostrophe (a call)', async () => {
        // 4500 ft, as in feet above, is 1371.6 m
        const {unit, props} = await alt2Unit({nm: 5, offset: 0, selected: 2000, storage: {...METRIC, [KEY + 'vnavGroundspeed']: 120}});
        props.vnav.setVerticalSpeed(1000);
        await unit.ticks();
        expect(page(unit)[0]).toBe('Vnv Alt 01370m  ');
    });
});

// ---------------------------------------------------------------------------------------------------------------- the button

describe('the ALT button (section 7; the trainer, sections A1, A4, A5)', () => {
    it('ALT, ALT, ALT from NAV 1 with its cursor off: ALT 1, ALT 2, then NAV 1 as it was', async () => {
        const {unit} = await poweredUnit();
        unit.panel.alt();
        expect(await cursorCells(unit)).toEqual(['r0 14-18']);
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        unit.panel.alt();
        expect(await cursorCells(unit)).toEqual(['r1 18-22']);
        expect(shownPage(unit)).toBeInstanceOf(Alt2Page);
        unit.panel.alt();
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Nav1Page);
        expect(shownPage(unit).isCursorActive()).toBe(false);
        expect(status(unit)[2]).toBe('NAV 1 ');
    });

    it('returns to NAV 1 with its cursor on the field it was on', async () => {
        const {unit} = await poweredUnit();
        unit.panel.crsr();
        unit.panel.outer(1);
        const before = await cursorCells(unit);
        unit.panel.alt();
        unit.panel.alt();
        unit.panel.alt();
        expect(await cursorCells(unit)).toEqual(before);
        expect(shownPage(unit)).toBeInstanceOf(Nav1Page);
    });

    it('opens ALT 1 on the baro and ALT 2 on the selected altitude every time, whatever the cursor did', async () => {
        const {unit} = await poweredUnit({panelXml: NO_ALTIMETER});
        unit.panel.alt();
        unit.panel.outer(-1);
        unit.panel.alt();
        expect(await cursorCells(unit)).toEqual(['r1 18-22']);
        unit.panel.outer(-2);
        unit.panel.alt();
        unit.panel.alt();
        expect(await cursorCells(unit)).toEqual(['r0 14-18']);
        unit.panel.crsr();
        unit.panel.alt();
        expect(await cursorCells(unit)).toEqual(['r1 18-22']);
        unit.panel.crsr();
        unit.panel.alt();
        unit.panel.alt();
        expect(await cursorCells(unit)).toEqual(['r0 14-18']);
    });

    it('with the cursor off: CRSR lands on the baro, the inner knob swaps the pages, CLR and ENT do nothing', async () => {
        const {unit} = await poweredUnit();
        unit.panel.alt();
        unit.panel.crsr();
        await unit.ticks();
        const off = unit.screen.text();
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(off);
        unit.panel.inner(1);
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Alt2Page);
        expect(status(unit)[2]).toBe('ALT 2 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Alt2Page);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        expect(status(unit)[2]).toBe('ALT 1 ');
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r0 14-18']);
    });

    it('with the cursor off the outer knob leaves through the page beneath, as it would turn there', async () => {
        const reference = await poweredUnit();
        reference.unit.panel.outer(1);
        await reference.unit.ticks();
        const next = shownPage(reference.unit).constructor;
        const {unit} = await poweredUnit();
        unit.panel.alt();
        unit.panel.alt();
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        expect(shownPage(unit).constructor).toBe(next);
    });

    it('with the cursor off the pulled inner knob acts on the page beneath (a call)', async () => {
        const {unit} = await poweredUnit();
        unit.panel.alt();
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Nav1Page);
    });

    it('closes an entry open in the page beneath with its old value; the page keeps its cursor on the field (a call)', async () => {
        const {unit} = await poweredUnit();
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
        const set1 = shownPage(unit) as Set1Page;
        const before = await cursorCells(unit);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(set1.children.get('ident').isEntered).toBe(true);
        unit.panel.alt();
        await unit.ticks();
        expect(set1.children.get('ident').isEntered).toBe(false);
        unit.panel.alt();
        unit.panel.alt();
        await unit.ticks();
        expect(shownPage(unit)).toBe(set1);
        expect(set1.cursorController.getCurrentFocusedField()).toBe(set1.children.get('ident'));
        expect(await cursorCells(unit)).toEqual(before);
    });

    it('drops the Direct To page and the NRST menu before ALT 1, so that the third ALT returns beneath them', async () => {
        const opens: [(u: HeadlessUnit) => void, unknown][] = [[u => u.panel.directTo(), DirectToPage], [u => u.panel.nrst(), NearestMenuPage]];
        for (const [open, pushed] of opens) {
            const {unit} = await poweredUnit();
            open(unit);
            await unit.ticks();
            expect(shownPage(unit).constructor).toBe(pushed);
            unit.panel.alt();
            await unit.ticks();
            expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
            unit.panel.alt();
            unit.panel.alt();
            await unit.ticks();
            expect(shownPage(unit)).toBeInstanceOf(Nav1Page);
        }
    });

    // The KLN 89 trainer, 2026-12-31, #718. NearestMenuPage.test.ts has the other pages the Direct To page can lie over
    it('gives ALT 1 anew on a Direct To page pushed over ALT 1, the cursor on the baro', async () => {
        const {unit} = await poweredUnit();
        unit.panel.alt();
        unit.panel.directTo();
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(DirectToPage);
        unit.panel.alt();
        expect(await cursorCells(unit)).toEqual(['r0 14-18']);
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        unit.panel.alt();
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Alt2Page);
        unit.panel.alt();
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Nav1Page);
    });

    it('D-> on ALT 1, then CLR, CLR returns to ALT 1 with its cursor on the baro', async () => {
        const {unit, props} = await poweredUnit();
        directTo(props, HOME, kdbq(18));
        await unit.advance(CALC_MS);
        clearMessages(props);
        unit.panel.alt();
        unit.panel.directTo();
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(DirectToPage);
        unit.panel.clr();
        unit.panel.clr();
        expect(await cursorCells(unit)).toEqual(['r0 14-18']);
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
    });

    it('NRST on ALT 2, then CLR returns to the page beneath', async () => {
        const {unit} = await poweredUnit();
        unit.panel.alt();
        unit.panel.alt();
        unit.panel.nrst();
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(NearestMenuPage);
        unit.panel.clr();
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Nav1Page);
        expect(shownPage(unit).isCursorActive()).toBe(false);
    });

    it('MSG, then MSG returns to the ALT page with its cursor on', async () => {
        for (const presses of [1, 2]) {
            const {unit} = await poweredUnit();
            for (let i = 0; i < presses; i++) {
                unit.panel.alt();
            }
            const before = await cursorCells(unit);
            unit.panel.msg();
            await unit.ticks();
            expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage);
            unit.panel.msg();
            expect(await cursorCells(unit)).toEqual(before);
            expect(shownPage(unit)).toBeInstanceOf(presses === 1 ? Alt1Page : Alt2Page);
        }
    });

    it('CRSR on the message page over an ALT page turns its cursor off (design, section 7)', async () => {
        const {unit} = await poweredUnit();
        unit.panel.alt();
        unit.panel.msg();
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        expect(status(unit)[2]).toBe('ALT 1 ');
    });

    it('ALT, MSG, ALT gives ALT 2', async () => {
        const {unit} = await poweredUnit();
        unit.panel.alt();
        unit.panel.msg();
        await unit.ticks();
        unit.panel.alt();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(shownPage(unit)).toBeInstanceOf(Alt2Page);
        expect(await cursorCells(unit)).toEqual(['r1 18-22']);
    });

    it('OBS on an ALT page puts the cursor on the course, and OBS back to Leg turns it off', async () => {
        const {unit, props} = await poweredUnit();
        directTo(props, HOME, kdbq(18));
        await unit.advance(CALC_MS);
        clearMessages(props);
        unit.panel.alt();
        unit.panel.obs();
        await unit.ticks();
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        expect(shownPage(unit)).toBeInstanceOf(Alt1Page);
        unit.panel.obs();
        await unit.ticks();
        expect(status(unit)[2]).toBe('ALT 1 ');
    });

    it('does nothing during the start-up pages', async () => {
        const {unit} = await startedUnit();
        unit.panel.alt();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        for (let pageNr = 0; pageNr < 3; pageNr++) {
            unit.panel.ent();
            await unit.ticks();
        }
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(shownPage(unit)).toBeInstanceOf(Nav1Page);
    });
});

// ---------------------------------------------------------------------------------------------------------------- power and wiring

describe('a power cycle with VNAV active (section 14; Review Focus 4)', () => {
    it.each([['short', 0], ['long', 6 * 60 * 1000]])('resets the volatile inputs after a %s power-off and keeps the groundspeed and the entered altitude', async (_name, offMs) => {
        //An IFR unit: powerCycleToFrame closes its Data Base page too (it lists Altitude Fail, which this test is not about)
        const {unit, props} = await alt2Unit({panelXml: NO_ALTIMETER_IFR});
        unit.panel.outer(4);
        await unit.ticks();
        expect(props.memory.vnav.state).toBe(VnavState.Active);
        expect(page(unit)).toEqual(["Vnv Alt 08000'  ", ' 08000 to :01900', 'KDBQ  :  -02nm  ', 'GS:130  -0800fpm']);

        await powerCycleToFrame(unit, offMs);
        clearMessages(props);
        unit.panel.alt();
        unit.panel.alt();
        await unit.ticks();

        expect(props.memory.vnav).toMatchObject({state: VnavState.Inactive, selectedAltitude: 0, offsetNm: 0, verticalSpeedFpm: 0, waypointLeg: null});
        expect(page(unit)[0]).toBe('Vnv Inactive    ');
        expect(page(unit)[1]).toBe(':08000 to :00000');
        expect(page(unit)[2].substring(6)).toBe(':  +00nm  ');
        expect(page(unit)[3].substring(0, 6)).toBe('GS:130');
    });

    it.each([['short', 0], ['long', 6 * 60 * 1000]])('re-arms an alert that had reached the selected altitude, and no tone sounds after a %s power-off', async (_name, offMs) => {
        const {unit, props} = await poweredUnit({panelXml: ALERT_INSTALLED, storage: {[KEY + 'altAlertEnabled']: true}});
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', 5000);
        const sounds = recordSounds(unit);
        props.memory.vnav.selectedAltitude = 5000;
        await unit.advance(CALC_MS);
        sounds.finishAll();
        expect(props.memory.altAlert.altAlertState).toBe(AltAlertState.REACHED);
        expect(sounds.ids.length).toBe(2);

        unit.panel.power();
        if (offMs > 0) {
            await unit.advance(offMs);
        }
        unit.panel.power();
        // The power-on resets the alert at once, before any calculation tick
        expect(props.memory.altAlert).toEqual({altAlertState: AltAlertState.ARMED, altAlertArmedSel: 0});
        await unit.advance(30000);
        sounds.finishAll();
        expect(sounds.ids.length).toBe(2);
    });
});

describe("KLN89BCore's wiring of VNAV and the minimums", () => {
    it('ticks VNAV: Armed at rest turns to the countdown once the aircraft moves', async () => {
        const {unit, props} = await alt2Unit({nm: 30.5666667, offset: 0, selected: 2000, storage: {[KEY + 'vnavGroundspeed']: 120}});
        props.vnav.setVerticalSpeed(1000);
        await unit.advance(CALC_MS);
        expect(page(unit)[0]).toBe('Vnv Armed       ');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await unit.advance(CALC_MS);
        expect(page(unit)[0]).toBe('Vnv in 09:17    ');
    });

    it('takes the from altitude from the altitude input when there is one', async () => {
        // 2000 ft selected, 30 NM at 120 kt: from 6000 ft the required rate is 4000 x 120 / 1800 = 267, from 8000 ft 400
        const {unit} = await alt2Unit({nm: 30, offset: 0, selected: 2000, panelXml: WITH_ALTIMETER, pressureAltitude: 6000,
            storage: {[KEY + 'vnavGroundspeed']: 120}});
        expect(page(unit)[3]).toBe('GS:120  -0300fpm');
    });

    it('takes the entered from altitude without an altitude input', async () => {
        const {unit} = await alt2Unit({nm: 30, offset: 0, selected: 2000, pressureAltitude: 6000, storage: {[KEY + 'vnavGroundspeed']: 120}});
        expect(page(unit)[3]).toBe('GS:120  -0400fpm');
    });

    it('loads the MSA grid in the background', async () => {
        // The shipped grid's value of the sector N 34 W 93, near Little Rock
        const {unit} = await poweredUnit({position: ALT1_POS});
        unit.panel.alt();
        await unit.ticks();
        await unit.advance(CALC_MS);
        expect(page(unit)[2]).toBe('  MSA   3100ft  ');
    });
});
