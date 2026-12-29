import {afterEach, describe, expect, it, vi} from 'vitest';
import {GpsGeometry} from '@klncore/gps/GpsSolution';
import {NavMode} from '@klncore/data/NavState';
import {HeadlessUnit} from '../harness/boot';
import {mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {setFlightplan} from '../harness/flightplan';
import {destination, Position} from '../harness/geo';
import {CALC_TICK, moveAircraft} from '../harness/nearest';
import {temporary} from '../harness/navigation';
import {approachWorld, setApproach, loadApproachByPanel} from '../harness/approaches';
import {PageProps} from '../../src/pages/Page';
import {Alt1Page, Alt2Page} from '../../src/pages/AltPage';
import {MessagePage} from '../../src/pages/MessagePage';

/*
 * The six approach messages of appendix B in the KLN 89 (design of session 19a, sections 7 and 11): the core's classes
 * (klncore/src/data/ApproachMessages.ts, ReceiverIntegrityMessages.ts), whose rules the core's tests hold, here with the
 * texts of the trainer's program (`Kln89.exe`; docs/kln89-trainer-data/2026-12-10/report-session-19a-approaches.md,
 * section 6, and the audit table of the roadmap's block 17) and the unit's wiring: built in KLN89BCore and ticked
 * right before the message handler. FPL 0 is `BAE [UGi UGf RW23m UGh] KUGN` (KUGN NDB 23 by the UG transition).
 */

afterEach(() => {
    vi.restoreAllMocks();
});

const ARM_GPS_APPROACH = 'Arm GPS Approach';
const SELECT_OBS = 'If Required Select OBS';
const SET_BARO = 'Press ALT To Set Baro';
const BAD_GEOMETRY_APPROACH = 'Bad Satellite Geometry/And RAIM Not Available';
const APR_MODE_INHIBITED = 'RAIM Not Available/APR Mode Inhibited/Predict RAIM on OTH 3';
const PRESS_GPS_APR = 'Press GPS APR for NAV';
const SIX = [ARM_GPS_APPROACH, SELECT_OBS, SET_BARO, BAD_GEOMETRY_APPROACH, APR_MODE_INHIBITED, PRESS_GPS_APR];

/** The index of UGf in FPL 0: the FAF */
const FAF_IDX = 2;
/** The index of UGh in FPL 0: the missed approach's hold at UG */
const MAHP_IDX = 4;

/** One calculation tick in display ticks: 1 s */
const SECOND = CALC_TICK;

const panelXml = (inner: string) => `<PlaneHTMLConfig><Instrument><Name>KLN89</Name>${inner}</Instrument></PlaneHTMLConfig>`;
/** An air data computer that transmits the barometer from the aircraft's first altimeter setting (Input.Airdata.BaroSource 1) */
const BARO_TRANSMITTED = '<Input><Airdata><IsInterfaced>true</IsInterfaced><BaroSource>1</BaroSource></Airdata></Input>';

/** The six approach messages the handler lists, by their texts in alphabetical order; the others are left out */
function listed(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/')).filter(text => SIX.includes(text)).sort();
}

/**
 * A unit with FPL 0 `BAE [UGi UGf RW23m UGh] KUGN`, the aircraft standing `nm` from the fix UG on the true bearing
 * from it, and one calculation tick for the controller. Within 30 NM of KUGN the controller arms at that tick
 */
async function approachUnit(bearingFromUg: number, nm: number, inner = ''): Promise<{ unit: HeadlessUnit, props: PageProps, at: Position }> {
    const world = approachWorld();
    const at = destination(world.ug, bearingFromUg, nm);
    const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: at, panelXml: panelXml(inner)});
    setFlightplan(props, 0, [world.bae, world.kugn]);
    await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
    await unit.ticks(SECOND);
    return {unit, props, at};
}

