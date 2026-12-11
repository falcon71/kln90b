import {afterEach, describe, expect, it, vi} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {NavMode} from '@klncore/data/NavState';
import {flashLooks, mainPage, powerCycleToFrame, poweredUnit} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage} from '../../harness/waypointPages';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {clearMessages, temporary} from '../../harness/navigation';
import {setFlightplan} from '../../harness/flightplan';
import {destination} from '../../harness/geo';
import {CALC_TICK} from '../../harness/nearest';
import {approachWorld, setApproach} from '../../harness/approaches';
import {PageProps} from '../../../src/pages/Page';
import {DirectToPage} from '../../../src/pages/DirectToPage';
import {ApproachWaypointUsePage} from '../../../src/pages/ApproachWaypointUsePage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {NearestMenuPage} from '../../../src/pages/NearestMenuPage';
import {Nav1Page} from '../../../src/pages/Nav1Page';
import {Ndb1Page} from '../../../src/pages/NdbPage';
import {Alt1Page} from '../../../src/pages/AltPage';
import {FplPage} from '../../../src/pages/FplPage';
import {MessagePage} from '../../../src/pages/MessagePage';

/*
 * The page that asks how an approach fix is used (KLN 89 3-33 note; the KLN 89 trainer, 2026-12-10,
 * docs/kln89-trainer-data/2026-12-10/report-session-19a-approaches.md, section 1; design of session 19a, section 9.2).
 * FPL 0 holds KUGN NDB 23 by the UG transition, `UGi UGf RW23m UGh` (the trainer's plan), or KMKE NDB 01L,
 * `MKi MKf RW01Lm BAEh`. The aircraft stands 40 NM south of UG, beyond the 30 NM within which the approach arms, so
 * that no message of the arming takes the Ent prompt's cells.
 */

const ENT_PROMPT = '\uE010\uE011';
const ARROW = '\u25B6';
/** The Direct To page's field: row 2 of the screen from cell 11 */
const ROW = 2;
const FIELD = 11;
const PLAIN = '.'.repeat(16);
/** A row of the page area with the cursor's entry, cells 10 to 20 of the screen, underlined */
const CURSOR_LIT = '...' + 'U'.repeat(11) + '..';
const CURSOR_DARK = '...' + 'B'.repeat(11) + '..';
/** The page area of UG's use page, the cells of the trainer's q1-dto-ug-ent1-2 */
const UG_PAGE = ['UG    Used as:  ', ' 3 1 IAF     ?  ', '   2 FAF     ?  ', '   3 MAHP    ?  '];

afterEach(() => {
    vi.restoreAllMocks();
});

type World = ReturnType<typeof approachWorld>;

/**
 * A unit 40 NM south of UG whose FPL 0 holds the en route waypoints and the approach (KUGN NDB 23 by default) after
 * them, after a calculation tick
 * @param after en route waypoints appended after the approach
 */
async function useUnit(options: { before?: (w: World) => Facility[], after?: (w: World) => Facility[], kmke?: boolean } = {}) {
    const world = approachWorld();
    const {unit, props} = await poweredUnit({
        facilities: [...testDatabase(), ...world.facilities], storage: {[SET5_KEY]: 'A'}, position: destination(world.ug, 180, 40),
    });
    setFlightplan(props, 0, options.before?.(world) ?? []);
    if (options.kmke) {
        await setApproach(props, world.kmke, 'NDB 01L', 'MK');
    } else {
        await setApproach(props, world.kugn, 'NDB 23', 'UG');
    }
    const fpl0 = props.memory.flightplans[0];
    (options.after?.(world) ?? []).forEach(wpt => fpl0.insertLeg(fpl0.getLegs().length, {wpt, type: KLNLegType.USER}));
    await unit.ticks(CALC_TICK);
    clearMessages(props);
    expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
    return {unit, props, world};
}

