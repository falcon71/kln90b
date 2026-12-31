import {afterEach, describe, expect, it, vi} from 'vitest';
import {Facility, ICAO} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {flashLooks, mainPage, poweredUnit, poweredUnitWithoutFix, pressKeys, startedUnit, scratchpad} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {clearMessages, directTo, temporary, waypointAt, activeIdent} from '../../harness/navigation';
import {setFlightplan} from '../../harness/flightplan';
import {destination, fromTo, Position, SIM_EARTH_NM} from '../../harness/geo';
import {CALC_TICK, moveAircraft, showNearest} from '../../harness/nearest';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {PageProps} from '../../../src/pages/Page';
import {DirectToPage} from '../../../src/pages/DirectToPage';
import {SCRATCHPAD_TICKS} from '../../../src/controls/StatusColumn';
import {Nav1Page} from '../../../src/pages/Nav1Page';
import {Nav4Page} from '../../../src/pages/Nav4Page';
import {Vor1Page, Vor2Page} from '../../../src/pages/VorPage';
import {Ndb1Page} from '../../../src/pages/NdbPage';
import {Apt1Page} from '../../../src/pages/AptPage';
import {Set2Page} from '../../../src/pages/Set2Page';
import {Set1Page} from '../../../src/pages/Set1Page';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {UserWaypointCreationPage} from '../../../src/pages/UserWaypointCreationPage';
import {NearestMenuPage} from '../../../src/pages/NearestMenuPage';
import {SelfTestPage} from '../../../src/pages/startup/SelfTestPage';
import {FROM, NavMode, TO} from '@klncore/data/NavState';
import {ApproachWaypointUsePage} from '../../../src/pages/ApproachWaypointUsePage';
import {approachWorld, setApproach} from '../../harness/approaches';
import {KLNFixType, KLNLegType} from '@klncore/data/flightplan/Flightplan';

/*
 * The Direct To page (KLN 89 3-32 to 3-35; the KLN 89 trainer, 2026-12-06, docs/kln89-trainer-data/2026-12-06/
 * report-direct-to.md, sections 1 to 3; design of session 8a, section 7.2). The page area's columns are the screen's
 * cells less 7: the title in page cells 2 to 11 (screen 9 to 18), the field in page cells 4 to 8 (screen 11 to 15).
 */

const ENT_PROMPT = '\uE010\uE011';
const KEY = 'KLN89.TEST.profile_1.';
const BLANK = ' '.repeat(16);
const PLAIN = '.'.repeat(16);
const TITLE = '  DIRECT TO:    ';
/** The field's row on the screen and its first cell */
const ROW = 2;
const FIELD = 11;
/** The field's five cells in a row of the page area's mask */
const fieldMask = (look: string): string => '....' + look.repeat(5) + '.......';
/** The field's row of the page area with the ident */
const fieldRow = (ident: string): string => `    ${ident.padEnd(5, ' ')}       `;
/** The blank field's five dashes, the glyph on dot row 7 */
const DASHES = '_____';

afterEach(() => {
    vi.restoreAllMocks();
});

/** A powered unit on the test database, SET 5 at A, with the storage given */
async function dtoUnit(storage: Record<string, string> = {}, options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    return poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A', ...storage}, ...options});
}

/**
 * Twenty waypoints of the test database north of HOME, as FplPage.test.ts has them: the aircraft at HOME lies just south
 * of the first, so the engine activates leg 1 to 2 (#551)
 */
const TWENTY = ['ZCD12', 'ZNAMD', 'ZNEAR', 'ZZAA', 'ZZTF', 'ZZSH', 'KLO', 'BADAN', 'TRA', 'ADAME', 'ZUE',
    'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'ADAME'];

/** The unit's VOR page shows KLO */
const KLO_LAST = (): Record<string, string> => ({[`${KEY}lastVor`]: icaoV2(testFacility('KLO', 'V'))});

/** The aircraft's position */
function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/** D-> and one display tick */
async function dto(unit: HeadlessUnit): Promise<void> {
    unit.panel.directTo();
    await unit.ticks();
}

function statusRow3(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/** The Direct To page shows the ident as its default: reverse video, dark as a whole on the dark tick, the Ent prompt */
async function expectDefault(unit: HeadlessUnit, ident: string): Promise<void> {
    expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
    const looks = await flashLooks(unit);
    const rows = looks.text.map(row => row.substring(7));
    expect(rows).toEqual([TITLE, BLANK, fieldRow(ident), BLANK]);
    expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, fieldMask('I'), PLAIN]);
    expect(looks.dark.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, fieldMask('B'), PLAIN]);
    expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
    expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
}

/**
 * The Direct To page shows a blank field (the trainer, 2026-12-07, report-direct-to-cursor.md, section 1): five dashes
 * over the underline; on the dark tick the dashes go dark and the underline stays lit; no reverse video, no Ent prompt
 */
async function expectBlank(unit: HeadlessUnit): Promise<void> {
    expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
    const looks = await flashLooks(unit);
    expect(looks.text.map(row => row.substring(7))).toEqual([TITLE, BLANK, fieldRow(DASHES), BLANK]);
    expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, fieldMask('U'), PLAIN]);
    expect(looks.dark.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, fieldMask('u'), PLAIN]);
    expect(looks.text[2].substring(0, 2)).toBe('  ');
    expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
}

/**
 * The Direct To page with its cursor off (the trainer, 2026-12-07, section 3): five steady dashes, no underline, no
 * reverse video, nothing flashes, no Ent prompt, and `DIR` in cells 0 to 2 of status row 3
 */
async function expectCursorOff(unit: HeadlessUnit): Promise<void> {
    expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
    const looks = await flashLooks(unit);
    expect(looks.text.map(row => row.substring(7))).toEqual([TITLE, BLANK, fieldRow(DASHES), BLANK]);
    expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, PLAIN]);
    expect(looks.dark).toEqual(looks.lit);
    expect(looks.text[2].substring(0, 2)).toBe('  ');
    expect(looks.lit[2].substring(0, 2)).toBe('..');
    expect(looks.text[3].substring(0, 6)).toBe('DIR   ');
}

describe('the Direct To page (the trainer, 2026-12-06, section 1)', () => {
    it('the layout: DIRECT TO: in page cells 2 to 11, the field in page cells 4 to 8 of row 2 underlined, *CRSR*', async () => {
        const {unit} = await dtoUnit();
        await showPage(unit, 'SET', 2);
        await dto(unit);
        await expectBlank(unit);
        expect(unit.errors).toEqual([]);
    });

    it('in Leg mode D-> on the Direct To page keeps DIRECT TO: (the trainer, 2026-12-08, report-session-13-obs.md, section 7)', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        await dto(unit);
        const page = mainPage(unit).getPage();
        await dto(unit);
        expect(mainPage(unit).getPage()).toBe(page);
        await expectDefault(unit, 'KLO');
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(unit.errors).toEqual([]);
    });
});

describe('the default ident (3-33; the trainer, 2026-12-06, section 2)', () => {
    it('the default is the waypoint page\'s ident: VOR 1 with the cursor off and on its ident', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        await dto(unit);
        await expectDefault(unit, 'KLO');
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        await dto(unit);
        await expectDefault(unit, 'KLO');
    });

    it('the default from INT 1 and USR 1, as from VOR 1 (a call of the design, section 10)', async () => {
        const {unit, props} = await dtoUnit({[`${KEY}lastInt`]: icaoV2(testFacility('ADAME', 'W'))});
        await showPage(unit, 'INT', 1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 6)).toBe(' ADAME');
        await dto(unit);
        await expectDefault(unit, 'ADAME');
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();

        addUserWaypoint(props, 'MYWPT', 47.2, 8.1);
        await unit.ticks();
        await showPage(unit, 'USR', 1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 6)).toBe(' MYWPT');
        await dto(unit);
        await expectDefault(unit, 'MYWPT');
        expect(unit.errors).toEqual([]);
    });

    it('the waypoint of the page comes before the active waypoint: VOR 1 showing KLO with BAE active gives KLO', async () => {
        const {unit, props} = await dtoUnit(KLO_LAST());
        directTo(props, here(props), testFacility('BAE', 'V'));
        await showPage(unit, 'VOR', 1);
        await unit.ticks(CALC_TICK);
        //The course message of the Direct To would show its prompt in place of the Ent prompt
        clearMessages(props);
        expect(pageRows(unit)[0].substring(0, 4)).toBe(' KLO');
        await dto(unit);
        await expectDefault(unit, 'KLO');
        expect(unit.errors).toEqual([]);
    });

    it('the default from APT 1 of a nearest airport is that airport', async () => {
        const {unit, props} = await dtoUnit();
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        const nearest = props.nearestLists.list('APT')[0].facility.icaoStruct.ident;
        expect(pageRows(unit)[0].substring(1, 1 + nearest.length)).toBe(nearest);
        await dto(unit);
        await expectDefault(unit, nearest);
        expect(unit.errors).toEqual([]);
    });

    it('the default is the active waypoint on a page that shows no waypoint; blank with nothing active', async () => {
        const {unit, props} = await dtoUnit();
        await showPage(unit, 'SET', 2);
        await dto(unit);
        await expectBlank(unit);
        unit.panel.clr();
        await unit.ticks();
        directTo(props, here(props), testFacility('BAE', 'V'));
        await unit.ticks(CALC_TICK);
        clearMessages(props);
        await dto(unit);
        await expectDefault(unit, 'BAE');
        expect(unit.errors).toEqual([]);
    });
});