/** A Direct To from the aircraft's position to the leg of FPL 0 at the index, and one calculation tick */
async function activate(unit: HeadlessUnit, props: PageProps, at: Position, index: number): Promise<void> {
    props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(at), index);
    await unit.ticks(SECOND);
    expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(index);
}

/** Moves the aircraft to `nm` from UG on the true bearing from it, and runs one calculation tick */
async function moveFromUg(unit: HeadlessUnit, bearingFromUg: number, nm: number): Promise<void> {
    const to = destination(approachWorld().ug, bearingFromUg, nm);
    moveAircraft(to.lat, to.lon);
    await unit.ticks(SECOND);
}

/** A solution of the given count and slope in place of the receiver's (RaimMessages.test.ts) */
function spySolution(props: PageProps, measurements: number, maxSlope: number) {
    const geometry: GpsGeometry = {valid: true, satellites: measurements, altitudeAided: false, measurements, hdop: 1, cNorth: 0.5, cEast: 0.5, epeNm: 0.01, maxSlope};
    return vi.spyOn(props.gps, 'solution', 'get').mockReturnValue(geometry);
}

/** A message as the message page lists it: `*` before the first line, a blank before the others, 23 cells */
function pageLines(lines: string[]): string[] {
    return lines.map((line, i) => ((i === 0 ? '*' : ' ') + line).padEnd(23, ' '));
}

describe('Arm GPS Approach (KLN 89 B-1; the trainer program\'s text)', () => {
    it('lists 3 NM or less before the FAF en route, not while armed and not beyond 3 NM', async () => {
        // 2.5 NM south of UG: inside 30 NM of KUGN, so the controller arms; more than 2 NM from the FAF, so no ACTV
        const {unit, props, at} = await approachUnit(180, 2.5);
        await activate(unit, props, at, FAF_IDX);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(listed(props)).toEqual([SET_BARO]); // Armed: no reminder, only the arming's

        unit.panel.apprArm(); // Disarmed by the switch (5-3)
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        expect(listed(props)).toEqual([ARM_GPS_APPROACH, SET_BARO]);

        await moveFromUg(unit, 180, 3.5);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        expect(listed(props)).toEqual([SET_BARO]);
        expect(unit.errors).toEqual([]);
    });

    // #670: the Direct To stays on UG, the FAF of an approach that FPL 0 no longer holds
    it('leaves when another approach is loaded and the Direct To stays on the removed FAF', async () => {
        const {unit, props, at} = await approachUnit(180, 2.5);
        await activate(unit, props, at, FAF_IDX);
        unit.panel.apprArm();
        await unit.ticks(SECOND);
        expect(listed(props)).toContain(ARM_GPS_APPROACH); // The precondition: with UG the FAF of the approach in FPL 0

        await loadApproachByPanel(unit, approachWorld().kauw, 2); // More than 30 NM away, so nothing arms
        await unit.ticks(2 * SECOND);

        const nav = props.memory.nav;
        expect([nav.navmode, nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident, nav.activeWaypoint.getActiveFplIdx()]).toEqual([NavMode.ENR_LEG, 'UG', -1]);
        expect(nav.distToActive).toBeLessThanOrEqual(3); // The precondition: near enough for the reminder
        expect(listed(props)).not.toContain(ARM_GPS_APPROACH);
        expect(unit.errors).toEqual([]);
    });
});

describe('If Required Select OBS (KLN 89 B-3, 5-17 at the missed approach\'s hold; the trainer program\'s text)', () => {
    it('lists 4 NM or less before the missed approach\'s hold in Leg mode, not beyond 4 NM, and leaves in OBS mode', async () => {
        const {unit, props, at} = await approachUnit(180, 4.5);
        await activate(unit, props, at, MAHP_IDX);
        expect(props.memory.nav.activeWaypoint.getActiveLeg()!.askObs).toBe(true); // The precondition: the hold asks for it
        expect(listed(props)).toEqual([SET_BARO]);

        await moveFromUg(unit, 180, 3.5);
        expect(listed(props)).toEqual([SELECT_OBS, SET_BARO]);

        unit.panel.obs();
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_OBS);
        expect(listed(props)).toEqual([SET_BARO]);
        expect(unit.errors).toEqual([]);
    });
});

