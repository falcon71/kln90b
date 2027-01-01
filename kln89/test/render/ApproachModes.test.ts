import {describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {NavMode} from '@klncore/data/NavState';
import {NavEvents} from '@klncore/data/navdata/NavEvents';
import {KLNFixType, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {HeadlessUnit} from '../harness/boot';
import {mainPage, poweredUnit, press, START_UP_MS, startedUnit, scratchpad} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {flightplanCursor, insertLegs, setFlightplan, showFpl0} from '../harness/flightplan';
import {destination, fromTo, Position} from '../harness/geo';
import {CALC_TICK, moveAircraft} from '../harness/nearest';
import {temporary} from '../harness/navigation';
import {approachWorld, loadApproachByPanel, setApproach} from '../harness/approaches';
import {PageProps} from '../../src/pages/Page';
import {MessagePage} from '../../src/pages/MessagePage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {DataBasePage} from '../../src/pages/startup/DataBasePage';
import {DirectToPage} from '../../src/pages/DirectToPage';
import {FplMakeRoomPage} from '../../src/pages/FplMakeRoomPage';
import {NearestMenuPage} from '../../src/pages/NearestMenuPage';
import {Set1Page} from '../../src/pages/Set1Page';
import {pageRows, showPage} from '../harness/waypointPages';
import {ScratchpadEvents, ScratchpadMessage} from '../../src/controls/StatusColumn';
import {DEFAULT_LVARS} from '../../src/LVars';

/** The index of UGf in FPL 0 `BAE [UGi UGf RW23m UGh] KUGN`: the FAF */
const FAF_IDX = 2;

/** One calculation tick in display ticks: 1 s */
const SECOND = CALC_TICK;

/** Turns the outer knob to a numbered row of FPL 0 */
const {walkTo} = flightplanCursor(() => null);

/** The last value the unit wrote to a SimVar, undefined if it never wrote it; a bool as 1 or 0 */
function written(name: string): number | string | undefined {
    return coreSimEnv().sim.lastWrite(name)?.value;
}

const panelXml = (inner: string) => `<PlaneHTMLConfig><Instrument><Name>KLN89</Name>${inner}</Instrument></PlaneHTMLConfig>`;

/**
 * A unit with FPL 0 `BAE [UGi UGf RW23m UGh] KUGN` (KUGN NDB 23 by the UG transition), the aircraft `nm` south of
 * KUGN, standing, and one calculation tick for the controller
 */
async function approachUnit(nm: number, inner = ''): Promise<{ unit: HeadlessUnit, props: PageProps, at: Position }> {
    const world = approachWorld();
    const at = destination(world.kugn, 180, nm);
    const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: at, panelXml: panelXml(inner)});
    setFlightplan(props, 0, [world.bae, world.kugn]);
    await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
    await unit.ticks(SECOND);
    return {unit, props, at};
}

/** FPL 0 full, beginning with the approach: `[1 UGi 2 UGf 3 RW23m 4 UGh] 5:KUGN 6:C29 .. 22:KNOA [ARR1 23 to 34] 35:KMKE`, 19 en route */
function fillBehindApproach(props: PageProps, world: ReturnType<typeof approachWorld>): void {
    props.memory.flightplans[0].deleteLeg(0);
    const star = {type: KLNLegType.STAR, procedure: {displayName: 'ARR1', procedureName: 'ARR1'}, parentFacility: world.kmke};
    insertLegs(props, 5, [
        ...Array.from({length: 17}, (_, i) => ({wpt: i % 2 === 0 ? world.c29 : world.knoa, type: KLNLegType.USER})),
        ...Array.from({length: 12}, (_, i) => ({wpt: i % 2 === 0 ? world.mk : world.gm, ...star})),
        {wpt: world.kmke, type: KLNLegType.USER},
    ]);
}

/** The FAF made active by a Direct To from the aircraft's position, so that APR ACTV holds (the MAP ahead) */
async function fafActive(unit: HeadlessUnit, props: PageProps, at: Position): Promise<void> {
    props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(at), FAF_IDX);
    await unit.ticks(SECOND);
    expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(FAF_IDX);
}