/** D-> from SET 2, the ident typed into the field and ENT */
async function typedDirectTo(unit: HeadlessUnit, ident: string): Promise<void> {
    await showPage(unit, 'SET', 2);
    unit.panel.directTo();
    await unit.ticks();
    expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
    await typeIdent(unit, ident, ROW, FIELD);
    unit.panel.ent();
    await unit.ticks();
}

/** The use page shows */
function expectUsePage(unit: HeadlessUnit): void {
    expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachWaypointUsePage);
}

/** The outer knob by the clicks, ENT on the use page, and ENT on the approval that follows */
async function chooseAndApprove(unit: HeadlessUnit, clicks: number): Promise<void> {
    unit.panel.outer(clicks);
    unit.panel.ent();
    await unit.ticks();
    expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    unit.panel.ent();
    await unit.ticks();
}

/**
 * FPL 0 after the Direct To, as the trainer read it: the status column's ident (row 1) on FPL 0, and the row of FPL 0
 * with the Direct To arrow in cell 7, its number and ident with the suffix (`2 UGf`, `5:UG`)
 */
async function flown(unit: HeadlessUnit): Promise<{ status: string, arrowRow: string[] }> {
    expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
    await showPage(unit, 'FPL', 0);
    await unit.ticks(CALC_TICK);
    expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
    const status = unit.screen.text()[1].substring(0, 6);
    const arrowRow = pageRows(unit).filter(row => row.charAt(0) === ARROW).map(row => row.substring(1, 10).trim());
    return {status, arrowRow};
}

function active(props: PageProps): { ident: string | null, fplIdx: number } {
    const activeWaypoint = props.memory.nav.activeWaypoint;
    return {ident: activeWaypoint.getActiveWpt()?.icaoStruct.ident ?? null, fplIdx: activeWaypoint.getActiveFplIdx()};
}