describe('Press ALT To Set Baro (KLN 89 5-10, B-5; the trainer program\'s text)', () => {
    it('lists at the arming by the switch and leaves once ALT 1 shows', async () => {
        // Beyond 30 NM: nothing arms by itself
        const {unit, props} = await approachUnit(180, 40);
        expect(listed(props)).toEqual([]);
        unit.panel.apprArm();
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(listed(props)).toEqual([SET_BARO]);

        unit.panel.alt();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        await unit.ticks(SECOND);
        expect(listed(props)).toEqual([]);
        // Not asked again while the mode stays armed
        unit.panel.alt();
        unit.panel.alt();
        await unit.ticks(5 * SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(listed(props)).toEqual([]);
    });

    it('lists at the arming by the controller within 30 NM, and leaves once ALT 2 shows (design of session 19a, section 7.2)', async () => {
        const {unit, props} = await approachUnit(180, 20);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        await unit.ticks(SECOND);
        expect(listed(props)).toEqual([SET_BARO]);

        // ALT twice before the next calculation tick: only ALT 2 is seen there
        unit.panel.alt();
        unit.panel.alt();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt2Page);
        await unit.ticks(SECOND);
        expect(listed(props)).toEqual([]);
    });

    // The controller's ruling for this task: the ALT page counts while it is the page area's page and no full-screen page
    // covers it, as VnavAlert reads ALT 2
    it('stays while the message page covers ALT 1, and leaves once the message page closes (a call)', async () => {
        const {unit, props} = await approachUnit(180, 40);
        unit.panel.apprArm();
        await unit.ticks(SECOND);
        expect(listed(props)).toEqual([SET_BARO]);

        unit.panel.alt();
        unit.panel.msg();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage);
        await unit.ticks(3 * SECOND);
        expect(listed(props)).toEqual([SET_BARO]);

        unit.panel.msg();
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        await unit.ticks(SECOND);
        expect(listed(props)).toEqual([]);
    });

    // A power-on starts en route and the controller arms again inside 30 NM, during the start-up pages: that is a new
    // arming, which asks again (#513), and the start-up pages are no ALT page
    it('is asked again after a short power cycle that arms again (#513)', async () => {
        const {unit, props} = await approachUnit(180, 20);
        await unit.ticks(SECOND);
        expect(listed(props)).toEqual([SET_BARO]);
        unit.panel.alt();
        await unit.ticks(SECOND);
        expect(listed(props)).toEqual([]); // The precondition: ALT 1 answered it

        await powerCycleToFrame(unit, 2000);
        expect(mainPage(unit).getOverlayPage()).toBeNull(); // The frame shows
        await unit.ticks(5 * SECOND);
        expect(props.memory.flightplans[0].getLegs().length).toBe(6); // BAE [UGi UGf RW23m UGh] KUGN: the approach kept over a short power-off
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(listed(props)).toEqual([SET_BARO]);
        expect(unit.errors).toEqual([]);
    });

    it('never lists while an air data computer sends the barometer (KLN 89 5-10)', async () => {
        const {unit, props} = await approachUnit(180, 40, BARO_TRANSMITTED);
        unit.panel.apprArm();
        await unit.ticks(5 * SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG); // Armed: the arming did not ask
        expect(listed(props)).toEqual([]);
    });

    it('shows on the message page with the program\'s text', async () => {
        const {unit} = await approachUnit(180, 40);
        unit.panel.apprArm();
        await unit.ticks(SECOND);
        unit.panel.msg();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(pageLines([SET_BARO])[0]);
    });
});

