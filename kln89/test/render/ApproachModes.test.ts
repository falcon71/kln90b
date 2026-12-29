import {describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {NavMode} from '@klncore/data/NavState';
import {NavEvents} from '@klncore/data/navdata/NavEvents';
import {KLNFixType} from '@klncore/data/flightplan/Flightplan';
import {HeadlessUnit} from '../harness/boot';
import {mainPage, poweredUnit, START_UP_MS, startedUnit, scratchpad} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {setFlightplan} from '../harness/flightplan';
import {destination, fromTo, Position} from '../harness/geo';
import {CALC_TICK, moveAircraft} from '../harness/nearest';
import {temporary} from '../harness/navigation';
import {approachWorld, setApproach} from '../harness/approaches';
import {PageProps} from '../../src/pages/Page';
import {MessagePage} from '../../src/pages/MessagePage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {DataBasePage} from '../../src/pages/startup/DataBasePage';
import {DirectToPage} from '../../src/pages/DirectToPage';
import {NearestMenuPage} from '../../src/pages/NearestMenuPage';
import {Set1Page} from '../../src/pages/Set1Page';
import {pageRows, showPage} from '../harness/waypointPages';
import {ScratchpadEvents, ScratchpadMessage} from '../../src/controls/StatusColumn';
import {DEFAULT_LVARS} from '../../src/LVars';

/** The index of UGf in FPL 0 `BAE [UGi UGf RW23m UGh] KUGN`: the FAF */
const FAF_IDX = 2;

/** One calculation tick in display ticks: 1 s */
const SECOND = CALC_TICK;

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

/** The FAF made active by a Direct To from the aircraft's position, so that APR ACTV holds (the MAP ahead) */
async function fafActive(unit: HeadlessUnit, props: PageProps, at: Position): Promise<void> {
    props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(at), FAF_IDX);
    await unit.ticks(SECOND);
    expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(FAF_IDX);
}

/**
 * The ramp of a change of the mode, from the moment it changed on: no jump, `middle` after 15 s and `to` after 30 s, where it stays
 * (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 5.2; flown in the trainer, 2026-12-29). Before it, the scale
 * jumped to 1.0 or 5.0 at once
 */
async function expectRamp(unit: HeadlessUnit, props: PageProps, from: number, middle: number, to: number): Promise<void> {
    const nav = props.memory.nav;
    expect(nav.xtkScale).toBeCloseTo(from, 3);
    await unit.ticks(15 * SECOND);
    expect(nav.xtkScale).toBeCloseTo(middle, 3);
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
        expect(props.memory.nav.xtkScale).toBeCloseTo(3, 3); // The ramp to 1.0 under way
        unit.panel.apprArm();
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        await expectRamp(unit, props, 3, 4, 5);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        unit.panel.apprArm();
        await unit.ticks();
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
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
        await expectRamp(unit, props, 0.3, 0.65, 1);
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
        await expectRamp(unit, props, 0.3, 0.65, 1);
        expect(nav.navmode).toBe(NavMode.ARM_LEG);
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
        expect(nav.xtkScale).toBe(5); // The calculation in which the ramp starts
        await expectRamp(unit, props, 5, 3, 1);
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