/**
 * The scale is where the ramp from `from` to `to` is less than a second after its start. It moves ten times a second (the design of 2026-12-29,
 * 4.2, #643) and starts with a key or a calculation some display ticks before the scale is read. Until #643 it moved once a calculation, so that
 * the test read `from` itself
 */
function expectJustStarted(props: PageProps, from: number, to: number): void {
    const seconds = (props.memory.nav.xtkScale - from) / (to - from) * 30;
    expect(seconds).toBeGreaterThan(-0.001);
    expect(seconds).toBeLessThan(1);
}

/**
 * The ramp of a change of the mode, from the moment it changed on: no jump, half of the way in 15 s and `to` after 30 s, where it stays
 * (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 5.2; flown in the trainer, 2026-12-29). Before it, the scale
 * jumped to 1.0 or 5.0 at once
 */
async function expectRamp(unit: HeadlessUnit, props: PageProps, from: number, to: number): Promise<void> {
    const nav = props.memory.nav;
    expectJustStarted(props, from, to);
    const start = nav.xtkScale;
    await unit.ticks(15 * SECOND);
    expect(nav.xtkScale).toBeCloseTo(start + (to - from) / 2, 3);
    await unit.ticks(14 * SECOND);
    expect(nav.xtkScale).not.toBe(to);
    await unit.ticks(SECOND);
    expect(nav.xtkScale).toBe(to);
    await unit.ticks(5 * SECOND);
    expect(nav.xtkScale).toBe(to);
}

