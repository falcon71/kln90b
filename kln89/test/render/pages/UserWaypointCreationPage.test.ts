import {describe, expect, it} from 'vitest';
import {FacilityType, ICAO, UserFacility} from '@microsoft/msfs-sdk';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {flashLooks, HOME, mainPage, poweredUnit} from '../../harness/pages';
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
import {Usr2Page} from '../../../src/pages/UsrPage';
import {WaypointEditor} from '../../../src/controls/editors/WaypointEditor';
import {expectedRows, SIM_EARTH_NM} from '../../harness/geo';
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

/** The page id in cells 0 to 5 of row 4 */
function pageId(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/** The page area's mask of the lit tick of the flash: a prompt under the cursor goes dark as a whole on the dark tick */
async function litMask(unit: HeadlessUnit): Promise<string[]> {
    return (await flashLooks(unit)).lit.map(row => row.substring(7));
}

/** Cells 0 to 5 of rows 3 and 4 of the status column: the scratchpad */
function scratchpad(unit: HeadlessUnit): string[] {
    return unit.screen.text().slice(2).map(row => row.substring(0, 6));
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

describe('the creation from the Ref of USR 2 (the ruling of the controller for session 6)', () => {
    /** Types the ident into the Ref of USR 2, which has the cursor, and presses ENT */
    async function enterRef(unit: HeadlessUnit, ident: string): Promise<void> {
        await typeIdent(unit, ident, 1, 16);
        unit.panel.ent();
        await unit.ticks(2);
    }

    /** Present Pos? on the creation choices that show, then ENT on the approval */
    async function createAtPresentPosition(unit: HeadlessUnit, ident: string): Promise<void> {
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        unit.panel.outer(2);
        unit.panel.ent();
        await unit.ticks();
        await expectApproval(unit, ident);
        unit.panel.ent();
        await unit.ticks(2);
    }

    it('on USR 2 of a stored waypoint an unknown Ref creates a waypoint, which becomes the Ref; the stored waypoint stays', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        coreSimEnv().magvar = () => 0;
        const zqa = addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
        await showPage(unit, 'USR', 2);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' ZQA            ');
        unit.panel.crsr();
        unit.panel.outer(5); //from the first ident cell to Ref
        await unit.ticks();
        const count = userWaypointCount(props);
        await enterRef(unit, 'ZQE');
        await createAtPresentPosition(unit, 'ZQE');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(userWaypointCount(props)).toBe(count + 1);
        expect(zqe(props)).not.toBeNull();
        expect([zqa.lat, zqa.lon]).toEqual([ZQA.lat, ZQA.lon]);
        expect(pageRows(unit)).toEqual([' ZQA            ', ...expectedRows({...HOME, eastVariation: 0}, 'ZQE', ZQA, 'nm', SIM_EARTH_NM)]);
        expect(pageMask(unit)).toEqual(ON_RAD);
        expect(unit.errors).toEqual([]);
    });

    it('nested in the R/D form of a pushed creation: CLR on its choices returns to the form, and its waypoint becomes the Ref of the form', async () => {
        const {unit, props} = await fieldUnit(SET1);
        await enterZqe(unit, SET1);
        const outer = mainPage(unit).getPage();
        unit.panel.outer(1); //User Pos R/D?
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' ZQE            ', ...RD_FORM]);
        expect(pageMask(unit)).toEqual(ON_REF);
        const count = userWaypointCount(props);

        await enterRef(unit, 'ZQF');
        const nested = mainPage(unit).getPage();
        expect(nested).toBeInstanceOf(UserWaypointCreationPage);
        expect(nested).not.toBe(outer);
        expect(pageRows(unit)[0]).toBe(' ZQF   USR at:  ');
        unit.panel.clr();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBe(outer);
        expect(pageRows(unit)).toEqual([' ZQE            ', ...RD_FORM]);
        expect(pageMask(unit)).toEqual(ON_REF);
        expect(userWaypointCount(props)).toBe(count);

        await enterRef(unit, 'ZQF');
        await createAtPresentPosition(unit, 'ZQF');
        expect(mainPage(unit).getPage()).toBe(outer);
        expect(pageRows(unit)).toEqual([' ZQE            ', ' Ref:    ZQF    ', ...RD_FORM.slice(1)]);
        expect(pageMask(unit)).toEqual(ON_RAD);
        expect(userWaypointCount(props)).toBe(count + 1);
        expect(props.facilityRepository.get(ZQF)).toBeDefined();
        expect(zqe(props)).toBeNull();
        expect(unit.errors).toEqual([]);
    });
});
