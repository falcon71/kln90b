import {describe, expect, it} from 'vitest';
import {FacilityType, ICAO, UserFacility} from '@microsoft/msfs-sdk';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {COVERS, flashLooks, HOME, mainPage, poweredUnit, pageId, press, pressKeys, scratchpad} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {PageProps} from '../../../src/pages/Page';
import {Set1Page} from '../../../src/pages/Set1Page';
import {Int2Page} from '../../../src/pages/IntPage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {UserWaypointCreationPage} from '../../../src/pages/UserWaypointCreationPage';
import {Usr0Page, Usr1Page, Usr2Page, Usr3Page} from '../../../src/pages/UsrPage';
import {WaypointEditor} from '../../../src/controls/editors/WaypointEditor';
import {expectedRows, SIM_EARTH_NM} from '../../harness/geo';
import {CALC_TICK} from '../../harness/nearest';
import {idents} from '../../harness/flightplan';
import {activeIdent} from '../../harness/navigation';
import {DuplicateWaypointPage} from '../../../src/pages/DuplicateWaypointPage';
import {coreSimEnv} from '@klncore/testing/sim/install';

const D = '\u00B0';
const KEY = 'KLN89.TEST.profile_1.';
const PLAIN = '.'.repeat(16);
/** The dot column of the page bar over USR, the fifth type: 1 + 4 * 15 */
const USR_BAR = 61;

/** The stored user waypoint, which the USR type shows before every test's field entry */
const ZQA = {lat: 47 + 10 / 60, lon: 8 + 20 / 60};
const ZQE = ICAO.value('U', USER_WAYPOINT, '', 'ZQE');

const USR0_ZQE = [' ZQE   USR at:  ', ' User Pos L/L?  ', ' User Pos R/D?  ', ' Present Pos?   '];
const TEMPLATE = [`   _ __${D}__.__'  `, `   ____${D}__.__'  `, `>---${D}To ----nm  `];
const RD_FORM = [' Ref:    _____  ', ` Rad:   ___._${D}  `, ' Dis:  ___._nm  '];
const NO_MATCHING = ['  No Matching   ', '   Waypoint     ', ' '.repeat(16)];

const ON_LL = [PLAIN, '.UUUUUUUUUUUUU..', PLAIN, PLAIN];
const ON_PRESENT = [PLAIN, PLAIN, PLAIN, '.UUUUUUUUUUUU...'];
const ON_LATITUDE = [PLAIN, '...UUUUUUUUUUU..', PLAIN, PLAIN];
const ON_LONGITUDE = [PLAIN, PLAIN, '...UUUUUUUUUUU..', PLAIN];
const ON_REF = [PLAIN, '.........UUUUU..', PLAIN, PLAIN];
const ON_RAD = [PLAIN, PLAIN, '........UUUUUU..', PLAIN];
const ZQF = ICAO.value('U', USER_WAYPOINT, '', 'ZQF');

/** An untyped ident field that starts the creation: where it is, and what its page shows after an approval */
interface FieldCase {
    name: string;
    /** Boots with the extra storage, then shows the field's page with the cursor on the field */
    storage: Record<string, string>;
    open: (unit: HeadlessUnit) => Promise<void>;
    page: Function;
    row: number;
    column: number;
    /** The page's rows once the waypoint was approved at the position given as rows 2 and 3 of USR 1 */
    approvedRows: (ident: string, latRow: string, lonRow: string) => (string | null)[];
    /** The cursor's cells once the waypoint was approved */
    approvedCursor: string[];
    /** The field, on its page shown */
    editor: (unit: HeadlessUnit) => WaypointEditor;
}

const SET1: FieldCase = {
    name: 'SET 1',
    storage: {},
    open: async unit => {
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
    },
    page: Set1Page,
    row: 0,
    column: 16,
    approvedRows: (ident, latRow, lonRow) => [`INIT POS:${ident.padEnd(5, ' ')}  `, latRow, lonRow, '           Ok?  '],
    approvedCursor: ['r3 18-20'],
    editor: unit => (mainPage(unit).getPage() as Set1Page).children.get('ident') as WaypointEditor,
};

const INT2: FieldCase = {
    name: 'INT 2',
    storage: {[KEY + 'lastInt']: icaoV2(testFacility('BADAN', 'W'))},
    open: async unit => {
        await showPage(unit, 'INT', 2);
        await unit.ticks(2);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
    },
    page: Int2Page,
    row: 1,
    column: 16,
    approvedRows: ident => [null, ` Ref:    ${ident.padEnd(5, ' ')}  `, null, null],
    approvedCursor: ['r1 16-20'],
    editor: unit => (mainPage(unit).getPage() as Int2Page).children.get('reference') as WaypointEditor,
};

const FIELDS = [SET1, INT2];

/** The page area's mask of the lit tick of the flash: a prompt under the cursor goes dark as a whole on the dark tick */
async function litMask(unit: HeadlessUnit): Promise<string[]> {
    return (await flashLooks(unit)).lit.map(row => row.substring(7));
}

/** The cells the cursor underlines on the lit tick: `r<row> <first>-<last>` */
async function cursorCells(unit: HeadlessUnit): Promise<string[]> {
    const lit = (await flashLooks(unit)).lit;
    const runs: string[] = [];
    lit.forEach((row, index) => {
        for (const match of row.matchAll(/U+/g)) {
            runs.push(`r${index} ${match.index}-${match.index! + match[0].length - 1}`);
        }
    });
    return runs;
}