describe('the use page of an approach fix (the trainer, 2026-12-10, section 1)', () => {
    it('UG typed and ENT: the page before the approval, UG Used as:, the count 3 in cell 8, the cursor on 1 IAF ?, *CRSR* and the flashing Ent', async () => {
        const {unit, props} = await useUnit();
        await typedDirectTo(unit, 'UG');
        expectUsePage(unit);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(UG_PAGE);
        expect(looks.text[0].substring(13, 21)).toBe('Used as:');
        expect(looks.text[1].charAt(8)).toBe('3');
        expect(looks.text[1].substring(10, 21)).toBe('1 IAF     ?');
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, CURSOR_LIT, PLAIN, PLAIN]);
        expect(looks.dark[1].substring(7)).toBe(CURSOR_DARK);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(unit.screen.pageBarColumn()).toBeNull();
        //Nothing is flown while the page shows
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('the cursor starts on entry 1 also when UGi is the active waypoint (q2-near-ugf-sel)', async () => {
        const {unit, props, world} = await useUnit();
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(destination(world.ug, 180, 40)), 0);
        await unit.ticks(CALC_TICK);
        expect(active(props)).toEqual({ident: 'UG', fplIdx: 0});
        await typedDirectTo(unit, 'UG');
        expectUsePage(unit);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(UG_PAGE);
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, CURSOR_LIT, PLAIN, PLAIN]);
    });

    it('the outer knob moves one entry per click and stays on the last; the inner knob, pushed or pulled, does nothing', async () => {
        const {unit} = await useUnit();
        await typedDirectTo(unit, 'UG');
        unit.panel.outer(1);
        let looks = await flashLooks(unit);
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, CURSOR_LIT, PLAIN]);
        unit.panel.outer(1);
        looks = await flashLooks(unit);
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, CURSOR_LIT]);
        unit.panel.outer(1);
        looks = await flashLooks(unit);
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, CURSOR_LIT]);
        expect(looks.text.map(row => row.substring(7))).toEqual(UG_PAGE);
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.pushScan();
        looks = await flashLooks(unit);
        expectUsePage(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(UG_PAGE);
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, CURSOR_LIT]);
        expect(unit.errors).toEqual([]);
    });

    it('the outer knob counter-clockwise from entry 1 stays there: no stop at the mode field (a call of the design)', async () => {
        const {unit} = await useUnit();
        await typedDirectTo(unit, 'UG');
        unit.panel.outer(-1);
        const looks = await flashLooks(unit);
        expectUsePage(unit);
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, CURSOR_LIT, PLAIN, PLAIN]);
        expect(looks.lit[2].substring(3, 6)).toBe('...');
    });

    it('ENT on 2 FAF ? shows the approval of the bare UG, and its ENT flies UGf: the status column UGf, FPL 0\'s arrow on 2 UGf', async () => {
        const {unit, props} = await useUnit();
        await typedDirectTo(unit, 'UG');
        unit.panel.outer(1);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        //The NDB page of the bare ident, no suffix (q1-b-faf-ent-1)
        expect(unit.screen.text()[0].substring(7, 11)).toBe(' UG ');
        expect(unit.screen.text()[3].substring(0, 6)).toBe('NDB 1 ');
        unit.panel.ent();
        await unit.ticks();
        expect(active(props)).toEqual({ident: 'UG', fplIdx: 1});
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true);
        expect(await flown(unit)).toEqual({status: 'UGf   ', arrowRow: ['2 UGf']});
        expect(unit.errors).toEqual([]);
    });

    it('ENT on 1 IAF ? flies UGi, FPL 0\'s arrow on 1 UGi', async () => {
        const {unit, props} = await useUnit();
        await typedDirectTo(unit, 'UG');
        await chooseAndApprove(unit, 0);
        expect(active(props)).toEqual({ident: 'UG', fplIdx: 0});
        expect(await flown(unit)).toEqual({status: 'UGi   ', arrowRow: ['1 UGi']});
    });

    it('ENT on 3 MAHP ? flies UGh, FPL 0\'s arrow on 4 UGh', async () => {
        const {unit, props} = await useUnit();
        await typedDirectTo(unit, 'UG');
        await chooseAndApprove(unit, 2);
        expect(active(props)).toEqual({ident: 'UG', fplIdx: 3});
        expect(await flown(unit)).toEqual({status: 'UGh   ', arrowRow: ['4 UGh']});
    });

    it('UG also en route as 5:UG: four entries that scroll, the count 4 staying in row 1, and 4 En Route? flies the en route copy (q1-g-enroute-row-2)', async () => {
        const {unit, props} = await useUnit({after: w => [w.ug]});
        await typedDirectTo(unit, 'UG');
        expectUsePage(unit);
        let looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(['UG    Used as:  ', ' 4 1 IAF     ?  ', '   2 FAF     ?  ', '   3 MAHP    ?  ']);
        unit.panel.outer(3);
        looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(['UG    Used as:  ', ' 4 2 FAF     ?  ', '   3 MAHP    ?  ', '   4 En Route?  ']);
        expect(looks.text[1].charAt(8)).toBe('4');
        expect(looks.text[3].substring(12, 20)).toBe('En Route');
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, CURSOR_LIT]);
        //Back to entry 1: the rows scroll back, the count in row 1
        unit.panel.outer(-3);
        looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(['UG    Used as:  ', ' 4 1 IAF     ?  ', '   2 FAF     ?  ', '   3 MAHP    ?  ']);
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, CURSOR_LIT, PLAIN, PLAIN]);
        await chooseAndApprove(unit, 3);
        expect(active(props)).toEqual({ident: 'UG', fplIdx: 4});
        expect(await flown(unit)).toEqual({status: 'UG    ', arrowRow: ['5:UG']});
        expect(unit.errors).toEqual([]);
    });

    it('CLR returns to the Direct To page with a blank field, _____ in cells 11 to 15 (q1-use-clr)', async () => {
        const {unit, props} = await useUnit();
        await typedDirectTo(unit, 'UG');
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(unit.screen.text()[2].substring(11, 16)).toBe('_____');
        expect(unit.screen.mask()[2].substring(11, 16)).toMatch(/^[Uu]{5}$/);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        //ENT on the blank field now is the cancel, not a Direct To to UG
        expect(active(props).ident).not.toBe('UG');
        expect(unit.errors).toEqual([]);
    });

    it('MK of KMKE NDB 01L: two entries, row 3 blank; 2 FAF flies MKf (q1-l-MK-ent-1)', async () => {
        const {unit, props} = await useUnit({kmke: true});
        await typedDirectTo(unit, 'MK');
        expectUsePage(unit);
        expect(pageRows(unit)).toEqual(['MK    Used as:  ', ' 2 1 IAF     ?  ', '   2 FAF     ?  ', ' '.repeat(16)]);
        await chooseAndApprove(unit, 1);
        expect(active(props)).toEqual({ident: 'MK', fplIdx: 1});
        expect(await flown(unit)).toEqual({status: 'MKf   ', arrowRow: ['2 MKf']});
    });

    it('BAE, the MAHP of KMKE NDB 01L only: no use page, the approval, and BAEh is flown (q1-k-bae)', async () => {
        const {unit, props} = await useUnit({kmke: true});
        const ask = vi.spyOn(ApproachWaypointUsePage, 'ask');
        await typedDirectTo(unit, 'BAE');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks();
        expect(ask).not.toHaveBeenCalled();
        expect(active(props)).toEqual({ident: 'BAE', fplIdx: 3});
        expect(await flown(unit)).toEqual({status: 'BAEh  ', arrowRow: ['4 BAEh']});
    });

    it('MK with the approach deleted: no use page, the approval, and the plain MK is flown (q1-n-mk-noappr)', async () => {
        const {unit, props} = await useUnit({kmke: true});
        props.memory.flightplans[0].removeProcedure(KLNLegType.APP);
        await unit.ticks(CALC_TICK);
        const ask = vi.spyOn(ApproachWaypointUsePage, 'ask');
        await typedDirectTo(unit, 'MK');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks();
        expect(ask).not.toHaveBeenCalled();
        expect(active(props)).toEqual({ident: 'MK', fplIdx: -1});
    });

    it('the default from NDB 1 showing MK (the trainer used NDB 2: a waypoint page\'s default either way): ENT gives the use page, and ENT on 1 IAF flies MKi at once, without the approval (q1-m-iaf-ent-1)', async () => {
        const {unit, props, world} = await useUnit({kmke: true});
        await showPage(unit, 'NDB', 1);
        (mainPage(unit).getPage() as Ndb1Page).showWaypoint(world.mk);
        await unit.ticks();
        const approval = vi.spyOn(mainPage(unit), 'showWaypointConfirmation');
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    MK          ');
        unit.panel.ent();
        await unit.ticks();
        expectUsePage(unit);
        expect(pageRows(unit)).toEqual(['MK    Used as:  ', ' 2 1 IAF     ?  ', '   2 FAF     ?  ', ' '.repeat(16)]);
        unit.panel.ent();
        await unit.ticks();
        expect(approval).not.toHaveBeenCalled();
        expect(active(props)).toEqual({ident: 'MK', fplIdx: 0});
        expect(await flown(unit)).toEqual({status: 'MKi   ', arrowRow: ['1 MKi']});
        expect(unit.errors).toEqual([]);
    });

    it('CLR on the use page of a default returns to the Direct To page with a blank field (a call: as after a typed ident)', async () => {
        const {unit, props, world} = await useUnit({kmke: true});
        await showPage(unit, 'NDB', 1);
        (mainPage(unit).getPage() as Ndb1Page).showWaypoint(world.mk);
        await unit.ticks();
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expectUsePage(unit);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2]).toBe('    _____       ');
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
    });
});