describe('the GPS APR switch (5-2, 5-3; design of session 19a, section 5)', () => {
    it('the switch arms an approach beyond 30 NM and keeps 5.0', async () => {
        const {unit, props} = await approachUnit(40);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG); // The precondition: beyond 30 NM nothing arms by itself
        unit.panel.apprArm();
        await unit.ticks();
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        await unit.ticks(40 * SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(props.memory.nav.xtkScale).toBe(5);
        expect(unit.errors).toEqual([]);
    });

    it('the switch in ARM disarms to en route, with the ramp to 5.0 from the scale in use, until the next press (the core\'s #139)', async () => {
        const {unit, props} = await approachUnit(20);
        await unit.ticks(15 * SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG); // Armed by the controller inside 30 NM
        const scale = props.memory.nav.xtkScale; // The ramp to 1.0 under way
        expect(scale).toBeLessThanOrEqual(3);
        expect(scale).toBeGreaterThan(3 - 4 / 30);
        unit.panel.apprArm();
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        await expectRamp(unit, props, scale, 5);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        unit.panel.apprArm();
        await unit.ticks();
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
    });

    // #707: the disarm is remembered by the approach's first waypoint. The room took that one until #664
    it('stays disarmed when an entry makes room in a full FPL 0 that begins with the approach (#707)', async () => {
        const {unit, props, at} = await approachUnit(20);
        await unit.ticks(3 * SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG); // Precondition: within 30 NM
        unit.panel.apprArm();
        fillBehindApproach(props, approachWorld());
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(at), 2);
        await unit.ticks(3 * SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);

        await showFpl0(unit);
        await press(unit, 'crsr');
        await walkTo(unit, '6');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        await press(unit, 'ent');
        expect(props.memory.flightplans[0].getLegs()).toHaveLength(34);
        await unit.ticks(5 * SECOND);

        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        unit.panel.apprArm();
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(unit.errors).toEqual([]);
    });

    it('the switch in ACTV returns to ARM, with the ramp to 1.0', async () => {
        // 20 NM south of KUGN, far more than 2 NM from the FAF UG, so that the controller does not activate again
        const {unit, props, at} = await approachUnit(20);
        await fafActive(unit, props, at);
        props.memory.nav.navmode = NavMode.APR_LEG;
        await unit.ticks(SECOND);
        props.memory.nav.cdiScale.click(true); // 0.3
        expect(props.memory.nav.navmode).toBe(NavMode.APR_LEG); // The precondition: ACTV holds with the MAP ahead
        unit.panel.apprArm();
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        await expectRamp(unit, props, 0.3, 1);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
    });

    it('No Apr / In Fpl without an approach (the trainer program\'s text), the mode unchanged', async () => {
        for (const approval of ['Approach', 'EnRoute']) {
            const {unit, props} = await poweredUnit({facilities: testDatabase(), panelXml: panelXml(`<Approval>${approval}</Approval>`)});
            expect(scratchpad(unit)).not.toEqual(['No Apr', 'In Fpl']);
            unit.panel.apprArm();
            await unit.ticks();
            expect(scratchpad(unit), approval).toEqual(['No Apr', 'In Fpl']);
            expect(props.memory.nav.navmode, approval).toBe(NavMode.ENR_LEG);
        }
    });

    it('the switch does nothing during the start-up pages (a call of the design)', async () => {
        const world = approachWorld();
        const {unit, props} = await startedUnit({facilities: [...testDatabase(), ...world.facilities]});
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        const scratchpads: ScratchpadMessage[] = [];
        const navMessages: string[] = [];
        props.bus.getSubscriber<ScratchpadEvents>().on('scratchpadMessage').handle(m => scratchpads.push(m));
        props.bus.getSubscriber<NavEvents>().on('navMessage').handle(m => navMessages.push(m));

        // Without an approach: no `noApproach`, so no scratchpad
        unit.panel.apprArm();
        await unit.ticks();
        expect(navMessages).toEqual([]);
        expect(scratchpads).toEqual([]);

        // With one: not armed, on each start-up page in turn
        setFlightplan(props, 0, [world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        await unit.ticks(SECOND);
        for (const startupPage of [SelfTestPage, InitializationPage, DataBasePage]) {
            expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(startupPage);
            unit.panel.apprArm();
            await unit.ticks();
            expect(props.memory.nav.navmode, startupPage.name).toBe(NavMode.ENR_LEG);
            expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(startupPage);
            unit.panel.ent();
            await unit.ticks();
        }
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(navMessages).toEqual([]);
        expect(scratchpads).toEqual([]);
    });

    it('the switch acts over the message page and leaves it open (a call)', async () => {
        const {unit, props} = await approachUnit(40);
        unit.panel.msg();
        await unit.ticks();
        const messagePage = mainPage(unit).getOverlayPage();
        expect(messagePage).toBeInstanceOf(MessagePage);
        unit.panel.apprArm();
        await unit.ticks();
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(mainPage(unit).getOverlayPage()).toBe(messagePage);
        unit.panel.apprArm();
        await unit.ticks();
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        expect(mainPage(unit).getOverlayPage()).toBe(messagePage);
    });

    it('the switch over the Direct To page and the NRST menu leaves the page, its cursor and its rows (a call of the design)', async () => {
        const opens: [(u: HeadlessUnit) => void, unknown][] = [[u => u.panel.directTo(), DirectToPage], [u => u.panel.nrst(), NearestMenuPage]];
        for (const [open, pageClass] of opens) {
            const {unit, props} = await approachUnit(40);
            open(unit);
            await unit.ticks();
            const page = mainPage(unit).getPage();
            expect(page).toBeInstanceOf(pageClass);
            const cursorOn = page.isCursorActive();
            const field = page.cursorController.getCurrentFocusedField();
            const rows = pageRows(unit);
            unit.panel.apprArm();
            await unit.ticks();
            expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
            expect(mainPage(unit).getPage()).toBe(page);
            expect(page.isCursorActive()).toBe(cursorOn);
            expect(page.cursorController.getCurrentFocusedField()).toBe(field);
            expect(pageRows(unit)).toEqual(rows);
            expect(unit.errors).toEqual([]);
        }
    });

    it('the switch leaves an entry open on SET 1 as it is, the cursor on it (a call of the design)', async () => {
        const {unit, props} = await approachUnit(40);
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
        const set1 = mainPage(unit).getPage() as Set1Page;
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(set1.children.get('ident').isEntered).toBe(true);
        const rows = pageRows(unit);
        unit.panel.apprArm();
        await unit.ticks();
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(mainPage(unit).getPage()).toBe(set1);
        expect(set1.children.get('ident').isEntered).toBe(true);
        expect(set1.isCursorActive()).toBe(true);
        expect(set1.cursorController.getCurrentFocusedField()).toBe(set1.children.get('ident'));
        expect(pageRows(unit)).toEqual(rows);
    });

    it('in OBS mode the switch arms and disarms between ENR and ARM; GPS APPROACH MODE 1 and FCS LOC ENG 0 in ARM_OBS (5-2, 5-3)', async () => {
        const {unit, props, at} = await approachUnit(40);
        await fafActive(unit, props, at);
        unit.panel.obs();
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_OBS);
        unit.panel.apprArm();
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_OBS);
        expect([written('GPS APPROACH MODE'), written(DEFAULT_LVARS.FCS_LOC_ENG)]).toEqual([1, 0]);
        unit.panel.apprArm();
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_OBS);
        expect(props.memory.nav.xtkScale).toBe(5);
        expect([written('GPS APPROACH MODE'), written(DEFAULT_LVARS.FCS_LOC_ENG)]).toEqual([0, 0]);
    });
});

