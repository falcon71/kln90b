import {describe, expect, it} from 'vitest';
import {BoundaryType, FacilityType, ICAO} from '@microsoft/msfs-sdk';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {circularAirspace} from '@klncore/testing/navdata/airspaces';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {flashLooks, HOME, mainPage, poweredUnit, poweredUnitWithoutFix, pressKeys, startedUnit} from '../../harness/pages';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {PageProps} from '../../../src/pages/Page';
import {PageType} from '../../../src/Screen';
import {DuplicateWaypointPage} from '../../../src/pages/DuplicateWaypointPage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {UserWaypointCreationPage} from '../../../src/pages/UserWaypointCreationPage';
import {DirectToPage} from '../../../src/pages/DirectToPage';
import {SaveWaypointPage} from '../../../src/pages/SaveWaypointPage';
import {Alt1Page, Alt2Page} from '../../../src/pages/AltPage';
import {Set1Page} from '../../../src/pages/Set1Page';
import {HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage} from '../../harness/waypointPages';
import {CALC_TICK, NM} from '../../harness/nearest';
import {clearMessages, directTo} from '../../harness/navigation';
import {NearestMenuPage} from '../../../src/pages/NearestMenuPage';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {Usr0Page, Usr1Page} from '../../../src/pages/UsrPage';

// The NRST menu and its No Nrst (KLN 89 3-26, 3-27; spec of session 7a, sections 8.1 and 8.2; the KLN 89 trainer,
// 2026-12-06)

const ENT_PROMPT = '\uE010\uE011';
const DEGREE = '\u00B0';
const KEY = 'KLN89.TEST.profile_1.';

/** The page area of the menu */
const MENU_ROWS = ['   NEAREST      ', 'APT? VOR? NDB?  ', 'INT? USR? SUA?  ', 'FSS? CTR?       '];

/** The cursor cells of the choices in reading order, as cursorCells reads them */
const CHOICES = ['r1 0-3', 'r1 5-8', 'r1 10-13', 'r2 0-3', 'r2 5-8', 'r2 10-13', 'r3 0-3', 'r3 5-8'];

/** Two airports north of HOME, AAA rank 1 at 3 NM and BBB at 6 NM, and a VOR VVV at 4 NM */
const FACILITIES = [
    airport('AAA', HOME.lat + NM(3), HOME.lon),
    airport('BBB', HOME.lat + NM(6), HOME.lon),
    vor('VVV', HOME.lat + NM(4), HOME.lon),
];

/** A powered unit over FACILITIES whose nearest lists have answered */
async function nearestUnit(): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit({facilities: FACILITIES});
    await unit.ticks(CALC_TICK);
    return unit;
}

/** The six cells of the status column in each row */
function status(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(0, 6));
}

/** The page id or *CRSR* in the status column's row 3 */
function pageId(unit: HeadlessUnit): string {
    return status(unit)[3];
}

/** The page area's cells the cursor underlines on the lit tick, as `r<row> <first>-<last>` */
async function cursorCells(unit: HeadlessUnit): Promise<string[]> {
    const lit = (await flashLooks(unit)).lit.map(row => row.substring(7));
    const runs: string[] = [];
    lit.forEach((row, index) => {
        for (const match of row.matchAll(/U+/g)) {
            runs.push(`r${index} ${match.index}-${match.index! + match[0].length - 1}`);
        }
    });
    return runs;
}

/** NRST, and one display tick */
async function nrst(unit: HeadlessUnit): Promise<void> {
    unit.panel.nrst();
    await unit.ticks();
}

/** The ident in screen cells 8 to 12, trimmed */
function shownIdent(unit: HeadlessUnit): string {
    return unit.screen.text()[0].substring(8, 13).trim();
}

/** The rank's cell, screen cell 14 of row 0 */
function rankCell(unit: HeadlessUnit): string {
    return unit.screen.text()[0].charAt(14);
}