/**
 * The field's entry is closed (no approval or creation awaited), and in keyboard mode it takes a key: T, the first
 * cell of TRA, which neither field shows before
 */
async function expectFieldTakesKey(unit: HeadlessUnit, field: FieldCase): Promise<void> {
    expect(field.editor(unit).isEntered).toBe(false);
    unit.panel.keyboard();
    unit.panel.type('T');
    await unit.ticks(2);
    expect(unit.screen.text()[field.row].charAt(field.column)).toBe('T');
    expect(field.editor(unit).isEntered).toBe(true);
}

function zqe(props: PageProps): UserFacility | null {
    return (props.facilityRepository.get(ZQE) ?? null) as UserFacility | null;
}

function userWaypointCount(props: PageProps): number {
    return props.facilityRepository.size([FacilityType.USR]);
}

/**
 * A powered unit with fix at HOME, SET 5 at A, ZQA stored and shown on USR 1, then the field's page with the cursor on
 * the field
 * @returns the unit and the page area's rows of the field's page before the entry
 */
async function fieldUnit(field: FieldCase, configure?: (props: PageProps) => void): Promise<{ unit: HeadlessUnit, props: PageProps, before: string[] }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A', ...field.storage}});
    addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
    configure?.(props);
    await showPage(unit, 'USR', 1);
    await unit.ticks(2);
    expect(pageRows(unit)[0]).toBe(' ZQA            ');
    await field.open(unit);
    return {unit, props, before: pageRows(unit)};
}

/** Types ZQE, which no waypoint has, into the field and presses ENT */
async function enterZqe(unit: HeadlessUnit, field: FieldCase): Promise<void> {
    await typeIdent(unit, 'ZQE', field.row, field.column);
    unit.panel.ent();
    await unit.ticks(2);
    expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
}

/** The latitude, which has the cursor, opened and entered as N 44 with ENT */
async function enterNorth44(unit: HeadlessUnit): Promise<void> {
    unit.panel.inner(1); //N
    unit.panel.outer(1);
    unit.panel.inner(5); //4
    unit.panel.outer(1);
    unit.panel.inner(5); //4
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
}

/** The longitude, which has the cursor, opened and entered as W 10 with ENT */
async function enterWest10(unit: HeadlessUnit): Promise<void> {
    unit.panel.inner(1); //W
    unit.panel.outer(1);
    unit.panel.inner(2); //01
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
}

/** The rows the field's page shows, compared where the case names a row */
function expectRows(unit: HeadlessUnit, expected: (string | null)[]): void {
    const rows = pageRows(unit);
    expected.forEach((row, index) => {
        if (row !== null) {
            expect(rows[index]).toBe(row);
        }
    });
}

/** The approval of the waypoint with the ident: its USR 1, the ident flashing in reverse */
async function expectApproval(unit: HeadlessUnit, ident: string): Promise<void> {
    expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    const looks = await flashLooks(unit);
    expect(looks.text[0].substring(7, 13)).toBe(` ${ident.padEnd(5, ' ')}`);
    expect(looks.lit[0].substring(8, 13)).toBe('IIIII');
    expect(looks.dark[0].substring(8, 13)).toBe('BBBBB');
    expect(pageId(unit)).toBe('USR 1 ');
}