describe('the MAP is no longer ahead in ACTV (#671)', () => {
    // KMKE NDB 01L is `MKi MKf RW01Lm BAEh`. 3 NM past the runway on the way to BAE the leg from the MAP to the holding point is the nearest one,
    // which the cancel of a Direct To makes active (3-35), and ACTV ends without a MAP ahead. The scale stayed at 0.30 for good
    it('past the MAP, D->, CLR and ENT go to ARM, and the scale ramps from .30 to 1.0', async () => {
        const world = approachWorld();
        const onFinal = destination(world.rw01l, fromTo(world.rw01l, world.mk).bearing, 1);
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: onFinal});
        const nav = props.memory.nav;
        setFlightplan(props, 0, [world.kmke]);
        await setApproach(props, world.kmke, 'NDB 01L', 'MK', 0);
        await unit.ticks(SECOND);
        expect(nav.activeWaypoint.getActiveLeg()!.fixType).toBe(KLNFixType.MAP); // The precondition: the leg to the MAP
        nav.navmode = NavMode.APR_LEG;
        await unit.ticks(7 * SECOND);
        expect([nav.navmode, nav.xtkScale]).toEqual([NavMode.APR_LEG, 0.3]);
        const past = destination(world.rw01l, fromTo(world.rw01l, world.bae).bearing, 3);
        moveAircraft(past.lat, past.lon);
        await unit.ticks(2 * SECOND);
        expect([nav.navmode, nav.xtkScale]).toEqual([NavMode.APR_LEG, 0.3]); // The MAP is not sequenced (5-4)

        unit.panel.directTo();
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        unit.panel.ent();
        expect(nav.activeWaypoint.getActiveLeg()!.fixType).toBe(KLNFixType.MAHP);
        for (let i = 0; i < SECOND && nav.navmode === NavMode.APR_LEG; i++) {
            await unit.ticks();
        }

        expect(nav.navmode).toBe(NavMode.ARM_LEG);
        await expectRamp(unit, props, 0.3, 1);
        expect(nav.navmode).toBe(NavMode.ARM_LEG);
        expect(unit.errors).toEqual([]);
    });
});