describe('the NRST menu', () => {
    it('shows the menu with the cursor on APT?', async () => {
        const unit = await nearestUnit();
        await nrst(unit);

        const looks = await flashLooks(unit);
        expect(looks.text).toEqual([
            `--.-nm|${MENU_ROWS[0]}`,
            `------|${MENU_ROWS[1]}`,
            `${ENT_PROMPT} Leg|${MENU_ROWS[2]}`,
            `*CRSR*|${MENU_ROWS[3]}`,
        ]);
        expect(looks.lit[1].substring(7, 11)).toBe('UUUU');
        //The data field's look: the characters go dark, the underline stays lit
        expect(looks.dark[1].substring(7, 11)).toBe('uuuu');
        //The ENT prompt flashes
        expect(looks.lit[2].substring(0, 2)).toBe('..');
        expect(looks.dark[2].substring(0, 2)).toBe('BB');
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('shows the nearest airport after NRST and ENT, from SET 2', async () => {
        const unit = await nearestUnit();
        await showPage(unit, 'SET', 2);
        await nrst(unit);
        unit.panel.ent();
        await unit.ticks(2);

        expect(pageId(unit)).toBe('APT 1 ');
        expect(shownIdent(unit)).toBe('AAA');
        expect(rankCell(unit)).toBe('1');
        expect(unit.screen.pageBarColumn()).not.toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('shows the nearest airport on APT 1 after NRST and ENT, from APT 3 showing another airport', async () => {
        const unit = await nearestUnit();
        await showPage(unit, 'APT', 3);
        unit.panel.crsr();
        unit.panel.inner(1); //A to B: BBB
        unit.panel.crsr();
        await unit.ticks(2);
        expect(shownIdent(unit)).toBe('BBB');
        expect(pageId(unit)).toBe('APT 3 ');

        await nrst(unit);
        unit.panel.ent();
        await unit.ticks(2);
        expect(pageId(unit)).toBe('APT 1 ');
        expect(shownIdent(unit)).toBe('AAA');
        expect(rankCell(unit)).toBe('1');
        //The inner knob walks on from APT 1
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 2 ');
        expect(rankCell(unit)).toBe('1');
    });

    // USR 1 stands in USR 0 while the type's ident has no match: the nearest waypoint decides before the stand-in
    it('shows the nearest user waypoint on USR 1 while USR 0 shows for an ident without a match', async () => {
        const {unit, props} = await poweredUnit({facilities: FACILITIES});
        addUserWaypoint(props, 'MY', HOME.lat + NM(2), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(shownIdent(unit)).toBe('MY');
        unit.panel.crsr();
        unit.panel.inner(1); //M to N: no user waypoint
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);

        await nrst(unit);
        unit.panel.outer(4);
        unit.panel.ent();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageId(unit)).toBe('USR 1 ');
        expect(shownIdent(unit)).toBe('MY');
        expect(rankCell(unit)).toBe('1');
        expect(unit.errors).toEqual([]);
    });

    // Final review of session 7a: a waypoint deleted on OTH 4 left the list only at the next search, up to 16 s later
    describe('after a deletion on OTH 4', () => {
        /** A unit with the user waypoints, searched, that deletes ZQA on OTH 4 by CLR and ENT */
        async function deletedOnOth4(others: [string, number][]): Promise<{ unit: HeadlessUnit, props: PageProps }> {
            const {unit, props} = await poweredUnit({facilities: FACILITIES});
            addUserWaypoint(props, 'ZQA', HOME.lat + NM(3), HOME.lon);
            others.forEach(([ident, nm]) => addUserWaypoint(props, ident, HOME.lat + NM(nm), HOME.lon));
            props.nearestLists.requestSearch();
            await unit.ticks(CALC_TICK);
            expect(props.nearestLists.list('USR')[0].facility.icaoStruct.ident).toBe('ZQA');
            await showPage(unit, 'OTH', 4);
            await unit.ticks();
            unit.panel.crsr(); //Row 1: ZQA, the first by ident
            unit.panel.clr();
            unit.panel.ent();
            return {unit, props};
        }

        it('shows the next user waypoint, not the deleted one, and never saves the deleted one', async () => {
            const {unit, props} = await deletedOnOth4([['ZQB', 6]]);
            expect(props.facilityRepository.get(ICAO.value('U', USER_WAYPOINT, '', 'ZQA'))).toBeUndefined();

            //No tick before the menu's ENT: the list's own search comes only at a calculation tick
            unit.panel.nrst();
            unit.panel.outer(4);
            unit.panel.ent();
            await unit.ticks(2);

            expect(pageId(unit)).toBe('USR 1 ');
            expect(shownIdent(unit)).toBe('ZQB');
            expect(rankCell(unit)).toBe('1');
            expect(unit.storage()[KEY + 'lastUsr']).toBe(ICAO.valueToStringV2(ICAO.value('U', USER_WAYPOINT, '', 'ZQB')));
            expect(unit.errors).toEqual([]);
        });

        it('says No Nrst when the deleted waypoint was the only one', async () => {
            const {unit} = await deletedOnOth4([]);

            //No tick before the menu's ENT: the list's own search comes only at a calculation tick
            unit.panel.nrst();
            unit.panel.outer(4);
            unit.panel.ent();
            await unit.ticks(2);

            expect(status(unit).slice(2)).toEqual(['  No  ', ' Nrst ']);
            expect(pageRows(unit)).toEqual(MENU_ROWS);
            expect(unit.storage()[KEY + 'lastUsr'] ?? '').not.toContain('ZQA');
            expect(unit.errors).toEqual([]);
        });
    });

    // USR 1 and USR 2 move a waypoint by the repository's update: the list orders it at the next calculation tick
    it('shows a moved user waypoint at its new position and rank', async () => {
        const {unit, props} = await poweredUnit({facilities: FACILITIES});
        addUserWaypoint(props, 'ZQA', HOME.lat + NM(3), HOME.lon);
        const zqb = addUserWaypoint(props, 'ZQB', HOME.lat + NM(6), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);

        props.facilityRepository.update(zqb, waypoint => {
            waypoint.lat = HOME.lat + NM(1);
        });
        await unit.ticks(CALC_TICK);
        await nrst(unit);
        unit.panel.outer(4);
        unit.panel.ent();
        await unit.ticks(2);

        expect(shownIdent(unit)).toBe('ZQB');
        expect(rankCell(unit)).toBe('1');
        expect(pageRows(unit)[1]).toBe(`   N 47${DEGREE}01.00'  `);
        expect(unit.errors).toEqual([]);
    });

    it('walks the choices with the outer knob, and counter-clockwise from APT? Leg, and stops at both ends', async () => {
        const unit = await nearestUnit();
        await nrst(unit);
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1, -1, -1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        // Before APT? the mode field of the frame, Leg, outside the page area (design of session 13, section 8.3)
        expect(cells).toEqual([
            ...[...CHOICES, CHOICES[7], ...CHOICES.slice(0, 7).reverse()].map(cell => [cell]), [], [],
        ]);
        expect((await flashLooks(unit)).lit[2].substring(3, 6)).toBe('UUU');
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual([CHOICES[0]]);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
    });

    it('takes the stop at Leg, but OBS keeps its cursor on the choice (the trainer, 2026-12-08; design of session 13, section 3a)', async () => {
        const unit = await nearestUnit();
        const props = mainPage(unit).props;
        //An active waypoint, so that OBS mode shows its course in the mode field, a stop
        directTo(props, HOME, addUserWaypoint(props, 'OBSWP', HOME.lat + 0.5, HOME.lon));
        await unit.ticks(2 * CALC_TICK);
        //The course message of the Direct To (B-3) would put its prompt in row 2
        clearMessages(props);
        await nrst(unit);
        const menu = mainPage(unit).getPage();
        expect(menu).toBeInstanceOf(NearestMenuPage);
        expect(menu.hasModeStop()).toBe(true);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual([CHOICES[1]]);
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(unit.screen.text()[2].substring(3, 6)).toMatch(/^\d{3}$/);
        expect(mainPage(unit).getPage()).toBe(menu);
        expect(await cursorCells(unit)).toEqual([CHOICES[1]]);
        expect((await flashLooks(unit)).lit[2].substring(3, 6)).toBe('...');
        expect(pageId(unit)).toBe('*CRSR*');
    });

    it('ignores the inner knob, pulled or pushed, and CRSR', async () => {
        const unit = await nearestUnit();
        await nrst(unit);
        unit.panel.outer(1);
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pushScan();
        unit.panel.crsr();
        await unit.ticks();

        expect(pageRows(unit)).toEqual(MENU_ROWS);
        expect(pageId(unit)).toBe('*CRSR*');
        expect(await cursorCells(unit)).toEqual([CHOICES[1]]);
        //The page below is still NAV 1
        unit.panel.clr();
        await unit.ticks();
        expect(pageId(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-31, #668
    it.each([false, true])('goes back with CLR and with NRST to the page before with the cursor as it was (on: %s)', async on => {
        const unit = await nearestUnit();
        await showPage(unit, 'SET', 8); //A page whose rows do not change with the time
        if (on) {
            unit.panel.crsr();
        }
        const before = await flashLooks(unit);
        expect(pageId(unit)).toBe(on ? '*CRSR*' : 'SET 8 ');

        await nrst(unit);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        unit.panel.clr();
        expect(await flashLooks(unit)).toEqual(before);

        await nrst(unit);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        await nrst(unit);
        expect(await flashLooks(unit)).toEqual(before);
        expect(unit.screen.pageBarColumn()).not.toBeNull();
    });

    it('says No Nrst for an empty list and keeps the menu', async () => {
        const unit = await nearestUnit();
        await nrst(unit);
        unit.panel.outer(4);
        unit.panel.ent();
        await unit.ticks(2);

        expect(status(unit).slice(2)).toEqual(['  No  ', ' Nrst ']);
        expect(unit.screen.mask().slice(2).map(row => row.substring(0, 6))).toEqual(['IIIIII', 'IIIIII']);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        expect(await cursorCells(unit)).toEqual([CHOICES[4]]);
        //The keys go on working
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual([CHOICES[5]]);
        expect(unit.errors).toEqual([]);
    });

    it('starts on APT? every time', async () => {
        const unit = await nearestUnit();
        await nrst(unit);
        unit.panel.outer(1);
        unit.panel.ent();
        await unit.ticks(2);
        expect(pageId(unit)).toBe('VOR 1 ');
        expect(shownIdent(unit)).toBe('VVV');
        expect(rankCell(unit)).toBe('1');

        await nrst(unit);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        expect(await cursorCells(unit)).toEqual([CHOICES[0]]);
    });

    // FSS? and CTR? have the same case in the tests of their pages. The trainer, 2026-12-31: all eight choices (#654)
    it.each(CHOICES.map((_, index) => index))('says No Nrst for choice %i with nothing about, and keeps the menu and its cursor', async index => {
        const {unit} = await poweredUnit();
        await unit.ticks(4 * CALC_TICK);
        await nrst(unit);
        unit.panel.outer(index);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        expect(unit.screen.text().map(row => row.substring(0, 6)).slice(2)).toEqual(['  No  ', ' Nrst ']);
        expect(await cursorCells(unit)).toEqual([CHOICES[index]]);
        expect(unit.errors).toEqual([]);
    });

    it('cancels an entry in progress below, the cursor staying on its field', async () => {
        const unit = await nearestUnit();
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        const onLatitude = pageRows(unit); //With the cursor on, the page shows Ok?
        unit.panel.inner(1); //The latitude's hemisphere: the entry starts
        await unit.ticks();
        expect(pageRows(unit)).not.toEqual(onLatitude);

        await nrst(unit);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual(onLatitude);
        expect(pageRows(unit)[1]).toBe(`   N 47${DEGREE}00.00'  `);
        expect(pageId(unit)).toBe('*CRSR*'); //The cursor stays on (the KLN 89 trainer, 2026-12-31, #668)
    });

    it('keeps the cursor of a waypoint page on its cell, and an ident without a match gives way to the last waypoint matched', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase()});
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        unit.panel.crsr();
        unit.panel.inner(1); //Cell 8: B to C, no VOR
        await unit.ticks();

        await nrst(unit);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 '); //The KLN 89 trainer, 2026-12-31, #715
        expect(pageId(unit)).toBe('*CRSR*'); //The KLN 89 trainer, 2026-12-31, #668
    });

    it('does nothing during the start-up pages', async () => {
        const {unit} = await startedUnit();
        const text = unit.screen.text();
        const mask = unit.screen.mask();
        await nrst(unit);
        expect(unit.screen.text()).toEqual(text);
        expect(unit.screen.mask()).toEqual(mask);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(NearestMenuPage);
        expect(unit.errors).toEqual([]);
    });
});

describe('the NRST menu over a pushed page', () => {
    /** SET 1 of a unit over the test database with the cursor on its ident field; SET 5 at A */
    async function set1Unit(withoutFix: boolean): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const options = {facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}};
        const booted = withoutFix ? await poweredUnitWithoutFix(options) : await poweredUnit(options);
        return booted;
    }

    async function openSet1Ident(unit: HeadlessUnit): Promise<void> {
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
    }

    it('ends the entry on the Duplicate Waypoint page: CLR comes back to SET 1 without it (the KLN 89 trainer, 2026-12-29, #694)', async () => {
        const {unit} = await set1Unit(true);
        await openSet1Ident(unit);
        await typeIdent(unit, 'KLO', 0, 16);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);

        await nrst(unit);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(pageRows(unit)[0]).toBe('INIT POS:       ');
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-31, #718: NRST ends the entry that started the creation, whose page is the USR type's own
    // then. The scan's answer arrives after NRST, for a page that is gone (the late answer itself is our own case)
    it('keeps the menu when a creation it covers has a scan still to answer, whose waypoint goes to no approval', async () => {
        const {unit, props} = await set1Unit(false);
        addUserWaypoint(props, 'ZQA', 47 + 10 / 60, 8 + 20 / 60);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        await openSet1Ident(unit);
        await typeIdent(unit, 'ZQE', 0, 16);
        unit.panel.ent();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        unit.panel.outer(-3); //from User Pos L/L? to the third ident cell: the prefix ZQ
        await unit.ticks();
        unit.panel.pullScan();
        unit.panel.inner(-1); //from ZQE back to ZQA, which answers after NRST
        unit.panel.nrst();
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        await unit.ticks(2);
        unit.panel.pushScan();
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        unit.panel.clr();
        await unit.ticks();
        //The creation ended with the key, and the last user waypoint the type matched shows (the trainer, 2026-12-31, #715)
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit).slice(0, 3)).toEqual([' ZQA            ', `   N 47${DEGREE}10.00'  `, `   E  8${DEGREE}20.00'  `]);
        expect(await cursorCells(unit)).toEqual(['r0 1-1']);
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-31 (report-overlay-pages.md, Follow-up 3), #718. ALT 2 beneath the Direct To page is a call, by the
// rule read for ALT 1
describe('NRST and ALT on the Direct To page over a page that NRST drops too (#718)', () => {
    const CASES: { name: string, type: PageType, number: number, open: (unit: HeadlessUnit) => Promise<void>, shows: string }[] = [
        {
            name: 'the menu with its cursor on INT?', type: 'CAL', number: 2, shows: MENU_ROWS[0],
            open: async unit => {
                await nrst(unit);
                unit.panel.outer(3);
                await unit.ticks();
                expect(await cursorCells(unit)).toEqual(['r2 0-3']);
            },
        },
        {
            name: 'SUA 1', type: 'CAL', number: 2, shows: 'AREA            ',
            open: async unit => {
                await nrst(unit);
                unit.panel.outer(5);
                unit.panel.ent();
                await unit.ticks();
            },
        },
        {name: 'ALT 1', type: 'CAL', number: 2, shows: '  BARO:', open: pressKeys('alt')},
        {name: 'ALT 2', type: 'CAL', number: 2, shows: 'Vnv ', open: pressKeys('alt', 'alt')},
        {
            name: 'the Save page with an ident typed', type: 'NAV', number: 2, shows: '  Save WPT at   ',
            open: async unit => {
                unit.panel.ent();
                await unit.ticks();
                await typeIdent(unit, 'BA', 3, 14);
                expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
                expect(pageRows(unit)[3]).toBe('WPT Id:BA       ');
            },
        },
    ];

    /** The unit on the page of the case, opened from CAL 2 or NAV 2 with the cursor off, under the Direct To page */
    async function underDirectTo({type, number, open, shows}: typeof CASES[number]): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const booted = await poweredUnit({
            facilities: FACILITIES, storage: {[SET5_KEY]: 'B'},
            airspaces: [circularAirspace('AREA', BoundaryType.Restricted, [HOME.lat, HOME.lon + 0.3], 3)],
        });
        const {unit} = booted;
        await unit.ticks(4 * CALC_TICK);
        await showPage(unit, type, number);
        await open(unit);
        expect(pageRows(unit)[0].substring(0, shows.length)).toBe(shows);
        await pressKeys('directTo')(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        return booted;
    }

    /** The page the case was opened from shows, its cursor off, and nothing was saved */
    function expectStart({unit, props}: { unit: HeadlessUnit, props: PageProps }, {type, number}: typeof CASES[number]): void {
        expect(pageId(unit)).toBe(`${type} ${number} `);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(props.facilityRepository.size([FacilityType.USR])).toBe(0);
        expect(unit.errors).toEqual([]);
    }

    it.each(CASES)('NRST opens one new menu over $name, and CLR then shows the page before', async testCase => {
        const booted = await underDirectTo(testCase);
        const {unit} = booted;
        await nrst(unit);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        expect(await cursorCells(unit)).toEqual(['r1 0-3']);
        await pressKeys('clr')(unit);
        expectStart(booted, testCase);
        await pressKeys('clr', 'clr')(unit);
        expectStart(booted, testCase);
    });

    it.each(CASES)('ALT over $name gives ALT 1, ALT 2 and the page before', async testCase => {
        const booted = await underDirectTo(testCase);
        const {unit} = booted;
        await pressKeys('alt')(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        await pressKeys('alt')(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt2Page);
        await pressKeys('alt')(unit);
        expectStart(booted, testCase);
        await pressKeys('alt')(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
    });
});
