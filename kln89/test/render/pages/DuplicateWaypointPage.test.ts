import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {airport, intersection} from '@klncore/testing/navdata/builders';
import {flashLooks, HOME, mainPage, poweredUnitWithoutFix, START_UP_MS} from '../../harness/pages';
import {clearMessages, directTo} from '../../harness/navigation';
import {CALC_TICK} from '../../harness/nearest';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {duplicateWaypoints, testDatabase} from '../../harness/navdata';
import {pageRows, showPage} from '../../harness/waypointPages';
import {poweredUnit} from '../../harness/pages';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {Set1Page} from '../../../src/pages/Set1Page';
import {DuplicateWaypointPage} from '../../../src/pages/DuplicateWaypointPage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';

const D = '\u00B0';
const ENT_PROMPT = '\uE010\uE011';
/** SET 1's ident field: row 0, cells 16 to 20 */
const ROW = 0;
const FIELD = 16;

const KLO_HEADER = 'KLO   Typ Area  ';
const KLO_VOR_FIRST = [KLO_HEADER, ' 2  1 VOR CHE?  ', '    2 NDB MCD?  ', '                '];
/** Next to the NDB KLO (navdata.ts: N 41.95 E 21.6) */
const NEAR_NDB_KLO = {lat: 41.9, lon: 21.5};

/** A unit without a fix at SET 1 with the cursor on the ident; SET 5 at A */
async function set1Unit(options: BootOptions = {}, facilities: Facility[] = testDatabase()): Promise<HeadlessUnit> {
    const {unit} = await poweredUnitWithoutFix({facilities, storage: {[SET5_KEY]: 'A'}, ...options});
    await showPage(unit, 'SET', 1);
    unit.panel.crsr();
    await unit.ticks();
    return unit;
}