describe('another approach loaded over the active one (#670)', () => {
    /**
     * Approach active on KUGN's NDB 23, entered by the unit itself 1.5 NM before the FAF UG on the final course: the scale at the
     * 0.825 of its law
     * @param direct true with a Direct To UG, false with the plan's leg to the IAF copy of UG
     */
    async function activeBeforeUg(direct = false) {
        const world = approachWorld();
        const course = fromTo(world.ug, world.rw23).bearing;
        const before = (nm: number) => destination(world.ug, course + 180, nm);
        const {unit, props, at} = await approachUnit(20);
        const nav = props.memory.nav;
        moveAircraft(before(2.5).lat, before(2.5).lon);
        await unit.ticks(SECOND);
        if (direct) {
            await fafActive(unit, props, before(2.5));
        } else {
            nav.activeWaypoint.activateFpl0();
        }
        await unit.ticks(31 * SECOND);
        expect([nav.activeWaypoint.getActiveFafLeg()?.wpt.icaoStruct.ident, nav.activeWaypoint.isDctNavigation()]).toEqual(['UG', direct]);
        expect([nav.navmode, nav.xtkScale]).toEqual([NavMode.ARM_LEG, 1]);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 100);
        moveAircraft(before(1.5).lat, before(1.5).lon);
        await unit.ticks(7 * SECOND);
        expect(nav.navmode).toBe(NavMode.APR_LEG);
        expect(nav.xtkScale).toBeCloseTo(0.825, 2);
        return {unit, props, world};
    }

    /** Loads over the active approach by the panel, up to the calculation that leaves approach active */
    async function replace(unit: HeadlessUnit, props: PageProps, airport: ReturnType<typeof approachWorld>['kenw'], approachNumber: number): Promise<void> {
        props.memory.nav.integrityFlag = true; // The flag of approach active goes with the mode
        await loadApproachByPanel(unit, airport, approachNumber);
        for (let i = 0; i < SECOND && props.memory.nav.navmode === NavMode.APR_LEG; i++) {
            await unit.ticks();
        }
        expect([props.memory.nav.navmode, props.memory.nav.integrityFlag]).toEqual([NavMode.ENR_LEG, false]);
    }

    // The design of 2026-12-29, section 6 (the KLN 89 trainer, 2026-12-29): en route for one calculation, the scale on its way to 5, then
    // armed again and on its way to 1
    it('goes to en route for one calculation and then to ARM, the scale to 1.0, within 30 NM of the new airport', async () => {
        const {unit, props, world} = await activeBeforeUg();
        const nav = props.memory.nav;
        const scale = nav.xtkScale;

        await replace(unit, props, world.kenw, 1);

        expectJustStarted(props, scale, 5); // No jump
        await unit.ticks(SECOND);
        expect(nav.navmode).toBe(NavMode.ARM_LEG);
        const armedAt = scale + (5 - scale) / 30; // One second of the ramp to 5
        await expectRamp(unit, props, armedAt, 1);
        expect(nav.navmode).toBe(NavMode.ARM_LEG);
        expect(unit.errors).toEqual([]);
    });

    it('stays en route and ramps to 5.0 when the new airport is beyond 30 NM', async () => {
        const {unit, props, world} = await activeBeforeUg();
        const nav = props.memory.nav;
        const scale = nav.xtkScale;

        await replace(unit, props, world.kauw, 2); // KAUW, more than 100 NM away; a circling approach, without an IAF list

        await expectRamp(unit, props, scale, 5);
        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        expect(nav.approachActiveLeg).toBeNull(); // No old leg object is kept once the mode is left
        expect(unit.errors).toEqual([]);
    });

    // The Direct To stays on UG, which is no longer in FPL 0, and no FAF of the new approach is active (5-4). Before, the unit was back in
    // ACTV for the new approach two calculations after the load
    it('stays in ARM with a Direct To on the FAF of the replaced approach', async () => {
        const {unit, props, world} = await activeBeforeUg(true);
        const nav = props.memory.nav;

        await replace(unit, props, world.kenw, 1);

        expect([nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident, nav.activeWaypoint.getActiveFplIdx()]).toEqual(['UG', -1]);
        for (let i = 0; i < 10; i++) {
            await unit.ticks(SECOND);
            expect(nav.navmode, `calculation ${i + 1}`).toBe(NavMode.ARM_LEG);
            expect(nav.aprIntegrityInhibit, `calculation ${i + 1}`).toBe(false); // The gate stopped checking, so no inhibit is left
            nav.aprIntegrityInhibit = true;
        }
        expect(unit.errors).toEqual([]);
    });

    // The legs of a load are new objects, so the same approach loaded again is another one
    it('counts the same approach loaded again as another one', async () => {
        const {unit, props, world} = await activeBeforeUg();

        await replace(unit, props, world.kugn, 1);

        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(unit.errors).toEqual([]);
    });

    it('goes active with a Direct To on the FAF that is in FPL 0', async () => {
        const {unit, props} = await activeBeforeUg(true);

        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBeGreaterThanOrEqual(0);
        expect(props.memory.nav.navmode).toBe(NavMode.APR_LEG);
        expect(unit.errors).toEqual([]);
    });

    // The approach is the same one: it only moves down in the plan
    it('stays active when an en route waypoint is inserted in front of the approach', async () => {
        const {unit, props, world} = await activeBeforeUg();
        const nav = props.memory.nav;
        const scale = nav.xtkScale;

        props.memory.flightplans[0].insertLeg(0, {wpt: world.c29, type: KLNLegType.USER});
        await unit.ticks(3 * SECOND);

        expect(props.memory.flightplans[0].getLegs()[0].wpt.icaoStruct.ident).toBe('C29');
        expect(nav.navmode).toBe(NavMode.APR_LEG);
        expect(nav.xtkScale).toBeCloseTo(scale, 3);
        expect(unit.errors).toEqual([]);
    });

    // The room takes the first en route waypoint, and the approach in front of it stays whole (the trainer, 2027-01-01, #664)
    it('stays active and whole when an entry makes room in a full FPL 0 that begins with the approach', async () => {
        const {unit, props, world} = await activeBeforeUg(true);
        const nav = props.memory.nav;
        const scale = nav.xtkScale;
        const fpl = props.memory.flightplans[0];
        const approach = fpl.getLegs().slice(1, 5);
        expect(approach.map(leg => leg.type)).toEqual(Array(4).fill(KLNLegType.APP));
        fillBehindApproach(props, world);
        await unit.ticks(SECOND);
        expect([nav.navmode, nav.activeWaypoint.getActiveFplIdx(), fpl.getLegs().length]).toEqual([NavMode.APR_LEG, 1, 35]);

        await showFpl0(unit);
        await press(unit, 'crsr');
        await walkTo(unit, '6');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        await press(unit, 'ent');
        expect(fpl.getLegs().slice(0, 4)).toEqual(approach);
        expect(fpl.getLegs()[4].wpt.icaoStruct.ident).toBe('C29'); // KUGN is gone
        expect(fpl.getLegs().length).toBe(34);
        for (let i = 0; i < 3 * SECOND; i++) {
            await unit.ticks();
            expect(nav.navmode, `display tick ${i + 1}`).toBe(NavMode.APR_LEG);
        }

        expect(nav.xtkScale).toBeCloseTo(scale, 3);
        expect(unit.errors).toEqual([]);
    });

    // The core's rule, by the leg of the MAP. Neither unit's room deletes a waypoint of an approach any more (#664, #740)
    it('stays active when the first waypoint of the approach leaves FPL 0', async () => {
        const {unit, props} = await activeBeforeUg(true);
        const nav = props.memory.nav;
        const fpl = props.memory.flightplans[0];
        const first = fpl.getLegs().findIndex(leg => leg.type === KLNLegType.APP);
        const rest = fpl.getLegs().slice(first + 1);
        fpl.deleteLeg(first);
        for (let i = 0; i < 3 * SECOND; i++) {
            await unit.ticks();
            expect(nav.navmode, `display tick ${i + 1}`).toBe(NavMode.APR_LEG);
        }

        expect(fpl.getLegs().slice(first)).toEqual(rest);
        expect(unit.errors).toEqual([]);
    });
});