describe('RAIM Not Available / APR Mode Inhibited / Predict RAIM on OTH 3 (KLN 89 B-5, 5-27; the trainer program\'s text)', () => {
    it('lists when the ACTV gate refuses for RAIM, the mode kept in ARM, and shows its three lines on the message page', async () => {
        // 1.5 NM north-east of UG, the track toward the MAP: the gate checks. A standing aircraft keeps the track it has
        const {unit, props, at} = await approachUnit(50, 1.5);
        await activate(unit, props, at, FAF_IDX);
        props.gps.trackTrue = 230;
        // HPL 40 x 5 m x 5.3 = 0.57 NM: within the 1 NM of ARM, beyond the 0.3 NM of ACTV
        spySolution(props, 6, 40);
        await unit.ticks(2 * SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(props.memory.nav.aprIntegrityInhibit).toBe(true); // The precondition: the gate refused
        expect(listed(props)).toEqual([SET_BARO, APR_MODE_INHIBITED]);

        unit.panel.msg();
        await unit.ticks();
        const rows = unit.screen.text();
        const start = rows.indexOf(pageLines(['RAIM Not Available'])[0]);
        expect(start).toBeGreaterThanOrEqual(0);
        expect(rows.slice(start, start + 3)).toEqual(pageLines(['RAIM Not Available', 'APR Mode Inhibited', 'Predict RAIM on OTH 3']));
        expect(unit.errors).toEqual([]);
    });
});

describe('Bad Satellite Geometry / And RAIM Not Available (KLN 89 B-2; the trainer program\'s text)', () => {
    /** FPL 0 with the FAF active 20 NM south of KUGN's UG, far beyond the gate, and the mode set to ACTV (the controller keeps it) */
    async function approachActive(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props, at} = await approachUnit(180, 20);
        await activate(unit, props, at, FAF_IDX);
        props.memory.nav.navmode = NavMode.APR_LEG;
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.APR_LEG);
        return {unit, props};
    }

    it('lists in ACTV after more than 10 s of a geometry that fails the 0.3 NM of ACTV (the core\'s RAIM_MESSAGE_DELAY, #453)', async () => {
        const {unit, props} = await approachActive();
        // HPL 40 x 5 m x 5.3 = 0.57 NM: beyond the 0.3 NM of ACTV
        spySolution(props, 6, 40);
        await unit.ticks(9 * SECOND);
        expect(listed(props)).toEqual([SET_BARO]);
        await unit.ticks(3 * SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.APR_LEG);
        // The flag of the navigation waits longer: no Press GPS APR for NAV yet
        expect(listed(props)).toEqual([BAD_GEOMETRY_APPROACH, SET_BARO]);
    });

    it('shows its two lines on the message page', async () => {
        const {unit, props} = await approachActive();
        spySolution(props, 6, 40);
        await unit.ticks(12 * SECOND);
        unit.panel.msg();
        await unit.ticks();
        const rows = unit.screen.text();
        const start = rows.indexOf(pageLines(['Bad Satellite Geometry'])[0]);
        expect(start).toBeGreaterThanOrEqual(0);
        expect(rows.slice(start, start + 2)).toEqual(pageLines(['Bad Satellite Geometry', 'And RAIM Not Available']));
    });
});

describe('Press GPS APR for NAV (KLN 89 B-5, 5-29; the trainer program\'s text)', () => {
    it('lists while the navigation is flagged in ACTV, and leaves when the switch brings it back in ARM', async () => {
        const {unit, props, at} = await approachUnit(180, 20);
        await activate(unit, props, at, FAF_IDX);
        props.memory.nav.navmode = NavMode.APR_LEG;
        await unit.ticks(SECOND);
        expect(listed(props)).toEqual([SET_BARO]);

        props.memory.nav.integrityFlag = true;
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.APR_LEG);
        expect(listed(props)).toEqual([SET_BARO, PRESS_GPS_APR]);

        unit.panel.apprArm();
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(props.memory.nav.integrityFlag).toBe(false);
        expect(listed(props)).toEqual([SET_BARO]);
    });
});