describe('executing the Direct To (3-33, 3-34; the trainer, 2026-12-06, section 2)', () => {
    it('ENT on a default flies it at once, with no approval, and shows NAV 1', async () => {
        const {unit, props} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        const approval = vi.spyOn(mainPage(unit), 'showWaypointConfirmation');
        await dto(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(approval).not.toHaveBeenCalled();
        const active = props.memory.nav.activeWaypoint.getActiveWpt();
        expect(active === null ? null : ICAO.valueEquals(active.icaoStruct, testFacility('KLO', 'V').icaoStruct)).toBe(true);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(statusRow3(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('a typed ident shows the approval on INT 1, and its ENT flies it and shows NAV 1', async () => {
        const {unit, props} = await dtoUnit();
        await showPage(unit, 'SET', 2);
        await dto(unit);
        await typeIdent(unit, 'ADAME', ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(statusRow3(unit)).toBe('INT 1 ');
        expect(activeIdent(props)).toBeNull();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(activeIdent(props)).toBe('ADAME');
        expect(unit.errors).toEqual([]);
    });

    it('an unknown ident offers the creation of a user waypoint (4-2 note, #262), and the created waypoint is flown after its approval', async () => {
        const {unit, props} = await dtoUnit();
        await showPage(unit, 'SET', 2);
        await dto(unit);
        await typeIdent(unit, 'ZQE', ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        expect(pageRows(unit)).toEqual([' ZQE   USR at:  ', ' User Pos L/L?  ', ' User Pos R/D?  ', ' Present Pos?   ']);
        //Present Pos? creates it at the aircraft, the approval follows, and its ENT flies it
        unit.panel.outer(2);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(statusRow3(unit)).toBe('USR 1 ');
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(activeIdent(props)).toBe('ZQE');
        expect(unit.errors).toEqual([]);
    });

    it('the recentering: D-> and ENT on the active waypoint lays a new leg from the aircraft (3-34)', async () => {
        const {unit, props} = await dtoUnit();
        //A leg due north whose start lies 2 NM west of the aircraft
        const start = destination(here(props), 270, 2);
        directTo(props, start, waypointAt('OFFC', destination(start, 0, 300)));
        await unit.ticks(2 * CALC_TICK);
        expect(Math.abs(props.memory.nav.xtkToActive! - 2)).toBeLessThan(0.02);
        clearMessages(props);
        await dto(unit);
        await expectDefault(unit, 'OFFC');
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(activeIdent(props)).toBe('OFFC');
        expect(Math.abs(props.memory.nav.xtkToActive!)).toBeLessThan(0.01);
        expect(unit.errors).toEqual([]);
    });

    it('the cancel: D->, CLR, ENT drops the Direct To and stays on the page where D-> was pressed (3-35)', async () => {
        const {unit, props} = await dtoUnit();
        directTo(props, here(props), testFacility('BAE', 'V'));
        await unit.ticks(2 * CALC_TICK);
        const nav1 = mainPage(unit).getPage();
        expect(nav1).toBeInstanceOf(Nav1Page);
        await dto(unit);
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(activeIdent(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBe(nav1);

        directTo(props, here(props), testFacility('BAE', 'V'));
        await showPage(unit, 'SET', 2);
        const set2 = mainPage(unit).getPage();
        await dto(unit);
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(activeIdent(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBe(set2);
        expect(statusRow3(unit)).toBe('SET 2 ');
        expect(unit.errors).toEqual([]);
    });

    it('ENT on a blank field returns to the plan\'s nearest leg by 3-35', async () => {
        //FPL 0 with legs (the entry of "Left for later" of session 10): the cancel activates the leg nearest the aircraft,
        //leg 1 to 2, not nothing
        const {unit, props} = await dtoUnit();
        setFlightplan(props, 0, TWENTY.map(ident => testFacility(ident)));
        await unit.ticks(CALC_TICK);
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(1);
        directTo(props, here(props), testFacility('ADAME'));
        await unit.ticks(CALC_TICK);
        expect(active.getActiveFplIdx()).toBe(9);
        expect(active.isDctNavigation()).toBe(true);
        const nav1 = mainPage(unit).getPage();
        clearMessages(props);
        await dto(unit);
        await expectDefault(unit, 'ADAME');
        unit.panel.clr();
        await unit.ticks();
        await expectBlank(unit);
        unit.panel.ent();
        //At once, by the cancel itself: not a Direct To dropped, whose leg only the next calculation tick would find
        expect(active.getActiveFplIdx()).toBe(1);
        expect(active.isDctNavigation()).toBe(false);
        await unit.ticks();
        expect(active.getActiveFplIdx()).toBe(1);
        expect(activeIdent(props)).toBe('ZNAMD');
        expect(mainPage(unit).getPage()).toBe(nav1);
        expect(unit.errors).toEqual([]);
    });

    it('the recentering keeps the active copy of a waypoint FPL 0 holds twice (#493; 3-33 rule 4)', async () => {
        const {unit, props} = await dtoUnit();
        const klo = testFacility('KLO', 'V');
        setFlightplan(props, 0, [klo, testFacility('TRA', 'V'), klo]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), 2);
        await unit.ticks(CALC_TICK);
        clearMessages(props);
        await dto(unit);
        await expectDefault(unit, 'KLO');
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        expect(unit.errors).toEqual([]);
    });

    it('a typed ident flies the first copy in FPL 0, as the engine finds it (a call)', async () => {
        const {unit, props} = await dtoUnit();
        const adame = testFacility('ADAME', 'W');
        setFlightplan(props, 0, [adame, testFacility('TRA', 'V'), adame]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), 2);
        await unit.ticks(CALC_TICK);
        await dto(unit);
        unit.panel.clr();
        await typeIdent(unit, 'ADAME', ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(0);
        expect(unit.errors).toEqual([]);
    });

    it('ENT on a blank field with nothing active pops the page and changes nothing (a call of the design, section 10)', async () => {
        const {unit, props} = await dtoUnit();
        await showPage(unit, 'SET', 2);
        const set2 = mainPage(unit).getPage();
        await dto(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(activeIdent(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBe(set2);
        expect(unit.errors).toEqual([]);
    });
});

describe('leaving the Direct To page (the trainer, 2026-12-06, section 1)', () => {
    it('leaving restores the page beneath: VOR 1 with the cursor on its ident, VOR 1 with the cursor off', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        unit.panel.crsr();
        await unit.ticks();
        const vor1 = mainPage(unit).getPage();
        const before = await flashLooks(unit);
        await dto(unit);
        unit.panel.clr();
        await unit.ticks();
        //The first CLR blanks the default, the second leaves
        await expectBlank(unit);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(vor1);
        expect(await flashLooks(unit)).toEqual(before);
        expect(vor1.isCursorActive()).toBe(true);

        unit.panel.crsr();
        await unit.ticks();
        const off = await flashLooks(unit);
        await dto(unit);
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(vor1);
        expect(vor1.isCursorActive()).toBe(false);
        expect(await flashLooks(unit)).toEqual(off);
        expect(unit.errors).toEqual([]);
    });

    it('leaving restores SET 2 with the cursor on its zone; a blank field leaves on one CLR', async () => {
        const {unit} = await poweredUnitWithoutFix({facilities: testDatabase()});
        await showPage(unit, 'SET', 2);
        unit.panel.crsr();
        unit.panel.outer(2);
        await unit.ticks();
        const set2 = mainPage(unit).getPage() as Set2Page;
        const field = set2.cursorController.getCurrentFocusedField();
        expect(field).toBe(set2.children.get('zone'));
        //The clock runs on SET 2, so only the cursor's cells are compared
        const before = pageMask(unit);
        expect(before[2]).toBe(PLAIN);
        expect(before[1]).toBe('.............UUU');
        await dto(unit);
        await expectBlank(unit);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(set2);
        expect(set2.cursorController.getCurrentFocusedField()).toBe(field);
        expect(pageMask(unit)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it('D-> during an open entry closes it with its old value; the cursor stays on the field (a call: as CRSR closes it)', async () => {
        const {unit} = await dtoUnit();
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
        const set1 = mainPage(unit).getPage() as Set1Page;
        const before = await flashLooks(unit);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(set1.children.get('ident').isEntered).toBe(true);
        await dto(unit);
        await expectBlank(unit);
        expect(set1.children.get('ident').isEntered).toBe(false);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(set1);
        expect(set1.cursorController.getCurrentFocusedField()).toBe(set1.children.get('ident'));
        expect(await flashLooks(unit)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it('D-> during the start-up does nothing (a call: as NRST does nothing then; review focus 2 of the plan)', async () => {
        const {unit} = await startedUnit();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        const before = unit.screen.text();
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(DirectToPage);
        expect(unit.screen.text()).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor on, the outer knob never leaves the page: on a default and on a blank field it does nothing', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        await dto(unit);
        const page = mainPage(unit).getPage();
        for (const clicks of [1, -1, 2, -2]) {
            unit.panel.outer(clicks);
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBe(page);
            await expectDefault(unit, 'KLO');
        }
        unit.panel.clr();
        await unit.ticks();
        for (const clicks of [1, -1, 2, -2]) {
            unit.panel.outer(clicks);
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBe(page);
            await expectBlank(unit);
        }
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(unit.errors).toEqual([]);
    });

    it('the outer knob moves within an open entry and stops at both ends', async () => {
        const {unit} = await dtoUnit();
        await showPage(unit, 'SET', 2);
        await dto(unit);
        unit.panel.inner(1);
        await unit.ticks(2);
        unit.panel.outer(7);
        await unit.ticks();
        expect(pageMask(unit)[2]).toBe('....UUUUI.......');
        unit.panel.outer(-7);
        await unit.ticks();
        expect(pageMask(unit)[2]).toBe('....IUUUU.......');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
    });

    it('the inner knob starts an entry at the SET 5 character over a default, and CLR then blanks the field', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        await dto(unit);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[2]).toBe(fieldRow('ADAME'));
        expect(pageMask(unit)[2]).toBe('....IUUUU.......');
        unit.panel.clr();
        await unit.ticks();
        await expectBlank(unit);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(unit.errors).toEqual([]);
    });

    it('NRST drops the page: CLR on the menu returns to the page beneath with its cursor', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        unit.panel.crsr();
        await unit.ticks();
        const vor1 = mainPage(unit).getPage();
        await dto(unit);
        unit.panel.nrst();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(vor1);
        expect(vor1.isCursorActive()).toBe(true);
        expect(unit.errors).toEqual([]);
    });
});

describe('the active user waypoint deleted on OTH 4 (review focus 5 of the plan)', () => {
    it('nothing throws: the status column, NAV 1 and the engine go on, and D-> still works', async () => {
        const {unit, props} = await dtoUnit();
        const wpt: Facility = addUserWaypoint(props, 'MYWPT', 47.2, 8.1);
        await unit.ticks();
        directTo(props, here(props), wpt);
        await unit.ticks(2 * CALC_TICK);
        await showPage(unit, 'OTH', 4);
        await unit.ticks();
        //OTH 4 refuses to delete the active waypoint; another instrument can still remove it from the repository
        props.facilityRepository.remove(wpt.icaoStruct);
        await unit.ticks(2 * CALC_TICK);
        let found = false;
        props.facilityRepository.forEach(f => found = found || f.icaoStruct.ident === 'MYWPT');
        expect(found).toBe(false);
        expect(unit.screen.text()[1].substring(0, 6)).toBe('MYWPT ');
        await showPage(unit, 'NAV', 1);
        await unit.ticks(2 * CALC_TICK);
        expect(pageRows(unit)[0]).toBe('       \u0110\u25B6 MYWPT ');
        clearMessages(props);
        await dto(unit);
        await expectDefault(unit, 'MYWPT');
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(unit.errors).toEqual([]);
    });
});

describe('keyboard mode on the Direct To page', () => {
    it('an ident typed on the PC keyboard into the field, then Enter twice: the approval, then NAV 1', async () => {
        const {unit, props} = await dtoUnit();
        await showPage(unit, 'SET', 2);
        await dto(unit);
        unit.panel.keyboard();
        await unit.ticks();
        expect(statusRow3(unit)).toBe('*KYBD*');
        unit.panel.type('ADAME');
        await unit.ticks(2);
        expect(pageRows(unit)[2]).toBe(fieldRow('ADAME'));
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(activeIdent(props)).toBe('ADAME');
        expect(unit.errors).toEqual([]);
    });
});

describe('the cursor of the Direct To page (the trainer, 2026-12-07, report-direct-to-cursor.md)', () => {
    it('a blank field from NAV 1 with nothing active: dashes over the underline that flash, *CRSR*, no Ent prompt (section 1)', async () => {
        const {unit} = await dtoUnit();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        await dto(unit);
        await expectBlank(unit);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR on a default turns the cursor off: the default is dropped, steady dashes, DIR (section 3 a)', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        await dto(unit);
        await expectDefault(unit, 'KLO');
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        await expectCursorOff(unit);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR on a blank field turns the cursor off: steady dashes, DIR (section 3 b)', async () => {
        const {unit} = await dtoUnit();
        await dto(unit);
        unit.panel.crsr();
        await unit.ticks();
        await expectCursorOff(unit);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR during a typed entry turns the cursor off: the typed letters are dropped, steady dashes, DIR (section 3 c)', async () => {
        const {unit} = await dtoUnit();
        await dto(unit);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[2]).toBe(fieldRow('ADAME'));
        unit.panel.crsr();
        await unit.ticks();
        await expectCursorOff(unit);
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor off CLR, ENT and D-> do nothing; ENT starts no Direct To also after a default (section 4)', async () => {
        const {unit, props} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        await dto(unit);
        const page = mainPage(unit).getPage();
        unit.panel.crsr();
        await unit.ticks();
        for (const press of [() => unit.panel.clr(), () => unit.panel.ent(), () => unit.panel.directTo(), () => unit.panel.clr(), () => unit.panel.ent()]) {
            press();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBe(page);
            await expectCursorOff(unit);
        }
        expect(activeIdent(props)).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    // MSG: the KLN 89 trainer, 2026-12-31. It ignored NRST and ALT there, taken for a defect of it (decisions.md, #718)
    it.each([
        ['MSG', pressKeys('msg', 'msg')], ['NRST', pressKeys('nrst', 'clr')], ['ALT', pressKeys('alt', 'alt', 'alt')],
    ])('with the cursor off %s drops the page, and the page beneath shows after it', async (_, cover) => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        await dto(unit);
        unit.panel.crsr();
        await expectCursorOff(unit);
        await cover(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor off ENT leaves an active Direct To alone (a call: it follows from ENT doing nothing, section 4; the trainer showed ENT there only with nothing active)', async () => {
        const {unit, props} = await dtoUnit(KLO_LAST());
        directTo(props, here(props), testFacility('BAE', 'V'));
        await unit.ticks(CALC_TICK);
        clearMessages(props);
        await showPage(unit, 'VOR', 1);
        await dto(unit);
        const page = mainPage(unit).getPage();
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(page);
        await expectCursorOff(unit);
        expect(activeIdent(props)).toBe('BAE');
        expect(unit.errors).toEqual([]);
    });

    it('the default dropped at CRSR stays dropped: CRSR, CRSR, ENT on the blank field cancels the Direct To and pops the page (sections 3 and 4; 3-35)', async () => {
        const {unit, props} = await dtoUnit(KLO_LAST());
        directTo(props, here(props), testFacility('BAE', 'V'));
        await unit.ticks(CALC_TICK);
        clearMessages(props);
        await showPage(unit, 'VOR', 1);
        const vor1 = mainPage(unit).getPage();
        await dto(unit);
        await expectDefault(unit, 'KLO');
        unit.panel.crsr();
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(activeIdent(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBe(vor1);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR turns the cursor back on, on a blank flashing field: the default does not come back; one CLR then leaves (section 4)', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        const vor1 = mainPage(unit).getPage();
        await dto(unit);
        unit.panel.crsr();
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        await expectBlank(unit);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(vor1);
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor off the knobs close the page and act on NAV 1 beneath: inner right NAV 2, outer right FPL 0, outer left ACT (section 4)', async () => {
        const {unit} = await dtoUnit();
        for (const [turn, id] of [
            [() => unit.panel.inner(1), 'NAV 2 '],
            [() => unit.panel.outer(1), 'FPL 0 '],
            [() => unit.panel.outer(-1), 'ACT   '],
        ] as [() => void, string][]) {
            await showPage(unit, 'NAV', 1);
            await dto(unit);
            unit.panel.crsr();
            await unit.ticks();
            turn();
            await unit.ticks();
            expect(mainPage(unit).getPage()).not.toBeInstanceOf(DirectToPage);
            expect(statusRow3(unit)).toBe(id);
        }
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor off the knobs close the page and act on VOR 1 beneath: VOR 2, NDB 1, APT 1; turning back shows VOR 1, not the Direct To page (sections 4 and 5)', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        for (const [turn, back, type] of [
            [() => unit.panel.inner(1), () => unit.panel.inner(-1), Vor2Page],
            [() => unit.panel.inner(-1), () => unit.panel.inner(1), Vor2Page],
            [() => unit.panel.outer(1), () => unit.panel.outer(-1), Ndb1Page],
            [() => unit.panel.outer(-1), () => unit.panel.outer(1), Apt1Page],
        ] as [() => void, () => void, abstract new (...args: any[]) => unknown][]) {
            await showPage(unit, 'VOR', 1);
            await dto(unit);
            unit.panel.crsr();
            await unit.ticks();
            turn();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(type);
            back();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
            expect(pageRows(unit)[0].substring(0, 6)).toBe(' KLO  ');
            expect(statusRow3(unit)).toBe('VOR 1 ');
        }
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor off the pulled inner knob closes the page and scans VOR 1 beneath, either way (section 6)', async () => {
        const {unit} = await dtoUnit(KLO_LAST());
        await showPage(unit, 'VOR', 1);
        const vor1 = mainPage(unit).getPage();
        await dto(unit);
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.pullScan();
        await unit.ticks();
        await expectCursorOff(unit);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBe(vor1);
        expect(pageRows(unit)[0].substring(0, 6)).toBe(' TRA  ');
        //And counter-clockwise, the knob still pulled: back to KLO
        await dto(unit);
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBe(vor1);
        expect(pageRows(unit)[0].substring(0, 6)).toBe(' KLO  ');
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor on the pulled inner knob types into the field as the pushed one (the design of session 8a)', async () => {
        const {unit} = await dtoUnit();
        await dto(unit);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2]).toBe(fieldRow('ADAME'));
        //Counter-clockwise, on a new entry: the character before the SET 5 character
        unit.panel.clr();
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2].substring(4, 5)).toBe('9');
        expect(pageMask(unit)[2].substring(4, 5)).toBe('I');
        expect(unit.errors).toEqual([]);
    });
});

/*
 * Direct To and ACTIVATE in OBS mode (KLN 89 4-39, 4-40, figure 4-123; design of session 13, section 7.2; the KLN 89
 * trainer, 2026-12-08, report-session-13-obs.md, section 7). Every expected course is computed here (harness/geo.ts),
 * with the variation the test sets, never by the unit's code.
 */
describe('Direct To and ACTIVATE in OBS mode (4-39, 4-40; the trainer, 2026-12-08, section 7)', () => {
    const ACTIVATE_TITLE = '  ACTIVATE:     ';
    const DEG = '\u00B0';
    /** The Direct To symbol, two cells: the glyphs direct-to and active-arrow (docs/font.md) */
    const DIRECT_TO_SYMBOL = '\u0110\u25B6';
    /** BAE as navdata.ts gives it, with its published variation 2 E (the sim's -2, west positive) */
    const BAE = {lat: 43 + 7.01 / 60, lon: -(88 + 17.06 / 60), eastVariation: 2};
    /** KLO as navdata.ts gives it, with its published variation 3 E */
    const KLO = {lat: 47 + 27.42 / 60, lon: 8 + 32.73 / 60, eastVariation: 3};
    /** The model's variation of the ACTIVATE test, east positive: 5 W everywhere */
    const MODEL = -5;

    afterEach(() => {
        coreSimEnv().magvar = () => 0;
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
    });

    /** The true course at the target of the great circle from `from`, its final course */
    function courseAt(from: Position, target: Position): number {
        return (fromTo(target, from).bearing + 180) % 360;
    }

    /** A true course as the unit shows it in the mode field: magnetic by the east variation, three digits zero padded */
    function course3(trueDeg: number, eastVariation: number): string {
        return String(Math.round((((trueDeg - eastVariation) % 360) + 360) % 360) % 360).padStart(3, '0');
    }

    /**
     * The cross-track distance of a position from the great circle through the waypoint with the true course there, NM,
     * unsigned, on the sim's earth
     */
    function crossTrack(wpt: Position, courseTrue: number, position: Position): number {
        const {bearing, nm} = fromTo(wpt, position, SIM_EARTH_NM);
        return Math.abs(Math.asin(Math.sin(nm / SIM_EARTH_NM) * Math.sin((bearing - courseTrue) * Math.PI / 180)) * SIM_EARTH_NM);
    }

    /** Cells 3 to 5 of status row 2: the mode field */
    function modeText(unit: HeadlessUnit): string {
        return unit.screen.text()[2].substring(3, 6);
    }

    /**
     * A Direct To to the user waypoint OBSWP at the bearing and distance from the aircraft, two calculation ticks, OBS
     * pressed on the page shown and no message listed. Returns OBSWP's position
     */
    async function obsOn(unit: HeadlessUnit, props: PageProps, bearing: number = 9, nm: number = 30): Promise<Position> {
        const target = destination(here(props), bearing, nm);
        directTo(props, here(props), addUserWaypoint(props, 'OBSWP', target.lat, target.lon));
        await unit.ticks(2 * CALC_TICK);
        unit.panel.obs();
        await unit.ticks();
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        return target;
    }

    it('each D-> toggles DIRECT TO: and ACTIVATE: (cells 9 to 17), also with the cursor off; the rest of the page stays', async () => {
        const {unit, props} = await dtoUnit();
        await obsOn(unit, props);
        await dto(unit);
        const page = mainPage(unit).getPage();
        expect(pageRows(unit)).toEqual([TITLE, BLANK, fieldRow('OBSWP'), BLANK]);
        await dto(unit);
        expect(pageRows(unit)).toEqual([ACTIVATE_TITLE, BLANK, fieldRow('OBSWP'), BLANK]);
        expect(pageMask(unit)[0]).toBe(PLAIN);
        expect(pageMask(unit)[2]).toMatch(/^\.{4}(IIIII|BBBBB)\.{7}$/);
        await dto(unit);
        expect(pageRows(unit)[0]).toBe(TITLE);
        await dto(unit);
        expect(pageRows(unit)[0]).toBe(ACTIVATE_TITLE);
        //With the cursor off D-> still toggles (the trainer, q7-act-off-dto)
        unit.panel.crsr();
        await unit.ticks();
        expect(statusRow3(unit)).toBe('DIR   ');
        await dto(unit);
        expect(pageRows(unit)).toEqual([TITLE, BLANK, fieldRow(DASHES), BLANK]);
        await dto(unit);
        expect(pageRows(unit)).toEqual([ACTIVATE_TITLE, BLANK, fieldRow(DASHES), BLANK]);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(unit.errors).toEqual([]);
    });

    it('ENT on the default sets the course to the direct path\'s course at the waypoint and shows NAV 1, no scratchpad (4-39, #370)', async () => {
        const {unit, props} = await dtoUnit();
        //Far enough that the course at the waypoint differs from the bearing at the aircraft by some degrees
        const target = await obsOn(unit, props, 70, 300);
        //The cursor is on the course after OBS: turn it 5 degrees off the path
        unit.panel.inner(5);
        await unit.ticks();
        const course = courseAt(here(props), target);
        expect(Math.abs(props.modeController.getObsTrue() - course - 5)).toBeLessThan(1);
        await dto(unit);
        expect(pageRows(unit)).toEqual([TITLE, BLANK, fieldRow('OBSWP'), BLANK]);
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(activeIdent(props)).toBe('OBSWP');
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(Math.abs(course - fromTo(here(props), target).bearing)).toBeGreaterThan(3);
        expect(props.modeController.getObsTrue()).toBeCloseTo(course, 1);
        expect(modeText(unit)).toBe(course3(course, 0));
        expect(Math.abs(props.memory.nav.xtkToActive!)).toBeLessThan(0.05);
        expect(statusRow3(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('ENT on ACTIVATE: makes a VOR outside FPL 0 active, keeps the true course and measures the deviation through it; the mode field converts it by the VOR\'s 2 E (#154, #425)', async () => {
        coreSimEnv().magvar = () => MODEL;
        const {unit, props} = await dtoUnit({[`${KEY}lastVor`]: icaoV2(testFacility('BAE', 'V'))});
        //The aircraft 30 NM south-south-west of BAE, the user waypoint OBSWP 25 NM north-west of it
        const start = destination(BAE, 200, 30);
        moveAircraft(start.lat, start.lon);
        await unit.ticks(2 * CALC_TICK);
        await showPage(unit, 'VOR', 1);
        const target = await obsOn(unit, props, 300, 25);
        const course = courseAt(here(props), target);
        expect(props.modeController.getObsTrue()).toBeCloseTo(course, 1);
        expect(modeText(unit)).toBe(course3(course, MODEL));
        const obsTrue = props.modeController.getObsTrue();
        await dto(unit);
        await dto(unit);
        expect(pageRows(unit)).toEqual([ACTIVATE_TITLE, BLANK, fieldRow('BAE'), BLANK]);
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(activeIdent(props)).toBe('BAE');
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(-1);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(props.modeController.getObsTrue()).toBe(obsTrue);
        expect(modeText(unit)).toBe(course3(course, BAE.eastVariation));
        const xtk = crossTrack(BAE, course, here(props));
        expect(xtk).toBeGreaterThan(10);
        expect(Math.abs(props.memory.nav.xtkToActive!)).toBeCloseTo(xtk, 1);
        expect(statusRow3(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('ENT on ACTIVATE: makes a waypoint of FPL 0 active with the true course kept, the plan\'s copy of it (the trainer, q11-act1b)', async () => {
        const {unit, props} = await dtoUnit();
        const a = destination(here(props), 0, 10);
        const b = destination(here(props), 10, 30);
        const c = destination(here(props), 30, 50);
        setFlightplan(props, 0, [
            addUserWaypoint(props, 'WPA', a.lat, a.lon),
            addUserWaypoint(props, 'WPB', b.lat, b.lon),
            addUserWaypoint(props, 'WPC', c.lat, c.lon),
        ]);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBeGreaterThanOrEqual(0);
        unit.panel.obs();
        await unit.ticks();
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        const obsTrue = props.modeController.getObsTrue();
        await dto(unit);
        await dto(unit);
        unit.panel.clr();
        await unit.ticks();
        await typeIdent(unit, 'WPC', ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(activeIdent(props)).toBe('WPC');
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        expect(props.modeController.getObsTrue()).toBe(obsTrue);
        expect(Math.abs(props.memory.nav.xtkToActive!)).toBeCloseTo(crossTrack(c, obsTrue, here(props)), 1);
        expect(unit.errors).toEqual([]);
    });

    for (const activate of [false, true]) {
        it(`ENT on a blank ${activate ? 'ACTIVATE:' : 'DIRECT TO:'} field closes the page and changes nothing (#496; the trainer, q7-act-blank-ent)`, async () => {
            const {unit, props} = await dtoUnit();
            await obsOn(unit, props);
            //The course turned 3 degrees off the path, so that the deviation is not 0
            unit.panel.inner(3);
            await unit.ticks(2 * CALC_TICK);
            const obsTrue = props.modeController.getObsTrue();
            const xtk = props.memory.nav.xtkToActive!;
            expect(Math.abs(xtk)).toBeGreaterThan(1);
            const beneath = mainPage(unit).getPage();
            await dto(unit);
            if (activate) {
                await dto(unit);
                expect(pageRows(unit)[0]).toBe(ACTIVATE_TITLE);
            }
            unit.panel.clr();
            await unit.ticks();
            expect(pageRows(unit)[2]).toBe(fieldRow(DASHES));
            unit.panel.ent();
            await unit.ticks(2 * CALC_TICK);
            expect(mainPage(unit).getPage()).toBe(beneath);
            expect(activeIdent(props)).toBe('OBSWP');
            expect(props.modeController.isObsModeActive()).toBe(true);
            expect(props.modeController.getObsTrue()).toBe(obsTrue);
            expect(props.memory.nav.xtkToActive).toBeCloseTo(xtk, 3);
            expect(unit.errors).toEqual([]);
        });
    }

    describe('with the course read from the indicator (4-39, figure 4-123, C-1)', () => {
        /** OBS mode on a Direct To to OBSWP with VOR 1 showing KLO, the indicator driven by the GPS at 123 degrees */
        async function indicatorUnit(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
            const {unit, props} = await dtoUnit(KLO_LAST());
            await showPage(unit, 'VOR', 1);
            await obsOn(unit, props);
            const sim = coreSimEnv().sim;
            sim.set('GPS DRIVES NAV1', 'bool', true);
            sim.set('Nav OBS:1', 'degrees', 123);
            await unit.ticks(CALC_TICK);
            expect(modeText(unit)).toBe('123');
            return {unit, props};
        }

        it('a Direct To leaves the course and shows D>CRS / the direct course at the waypoint by its variation in the scratchpad', async () => {
            const {unit, props} = await indicatorUnit();
            await dto(unit);
            unit.panel.ent();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
            expect(activeIdent(props)).toBe('KLO');
            //KLO's course at the aircraft's position, magnetic by KLO's published 3 E, not the 123 read
            const crs = course3(courseAt(here(props), KLO), KLO.eastVariation);
            expect(crs).not.toBe('123');
            //The cells of the trainer's program: a blank before the symbol, the course blank-padded (design of session 17,
            //section 11)
            expect(scratchpad(unit)).toEqual([` ${DIRECT_TO_SYMBOL}CRS`, ` ${String(Number(crs)).padStart(3, ' ')}${DEG} `]);
            expect(unit.screen.mask().slice(2).map(row => row.substring(0, 6))).toEqual(['IIIIII', 'IIIIII']);
            //The course stays the one read, laid through KLO
            expect(props.modeController.getObsMag()).toBeCloseTo(123, 6);
            await unit.ticks(SCRATCHPAD_TICKS);
            expect(modeText(unit)).toBe('123');
            expect(statusRow3(unit)).toBe('NAV 1 ');
            expect(unit.errors).toEqual([]);
        });

        //The KLN 90B's Super NAV 5 hid it (#732); the status column of NAV 4 shows the scratchpad like any other
        it('shows D>CRS over the course on NAV 4 too, to which the Direct To returns (#728, #732)', async () => {
            const {unit, props} = await indicatorUnit();
            unit.panel.crsr(); //Off the ident of VOR 1, so that the knobs turn the pages
            await showPage(unit, 'NAV', 4);
            await dto(unit);
            unit.panel.ent();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
            //The default is the active OBSWP, which obsOn puts at a bearing of 9 degrees
            expect(activeIdent(props)).toBe('OBSWP');
            expect(scratchpad(unit)).toEqual([` ${DIRECT_TO_SYMBOL}CRS`, `   9${DEG} `]);
            expect(unit.errors).toEqual([]);
        });

        it('ACTIVATE leaves the course and shows no scratchpad', async () => {
            const {unit, props} = await indicatorUnit();
            await dto(unit);
            await dto(unit);
            unit.panel.ent();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
            expect(activeIdent(props)).toBe('KLO');
            expect(props.modeController.getObsMag()).toBeCloseTo(123, 6);
            expect(modeText(unit)).toBe('123');
            expect(statusRow3(unit)).toBe('NAV 1 ');
            expect(unit.errors).toEqual([]);
        });
    });

    it('a page in ACTIVATE: goes back to DIRECT TO: when the mode changes to Leg, and D-> then keeps it', async () => {
        const {unit, props} = await dtoUnit();
        await obsOn(unit, props);
        await dto(unit);
        await dto(unit);
        const page = mainPage(unit).getPage();
        expect(pageRows(unit)[0]).toBe(ACTIVATE_TITLE);
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(pageRows(unit)[0]).toBe(TITLE);
        await dto(unit);
        expect(pageRows(unit)[0]).toBe(TITLE);
        expect(unit.errors).toEqual([]);
    });
});

// The Direct To cancels APR ACTV (5-4, step 5; design of session 18, section 9a), as the KLN 90B's page does by
// ModeController.deactivateApproach: the mode goes back to ARM and the scale ramps to 1.0 NM. The modes are reached by the
// controller's own calculation ticks: ARM within 30 NM of the approach's airport, ACTV 2 NM before the FAF, heading to
// it, with the FAF active and integrity. A Direct To in ARM leaves the mode alone: the controller arms the approach by
// itself while it is loaded and the aircraft is within 30 NM
describe('the Direct To and the approach modes (5-4; design of session 18, section 9a)', () => {
    /**
     * FPL 0 `BAE [UGi UGf RW23m UGh] KUGN` (KUGN NDB 23 by the UG transition), the aircraft 1.95 NM before the FAF UG
     * on the extended final course, standing; a Direct To to the plan's UGf set on the engine, so that the FAF is active.
     * Then calculation ticks: the controller arms the approach
     */
    async function armedBeforeFaf() {
        const world = approachWorld();
        const final = fromTo(world.ug, world.rw23).bearing;
        const gate = destination(world.ug, (final + 180) % 360, 1.95);
        const {unit, props} = await dtoUnit({}, {facilities: [...testDatabase(), ...world.facilities], position: gate});
        setFlightplan(props, 0, [world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        await unit.ticks(CALC_TICK);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(gate), 2);
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG); // The precondition: armed by the controller
        return {unit, props, world, final, gate};
    }

    /** The aircraft moves in 1 s from 0.05 NM behind onto the point at 120 kt on the true track, then 1 s more */
    async function flyOnto(unit: HeadlessUnit, to: Position, trackTrue: number): Promise<void> {
        const sim = coreSimEnv().sim;
        sim.set('GROUND VELOCITY', 'knots', 120);
        const from = destination(to, (trackTrue + 180) % 360, 0.05);
        moveAircraft(from.lat, from.lon);
        await unit.advance(1000);
        moveAircraft(to.lat, to.lon);
        await unit.advance(1000);
    }

    /** D->, BAE typed, ENT and the approval's ENT: a Direct To to the plan's BAE, away from the FAF */
    async function directToBae(unit: HeadlessUnit): Promise<void> {
        await dto(unit);
        await typeIdent(unit, 'BAE', ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks();
    }

    afterEach(() => {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
    });

    it('from APR ACTV returns the mode to ARM, and the scale ramps to 1.0 NM and stays there', async () => {
        const {unit, props, final, gate} = await armedBeforeFaf();
        await flyOnto(unit, gate, final);
        // 5 s for the scale to reach the law of ACTV: 0.30 + 0.35 x 1.95 NM (the design of 2026-12-29, 5.3)
        await unit.ticks(6 * CALC_TICK);
        expect(props.memory.nav.navmode).toBe(NavMode.APR_LEG); // The precondition: activated by the controller
        expect(props.memory.nav.xtkScale).toBeCloseTo(0.9825, 3);
        await directToBae(unit);
        expect(activeIdent(props)).toBe('BAE');
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        // No jump to 1.0: the ramp of 30 s, at most the display tick of the ENT into it (5.2)
        const from = props.memory.nav.xtkScale;
        expect(from).toBeCloseTo(0.9825, 2);
        await unit.ticks(15 * CALC_TICK);
        expect(props.memory.nav.xtkScale).toBeGreaterThan(from);
        expect(props.memory.nav.xtkScale).toBeLessThan(1);
        await unit.ticks(15 * CALC_TICK);
        expect(props.memory.nav.xtkScale).toBe(1);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(props.memory.nav.xtkScale).toBe(1);
        expect(unit.errors).toEqual([]);
    });

    it('in ARM leaves the mode armed', async () => {
        const {unit, props} = await armedBeforeFaf();
        await directToBae(unit);
        expect(activeIdent(props)).toBe('BAE');
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
    });
});

// The Direct To around an approach (design of session 19a, section 9; the KLN 89 trainer, 2026-12-10,
// report-session-19a-approaches.md, sections 1 and 5). FPL 0 holds KUGN NDB 23 by the UG transition, `UGi UGf RW23m UGh`
// at the indices 0 to 3, the trainer's plan. The use page itself is ApproachWaypointUsePage.test.ts's
describe('the Direct To around an approach (design of session 19a, section 9)', () => {
    /** The index of UGf, the FAF, and of RW23m, the MAP */
    const FAF_IDX = 1;
    const MAP_IDX = 2;

    /** A unit at the position whose FPL 0 holds KUGN NDB 23, after a calculation tick */
    async function approachUnit(position: (w: ReturnType<typeof approachWorld>) => Position) {
        const world = approachWorld();
        const {unit, props} = await dtoUnit({}, {facilities: [...testDatabase(), ...world.facilities], position: position(world)});
        await setApproach(props, world.kugn, 'NDB 23', 'UG');
        await unit.ticks(CALC_TICK);
        return {unit, props, world};
    }

    /** A Direct To to the leg of FPL 0 at the index, from the point given, and two calculation ticks */
    async function activate(unit: HeadlessUnit, props: PageProps, from: Position, index: number): Promise<void> {
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(from), index);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(index);
    }

    /** Spies on the use page: whether it was asked */
    function spyAsk() {
        return vi.spyOn(ApproachWaypointUsePage, 'ask');
    }

    it('no use page from FPL 0\'s row on UGf: the default UGf with its suffix, and one ENT flies it (the trainer, section 1, q1-h-dto-ent-3)', async () => {
        const {unit, props} = await approachUnit(w => destination(w.ug, 180, 40));
        await showPage(unit, 'FPL', 0);
        //The engine flies the nearest leg, to RW23m: CRSR puts the cursor on the label beside UGf, and the outer knob
        //counter-clockwise goes up to the row of UGf
        unit.panel.crsr();
        await unit.ticks();
        for (let i = 0; i < 10 && mainPage(unit).getPage().shownFplIdx() !== FAF_IDX; i++) {
            unit.panel.outer(-1);
            await unit.ticks();
        }
        expect(mainPage(unit).getPage().shownFplIdx()).toBe(FAF_IDX);
        const ask = spyAsk();
        await dto(unit);
        //The default with its suffix, in reverse video over cells 11 to 15 (the trainer, section 1, q1-h-dto-from-ugf-2)
        const looks = await flashLooks(unit);
        expect(looks.text[2].substring(7)).toBe(fieldRow('UGf'));
        expect(looks.lit[2].substring(7)).toBe(fieldMask('I'));
        unit.panel.ent();
        await unit.ticks();
        expect(ask).not.toHaveBeenCalled();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(FAF_IDX);
        expect(unit.errors).toEqual([]);
    });

    it('no use page from an ACT page: the scanned UGf is flown (a call of the design: the default names its copy)', async () => {
        const {unit, props, world} = await approachUnit(w => destination(w.ug, 180, 40));
        await activate(unit, props, destination(world.ug, 180, 40), 0);
        //ACT from NAV 1 by the outer knob to the left, then the pulled inner knob to the next waypoint of FPL 0
        await showPage(unit, 'NAV', 1);
        unit.panel.outer(-1);
        await unit.ticks();
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage().shownFplIdx()).toBe(FAF_IDX);
        const ask = spyAsk();
        await dto(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(ask).not.toHaveBeenCalled();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(FAF_IDX);
        expect(unit.errors).toEqual([]);
    });

    it('no use page from NAV 4\'s scan: the scanned UGf is flown (a call of the design: the default names its copy)', async () => {
        const {unit, props} = await approachUnit(w => destination(w.ug, 180, 40));
        await showPage(unit, 'NAV', 4);
        unit.panel.pullScan();
        for (let i = 0; i < 10 && mainPage(unit).getPage().shownFplIdx() !== FAF_IDX; i++) {
            unit.panel.inner(1);
            await unit.ticks();
        }
        expect(mainPage(unit).getPage().shownFplIdx()).toBe(FAF_IDX);
        const ask = spyAsk();
        await dto(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(ask).not.toHaveBeenCalled();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(FAF_IDX);
        expect(unit.errors).toEqual([]);
    });

    it('no use page for the active waypoint\'s default: UGf with its suffix, and the recentering keeps it (a call of the design for the page; the suffix as the default from FPL 0)', async () => {
        const {unit, props, world} = await approachUnit(w => destination(w.ug, 180, 40));
        await activate(unit, props, destination(world.ug, 180, 40), FAF_IDX);
        await showPage(unit, 'SET', 2);
        const ask = spyAsk();
        await dto(unit);
        expect(pageRows(unit)[2]).toBe(fieldRow('UGf'));
        unit.panel.ent();
        await unit.ticks();
        expect(ask).not.toHaveBeenCalled();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(FAF_IDX);
        expect(unit.errors).toEqual([]);
    });

    it('a default whose index FPL 0 no longer holds its waypoint at shows the bare ident: UGf, then RNAV 05 replaces NDB 23 and FF05f lands at its index, UG (a call of the design: defaultSuffix)', async () => {
        const {unit, props, world} = await approachUnit(w => destination(w.ug, 180, 40));
        await activate(unit, props, destination(world.ug, 180, 40), FAF_IDX);
        await showPage(unit, 'SET', 2);
        await dto(unit);
        expect(pageRows(unit)[2]).toBe(fieldRow('UGf'));
        //While the page shows, the approach is replaced: RNAV 05's FAF, FF05, is now the approach leg at the index
        props.memory.flightplans[0].removeProcedure(KLNLegType.APP);
        await setApproach(props, world.kugn, 'RNAV 05', 'LEESR');
        await unit.ticks();
        const leg = props.memory.flightplans[0].getLegs()[FAF_IDX];
        expect(leg.type).toBe(KLNLegType.APP);
        expect(leg.wpt.icaoStruct.ident).toBe('FF05');
        expect(leg.fixType).toBe(KLNFixType.FAF);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2]).toBe(fieldRow('UG'));
        expect(unit.errors).toEqual([]);
    });

    it('a default from a waypoint page names no copy and shows the bare ident: NDB 1 showing UG gives UG (design of session 19a, section 9.2)', async () => {
        const {unit, world} = await approachUnit(w => destination(w.ug, 180, 40));
        await showPage(unit, 'NDB', 1);
        (mainPage(unit).getPage() as Ndb1Page).showWaypoint(world.ug);
        await unit.ticks();
        await dto(unit);
        expect(pageRows(unit)[2]).toBe(fieldRow('UG'));
    });

    it('before the MAP the default is RW23m with its suffix, the MAP itself (the trainer, section 5, q5-dto-before-map-1)', async () => {
        const {unit, props, world} = await approachUnit(w => destination(w.rw23, fromTo(w.ug, w.rw23).bearing + 180, 2.3));
        await activate(unit, props, {lat: world.ug.lat, lon: world.ug.lon}, MAP_IDX);
        expect(props.memory.nav.toFrom).toBe(TO);
        await showPage(unit, 'SET', 2);
        await dto(unit);
        expect(pageRows(unit)[2]).toBe(fieldRow('RW23m'));
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(MAP_IDX);
        expect(unit.errors).toEqual([]);
    });

    it('past the MAP the default is UGh, the copy after the MAP by its index, the first waypoint of the missed approach, and one ENT flies UGh (3-33 rule 4; the trainer, section 5, q5-dto-past-map-1)', async () => {
        const {unit, props, world} = await approachUnit(w => destination(w.rw23, fromTo(w.ug, w.rw23).bearing, 0.8));
        await activate(unit, props, {lat: world.ug.lat, lon: world.ug.lon}, MAP_IDX);
        //The unit does not sequence past the MAP (the fence): the MAP stays active, the aircraft on its FROM side
        expect(props.memory.nav.toFrom).toBe(FROM);
        await showPage(unit, 'SET', 2);
        const ask = spyAsk();
        await dto(unit);
        expect(pageRows(unit)[2]).toBe(fieldRow('UGh'));
        unit.panel.ent();
        await unit.ticks();
        expect(ask).not.toHaveBeenCalled();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(MAP_IDX + 1);
        expect(active.getActiveWpt()?.icaoStruct.ident).toBe('UG');
        expect(active.isDctNavigation()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    // #653: the KLN 89 trainer, 2026-12-31, KUGN NDB 23 and KAUW VOR/D 12, 1 NM past the MAP
    describe('from NAV 4 past the MAP (#653)', () => {
        /** The unit on NAV 4, the inner knob pushed in, RW23m active and passed */
        async function nav4PastMap() {
            const {unit, props, world} = await approachUnit(w => destination(w.rw23, fromTo(w.ug, w.rw23).bearing, 0.8));
            await activate(unit, props, {lat: world.ug.lat, lon: world.ug.lon}, MAP_IDX);
            expect(props.memory.nav.toFrom).toBe(FROM);
            await showPage(unit, 'NAV', 4);
            expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
            return {unit, props};
        }

        it('with the inner knob pushed in the default is UGh, as on every page without a waypoint, and one ENT flies it', async () => {
            const {unit, props} = await nav4PastMap();
            const ask = spyAsk();
            await dto(unit);
            expect(pageRows(unit)[2]).toBe(fieldRow('UGh'));
            unit.panel.ent();
            await unit.ticks();
            expect(ask).not.toHaveBeenCalled();
            const active = props.memory.nav.activeWaypoint;
            expect(active.getActiveFplIdx()).toBe(MAP_IDX + 1);
            expect(active.isDctNavigation()).toBe(true);
            expect(unit.errors).toEqual([]);
        });

        it('with the inner knob pulled out the default is the scan field\'s waypoint, RW23m itself before the first click', async () => {
            const {unit, props} = await nav4PastMap();
            unit.panel.pullScan();
            await unit.ticks();
            await dto(unit);
            expect(pageRows(unit)[2]).toBe(fieldRow('RW23m'));
            unit.panel.ent();
            await unit.ticks();
            expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(MAP_IDX);
            expect(unit.errors).toEqual([]);
        });

        //D-> follows the pull or the push with no display tick of NAV 4 in between; both close the message page (#721), as in the
        //trainer
        it('the knob pushed in under the message page: UGh', async () => {
            const {unit} = await nav4PastMap();
            unit.panel.pullScan();
            await unit.ticks();
            unit.panel.msg();
            await unit.ticks();
            unit.panel.pushScan();
            await dto(unit);
            expect(pageRows(unit)[2]).toBe(fieldRow('UGh'));
            expect(unit.errors).toEqual([]);
        });

        it('the knob pulled out under the message page: RW23m, the scan field\'s first waypoint', async () => {
            const {unit} = await nav4PastMap();
            unit.panel.msg();
            await unit.ticks();
            unit.panel.pullScan();
            await dto(unit);
            expect(pageRows(unit)[2]).toBe(fieldRow('RW23m'));
            expect(unit.errors).toEqual([]);
        });

        //A knob event that no page is told, such as one that answers the power-off prompt over the message page (#711)
        it('NAV 4 follows the position of the knob when D-> asks it, also when it was not told of the pull', async () => {
            const {unit, props} = await nav4PastMap();
            props.hardware.setScanPulled(true);
            await dto(unit);
            expect(pageRows(unit)[2]).toBe(fieldRow('RW23m'));
        });

        it('the knob pushed in again drops the scanned UGf, and the default is UGh', async () => {
            const {unit} = await nav4PastMap();
            unit.panel.pullScan();
            unit.panel.inner(-1);
            await unit.ticks();
            expect(mainPage(unit).getPage().shownFplIdx()).toBe(FAF_IDX);
            unit.panel.pushScan();
            await unit.ticks();
            await dto(unit);
            expect(pageRows(unit)[2]).toBe(fieldRow('UGh'));
            expect(unit.errors).toEqual([]);
        });
    });
});

// The KLN 89 trainer, 2026-12-31: D-> pressed on NAV 4 comes back to NAV 4 as it was; from every other page, one pushed over
// NAV 4 included, the unit goes to NAV 1
describe('the page after a Direct To flown from NAV 4 (#728)', () => {
    /** The unit on NAV 4 with a Direct To to BADAN, the cursor off */
    async function nav4Unit() {
        const {unit, props} = await dtoUnit();
        directTo(props, here(props), testFacility('BADAN'));
        await unit.ticks(2 * CALC_TICK);
        await showPage(unit, 'NAV', 4);
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(Nav4Page);
        return {unit, props, page};
    }

    it('the default: the same NAV 4 shows, its cursor off, and the Direct To is flown', async () => {
        const {unit, props, page} = await nav4Unit();
        const flown = vi.spyOn(props.memory.nav.activeWaypoint, 'directTo');
        await dto(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect(page.isCursorActive()).toBe(false);
        expect(flown).toHaveBeenCalledTimes(1);
        expect(activeIdent(props)).toBe('BADAN');
        expect(unit.errors).toEqual([]);
    });

    it('a typed ident: NAV 4 shows after the ENT of its approval, not the approval\'s page', async () => {
        const {unit, props, page} = await nav4Unit();
        await dto(unit);
        unit.panel.clr();
        await typeIdent(unit, 'ADAME', 2, 11);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks();
        expect(activeIdent(props)).toBe('ADAME');
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('the cursor and the open menu come back', async () => {
        const {unit, props, page} = await nav4Unit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav4.menuOpen).toBe(true);
        await dto(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect([page.isCursorActive(), props.memory.nav4.menuOpen]).toEqual([true, true]);
        expect(unit.errors).toEqual([]);
    });

    //The trainer, 2026-12-31: the layers are back after D-> and ENT, and after D->, CLR, CLR; ALT and MSG keep them hidden
    it.each<[string, ('ent' | 'clr')[]]>([
        ['flown', ['ent']],
        ['left with CLR', ['clr', 'clr']],
    ])('the declutter has ended after a Direct To page %s', async (_name, keys) => {
        const {unit, props, page} = await nav4Unit();
        unit.panel.clr();
        await unit.ticks();
        expect(props.memory.nav4.declutter).toBe(true);
        await dto(unit);
        for (const key of keys) {
            unit.panel[key]();
            await unit.ticks();
        }
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect(props.memory.nav4.declutter).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    //The KLN 89 trainer, 2026-12-31, as D-> does (above)
    it('NRST and CLR end the declutter (#729)', async () => {
        const {unit, props} = await nav4Unit();
        unit.panel.clr();
        unit.panel.nrst();
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(props.memory.nav4.declutter).toBe(false);
    });

    it('NRST over ALT 1 over NAV 4 ends the declutter: the menu then lies over NAV 4 (#729, a call: the trainer was read over NAV 4 itself)', async () => {
        const {unit, props, page} = await nav4Unit();
        unit.panel.clr();
        unit.panel.alt();
        await unit.ticks();
        expect(props.memory.nav4.declutter).toBe(true);
        unit.panel.nrst();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect(props.memory.nav4.declutter).toBe(false);
    });

    //The KLN 89 trainer, 2026-12-31: the scan field alone shows, on the active waypoint
    it('the inner knob pulled on the Direct To page closes the menu of NAV 4 beneath (#721)', async () => {
        const {unit, props, page} = await nav4Unit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        await dto(unit);
        unit.panel.pullScan();
        unit.panel.ent();
        await unit.ticks();
        expect([page.isCursorActive(), props.memory.nav4.menuOpen]).toEqual([false, false]);
        expect(unit.screen.mapText()[3].substring(17)).toBe('BADAN ');
    });

    //The trainer, 2026-12-31: the menu closed, no cursor and the scan field after each of them
    it.each<[string, 'nrst' | 'alt' | 'directTo', ('clr' | 'alt')[]]>([
        ['the NRST menu', 'nrst', ['clr']],
        ['the ALT pages', 'alt', ['alt', 'alt']],
        ['the Direct To page, left with CLR', 'directTo', ['clr', 'clr']],
    ])('the inner knob pulled on %s closes the menu of NAV 4 beneath (#721)', async (_name, open, close) => {
        const {unit, props, page} = await nav4Unit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav4.menuOpen).toBe(true);
        unit.panel[open]();
        await unit.ticks();
        unit.panel.pullScan();
        await unit.ticks();
        for (const key of close) {
            unit.panel[key]();
            await unit.ticks();
        }
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect([page.isCursorActive(), props.memory.nav4.menuOpen]).toEqual([false, false]);
        expect(unit.screen.mapText()[3].substring(17)).toBe('BADAN ');
        expect(unit.errors).toEqual([]);
    });

    //The trainer, 2027-01-01, four runs (D-> twice, NRST, ALT): only the position of the knob when NAV 4 shows again counts
    it('the inner knob pulled and pushed in again on the Direct To page leaves the menu of NAV 4 beneath open (#721)', async () => {
        const {unit, props, page} = await nav4Unit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        await dto(unit);
        unit.panel.pullScan();
        unit.panel.pushScan();
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect([page.isCursorActive(), props.memory.nav4.menuOpen]).toEqual([true, true]);
    });

    it('the inner knob pulled on the message page closes it and the menu of NAV 4 beneath (#721; the trainer)', async () => {
        const {unit, props, page} = await nav4Unit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        unit.panel.msg();
        await unit.ticks();
        unit.panel.pullScan();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage() === null).toBe(true);
        expect([page.isCursorActive(), props.memory.nav4.menuOpen]).toEqual([false, false]);
        expect(unit.screen.mapText()[3].substring(17)).toBe('BADAN ');
    });

    //The KLN 89 trainer, 2026-12-31, two runs each way
    it.each(['pullScan', 'pushScan'] as const)('%s on the message page closes it (#721)', async key => {
        const {unit} = await nav4Unit();
        if (key === 'pushScan') {
            unit.panel.pullScan();
        }
        unit.panel.msg();
        await unit.ticks();
        unit.panel[key]();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage() === null).toBe(true);
    });

    it('ALT keeps the declutter', async () => {
        const {unit, props, page} = await nav4Unit();
        unit.panel.clr();
        for (let i = 0; i < 3; i++) {
            unit.panel.alt();
            await unit.ticks();
        }
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect(props.memory.nav4.declutter).toBe(true);
    });

    it('with the inner knob pulled a typed ident is in the scan field, not the waypoint scanned before', async () => {
        const {unit, props, page} = await nav4Unit();
        setFlightplan(props, 0, ['KLO', 'TRA'].map(ident => testFacility(ident)));
        await unit.ticks(CALC_TICK);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        await dto(unit);
        unit.panel.clr();
        await typeIdent(unit, 'ADAME', 2, 11);
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(activeIdent(props)).toBe('ADAME');
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect(unit.screen.mapText()[3].substring(17)).toBe('ADAME ');
        expect(unit.errors).toEqual([]);
    });

    it('with the inner knob pulled the scan field shows the new active waypoint', async () => {
        const {unit, props, page} = await nav4Unit();
        setFlightplan(props, 0, ['KLO', 'TRA'].map(ident => testFacility(ident)));
        await unit.ticks(CALC_TICK);
        unit.panel.pullScan();
        for (let i = 0; i < 4 && page.shownWaypoint()?.icaoStruct.ident !== 'TRA'; i++) {
            unit.panel.inner(1);
            await unit.ticks();
        }
        await dto(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(activeIdent(props)).toBe('TRA');
        expect(mainPage(unit).getPage() === page).toBe(true);
        expect(unit.screen.mapText()[3].substring(17)).toBe('TRA   ');
        expect(unit.errors).toEqual([]);
    });

    it.each<[string, (unit: HeadlessUnit) => void]>([
        ['the NRST menu', unit => unit.panel.nrst()],
        ['ALT 1', unit => unit.panel.alt()],
    ])('over NAV 4 with %s between them the unit goes to NAV 1', async (_name, press) => {
        const {unit, page} = await nav4Unit();
        press(unit);
        await unit.ticks();
        expect(mainPage(unit).getPage() === page).toBe(false);
        await dto(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(unit.errors).toEqual([]);
    });

    it.each([2, 3])('from NAV %i the unit goes to NAV 1', async pageNumber => {
        const {unit} = await nav4Unit();
        await showPage(unit, 'NAV', pageNumber);
        await dto(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(unit.errors).toEqual([]);
    });
});