describe('the CDI scale over the start-up (5.6 of the design of 2026-12-29)', () => {
    it('is 5.0 and settled after a power cycle of 10 s in ACTV, stays there during the self test and ramps to 1.0 after it', async () => {
        const {unit, props, at} = await approachUnit(20);
        const nav = props.memory.nav;
        await fafActive(unit, props, at);
        nav.navmode = NavMode.APR_LEG;
        await unit.ticks(10 * SECOND);
        nav.cdiScale.click(true); // 0.3, held before the law, so that the power-on has all of it to forget
        expect(nav.cdiScale.held).toBe(true);

        unit.panel.power();
        await unit.advance(10 * 1000);
        unit.panel.power();

        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        expect([nav.xtkScale, nav.cdiScale.settled]).toEqual([5, true]);
        await unit.advance(START_UP_MS);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        await unit.ticks(35 * SECOND);
        // The approach is still in FPL 0 and armed within 30 NM; the self test shows and sends the 5 NM scale
        expect(nav.navmode).toBe(NavMode.ARM_LEG);
        expect([nav.xtkScale, nav.cdiScale.settled]).toEqual([5, true]);
        expect(written('GPS CDI SCALING')).toBe(5 * 1852);

        unit.panel.ent();
        await unit.ticks(SECOND);
        await expectRamp(unit, props, 5, 1); // From the first calculation after it on
    });
});