describe('the use page and FPL 0 (design of session 19a, section 9.2)', () => {
    it('a fix the approach uses once, with a STAR copy before it, asks MAHP or STAR (a call of the design, session 20, section 9.1); MAHP flies the approach\'s copy at 4, STAR the copy at 0', async () => {
        const {unit, props, world} = await useUnit({kmke: true});
        props.memory.flightplans[0].insertLeg(0, {wpt: world.bae, type: KLNLegType.STAR});
        await unit.ticks(CALC_TICK);
        clearMessages(props);
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['BAE', 'MK', 'MK', 'RW01L', 'BAE']);
        await typedDirectTo(unit, 'BAE');
        expectUsePage(unit);
        expect(pageRows(unit)).toEqual(['BAE   Used as:  ', ' 2 1 MAHP    ?  ', '   2 STAR    ?  ', ' '.repeat(16)]);
        await chooseAndApprove(unit, 0);
        expect(active(props)).toEqual({ident: 'BAE', fplIdx: 4});
        expect(unit.errors).toEqual([]);
    });

    it('a power-off while the use page of a typed ident shows flies no Direct To', async () => {
        const {unit, props} = await useUnit();
        await typedDirectTo(unit, 'UG');
        expectUsePage(unit);
        await powerCycleToFrame(unit);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(ApproachWaypointUsePage);
        expect(unit.errors).toEqual([]);
    });

    it('a power-off while the use page of a default shows flies no Direct To', async () => {
        const {unit, props, world} = await useUnit({kmke: true});
        await showPage(unit, 'NDB', 1);
        (mainPage(unit).getPage() as Ndb1Page).showWaypoint(world.mk);
        await unit.ticks();
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expectUsePage(unit);
        await powerCycleToFrame(unit);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(ApproachWaypointUsePage);
        expect(unit.errors).toEqual([]);
    });

    it('no use page for a fix the approach does not use: BAE en route beside KUGN NDB 23 goes to the approval', async () => {
        const {unit, props} = await useUnit({before: w => [w.bae]});
        const ask = vi.spyOn(ApproachWaypointUsePage, 'ask');
        await typedDirectTo(unit, 'BAE');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks();
        expect(ask).not.toHaveBeenCalled();
        expect(active(props)).toEqual({ident: 'BAE', fplIdx: 0});
    });

    it('a stale use flies the facility: the approach deleted while the use page shows, ENT on 2 FAF flies the plain UG', async () => {
        const {unit, props} = await useUnit({before: w => [w.bae]});
        await typedDirectTo(unit, 'UG');
        expectUsePage(unit);
        //FPL 0 is BAE alone now: the FAF's index 2 names no UG
        props.memory.flightplans[0].removeProcedure(KLNLegType.APP);
        await chooseAndApprove(unit, 1);
        expect(active(props)).toEqual({ident: 'UG', fplIdx: -1});
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['BAE']);
        expect(unit.errors).toEqual([]);
    });
});