describe('the creation of a user waypoint from an untyped ident field', () => {
    it.each(FIELDS)('ENT on an ident no waypoint has shows the creation choices with the cursor on User Pos L/L? ($name)', async field => {
        const {unit, props} = await fieldUnit(field);
        const before = userWaypointCount(props);
        await enterZqe(unit, field);
        expect(pageRows(unit)).toEqual(USR0_ZQE);
        expect(await litMask(unit)).toEqual(ON_LL);
        expect(unit.screen.pageBarColumn()).toBe(USR_BAR);
        //The outer knob back reaches the ident cells
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['.....U' + '.'.repeat(10), PLAIN, PLAIN, PLAIN]);
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        expect(pageId(unit)).toBe('USR 0 ');
        expect(userWaypointCount(props)).toBe(before);
        expect(unit.errors).toEqual([]);
    });

    it.each(FIELDS)('Present Pos? creates the waypoint and shows its approval; ENT gives the field the waypoint ($name)', async field => {
        const {unit, props} = await fieldUnit(field);
        await enterZqe(unit, field);
        unit.panel.outer(2);
        await unit.ticks();
        expect(await litMask(unit)).toEqual(ON_PRESENT);
        unit.panel.ent();
        await unit.ticks();
        const created = zqe(props)!;
        expect(created).not.toBeNull();
        expect(created.lat).toBeCloseTo(HOME.lat, 9);
        expect(created.lon).toBeCloseTo(HOME.lon, 9);
        await expectApproval(unit, 'ZQE');
        expect(pageRows(unit).slice(1, 3)).toEqual([`   N 47${D}00.00'  `, `   E  8${D}00.00'  `]);

        unit.panel.ent();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(field.page);
        expectRows(unit, field.approvedRows('ZQE', `   N 47${D}00.00'  `, `   E  8${D}00.00'  `));
        expect(await cursorCells(unit)).toEqual(field.approvedCursor);
        expect(unit.errors).toEqual([]);
    });

    it.each(FIELDS)('an L/L creation ends on the approval ($name)', async field => {
        const {unit, props} = await fieldUnit(field);
        await enterZqe(unit, field);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        expect(pageRows(unit)).toEqual([' ZQE            ', ...TEMPLATE]);
        expect(pageMask(unit)).toEqual(ON_LATITUDE);
        await enterNorth44(unit);
        expect(pageMask(unit)).toEqual(ON_LONGITUDE);
        expect(zqe(props)).toBeNull();
        await enterWest10(unit);
        const created = zqe(props)!;
        expect([created.lat, created.lon]).toEqual([44, -10]);
        await expectApproval(unit, 'ZQE');
        expect(pageRows(unit).slice(1, 3)).toEqual([`   N 44${D}00.00'  `, `   W 10${D}00.00'  `]);

        unit.panel.ent();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(field.page);
        expectRows(unit, field.approvedRows('ZQE', `   N 44${D}00.00'  `, `   W 10${D}00.00'  `));
        expect(await cursorCells(unit)).toEqual(field.approvedCursor);
        expect(unit.errors).toEqual([]);
    });

    it.each(FIELDS)('CLR on the creation choices returns to the field with its old value and creates nothing ($name)', async field => {
        const {unit, props, before} = await fieldUnit(field);
        const count = userWaypointCount(props);
        await enterZqe(unit, field);
        unit.panel.clr();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(field.page);
        expect(pageRows(unit)[field.row]).toBe(before[field.row]);
        expect(await cursorCells(unit)).toEqual([`r${field.row} ${field.column}-${field.column + 4}`]);
        expect(userWaypointCount(props)).toBe(count);
        expect(zqe(props)).toBeNull();
        await expectFieldTakesKey(unit, field);
        expect(unit.errors).toEqual([]);
    });

    it.each(FIELDS)('CLR on the creation choices with the cursor on an ident cell returns to the field too ($name)', async field => {
        const {unit, props, before} = await fieldUnit(field);
        await enterZqe(unit, field);
        unit.panel.outer(-3);
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(field.page);
        expect(pageRows(unit)[field.row]).toBe(before[field.row]);
        expect(zqe(props)).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it.each(FIELDS)("CLR on the approval keeps the created waypoint and the field's old value ($name)", async field => {
        const {unit, props, before} = await fieldUnit(field);
        await enterZqe(unit, field);
        unit.panel.outer(2);
        unit.panel.ent();
        await unit.ticks();
        await expectApproval(unit, 'ZQE');
        unit.panel.clr();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(field.page);
        expect(pageRows(unit)[field.row]).toBe(before[field.row]);
        expect(await cursorCells(unit)).toEqual([`r${field.row} ${field.column}-${field.column + 4}`]);
        expect(zqe(props)).not.toBeNull();
        await expectFieldTakesKey(unit, field);
        expect(unit.errors).toEqual([]);
    });

    it.each([
        {field: SET1, direction: -1 as const, type: 'INT'},
        {field: SET1, direction: 1 as const, type: 'ACT'},
        {field: INT2, direction: -1 as const, type: 'INT'},
        {field: INT2, direction: 1 as const, type: 'ACT'},
    ])('CRSR turns the cursor off and keeps the page; then the outer knob $direction shows $type, creates nothing, and USR shows its old waypoint ($field.name)', async ({field, direction, type}) => {
        const {unit, props} = await fieldUnit(field);
        const count = userWaypointCount(props);
        await enterZqe(unit, field);
        //A creation left half finished
        unit.panel.ent();
        await unit.ticks();
        await enterNorth44(unit);
        unit.panel.outer(-3); //from the longitude to the third ident cell
        unit.panel.crsr();
        await unit.ticks();
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(UserWaypointCreationPage);
        expect(page.isCursorActive()).toBe(false);
        expect(pageId(unit)).toBe('USR 1 ');
        expect(unit.screen.pageBarColumn()).toBe(USR_BAR);

        unit.panel.outer(direction);
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(UserWaypointCreationPage);
        expect(mainPage(unit).getPage().pageType).toBe(type);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(userWaypointCount(props)).toBe(count);
        expect(zqe(props)).toBeNull();
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' ZQA            ');
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor off the inner knob does nothing on the creation choices, and walks the forms once a choice is made', async () => {
        const {unit} = await fieldUnit(SET1);
        await enterZqe(unit, SET1);
        unit.panel.crsr();
        await unit.ticks();
        const choices = mainPage(unit).getPage();
        for (const direction of [1, -1]) {
            unit.panel.inner(direction);
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBe(choices);
            expect(pageRows(unit)).toEqual(USR0_ZQE);
            expect(pageId(unit)).toBe('USR 0 ');
        }
        unit.panel.crsr(); //on the first ident cell
        unit.panel.outer(5);
        await unit.ticks();
        expect(await litMask(unit)).toEqual(ON_LL);
        unit.panel.ent();
        await unit.ticks();
        await enterNorth44(unit);
        unit.panel.crsr();
        await unit.ticks();
        const walk: [string, string[]][] = [
            ['USR 2 ', [' ZQE            ', ...RD_FORM]],
            ['USR 3 ', [' ZQE            ', ...NO_MATCHING]],
            ['USR 1 ', [' ZQE            ', `   N 44${D}00.00'  `, ...TEMPLATE.slice(1)]],
            ['USR 3 ', [' ZQE            ', ...NO_MATCHING]],
        ];
        for (const [index, [id, rows]] of walk.entries()) {
            unit.panel.inner(index < 3 ? 1 : -1);
            await unit.ticks(2);
            expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
            expect(pageId(unit)).toBe(id);
            expect(pageRows(unit)).toEqual(rows);
            expect(unit.screen.pageBarColumn()).toBe(USR_BAR);
        }
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor off the pulled inner knob does nothing, as on the approval', async () => {
        const {unit, props} = await fieldUnit(SET1);
        const count = userWaypointCount(props);
        await enterZqe(unit, SET1);
        unit.panel.crsr();
        await unit.ticks();
        const page = mainPage(unit).getPage();
        unit.panel.pullScan();
        for (const direction of [1, -1, -1]) {
            unit.panel.inner(direction);
            await unit.ticks(2);
            expect(mainPage(unit).getPage()).toBe(page);
            expect(pageRows(unit)).toEqual(USR0_ZQE);
        }
        unit.panel.pushScan();
        expect(userWaypointCount(props)).toBe(count);
        expect(unit.errors).toEqual([]);
    });

    it('Leg is a stop before the ident on the choices and on the L/L form a choice swaps in (design of session 13, 8.2)', async () => {
        const {unit} = await fieldUnit(SET1);
        await enterZqe(unit, SET1);
        unit.panel.outer(-10);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        //Clockwise over the ident cells back to User Pos L/L?
        for (let i = 0; i < 10 && (await cursorCells(unit)).join() !== 'r1 8-20'; i++) {
            unit.panel.outer(1);
        }
        expect(await cursorCells(unit)).toEqual(['r1 8-20']);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(TEMPLATE[0]);
        unit.panel.outer(-10);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r0 8-8']);
        expect(unit.errors).toEqual([]);
    });

    it('CLR on a form of the creation without an open entry keeps the page, its values and the cursor', async () => {
        const {unit} = await fieldUnit(SET1);
        await enterZqe(unit, SET1);
        unit.panel.ent();
        await unit.ticks();
        await enterNorth44(unit);
        const rows = [' ZQE            ', `   N 44${D}00.00'  `, ...TEMPLATE.slice(1)];
        expect(pageRows(unit)).toEqual(rows);
        const page = mainPage(unit).getPage();
        unit.panel.clr();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(pageRows(unit)).toEqual(rows);
        expect(pageMask(unit)).toEqual(ON_LONGITUDE);
        expect(unit.errors).toEqual([]);
    });

    //The KLN 89 trainer, 2026-12-29, against the test above. Both forms
    it.fails.each([['L/L', 0], ['R/D', 1]])('CLR on the %s form without an open entry ends the creation (#693)', async (_, clicks) => {
        const {unit} = await fieldUnit(SET1);
        await enterZqe(unit, SET1);
        unit.panel.outer(clicks);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' ZQE            ');
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
    });

    it('the pulled inner knob with the cursor on an ident cell scans within the prefix; a stored waypoint goes to its approval', async () => {
        const {unit, props} = await fieldUnit(SET1);
        const count = userWaypointCount(props);
        await enterZqe(unit, SET1);
        unit.panel.outer(-3); //from User Pos L/L? to the third ident cell: the prefix ZQ
        await unit.ticks();
        unit.panel.pullScan();
        unit.panel.inner(-1); //from ZQE back to ZQA
        await unit.ticks(2);
        unit.panel.pushScan();
        await expectApproval(unit, 'ZQA');
        expect(userWaypointCount(props)).toBe(count);
        unit.panel.ent();
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe('INIT POS:ZQA    ');
        expect(unit.errors).toEqual([]);
    });

    it.each(FIELDS)("a typed ident a user waypoint already has goes to that waypoint's approval ($name)", async field => {
        const {unit, props} = await fieldUnit(field);
        const count = userWaypointCount(props);
        await enterZqe(unit, field);
        unit.panel.outer(-3); //from User Pos L/L? to the third ident cell
        unit.panel.inner(-4); //E to A: ZQA
        await unit.ticks(2);
        await expectApproval(unit, 'ZQA');
        expect(userWaypointCount(props)).toBe(count);
        unit.panel.ent();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(field.page);
        const lat = `   N 47${D}10.00'  `;
        const lon = `   E  8${D}20.00'  `;
        expectRows(unit, field.approvedRows('ZQA', lat, lon));
        expect(await cursorCells(unit)).toEqual(field.approvedCursor);
        expect(zqe(props)).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it.each(FIELDS)('the store full refuses the pushed creation with USR DB Full ($name)', async field => {
        const fillStore = (props: PageProps) => {
            for (let i = 0; userWaypointCount(props) < 500; i++) {
                addUserWaypoint(props, `ZR${String(i).padStart(3, "0")}`, 40 + i / 100, 5);
            }
        };
        const {unit, props} = await fieldUnit(field, fillStore);
        await enterZqe(unit, field);
        unit.panel.outer(2);
        unit.panel.ent();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['USR DB', ' Full ']);
        expect(userWaypointCount(props)).toBe(500);
        expect(zqe(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        expect(pageRows(unit)).toEqual(USR0_ZQE);
        expect(await litMask(unit)).toEqual(ON_PRESENT);
        expect(unit.errors).toEqual([]);
    });

    it("the USR type's own state is untouched by a pushed creation", async () => {
        const {unit, props} = await fieldUnit(SET1);
        const state = props.memory.usrPage;
        const snapshot = {...state};
        const lastUsr = unit.storage()[KEY + 'lastUsr'];
        expect(state.facility?.icaoStruct.ident).toBe('ZQA');
        await enterZqe(unit, SET1);
        unit.panel.ent();
        await unit.ticks();
        await enterNorth44(unit);
        expect({...state}).toEqual(snapshot);
        await enterWest10(unit);
        await expectApproval(unit, 'ZQE');
        expect({...state}).toEqual(snapshot);
        unit.panel.ent();
        await unit.ticks(2);
        expect({...state}).toEqual(snapshot);
        expect(unit.storage()[KEY + 'lastUsr']).toBe(lastUsr);
        expect(unit.errors).toEqual([]);
    });
});

// The trainer, 2026-12-27: Ref of USR 2 is an exception to the guide's note on 4-30, by which an unknown ident starts a creation
describe('Ref of USR 2 starts no creation (#635)', () => {
    /** Types the ident into the Ref of USR 2, which has the cursor, and presses ENT */
    async function enterRef(unit: HeadlessUnit, ident: string): Promise<void> {
        await typeIdent(unit, ident, 1, 16);
        unit.panel.ent();
        await unit.ticks();
    }

    it('on USR 2 of a stored waypoint an unknown Ref is refused: the reference, Rad and Dis stay, the cursor on Ref', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        coreSimEnv().magvar = () => 0;
        const zqa = addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
        await showPage(unit, 'USR', 2);
        await unit.ticks(2);
        const before = pageRows(unit);
        expect(before[0]).toBe(' ZQA            ');
        expect(before[1]).toBe(' Ref:    KLO    ');
        unit.panel.crsr();
        unit.panel.outer(5); //from the first ident cell to Ref
        await unit.ticks();
        const count = userWaypointCount(props);
        const page = mainPage(unit).getPage();
        await enterRef(unit, 'ZQE');
        expect(scratchpad(unit)).toEqual(['NoSuch', ' Wpt  ']);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(pageRows(unit)).toEqual(before);
        expect(pageMask(unit)).toEqual(ON_REF);
        expect(userWaypointCount(props)).toBe(count);
        expect([zqa.lat, zqa.lon]).toEqual([ZQA.lat, ZQA.lon]);
        expect(unit.errors).toEqual([]);
    });

    it('in the R/D form of a creation pushed from SET 1 an unknown Ref is refused too, and the form stays', async () => {
        const {unit, props} = await fieldUnit(SET1);
        await enterZqe(unit, SET1);
        const creation = mainPage(unit).getPage();
        unit.panel.outer(1); //User Pos R/D?
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' ZQE            ', ...RD_FORM]);
        const count = userWaypointCount(props);
        await enterRef(unit, 'ZQF');
        expect(scratchpad(unit)).toEqual(['NoSuch', ' Wpt  ']);
        expect(mainPage(unit).getPage()).toBe(creation);
        expect(pageRows(unit)).toEqual([' ZQE            ', ...RD_FORM]);
        expect(pageMask(unit)).toEqual(ON_REF);
        expect(userWaypointCount(props)).toBe(count);
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-31 (report-overlay-pages.md, 1.2, F2), #718: the entry ends, and the page is a USR page as the
// type's own from then on. What NRST, D-> and ALT then make of it is the USR type's rule
describe('a creation started from an ident field under the message page (#718)', () => {
    const ZZA = {lat: 47.1, lon: 8.3};
    const ZZA_ROWS = [`   N 47${D}06.00'  `, `   E  8${D}18.00'  `];
    const COVER = pressKeys('msg', 'msg');

    /** An ident field: its page, and the row and the first cell of the field on the screen */
    interface Entry {
        name: string;
        open: (unit: HeadlessUnit) => Promise<void>;
        row: number;
        column: number;
    }

    const FROM_SET1: Entry = {
        name: 'SET 1', row: 0, column: 16,
        open: async unit => {
            await showPage(unit, 'SET', 1);
            await press(unit, 'crsr');
        },
    };
    const FROM_DIRECT_TO: Entry = {
        name: 'the Direct To page', row: 2, column: 11,
        open: async unit => {
            await showPage(unit, 'NAV', 1);
            unit.panel.directTo();
            await unit.ticks();
        },
    };
    const FROM_FPL1: Entry = {
        name: 'a row of FPL 1', row: 1, column: 11,
        open: async unit => {
            await showPage(unit, 'FPL', 1);
            await press(unit, 'crsr');
        },
    };
    const ENTRIES = [FROM_SET1, FROM_DIRECT_TO, FROM_FPL1];

    interface Started {
        unit: HeadlessUnit;
        props: PageProps;
        /** The rows of SET 1 before the entry */
        set1: string[];
    }

    /**
     * The creation of ZQE from the field, the cursor on `User Pos L/L?`
     * @param usr brings the USR type to where it is left; its USR 1 with ZZA by default
     * @param stored whether the user waypoint ZZA is stored
     */
    async function creation(entry: Entry, usr?: (unit: HeadlessUnit, props: PageProps) => Promise<void>, stored: boolean = true): Promise<Started> {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        if (stored) {
            addUserWaypoint(props, 'ZZA', ZZA.lat, ZZA.lon);
        }
        await unit.ticks(4 * CALC_TICK);
        await showPage(unit, 'USR', stored ? 1 : 0);
        await unit.ticks(2);
        await usr?.(unit, props);
        await showPage(unit, 'SET', 1);
        const set1 = pageRows(unit);
        await entry.open(unit);
        await typeIdent(unit, 'ZQE', entry.row, entry.column);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        return {unit, props, set1};
    }

    /** What the screen shows, the cursor included */
    async function looks(unit: HeadlessUnit): Promise<{ text: string[], lit: string[] }> {
        const {text, lit} = await flashLooks(unit);
        return {text, lit};
    }

    async function turn(unit: HeadlessUnit, knob: 'inner' | 'outer', clicks: number): Promise<void> {
        unit.panel[knob](clicks);
        await unit.ticks();
    }

    const openLatLon = (unit: HeadlessUnit) => press(unit, 'ent');
    const openRadDis = async (unit: HeadlessUnit) => {
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
    };
    const enterReference = async (unit: HeadlessUnit) => {
        await openRadDis(unit);
        await typeIdent(unit, 'TRA', 1, 16);
        await press(unit, 'ent');
        await press(unit, 'ent');
    };

    async function showPageWithCursorOff(unit: HeadlessUnit, type: 'SET', number: number): Promise<void> {
        if (mainPage(unit).getPage().isCursorActive()) {
            await press(unit, 'crsr');
        }
        await showPage(unit, type, number);
    }

    interface Step {
        name: string;
        go: (unit: HeadlessUnit) => Promise<void>;
        page: Function;
        /** The page's rows */
        rows: string[];
        /** The cursor's cells */
        cursor: string[];
    }

    const ZQE_ROW = ' ZQE            ';
    const STEPS: Step[] = [
        {name: 'the choices, the cursor on User Pos L/L?', go: async () => undefined, page: Usr0Page, rows: USR0_ZQE, cursor: ['r1 8-20']},
        {name: 'the choices, the cursor on Present Pos?', go: unit => turn(unit, 'outer', 2), page: Usr0Page, rows: USR0_ZQE, cursor: ['r3 8-19']},
        {name: 'the choices, the cursor on the second cell of the ident', go: unit => turn(unit, 'outer', -4), page: Usr0Page, rows: USR0_ZQE, cursor: ['r0 9-9']},
        {name: 'the choices, the cursor on Leg', go: unit => turn(unit, 'outer', -9), page: Usr0Page, rows: USR0_ZQE, cursor: ['r2 3-5']},
        {name: 'the choices, the cursor off', go: unit => press(unit, 'crsr'), page: Usr0Page, rows: USR0_ZQE, cursor: []},
        {name: 'the empty L/L form', go: openLatLon, page: Usr1Page, rows: [ZQE_ROW, ...TEMPLATE], cursor: ['r1 10-20']},
        {
            name: 'the L/L form with its latitude entered', page: Usr1Page, cursor: ['r2 10-20'],
            rows: [ZQE_ROW, `   N 44${D}00.00'  `, ...TEMPLATE.slice(1)],
            go: async unit => {
                await openLatLon(unit);
                await enterNorth44(unit);
            },
        },
        {
            name: 'the L/L form, the cursor off', page: Usr1Page, rows: [ZQE_ROW, ...TEMPLATE], cursor: [],
            go: async unit => {
                await openLatLon(unit);
                await press(unit, 'crsr');
            },
        },
        {name: 'the R/D form with its Ref entered', go: enterReference, page: Usr2Page, rows: [ZQE_ROW, ' Ref:    TRA    ', ...RD_FORM.slice(1)], cursor: ['r2 15-20']},
    ];

    it.each(ENTRIES.flatMap(entry => STEPS.map(step => ({entry, step}))))('from $entry.name, $step.name: the page stays, now the type\'s own', async ({entry, step}) => {
        const {unit, props} = await creation(entry);
        const count = userWaypointCount(props);
        await step.go(unit);
        const before = await looks(unit);
        expect(before.text.map(row => row.substring(7))).toEqual(step.rows);
        expect(await cursorCells(unit)).toEqual(step.cursor);
        await COVER(unit);
        expect(await looks(unit)).toEqual(before);
        expect(mainPage(unit).getPage()).toBeInstanceOf(step.page);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(UserWaypointCreationPage);
        expect(unit.screen.pageBarColumn()).toBe(USR_BAR);
        expect(userWaypointCount(props)).toBe(count);
        expect(unit.errors).toEqual([]);
    });

    it('USR 3 of a creation stays too, by the same rule', async () => {
        const {unit} = await creation(FROM_SET1);
        await openLatLon(unit);
        await enterNorth44(unit);
        await press(unit, 'crsr');
        await turn(unit, 'inner', -1);
        const before = await looks(unit);
        expect(before.text.map(row => row.substring(7))).toEqual([ZQE_ROW, ...NO_MATCHING]);
        await COVER(unit);
        expect(await looks(unit)).toEqual(before);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr3Page);
        //The latitude entered is still the creation's
        await turn(unit, 'inner', 1);
        expect(pageRows(unit)).toEqual([ZQE_ROW, `   N 44${D}00.00'  `, ...TEMPLATE.slice(1)]);
        expect(unit.errors).toEqual([]);
    });

    it.each(ENTRIES)('from $name: the L/L form then makes the waypoint on USR 1, without an approval, and the entry is gone', async entry => {
        const {unit, props, set1} = await creation(entry);
        await openLatLon(unit);
        await enterNorth44(unit);
        await COVER(unit);
        await enterWest10(unit);
        expect(zqe(props)).toMatchObject({lat: 44, lon: -10});
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit).slice(0, 3)).toEqual([ZQE_ROW, `   N 44${D}00.00'  `, `   W 10${D}00.00'  `]);
        expect((await looks(unit)).lit.join('')).not.toMatch(/[UIB]/);
        expect(pageId(unit)).toBe('USR 1 ');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(activeIdent(props)).toBeNull();
        expect(idents(props, 0)).toEqual([]);
        expect(idents(props, 1)).toEqual([]);
        await showPage(unit, 'SET', 1);
        expect(pageRows(unit)).toEqual(set1);
        await showPage(unit, 'FPL', 1);
        expect(pageRows(unit)).toEqual(['Copy FPL 0?     ', '  1:_____   >Dis', ' '.repeat(16), ' '.repeat(16)]);
        //The type is on the waypoint made
        await showPage(unit, 'USR', 1);
        expect(pageRows(unit)[0]).toBe(ZQE_ROW);
        expect(unit.errors).toEqual([]);
    });

    it('the R/D form then makes the waypoint too, from the Ref entered before', async () => {
        const {unit, props} = await creation(FROM_SET1);
        await enterReference(unit);
        await COVER(unit);
        await turn(unit, 'inner', 1);
        await press(unit, 'ent'); //Rad
        await turn(unit, 'inner', 1);
        await press(unit, 'ent'); //Dis
        expect(zqe(props)).not.toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageRows(unit).slice(0, 2)).toEqual([ZQE_ROW, ' Ref:    TRA    ']);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it.each([
        {name: 'the choices', go: async () => undefined},
        {name: 'the L/L form', go: openLatLon},
        {name: 'the R/D form', go: openRadDis},
    ])('CLR on $name then changes nothing, also twice', async ({go}) => {
        const {unit} = await creation(FROM_SET1);
        await go(unit);
        await COVER(unit);
        const before = await looks(unit);
        await press(unit, 'clr');
        await press(unit, 'clr');
        expect(await looks(unit)).toEqual(before);
        expect(mainPage(unit).getPage().pageType).toBe('USR');
    });

    it.each([
        {name: 'the choices', go: async () => undefined, back: 'USR 1 '},
        {name: 'the L/L form', go: openLatLon, back: 'USR 1 '},
        {name: 'the R/D form', go: openRadDis, back: 'USR 2 '},
    ])('left by the outer knob from $name, the type comes back on ZZA', async ({go, back}) => {
        const {unit, props} = await creation(FROM_SET1);
        await go(unit);
        await COVER(unit);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        expect(mainPage(unit).getPage().pageType).toBe('ACT');
        await turn(unit, 'outer', -1);
        expect(pageId(unit)).toBe(back);
        expect(pageRows(unit)[0]).toBe(' ZZA            ');
        expect(zqe(props)).toBeNull();
        //The creation is gone with it: an ident without a match shows the choices
        expect(props.memory.usrPage.creation).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('with no user waypoint stored the type comes back on the ident 0 and its choices', async () => {
        const {unit, props} = await creation(FROM_SET1, undefined, false);
        await openLatLon(unit);
        await COVER(unit);
        expect(pageRows(unit)).toEqual([ZQE_ROW, ...TEMPLATE]);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        await turn(unit, 'outer', -1);
        expect(pageRows(unit)).toEqual([' 0     USR at:  ', ...USR0_ZQE.slice(1)]);
        expect(props.memory.usrPage.creation).toBeNull();
    });

    it('a type left on a nearest waypoint comes back on it with its rank', async () => {
        const {unit} = await creation(FROM_SET1, async u => {
            u.panel.nrst();
            u.panel.outer(4);
            await press(u, 'ent');
            expect(pageRows(u)[0]).toBe(' ZZA   1        ');
        });
        await COVER(unit);
        expect(pageRows(unit)).toEqual(USR0_ZQE);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        await turn(unit, 'outer', -1);
        expect(pageRows(unit)[0]).toBe(' ZZA   1        ');
    });

    // The KLN 89 trainer, 2026-12-29, #692, without a covering key: USR left on USR 3 came back on USR 3 when only the choices
    // had shown. So the choices stand in for the page the type was left on
    it('the ident changed on the choices to one stored shows the waypoint on the page the type was left on', async () => {
        const {unit} = await creation(FROM_SET1, u => turn(u, 'inner', 1));
        await COVER(unit);
        await turn(unit, 'outer', -4); //The second cell
        await turn(unit, 'inner', 9); //Q to Z: ZZ, which ZZA matches
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageRows(unit)[0]).toBe(' ZZA            ');
        expect(await cursorCells(unit)).toEqual(['r0 9-9']);
        expect(unit.errors).toEqual([]);
    });

    // The trainer, 1.6: the pulled knob goes to the last user waypoint matched
    it('the pulled knob with the cursor off then scans from the last user waypoint matched', async () => {
        //ZQF follows the ident typed, ZQE, in the list, and nothing follows ZZA
        const {unit} = await creation(FROM_SET1, async (_, props) => void addUserWaypoint(props, 'ZQF', 46, 8));
        await COVER(unit);
        await press(unit, 'crsr');
        unit.panel.pullScan();
        await turn(unit, 'inner', 1);
        await unit.ticks(2);
        unit.panel.pushScan();
        expect(pageRows(unit)[0]).toBe(' ZZA            ');
        expect(unit.errors).toEqual([]);
    });

    it('over a USR page of the tree, under the Direct To page, the last user waypoint matched comes back too', async () => {
        const {unit, props} = await creation({
            ...FROM_DIRECT_TO,
            open: async u => {
                await showPage(u, 'USR', 1);
                u.panel.directTo();
                await u.ticks();
                await press(u, 'clr'); //The default ZZA
            },
        });
        await openLatLon(unit);
        await COVER(unit);
        expect(pageRows(unit)).toEqual([ZQE_ROW, ...TEMPLATE]);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        await turn(unit, 'outer', -1);
        expect(pageRows(unit).slice(0, 3)).toEqual([' ZZA            ', ...ZZA_ROWS]);
        expect(props.memory.usrPage.creation).toBeNull();
        expect(activeIdent(props)).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('an open entry of the form closes, the cursor on its field', async () => {
        const {unit} = await creation(FROM_SET1);
        await openLatLon(unit);
        const before = await looks(unit);
        await turn(unit, 'inner', 1);
        expect(await looks(unit)).not.toEqual(before);
        await COVER(unit);
        expect(await looks(unit)).toEqual(before);
    });

    // By the same rule: the list goes with its entry (#694), and the form beneath it is covered by the key then, which leaves
    // the form under MSG and ends the creation under the other keys (#715). A call: the trainer was not read with the list
    it.each(COVERS)('$name over the Duplicate Waypoint page on the Ref of the R/D form ends the entry, and the form is covered', async ({name, cover}) => {
        const {unit, props} = await creation(FROM_SET1);
        await openRadDis(unit);
        const before = await looks(unit);
        const cursor = await cursorCells(unit);
        await typeIdent(unit, 'KLO', 1, 16);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        await cover(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        if (name === 'MSG MSG') {
            expect(await looks(unit)).toEqual(before);
        } else {
            expect(pageRows(unit)[0]).toBe(' ZZA            ');
            expect(await cursorCells(unit)).toEqual(cursor);
            expect(props.memory.usrPage.creation).toBeNull();
        }
        expect(zqe(props)).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    // The trainer, 1.2: the tables of the USR type apply to the page the entry leaves (#715)
    const PAGES = COVERS.filter(c => c.name !== 'MSG MSG');
    it.each(PAGES.flatMap(cover => STEPS.map(step => ({cover, step}))))(
        '$cover.name over $step.name ends the entry and the creation: ZZA on the USR type\'s own page', async ({cover, step}) => {
            const {unit, props, set1} = await creation(FROM_SET1);
            await step.go(unit);
            await cover.cover(unit);
            expect(mainPage(unit).getPage()).toBeInstanceOf(step.page === Usr2Page ? Usr2Page : Usr1Page);
            expect(pageRows(unit)[0]).toBe(' ZZA            ');
            if (step.page !== Usr2Page) {
                expect(pageRows(unit).slice(1, 3)).toEqual(ZZA_ROWS);
            }
            //From the choices the cursor is on the first ident cell, from a form on its field
            expect(await cursorCells(unit)).toEqual(step.page === Usr0Page && step.cursor.length > 0 ? ['r0 8-8'] : step.cursor);
            expect(props.memory.usrPage.creation).toBeNull();
            expect(zqe(props)).toBeNull();
            await showPageWithCursorOff(unit, 'SET', 1);
            expect(pageRows(unit)).toEqual(set1);
            expect(unit.errors).toEqual([]);
        });

    it.each(PAGES)('$name brings the nearest waypoint the type was left on back with its rank', async ({cover}) => {
        const {unit} = await creation(FROM_SET1, async u => {
            u.panel.nrst();
            u.panel.outer(4);
            await press(u, 'ent');
        });
        await cover(unit);
        expect(pageRows(unit)[0]).toBe(' ZZA   1        ');
    });

    it.each(COVERS)('$name with no user waypoint stored gives the ident 0 on the choices, and leaves a form', async ({cover}) => {
        const choices = await creation(FROM_SET1, undefined, false);
        await cover(choices.unit);
        expect(pageRows(choices.unit)).toEqual([' 0     USR at:  ', ...USR0_ZQE.slice(1)]);
        expect(await cursorCells(choices.unit)).toEqual(['r1 8-20']);
        const form = await creation(FROM_SET1, undefined, false);
        await openLatLon(form.unit);
        await cover(form.unit);
        expect(pageRows(form.unit)).toEqual([ZQE_ROW, ...TEMPLATE]);
    });
});