// The design of 2026-12-29, 4.1 and 5.6: a NAV flag changes neither the scale nor its ramp (the core's #159), and nothing old is carried on after it
describe('a fix lost during a ramp of the CDI scale (#643)', () => {
    it('sends no deviation and the scale of the ramp, which is over when the fix is back', async () => {
        const {unit, props, at} = await approachUnit(20);
        const nav = props.memory.nav;
        const sim = coreSimEnv().sim;
        await unit.ticks(10 * SECOND);
        expect(nav.navmode).toBe(NavMode.ARM_LEG); // Preconditions: 10 s into the ramp to 1.0, with a deviation
        expect(nav.xtkScale).toBeCloseTo(5 - 4 * 10 / 30, 0);
        const before = nav.xtkToActive!;
        const valid = vi.spyOn(props.gps, 'isValid').mockReturnValue(false);
        await unit.ticks(SECOND);
        expect([nav.xtkToActive, nav.xtkCarried]).toEqual([null, null]);

        const mark = sim.writes.length;
        await unit.ticks(5 * SECOND);
        const scales = sim.writes.slice(mark).filter(write => write.name === 'GPS CDI SCALING').map(write => write.value as number);
        expect(new Set(scales).size).toBeGreaterThanOrEqual(49); // It goes on, ten times a second
        expect(sim.writes.slice(mark).filter(write => write.name === 'GPS IS ACTIVE WAY POINT').map(write => write.value)).toEqual([0, 0, 0, 0, 0]);
        await unit.ticks(15 * SECOND);
        expect(written('GPS CDI SCALING')).toBeCloseTo(1852, 6);
        expect(Math.abs(Number(written('GPS WP CROSS TRK')))).toBeLessThan(0.01);

        valid.mockRestore();
        const beside = destination(at, 90, 3);
        moveAircraft(beside.lat, beside.lon);
        await unit.ticks(3 * SECOND);
        expect(Math.abs(nav.xtkToActive! - before)).toBeGreaterThan(1); // Precondition: the old value would show
        expect(nav.xtkCarried).toBe(nav.xtkToActive);
        expect(Number(written('GPS WP CROSS TRK')) / 1852).toBeCloseTo(-2 * Math.sign(nav.xtkToActive!), 3); // Pegged at two full scales
        expect(nav.xtkScale).toBe(1);
        expect(unit.errors).toEqual([]);
    });
});