describe('the other keys on the use page (ruling R5 of session 19a: the fly-over question\'s keys)', () => {
    it('CRSR answers nothing and returns to the Direct To page with a blank field', async () => {
        const {unit, props} = await useUnit();
        await typedDirectTo(unit, 'UG');
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2]).toBe('    _____       ');
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
    });

    it('NRST answers nothing and opens the menu; its CLR returns to the Direct To page', async () => {
        const {unit} = await useUnit();
        await typedDirectTo(unit, 'UG');
        unit.panel.nrst();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2]).toBe('    _____       ');
    });

    it('MSG answers nothing: the message page shows, and the second MSG returns to the Direct To page with a blank field', async () => {
        const {unit, props} = await useUnit();
        await typedDirectTo(unit, 'UG');
        unit.panel.msg();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage);
        unit.panel.msg();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2]).toBe('    _____       ');
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('D->, OBS and ALT act as over the Duplicate Waypoint page: a Direct To page and ALT 1 are pushed over it, OBS keeps its cursor', async () => {
        const {unit, props} = await useUnit();
        await typedDirectTo(unit, 'UG');
        const page = mainPage(unit).getPage();
        //ALT pushes ALT 1 over the page; ALT twice more returns to it
        unit.panel.alt();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        unit.panel.alt();
        unit.panel.alt();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(page);
        //OBS switches the mode; the page keeps its cursor on entry 1
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(mainPage(unit).getPage()).toBe(page);
        let looks = await flashLooks(unit);
        expect(looks.lit[1].substring(7)).toBe(CURSOR_LIT);
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(false);
        //D-> pushes a Direct To page over it; its CLR, CLR returns to the use page, which still waits
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(page);
        looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(UG_PAGE);
        await chooseAndApprove(unit, 1);
        expect(active(props)).toEqual({ident: 'UG', fplIdx: 1});
        expect(unit.errors).toEqual([]);
    });

    it('a page destroyed by a power-off answers null', async () => {
        const {unit, props, world} = await useUnit();
        const answer = ApproachWaypointUsePage.ask(props, mainPage(unit), world.ug, [
            {label: 'IAF', fplIdx: 0}, {label: 'FAF', fplIdx: 1},
        ]);
        await unit.ticks();
        expectUsePage(unit);
        unit.panel.power();
        await unit.ticks();
        expect(await answer).toBeNull();
    });
});