/** Types the ident into SET 1's field and presses ENT */
async function enterIdent(unit: HeadlessUnit, ident: string): Promise<void> {
    await typeIdent(unit, ident, ROW, FIELD);
    unit.panel.ent();
    await unit.ticks();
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

/** The row numbers in cells 10 and 11 of rows 1 to 3 */
function rowNumbers(unit: HeadlessUnit): string[] {
    return unit.screen.text().slice(1).map(row => row.substring(10, 12));
}

/**
 * Intersections that all have the ident, in region ED, north of HOME and the DUP waypoints, nearest to HOME first; each
 * a terminal intersection of its own airport, so that their ICAOs differ
 */
function sameIdent(ident: string, count: number): Facility[] {
    return Array.from({length: count}, (_, i) => intersection(ident, 55 + i * 0.1, 8, {region: 'ED', airport: `X${i}`}));
}

/** Turns the outer knob one step at a time and gives, after each step, the row numbers and the cursor's cells */
async function outerSteps(unit: HeadlessUnit, direction: -1 | 1, count: number): Promise<string[][]> {
    const steps: string[][] = [];
    for (let i = 0; i < count; i++) {
        unit.panel.outer(direction);
        await unit.ticks();
        steps.push([...rowNumbers(unit), ...(await cursorCells(unit))]);
    }
    return steps;
}

function pageId(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

describe('the Duplicate Waypoint page', () => {
    it('lists the waypoints with the ident, nearest first, by the cell', async () => {
        const unit = await set1Unit();
        await enterIdent(unit, 'KLO');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        expect(pageRows(unit)).toEqual(KLO_VOR_FIRST);
        const text = unit.screen.text();
        //The ident from cell 7, Typ 13-15, Area 17-20
        expect(text[0].substring(7, 10)).toBe('KLO');
        expect(text[0].substring(13, 16)).toBe('Typ');
        expect(text[0].substring(17, 21)).toBe('Area');
        //The count ends in cell 8, the row number in 11, the type 13-15, the area 17-19, ? in 20
        expect(text[1].substring(7, 9)).toBe(' 2');
        expect(text[1].charAt(11)).toBe('1');
        expect(text[1].substring(13, 16)).toBe('VOR');
        expect(text[1].substring(17, 20)).toBe('CHE');
        expect(text[1].charAt(20)).toBe('?');
        expect(unit.errors).toEqual([]);
    });

    it('lists the NDB first next to it', async () => {
        const unit = await set1Unit({position: NEAR_NDB_KLO});
        await enterIdent(unit, 'KLO');
        expect(pageRows(unit)).toEqual([KLO_HEADER, ' 2  1 NDB MCD?  ', '    2 VOR CHE?  ', '                ']);
    });

    it('leaves the area of a user waypoint blank, whatever its region', async () => {
        const unit = await set1Unit({}, [...testDatabase(), ...duplicateWaypoints()]);
        await enterIdent(unit, 'DUP');
        expect(pageRows(unit)).toEqual(['DUP   Typ Area  ', ' 5  1 USR    ?  ', '    2 VOR CHE?  ', '    3 NDB FRA?  ']);
    });

    it('shows *CRSR*, no page bar and the flashing Ent; the cursor covers cells 10 to 20 of row 1 and goes dark as a whole', async () => {
        const unit = await set1Unit();
        await enterIdent(unit, 'KLO');
        const looks = await flashLooks(unit);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect([looks.lit[2].substring(0, 2), looks.dark[2].substring(0, 2)]).toEqual(['..', 'BB']);
        expect(looks.lit[1]).toBe('.'.repeat(10) + 'U'.repeat(11) + '..');
        expect(looks.dark[1]).toBe('.'.repeat(10) + 'B'.repeat(11) + '..');
        //Nothing else is underlined or dark
        expect([looks.lit[0], looks.lit[2], looks.lit[3]]).toEqual(Array(3).fill('.'.repeat(23)));
        expect([looks.dark[0], looks.dark[2].substring(2), looks.dark[3]]).toEqual(['.'.repeat(23), '.'.repeat(21), '.'.repeat(23)]);
        expect(unit.errors).toEqual([]);
    });

    it('moves the cursor row by row with the outer knob and stops at both ends', async () => {
        const unit = await set1Unit();
        await enterIdent(unit, 'KLO');
        unit.panel.outer(1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r2 10-20']);
        unit.panel.outer(1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r2 10-20']);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r1 10-20']);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r1 10-20']);
        expect(pageRows(unit)).toEqual(KLO_VOR_FIRST);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        expect(unit.errors).toEqual([]);
    });

    it('takes no stop at the mode field of the frame, and OBS keeps its cursor on the row (the trainer, 2026-12-08; design of session 13, sections 7.1 and 8.2)', async () => {
        const unit = await set1Unit();
        const props = mainPage(unit).props;
        //An active waypoint, so that OBS mode shows its course in the mode field
        directTo(props, HOME, addUserWaypoint(props, 'OBSWP', HOME.lat + 0.5, HOME.lon));
        await unit.ticks(2 * CALC_TICK);
        //The course message of the Direct To (B-3) would put its prompt in row 2
        clearMessages(props);
        await enterIdent(unit, 'KLO');
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(DuplicateWaypointPage);
        expect(page.hasModeStop()).toBe(false);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r2 10-20']);
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(unit.screen.text()[2].substring(3, 6)).toMatch(/^\d{3}$/);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(await cursorCells(unit)).toEqual(['r2 10-20']);
        expect(pageId(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    it('does nothing at the inner knob, the pulled inner knob and CRSR', async () => {
        const unit = await set1Unit();
        await enterIdent(unit, 'KLO');
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pushScan();
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        expect(pageRows(unit)).toEqual(KLO_VOR_FIRST);
        expect(await cursorCells(unit)).toEqual(['r2 10-20']);
        expect(pageId(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    it('scrolls a list of more than three under the cursor and stops at both ends', async () => {
        const unit = await set1Unit({}, [...testDatabase(), ...duplicateWaypoints()]);
        await enterIdent(unit, 'DUP');
        expect(rowNumbers(unit)).toEqual([' 1', ' 2', ' 3']);
        const steps: string[][] = [];
        const step = async (direction: -1 | 1) => {
            unit.panel.outer(direction);
            await unit.ticks();
            steps.push([...rowNumbers(unit), ...(await cursorCells(unit))]);
        };
        for (let i = 0; i < 5; i++) {
            await step(1);
        }
        expect(steps).toEqual([
            [' 1', ' 2', ' 3', 'r2 10-20'],
            [' 1', ' 2', ' 3', 'r3 10-20'],
            [' 2', ' 3', ' 4', 'r3 10-20'],
            [' 3', ' 4', ' 5', 'r3 10-20'],
            [' 3', ' 4', ' 5', 'r3 10-20'],
        ]);
        expect(pageRows(unit)).toEqual(['DUP   Typ Area  ', ' 5  3 NDB FRA?  ', '    4 INT DEU?  ', '    5 APT DEU?  ']);
        steps.length = 0;
        for (let i = 0; i < 5; i++) {
            await step(-1);
        }
        expect(steps).toEqual([
            [' 3', ' 4', ' 5', 'r2 10-20'],
            [' 3', ' 4', ' 5', 'r1 10-20'],
            [' 2', ' 3', ' 4', 'r1 10-20'],
            [' 1', ' 2', ' 3', 'r1 10-20'],
            [' 1', ' 2', ' 3', 'r1 10-20'],
        ]);
        expect(unit.errors).toEqual([]);
    });

    it('shows the approval of the waypoint of a scrolled row at ENT', async () => {
        const unit = await set1Unit({}, [...testDatabase(), ...duplicateWaypoints()]);
        await enterIdent(unit, 'DUP');
        unit.panel.outer(3); //Row 4 on the last visible row
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(pageId(unit)).toBe('INT 1 ');
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit).slice(0, 3)).toEqual(['INIT POS:DUP    ', `   N 51${D}30.00'  `, `   E  8${D}00.00'  `]);
    });

    it('shows the approval of the row\'s waypoint at ENT; ENT there completes SET 1, CLR there returns to SET 1', async () => {
        for (const exit of ['ENT', 'CLR']) {
            const unit = await set1Unit();
            await enterIdent(unit, 'KLO');
            unit.panel.outer(1);
            await unit.ticks();
            unit.panel.ent();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
            expect(pageId(unit)).toBe('NDB 1 ');
            expect(pageRows(unit)[0]).toBe(' KLO        375 ');
            if (exit === 'ENT') {
                unit.panel.ent();
                await unit.ticks();
                expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
                expect(pageRows(unit)).toEqual(['INIT POS:KLO    ', `   N 41${D}57.00'  `, `   E 21${D}36.00'  `, '           Ok?  ']);
                expect(await cursorCells(unit)).toEqual(['r3 18-20']);
            } else {
                unit.panel.clr();
                await unit.ticks();
                expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
                expect(pageRows(unit)[0]).toBe('INIT POS:       ');
                expect(await cursorCells(unit)).toEqual(['r0 16-20']);
            }
            expect(unit.errors).toEqual([]);
        }
    });

    it('returns to SET 1 at CLR with the old ident and the cursor on it', async () => {
        const unit = await set1Unit();
        await enterIdent(unit, 'BAE');
        unit.panel.ent(); //Approves BAE; the cursor goes to Ok?
        await unit.ticks();
        unit.panel.outer(-3); //Back to the ident
        await unit.ticks();
        await enterIdent(unit, 'KLO');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(pageRows(unit)[0]).toBe('INIT POS:BAE    ');
        expect(await cursorCells(unit)).toEqual(['r0 16-20']);
        expect(pageId(unit)).toBe('*CRSR*');
        //The entry is closed: the next click opens a new one at SET 5
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0].charAt(FIELD)).toBe('A');
        expect(unit.errors).toEqual([]);
    });

    it('leaves nothing behind after a power cycle while it shows', async () => {
        const unit = await set1Unit();
        await enterIdent(unit, 'KLO');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        unit.panel.power();
        unit.panel.power();
        await unit.advance(START_UP_MS);
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(DuplicateWaypointPage);
        expect(pageId(unit)).toBe('NAV 1 ');
        await showPage(unit, 'SET', 1);
        expect(pageRows(unit)[0]).toBe('INIT POS:       ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(unit.errors).toEqual([]);
    });

    it('settles its promise with null at a power-off, so that no answer is left waiting', async () => {
        const unit = await set1Unit();
        const kloes = testDatabase().filter(facility => facility.icaoStruct.ident === 'KLO');
        const answer = mainPage(unit).selectDuplicateWaypoint('KLO', kloes);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        unit.panel.power();
        const settled = await Promise.race([answer, unit.ticks().then(() => 'pending')]);
        expect(settled).toBeNull();
    });

    it('shows a count and row numbers of two digits', async () => {
        const unit = await set1Unit({}, [...testDatabase(), ...sameIdent('MANY', 11)]);
        await enterIdent(unit, 'MANY');
        let text = unit.screen.text();
        expect(text[1].substring(7, 9)).toBe('11');
        expect(rowNumbers(unit)).toEqual([' 1', ' 2', ' 3']);
        unit.panel.outer(10);
        await unit.ticks();
        text = unit.screen.text();
        //The count in cells 7 and 8, the row numbers in cells 10 and 11
        expect(text[1].substring(7, 9)).toBe('11');
        expect(rowNumbers(unit)).toEqual([' 9', '10', '11']);
        expect(pageRows(unit)).toEqual(['MANY  Typ Area  ', '11  9 INT DEU?  ', '   10 INT DEU?  ', '   11 INT DEU?  ']);
        expect(await cursorCells(unit)).toEqual(['r3 10-20']);
        expect(unit.errors).toEqual([]);
    });

    it('does not scroll a list of three: the cursor goes to row 3 and stops there', async () => {
        const unit = await set1Unit({}, [...testDatabase(), ...sameIdent('TRIO', 3)]);
        await enterIdent(unit, 'TRIO');
        expect(await outerSteps(unit, 1, 3)).toEqual([
            [' 1', ' 2', ' 3', 'r2 10-20'],
            [' 1', ' 2', ' 3', 'r3 10-20'],
            [' 1', ' 2', ' 3', 'r3 10-20'],
        ]);
        expect(pageRows(unit)).toEqual(['TRIO  Typ Area  ', ' 3  1 INT DEU?  ', '    2 INT DEU?  ', '    3 INT DEU?  ']);
        expect(unit.errors).toEqual([]);
    });

    it('scrolls a list of four by one row, stops, and scrolls back', async () => {
        const unit = await set1Unit({}, [...testDatabase(), ...sameIdent('QUAD', 4)]);
        await enterIdent(unit, 'QUAD');
        expect(await outerSteps(unit, 1, 4)).toEqual([
            [' 1', ' 2', ' 3', 'r2 10-20'],
            [' 1', ' 2', ' 3', 'r3 10-20'],
            [' 2', ' 3', ' 4', 'r3 10-20'],
            [' 2', ' 3', ' 4', 'r3 10-20'],
        ]);
        expect(await outerSteps(unit, -1, 4)).toEqual([
            [' 2', ' 3', ' 4', 'r2 10-20'],
            [' 2', ' 3', ' 4', 'r1 10-20'],
            [' 1', ' 2', ' 3', 'r1 10-20'],
            [' 1', ' 2', ' 3', 'r1 10-20'],
        ]);
        expect(unit.errors).toEqual([]);
    });

    it('does nothing at ENT and shows no Ent on an empty list', async () => {
        const unit = await set1Unit();
        let settled: Facility | null | 'pending' = 'pending';
        mainPage(unit).selectDuplicateWaypoint('KLO', []).then(answer => settled = answer);
        await unit.ticks();
        unit.panel.outer(1);
        unit.panel.ent();
        const looks = await flashLooks(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        expect(settled).toBe('pending');
        expect(looks.text[2].substring(0, 2)).toBe('  ');
        expect(pageRows(unit)).toEqual([KLO_HEADER, ' 0              ', '                ', '                ']);
        expect(unit.errors).toEqual([]);
    });
});

describe('a user waypoint made by the unit on the Duplicate Waypoint page', () => {
    it("a user waypoint's area on the Duplicate Waypoint page is blank", async () => {
        const {unit, props} = await poweredUnit({
            facilities: [...testDatabase(), airport('KAAA', 47.0, 8.0, {region: 'K1'})],
            storage: {[SET5_KEY]: 'A'},
        });
        addUserWaypoint(props, 'KAAA', 47.1, 8.0);
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
        await enterIdent(unit, 'KAAA');
        expect(pageRows(unit)).toEqual(['KAAA  Typ Area  ', ' 2  1 APT USA?  ', '    2 USR    ?  ', '                ']);
    });
});