describe('the approach lamps and FCS LOC ENG (IM 1-3, 2-5, 2-7; design of session 19a, section 6)', () => {
    /** Sets the mode and runs a calculation tick, which writes the outputs */
    async function mode(unit: HeadlessUnit, props: PageProps, navmode: NavMode): Promise<void> {
        props.memory.nav.navmode = navmode;
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(navmode); // The controller kept it
    }

    it('GPS APPROACH MODE and FCS LOC ENG follow the mode: 0/0 en route, 1/0 ARM, 2/1 ACTV, 3/0 in the self test (0 there a call)', async () => {
        // Beyond 30 NM, so that the controller arms nothing by itself
        const {unit, props, at} = await approachUnit(40);
        await fafActive(unit, props, at);

        const outputs = () => [written('GPS APPROACH MODE'), written(DEFAULT_LVARS.FCS_LOC_ENG)];
        await mode(unit, props, NavMode.ENR_LEG);
        expect(outputs()).toEqual([0, 0]);
        await mode(unit, props, NavMode.ARM_LEG);
        expect(outputs()).toEqual([1, 0]);
        await mode(unit, props, NavMode.APR_LEG);
        expect(outputs()).toEqual([2, 1]);
        props.memory.nav.isSelfTestActive = true;
        await mode(unit, props, NavMode.APR_LEG);
        expect(outputs()).toEqual([3, 0]);
        props.memory.nav.isSelfTestActive = false;
        await mode(unit, props, NavMode.APR_LEG);
        expect(outputs()).toEqual([2, 1]);
        await mode(unit, props, NavMode.ARM_LEG);
        expect(outputs()).toEqual([1, 0]);
    });

    it('FCS LOC ENG is written without Output.WriteGPSSimVars, GPS APPROACH MODE is not', async () => {
        const {unit, props, at} = await approachUnit(40, '<Output><WriteGPSSimVars>false</WriteGPSSimVars></Output>');
        await fafActive(unit, props, at);
        await mode(unit, props, NavMode.APR_LEG);
        expect(written(DEFAULT_LVARS.FCS_LOC_ENG)).toBe(1);
        await mode(unit, props, NavMode.ARM_LEG);
        expect(written(DEFAULT_LVARS.FCS_LOC_ENG)).toBe(0);
        expect(coreSimEnv().sim.writeCount('GPS APPROACH MODE')).toBe(0);
    });

    // The design of 2026-12-29, 5.5: the output follows the chosen step, not the mode (flown in the trainer, 2026-12-29; it fits IM 2-7)
    describe('FCS LOC ENG is on while 0.3 is the chosen step (#660)', () => {
        const locEng = () => written(DEFAULT_LVARS.FCS_LOC_ENG);

        it('with 0.3 chosen en route, and off at the next click', async () => {
            const {unit, props} = await approachUnit(40);
            props.memory.nav.cdiScale.click(true); // 1
            await unit.ticks(SECOND);
            expect(locEng()).toBe(0);
            props.memory.nav.cdiScale.click(true); // 0.3
            await unit.ticks(SECOND);
            expect([props.memory.nav.navmode, locEng()]).toEqual([NavMode.ENR_LEG, 1]);
            props.memory.nav.cdiScale.click(true); // 5
            await unit.ticks(SECOND);
            expect(locEng()).toBe(0);
        });

        it('from the first second of ACTV, the scale still wide, to the first second of the ramp out', async () => {
            const {unit, props, at} = await approachUnit(20);
            const nav = props.memory.nav;
            await fafActive(unit, props, at);
            await unit.ticks(31 * SECOND);
            expect([nav.xtkScale, locEng()]).toEqual([1, 0]); // The precondition: settled in ARM
            await mode(unit, props, NavMode.APR_LEG);
            expect(nav.xtkScale).toBeGreaterThanOrEqual(1);
            expect(locEng()).toBe(1);

            nav.cdiScale.click(true);
            await unit.ticks(SECOND);
            expect([nav.xtkScale, locEng()]).toEqual([0.3, 1]);
            unit.panel.apprArm();
            await unit.ticks(SECOND);
            expect(nav.xtkScale).toBeLessThan(0.35);
            expect([nav.navmode, locEng()]).toEqual([NavMode.ARM_LEG, 0]);
        });

        it('off in the self test, whatever the step', async () => {
            const {props} = await approachUnit(40);
            props.outputs.setMode(NavMode.APR_LEG, false, true, 0.3);
            expect(locEng()).toBe(1); // The precondition
            props.outputs.setMode(NavMode.APR_LEG, true, true, 0.3);
            expect(locEng()).toBe(0);
        });
    });

    it('FCS LOC ENG and the lamps start off after a power cycle', async () => {
        const {unit, props, at} = await approachUnit(40);
        await fafActive(unit, props, at);
        await mode(unit, props, NavMode.APR_LEG);
        expect([written('GPS APPROACH MODE'), written(DEFAULT_LVARS.FCS_LOC_ENG)]).toEqual([2, 1]);

        unit.panel.power();
        await unit.ticks();
        expect([written('GPS APPROACH MODE'), written(DEFAULT_LVARS.FCS_LOC_ENG)]).toEqual([0, 0]);

        // A short power-off: the approach stays in FPL 0, and the mode starts afresh en route, beyond 30 NM. On the Self
        // Test page both lamps are on and FCS LOC ENG off
        await unit.advance(60 * 1000);
        unit.panel.power();
        await unit.advance(START_UP_MS);
        await unit.ticks(SECOND);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect([written('GPS APPROACH MODE'), written(DEFAULT_LVARS.FCS_LOC_ENG)]).toEqual([3, 0]);
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        await unit.ticks(SECOND);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        expect([written('GPS APPROACH MODE'), written(DEFAULT_LVARS.FCS_LOC_ENG)]).toEqual([0, 0]);
    });
});