describe('the use page with a STAR copy of an approach fix (a call of the design, design of session 20, section 9.1: the labels are the program\'s, the placement is not shown by the trainer)', () => {
    /** KMKE NDB 01L in FPL 0 with a STAR copy of MK in front of it, at index 0 */
    async function starUnit() {
        const ctx = await useUnit({kmke: true});
        ctx.props.memory.flightplans[0].insertLeg(0, {wpt: ctx.world.mk, type: KLNLegType.STAR});
        await ctx.unit.ticks(CALC_TICK);
        clearMessages(ctx.props);
        return ctx;
    }

    it('MK typed: STAR is the third entry after IAF and FAF, and ENT on it flies the STAR\'s copy at index 0', async () => {
        const {unit, props} = await starUnit();
        await typedDirectTo(unit, 'MK');
        expectUsePage(unit);
        expect(pageRows(unit)).toEqual(['MK    Used as:  ', ' 3 1 IAF     ?  ', '   2 FAF     ?  ', '   3 STAR    ?  ']);
        await chooseAndApprove(unit, 2);
        expect(active(props)).toEqual({ident: 'MK', fplIdx: 0});
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('with an en route copy too: four entries, En Route after STAR', async () => {
        const {unit, props} = await starUnit();
        const fpl0 = props.memory.flightplans[0];
        fpl0.insertLeg(fpl0.getLegs().length, {wpt: approachWorld().mk, type: KLNLegType.USER});
        await unit.ticks(CALC_TICK);
        await typedDirectTo(unit, 'MK');
        expectUsePage(unit);
        unit.panel.outer(3);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(['MK    Used as:  ', ' 4 2 FAF     ?  ', '   3 STAR    ?  ', '   4 En Route?  ']);
    });

    it('a STAR copy of a fix the approach does not use gives no use page, also with a SID copy: the plain approval', async () => {
        const {unit, props, world} = await useUnit({kmke: true});
        //A SID and a STAR copy: without the approach's use as the trigger they would be two uses and ask
        props.memory.flightplans[0].insertLeg(0, {wpt: world.ug, type: KLNLegType.STAR});
        props.memory.flightplans[0].insertLeg(0, {wpt: world.ug, type: KLNLegType.SID});
        await unit.ticks(CALC_TICK);
        clearMessages(props);
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['UG', 'UG', 'MK', 'MK', 'RW01L', 'BAE']);
        const ask = vi.spyOn(ApproachWaypointUsePage, 'ask');
        await typedDirectTo(unit, 'UG');
        expect(ask).not.toHaveBeenCalled();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    });
});
