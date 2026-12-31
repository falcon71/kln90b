import {describe, expect, it} from 'vitest';
import {FacilityType, ICAO, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {TEMPORARY_WAYPOINT, USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {
    COVERS, enterDigits, flashLooks, HOME, loseFix, mainPage, powerCycleToFrame, poweredUnit, pageId, press, pressKeys, scratchpad,
} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage} from '../../harness/waypointPages';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {GatedFacilityClient} from '../../harness/GatedFacilityClient';
import {CALC_TICK, showNearest} from '../../harness/nearest';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {destination, expectedRows} from '../../harness/geo';
import {PageProps} from '../../../src/pages/Page';
import {Usr0Page, Usr1Page, Usr2Page, Usr3Page} from '../../../src/pages/UsrPage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';

const D = '\u00B0';
const ENT_PROMPT = '\uE010\uE011';
const KEY = 'KLN89.TEST.profile_1.';
const PLAIN = '.'.repeat(16);
const BLANK = ' '.repeat(16);
const BEARING_LINE = new RegExp(`^>[ \\d]{3}${D}To [ \\d.]{4}nm  $`);

/** The user waypoints of the tests: 9A and 9B, which the trainer had, and ZQA */
const NINE_A = {lat: 46.5, lon: 7.5};
const NINE_B = {lat: 46.6, lon: 7.6};
const ZQA = {lat: 47 + 10 / 60, lon: 8 + 20 / 60};
/** TRA as navdata.ts gives it: N 47 41.37 E 8 26.22, the variation 2 W */
const TRA = {lat: 47 + 41.37 / 60, lon: 8 + 26.22 / 60, eastVariation: -2};
/** Where 164.0 magnetic and 13.0 NM from TRA lie, 162.0 true: near KLO, the nearest VOR there */
const FROM_TRA = destination(TRA, 162, 13);
/** KLO as navdata.ts gives it: N 47 27.42 E 8 32.73, the variation 3 E */
const KLO = {lat: 47 + 27.42 / 60, lon: 8 + 32.73 / 60, eastVariation: 3};

/** The rows of USR 0 for the ident (3-56; the KLN 89 trainer, 2026-12-05) */
function usr0Rows(ident: string): string[] {
    return [` ${ident.padEnd(5, ' ')} USR at:  `, ' User Pos L/L?  ', ' User Pos R/D?  ', ' Present Pos?   '];
}

/** Rows 2 to 4 of the L/L template on USR 1 */
const TEMPLATE = [`   _ __${D}__.__'  `, `   ____${D}__.__'  `, `>---${D}To ----nm  `];
/** Rows 2 to 4 of the R/D form on USR 2 */
const RD_FORM = [' Ref:    _____  ', ` Rad:   ___._${D}  `, ' Dis:  ___._nm  '];
/** Rows 2 to 4 of USR 3 during a creation */
const NO_MATCHING = ['  No Matching   ', '   Waypoint     ', BLANK];

/** The cursor on an ident cell, 0 to 4 */
function onCell(cell: number): string[] {
    return ['.'.repeat(1 + cell) + 'U' + '.'.repeat(14 - cell), PLAIN, PLAIN, PLAIN];
}

const ON_LL = [PLAIN, '.UUUUUUUUUUUUU..', PLAIN, PLAIN];
const ON_RD = [PLAIN, PLAIN, '.UUUUUUUUUUUUU..', PLAIN];
const ON_PRESENT = [PLAIN, PLAIN, PLAIN, '.UUUUUUUUUUUU...'];
const ON_LATITUDE = [PLAIN, '...UUUUUUUUUUU..', PLAIN, PLAIN];
const ON_LONGITUDE = [PLAIN, PLAIN, '...UUUUUUUUUUU..', PLAIN];
const ON_REF = [PLAIN, '.........UUUUU..', PLAIN, PLAIN];
const ON_RAD = [PLAIN, PLAIN, '........UUUUUU..', PLAIN];
const ON_DIS = [PLAIN, PLAIN, PLAIN, '.......UUUUUUU..'];

const NINE_C = ICAO.value('U', USER_WAYPOINT, '', '9C');

/** A powered unit with fix at HOME, 9A, 9B and ZQA stored, SET 5 at A, that shows 9B on the USR page given */
async function usrUnit(number: 1 | 2 | 3 = 1, configure?: (props: PageProps) => void): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
    addUserWaypoint(props, '9A', NINE_A.lat, NINE_A.lon);
    addUserWaypoint(props, '9B', NINE_B.lat, NINE_B.lon);
    addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
    configure?.(props);
    await showPage(unit, 'USR', number);
    await unit.ticks(2);
    expect(pageRows(unit)[0]).toBe(' 9A             ');
    unit.panel.pullScan();
    unit.panel.inner(1);
    await unit.ticks(2);
    unit.panel.pushScan();
    await unit.ticks();
    expect(pageRows(unit)[0]).toBe(' 9B             ');
    return {unit, props};
}

/** Turns the cursor on and types 9C over 9B: the click on the second cell, which leaves the ident without a match */
async function typeNineC(unit: HeadlessUnit): Promise<void> {
    unit.panel.crsr();
    unit.panel.outer(1);
    unit.panel.inner(1); //B to C
    await unit.ticks(2);
    expect(pageRows(unit)).toEqual(usr0Rows('9C'));
}

/** USR 0 of 9C, with the cursor on the choice given: 0 User Pos L/L?, 1 User Pos R/D?, 2 Present Pos? */
async function onChoice(unit: HeadlessUnit, choice: 0 | 1 | 2): Promise<void> {
    await typeNineC(unit);
    unit.panel.outer(4 + choice); //from the second ident cell
    await unit.ticks();
}

/** The page area's mask of the lit ticks of one flash cycle, and the status column's row 3 text */
async function litLooks(unit: HeadlessUnit): Promise<{ mask: string[], statusRow3: string }> {
    const looks = await flashLooks(unit);
    return {mask: looks.lit.map(row => row.substring(7)), statusRow3: looks.text[2].substring(0, 6)};
}

/** The latitude, which has the cursor, opened and entered as N 44 with ENT: the minutes take the zero fill */
async function enterNorth44(unit: HeadlessUnit): Promise<void> {
    unit.panel.inner(1); //N
    unit.panel.outer(1);
    unit.panel.inner(5); //4
    unit.panel.outer(1);
    unit.panel.inner(5); //4
    await unit.ticks();
    expect(pageRows(unit)[1]).toBe(`   N 44${D}__.__'  `);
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

/** Enters TRA into Ref, which has the cursor, and approves it on its VOR 1 */
async function enterTra(unit: HeadlessUnit): Promise<void> {
    await typeIdent(unit, 'TRA', 1, 16);
    unit.panel.ent();
    await unit.ticks();
    expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    unit.panel.ent();
    await unit.ticks();
}

/** Enters a value into the editor that has the cursor and closes it with ENT */
async function enterValue(unit: HeadlessUnit, digits: string): Promise<void> {
    await enterDigits(unit, digits);
    unit.panel.ent();
    await unit.ticks();
}

/** The user waypoint 9C as the repository holds it, or null */
function nineC(props: PageProps): UserFacility | null {
    return (props.facilityRepository.get(NINE_C) ?? null) as UserFacility | null;
}

function userWaypointCount(props: PageProps): number {
    return props.facilityRepository.size([FacilityType.USR]);
}

describe('USR 0', () => {
    it.each([1, 2, 3] as const)('the click that leaves the ident without a match shows USR 0, from USR %i', async number => {
        const {unit} = await usrUnit(number);
        await typeNineC(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect(pageMask(unit)).toEqual(onCell(1));
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('USR 0 ');
        expect(pageRows(unit)).toEqual(usr0Rows('9C'));

        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(-1); //C back to B
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' 9B             ');
        expect(mainPage(unit).getPage().pageNumber).toBe(number);
        expect(pageMask(unit)).toEqual(onCell(1));
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe(`USR ${number} `);
        expect(unit.errors).toEqual([]);
    });

    it('a database ident is no user waypoint', async () => {
        const {unit} = await usrUnit();
        unit.panel.crsr();
        unit.panel.inner(11); //9 to K, the first letter of the airports of the test database
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(usr0Rows('K'));
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect(unit.errors).toEqual([]);
    });

    it('the inner knob does nothing on USR 0, cursor off, both ways', async () => {
        const {unit} = await usrUnit(2);
        await typeNineC(unit);
        unit.panel.crsr();
        await unit.ticks();
        const page = mainPage(unit).getPage();
        for (const direction of [1, 1, -1, -1, -1]) {
            unit.panel.inner(direction);
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBe(page);
            expect(pageRows(unit)).toEqual(usr0Rows('9C'));
            expect(pageId(unit)).toBe('USR 0 ');
        }
        expect(unit.errors).toEqual([]);
    });

    it('the cursor stops on the ident cells and the three prompts; Present Pos? is the end', async () => {
        const {unit} = await usrUnit();
        await typeNineC(unit);
        unit.panel.crsr();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onCell(0));
        for (let cell = 1; cell < 5; cell++) {
            unit.panel.outer(1);
            const looks = await litLooks(unit);
            expect(looks.mask).toEqual(onCell(cell));
            expect(looks.statusRow3.substring(0, 2)).not.toBe(ENT_PROMPT);
        }
        for (const mask of [ON_LL, ON_RD, ON_PRESENT, ON_PRESENT]) {
            unit.panel.outer(1);
            const looks = await litLooks(unit);
            expect(looks.mask).toEqual(mask);
            expect(looks.statusRow3.substring(0, 2)).toBe(ENT_PROMPT);
        }
        unit.panel.outer(-2);
        await unit.ticks();
        expect((await litLooks(unit)).mask).toEqual(ON_LL);
        unit.panel.outer(-1);
        expect((await litLooks(unit)).mask).toEqual(onCell(4));
        expect(unit.errors).toEqual([]);
    });

    it('Present Pos? creates the waypoint at the present position and shows USR 1 with the cursor off', async () => {
        const {unit, props} = await usrUnit(3);
        const before = userWaypointCount(props);
        await onChoice(unit, 2);
        unit.panel.ent();
        await unit.ticks();
        const created = nineC(props)!;
        expect(created).not.toBeNull();
        expect(created.lat).toBeCloseTo(HOME.lat, 9);
        expect(created.lon).toBeCloseTo(HOME.lon, 9);
        expect(userWaypointCount(props)).toBe(before + 1);
        expect(unit.storage()[KEY + 'lastUsr']).toBe(ICAO.valueToStringV2(NINE_C));
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(pageRows(unit)).toEqual([' 9C             ', `   N 47${D}00.00'  `, `   E  8${D}00.00'  `, `>  0${D}To  0.0nm  `]);
        expect(pageId(unit)).toBe('USR 1 ');
        expect(unit.errors).toEqual([]);
    });

    // The ident got its waypoint while USR 0 showed, here by another instrument: a creation never replaces a stored
    // waypoint, and the page shows the stored one (a call; the trainer offers no way to reach this)
    it('Present Pos? for an ident stored meanwhile keeps the stored waypoint and shows it', async () => {
        const {unit, props} = await usrUnit(3);
        await onChoice(unit, 2);
        addUserWaypoint(props, '9C', 46.7, 7.7);
        const before = userWaypointCount(props);
        unit.panel.ent();
        await unit.ticks();
        expect(nineC(props)!.lat).toBe(46.7);
        expect(nineC(props)!.lon).toBe(7.7);
        expect(userWaypointCount(props)).toBe(before);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit).slice(0, 3)).toEqual([' 9C             ', `   N 46${D}42.00'  `, `   E  7${D}42.00'  `]);
        expect(unit.errors).toEqual([]);
    });

    it("Present Pos? without a fix creates the waypoint at the receiver's last position", async () => {
        const {unit, props} = await usrUnit();
        loseFix(props);
        expect(props.gps.isValid()).toBe(false);
        await onChoice(unit, 2);
        unit.panel.ent();
        await unit.ticks();
        const created = nineC(props)!;
        expect(created.lat).toBeCloseTo(HOME.lat, 9);
        expect(created.lon).toBeCloseTo(HOME.lon, 9);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)[0]).toBe(' 9C             ');
        expect(unit.errors).toEqual([]);
    });

    it('the pulled inner knob scans from the last match (#202): the waypoint shows on the page number USR 0 replaced', async () => {
        const {unit} = await usrUnit(2);
        await typeNineC(unit);
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.pullScan();
        unit.panel.inner(1); //9B, the last match, to ZQA
        await unit.ticks(2);
        unit.panel.pushScan();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageRows(unit)[0]).toBe(' ZQA            ');
        expect(pageId(unit)).toBe('USR 2 ');
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-31 (#642). The waypoint is far outside the 200 NM of the nearest list
    it.each([1, -1])('a scan step (%i) from an ident without a match shows the only user waypoint (#642)', async direction => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        addUserWaypoint(props, 'FARR', 30, -20);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        const shown = pageRows(unit);
        expect(shown[0]).toBe(' FARR           ');
        unit.panel.crsr();
        unit.panel.inner(2); //F to H
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(usr0Rows('H'));
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.inner(direction);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)).toEqual(shown);
        expect(unit.errors).toEqual([]);
    });

    it('a short last match keeps its blanks in the prefix of the scan, as a waypoint shown does (#642)', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        addUserWaypoint(props, 'AB', 46.5, 7.5);
        addUserWaypoint(props, 'ABC', 46.6, 7.6);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' AB             ');
        unit.panel.crsr();
        unit.panel.inner(1); //A to B, no user waypoint
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(usr0Rows('B'));
        unit.panel.outer(3); //the fourth cell: the prefix is AB and a blank, which ABC does not start with
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' AB             ');
        unit.panel.inner(1); //from AB shown, the prefix is the same
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' AB             ');
        expect(unit.errors).toEqual([]);
    });

    it('without any user waypoint the type shows USR 0 for the ident 0', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase()});
        await showPage(unit, 'USR', 0);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect(pageRows(unit)).toEqual(usr0Rows('0'));
        expect(pageId(unit)).toBe('USR 0 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('the L/L template', () => {
    it("User Pos L/L? shows the template; nothing is created after the latitude alone; the longitude's ENT creates it", async () => {
        const {unit, props} = await usrUnit(2);
        const before = userWaypointCount(props);
        await onChoice(unit, 0);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)).toEqual([' 9C             ', ...TEMPLATE]);
        expect(pageMask(unit)).toEqual(ON_LATITUDE);

        await enterNorth44(unit);
        expect(pageRows(unit)[1]).toBe(`   N 44${D}00.00'  `);
        expect(pageMask(unit)).toEqual(ON_LONGITUDE);
        expect(userWaypointCount(props)).toBe(before);
        expect(nineC(props)).toBeNull();

        await enterWest10(unit);
        const created = nineC(props)!;
        expect(created.lat).toBe(44);
        expect(created.lon).toBe(-10);
        expect(userWaypointCount(props)).toBe(before + 1);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        const rows = pageRows(unit);
        expect(rows.slice(0, 3)).toEqual([' 9C             ', `   N 44${D}00.00'  `, `   W 10${D}00.00'  `]);
        expect(rows[3]).toMatch(BEARING_LINE);
        expect(pageId(unit)).toBe('USR 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('the cursor stops on the ident cells, the latitude and the longitude; CLR without an entry does nothing', async () => {
        const {unit} = await usrUnit();
        await onChoice(unit, 0);
        unit.panel.ent();
        await unit.ticks();
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(ON_LONGITUDE);
        unit.panel.outer(1); //the bearing line is no stop
        await unit.ticks();
        expect(pageMask(unit)).toEqual(ON_LONGITUDE);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' 9C             ', ...TEMPLATE]);
        unit.panel.outer(-2);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onCell(4));
        expect(unit.errors).toEqual([]);
    });

    it('the longitude first, then the latitude, creates it too', async () => {
        const {unit, props} = await usrUnit();
        await onChoice(unit, 0);
        unit.panel.ent();
        unit.panel.outer(1);
        await unit.ticks();
        await enterWest10(unit);
        expect(nineC(props)).toBeNull();
        expect(pageRows(unit)).toEqual([' 9C             ', TEMPLATE[0], `   W 10${D}00.00'  `, TEMPLATE[2]]);
        expect(pageMask(unit)).toEqual(ON_LONGITUDE);
        unit.panel.outer(-1);
        await unit.ticks();
        await enterNorth44(unit);
        const created = nineC(props)!;
        expect(created.lat).toBe(44);
        expect(created.lon).toBe(-10);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });
});

describe('the creation on USR 1 to USR 3', () => {
    it('during a creation USR 2 shows the R/D form and USR 3 No Matching Waypoint, and a latitude stays over the visit', async () => {
        const {unit, props} = await usrUnit();
        await onChoice(unit, 0);
        unit.panel.ent();
        await unit.ticks();
        await enterNorth44(unit);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageRows(unit)).toEqual([' 9C             ', ...RD_FORM]);
        expect(pageId(unit)).toBe('USR 2 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr3Page);
        expect(pageRows(unit)).toEqual([' 9C             ', ...NO_MATCHING]);
        expect(pageId(unit)).toBe('USR 3 ');

        //USR 3's lines are read-only: the cursor stops only on the ident cells
        unit.panel.crsr();
        unit.panel.outer(8);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onCell(4));
        unit.panel.crsr();

        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)).toEqual([' 9C             ', `   N 44${D}00.00'  `, TEMPLATE[1], TEMPLATE[2]]);
        expect(nineC(props)).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('the R/D form of USR 2 creates the waypoint after User Pos L/L?', async () => {
        const {unit, props} = await usrUnit();
        await onChoice(unit, 0);
        unit.panel.ent();
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(1); //USR 2
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(ON_REF);
        await enterTra(unit);
        await enterValue(unit, '1640');
        await enterValue(unit, '0130');
        const created = nineC(props)!;
        expect(created.lat).toBeCloseTo(FROM_TRA.lat, 7);
        expect(created.lon).toBeCloseTo(FROM_TRA.lon, 7);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(unit.errors).toEqual([]);
    });

    it('the L/L template of USR 1 creates the waypoint after User Pos R/D?', async () => {
        const {unit, props} = await usrUnit();
        await onChoice(unit, 1);
        unit.panel.ent();
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(-1); //USR 1
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' 9C             ', ...TEMPLATE]);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        await enterNorth44(unit);
        await enterWest10(unit);
        const created = nineC(props)!;
        expect(created.lat).toBe(44);
        expect(created.lon).toBe(-10);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(unit.errors).toEqual([]);
    });
});

describe('the R/D form', () => {
    /** USR 2 of the R/D form for 9C, the cursor on Ref */
    async function rdForm(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const booted = await usrUnit(3);
        await onChoice(booted.unit, 1);
        booted.unit.panel.ent();
        await booted.unit.ticks();
        expect(mainPage(booted.unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageRows(booted.unit)).toEqual([' 9C             ', ...RD_FORM]);
        expect(pageMask(booted.unit)).toEqual(ON_REF);
        return booted;
    }

    /** The waypoint is created at 164.0 and 13.0 NM from TRA, the cursor off, USR 2 showing the values entered */
    async function expectCreated(unit: HeadlessUnit, props: PageProps): Promise<void> {
        const created = nineC(props)!;
        expect(created).not.toBeNull();
        expect(created.lat).toBeCloseTo(FROM_TRA.lat, 7);
        expect(created.lon).toBeCloseTo(FROM_TRA.lon, 7);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(pageRows(unit)).toEqual([' 9C             ', ' Ref:    TRA    ', ` Rad:   164.0${D}  `, ' Dis:   13.0nm  ']);

        //They stay while the page stays; USR 1 and back shows the nearest VOR
        await unit.ticks(4);
        expect(pageRows(unit)[1]).toBe(' Ref:    TRA    ');
        unit.panel.inner(-1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' 9C             ', ...expectedRows(KLO, 'KLO', created)]);
        expect(unit.errors).toEqual([]);
    }

    it('Ref, Rad, Dis: the approval of Ref puts the cursor on Rad, and the Dis that fills the last of the three creates the waypoint', async () => {
        const {unit, props} = await rdForm();
        await enterTra(unit);
        expect(pageRows(unit)).toEqual([' 9C             ', ' Ref:    TRA    ', RD_FORM[1], RD_FORM[2]]);
        expect(pageMask(unit)).toEqual(ON_RAD);
        await enterValue(unit, '1640');
        expect(nineC(props)).toBeNull();
        expect(pageMask(unit)).toEqual(ON_DIS);
        await enterValue(unit, '0130');
        await expectCreated(unit, props);
    });

    it('Rad, Dis, Ref: the approval of Ref blanks Rad and Dis, which are entered again and then create the waypoint', async () => {
        const {unit, props} = await rdForm();
        unit.panel.outer(1);
        await unit.ticks();
        await enterValue(unit, '1640');
        expect(pageMask(unit)).toEqual(ON_DIS);
        await enterValue(unit, '0130');
        expect(nineC(props)).toBeNull();
        expect(pageRows(unit)).toEqual([' 9C             ', RD_FORM[0], ` Rad:   164.0${D}  `, ' Dis:   13.0nm  ']);
        expect(pageMask(unit)).toEqual(ON_DIS);
        unit.panel.outer(-2);
        await unit.ticks();
        await enterTra(unit);
        expect(nineC(props)).toBeNull();
        expect(pageRows(unit)).toEqual([' 9C             ', ' Ref:    TRA    ', RD_FORM[1], RD_FORM[2]]);
        expect(pageMask(unit)).toEqual(ON_RAD);
        await enterValue(unit, '1640');
        expect(nineC(props)).toBeNull();
        await enterValue(unit, '0130');
        await expectCreated(unit, props);
    });

    it('Dis, Ref, Rad: the Dis the Ref blanked is entered again, and its ENT creates the waypoint', async () => {
        const {unit, props} = await rdForm();
        unit.panel.outer(2);
        await unit.ticks();
        await enterValue(unit, '0130');
        expect(nineC(props)).toBeNull();
        unit.panel.outer(-2);
        await unit.ticks();
        await enterTra(unit);
        expect(pageRows(unit)).toEqual([' 9C             ', ' Ref:    TRA    ', RD_FORM[1], RD_FORM[2]]);
        await enterValue(unit, '1640');
        expect(nineC(props)).toBeNull();
        expect(pageMask(unit)).toEqual(ON_DIS);
        await enterValue(unit, '0130');
        await expectCreated(unit, props);
    });

    // The trainer, 2026-12-27: Ref of USR 2 refuses an ident no waypoint has, the form's own ident too, and offers no creation
    it.each(['ZQE', '9C'])('Ref refuses %s, which no waypoint has, with NoSuch / Wpt, and is blank again with the cursor on it (#635)', async ident => {
        const {unit, props} = await rdForm();
        const before = userWaypointCount(props);
        await typeIdent(unit, ident, 1, 16);
        expect(pageRows(unit)[1]).toBe(` Ref:    ${ident.padEnd(5, ' ')}  `);
        unit.panel.ent();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['NoSuch', ' Wpt  ']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageRows(unit)).toEqual([' 9C             ', ...RD_FORM]);
        expect(pageMask(unit)).toEqual(ON_REF);
        expect(userWaypointCount(props)).toBe(before);

        //The form goes on as if nothing had been typed
        await enterTra(unit);
        await enterValue(unit, '1640');
        await enterValue(unit, '0130');
        await expectCreated(unit, props);
    });
});

describe('the end of a creation', () => {
    it('a click on the ident cancels the creation; going back to the ident brings nothing back', async () => {
        const {unit, props} = await usrUnit();
        await onChoice(unit, 0);
        unit.panel.ent();
        await unit.ticks();
        await enterNorth44(unit);
        unit.panel.outer(-2); //the last ident cell
        unit.panel.outer(-3); //the second
        unit.panel.inner(1); //C to D
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect(pageRows(unit)).toEqual(usr0Rows('9D'));
        expect(pageMask(unit)).toEqual(onCell(1));
        unit.panel.inner(-1); //D back to C
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect(pageRows(unit)).toEqual(usr0Rows('9C'));
        unit.panel.outer(4); //User Pos L/L?
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' 9C             ', ...TEMPLATE]);
        expect(nineC(props)).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('leaving the type forgets the typed ident and the creation; the type comes back on the last waypoint shown', async () => {
        const {unit, props} = await usrUnit(3);
        await typeNineC(unit);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.outer(-1);
        await unit.ticks();
        //In the first tick, as on every waypoint page: USR 0 gives the last waypoint back as it is left
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr3Page);
        expect(pageRows(unit)[0]).toBe(' 9B             ');

        //A creation is forgotten too, and the type comes back on the page the creation showed
        await typeNineC(unit);
        unit.panel.outer(4); //User Pos L/L?
        unit.panel.ent();
        await unit.ticks();
        await enterNorth44(unit);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.outer(-1);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)[0]).toBe(' 9B             ');
        expect(pageRows(unit)[1]).toBe(`   N 46${D}36.00'  `);
        await typeNineC(unit);
        unit.panel.outer(4);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' 9C             ', ...TEMPLATE]);
        expect(nineC(props)).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('without any user waypoint, leaving the type forgets the creation and the typed ident: the type comes back on the ident 0', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase()});
        await showPage(unit, 'USR', 0);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.outer(5); //User Pos L/L?
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' 0              ', ...TEMPLATE]);
        await enterNorth44(unit);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.outer(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect(pageRows(unit)).toEqual(usr0Rows('0'));

        //A typed ident is forgotten too
        unit.panel.crsr();
        unit.panel.inner(1); //0 to 1
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(usr0Rows('1'));
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(usr0Rows('0'));
        expect(unit.errors).toEqual([]);
    });

    it('a power-off during a creation stores nothing', async () => {
        const {unit, props} = await usrUnit();
        const before = userWaypointCount(props);
        await onChoice(unit, 0);
        unit.panel.ent();
        await unit.ticks();
        await enterNorth44(unit);
        await powerCycleToFrame(unit);
        expect(nineC(props)).toBeNull();
        expect(userWaypointCount(props)).toBe(before);
        const slots = Object.entries(unit.storage()).filter(([key, value]) =>
            key.startsWith(KEY + 'usr') && typeof value === 'string' && value !== '');
        expect(slots.length).toBe(before);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)[0]).toBe(' 9B             ');
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-31 (report-overlay-pages.md, 1.2 and 1.6), #715: what a page over a USR page leaves of an ident
// without a match depends on the key and on the store. D-> counts by itself: under D-> MSG MSG the USR page is beneath D->.
// By analogy, not read there: USR 3 as the page the choices replaced, the R/D form without a Ref under NRST, D-> and ALT with a
// user waypoint stored, a user waypoint shown, and every case of a temporary waypoint
describe('the choices and the forms under another page (#715)', () => {
    const MSG = COVERS.filter(c => c.name === 'MSG MSG');
    const PAGES = COVERS.filter(c => c.name !== 'MSG MSG');
    const NINE_B_ROWS = [' 9B             ', `   N 46${D}36.00'  `, `   E  7${D}36.00'  `];
    const NO_CURSOR = [PLAIN, PLAIN, PLAIN, PLAIN];

    interface State {
        name: string;
        /** From the choices, the cursor on the second ident cell */
        go: (unit: HeadlessUnit) => Promise<void>;
        /** The cursor there */
        mask: string[];
    }

    /** Turns the outer knob and waits a display tick */
    async function outer(unit: HeadlessUnit, clicks: number): Promise<void> {
        unit.panel.outer(clicks);
        await unit.ticks();
    }

    async function openLatLon(unit: HeadlessUnit): Promise<void> {
        await outer(unit, 4);
        await press(unit, 'ent');
    }

    async function openRadDis(unit: HeadlessUnit): Promise<void> {
        await outer(unit, 5);
        await press(unit, 'ent');
    }

    const cursorOff = (unit: HeadlessUnit) => press(unit, 'crsr');

    /** The choices of USR 0 */
    const CHOICES: State[] = [
        {name: 'the choices, the cursor on the ident', go: async () => undefined, mask: onCell(1)},
        {name: 'the choices, the cursor on User Pos R/D?', go: unit => outer(unit, 5), mask: ON_RD},
        {name: 'the choices, the cursor off', go: cursorOff, mask: NO_CURSOR},
    ];
    const LL: State[] = [
        {name: 'the L/L form', go: openLatLon, mask: ON_LATITUDE},
        {
            name: 'the L/L form, the cursor off', mask: NO_CURSOR,
            go: async unit => {
                await openLatLon(unit);
                await cursorOff(unit);
            },
        },
        {
            name: 'the L/L form with its latitude', mask: ON_LONGITUDE,
            go: async unit => {
                await openLatLon(unit);
                await enterNorth44(unit);
            },
        },
    ];
    const RD: State[] = [
        {name: 'the R/D form', go: openRadDis, mask: ON_REF},
        {
            name: 'the R/D form with its Ref', mask: ON_RAD,
            go: async unit => {
                await openRadDis(unit);
                await enterTra(unit);
            },
        },
    ];

    /** USR 0 without a user waypoint, with 0A typed and the cursor on its second cell */
    async function emptyUnit(before?: (props: PageProps) => void, options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}, ...options});
        before?.(props);
        await showPage(unit, 'USR', 0);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(usr0Rows('0'));
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(1); //the blank to A
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(usr0Rows('0A'));
        return {unit, props};
    }

    describe('no user waypoint stored: every key alike', () => {
        it.each(COVERS.flatMap(cover => CHOICES.map(state => ({cover, state}))))(
            '$cover.name over $state.name gives the ident 0, and the choices and the cursor stay', async ({cover, state}) => {
                const {unit} = await emptyUnit();
                await state.go(unit);
                await cover.cover(unit);
                expect(pageRows(unit)).toEqual(usr0Rows('0'));
                expect((await litLooks(unit)).mask).toEqual(state.mask);
                expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
                expect(unit.errors).toEqual([]);
            });

        // The trainer erases an accepted latitude and keeps an accepted Ref: taken for a defect of it, ours keeps both
        // (docs/decisions.md)
        it.each(COVERS.flatMap(cover => [...LL, ...RD].map(state => ({cover, state}))))(
            '$cover.name over $state.name leaves it with what was entered', async ({cover, state}) => {
                const {unit} = await emptyUnit();
                await state.go(unit);
                const before = await flashLooks(unit);
                expect(before.text[0].substring(7)).toBe(' 0A             ');
                expect((await litLooks(unit)).mask).toEqual(state.mask);
                await cover.cover(unit);
                expect(await flashLooks(unit)).toEqual(before);
                expect(unit.errors).toEqual([]);
            });

        it.each(COVERS)('$name leaves the creation alive: the longitude completes it', async ({cover}) => {
            const {unit, props} = await emptyUnit();
            await openLatLon(unit);
            await enterNorth44(unit);
            await cover(unit);
            await enterWest10(unit);
            expect(pageRows(unit).slice(0, 3)).toEqual([' 0A             ', `   N 44${D}00.00'  `, `   W 10${D}00.00'  `]);
            expect(userWaypointCount(props)).toBe(1);
        });

        /** Adds TMP, a temporary waypoint of an EFB route */
        function temporary(props: PageProps): void {
            const icaoStruct = ICAO.value('U', TEMPORARY_WAYPOINT, '', 'TMP');
            props.facilityRepository.add({
                icao: ICAO.valueToStringV2(icaoStruct), icaoStruct, name: '', lat: 46, lon: 8, region: TEMPORARY_WAYPOINT, city: '',
                isTemporary: true, userFacilityType: UserFacilityType.LAT_LONG,
            } as UserFacility);
        }

        const TMP_ROWS = [' TMP            ', `   N 46${D}00.00'  `, `   E  8${D}00.00'  `];

        /** USR 1 with TMP, the only waypoint of the type, the cursor on the second ident cell */
        async function temporaryUnit(): Promise<HeadlessUnit> {
            const {unit} = await emptyUnit(temporary);
            unit.panel.outer(-1);
            unit.panel.inner(-7); //0 to T
            await unit.ticks(2);
            await outer(unit, 1);
            expect(pageRows(unit).slice(0, 3)).toEqual(TMP_ROWS);
            expect(pageMask(unit)).toEqual(onCell(1));
            return unit;
        }

        /** TMP with its second character clicked once: TN, which no user waypoint has */
        async function temporaryMissed(): Promise<HeadlessUnit> {
            const unit = await temporaryUnit();
            unit.panel.inner(1); //M to N
            await unit.ticks(2);
            expect(pageRows(unit)).toEqual(usr0Rows('TN'));
            return unit;
        }

        // As on the empty USR page (UsrPage.takeEmptyIdent): it is none of the pilot's own
        it.each(COVERS)('a temporary waypoint of an EFB route alone counts as none under $name', async ({cover}) => {
            const choices = await emptyUnit(temporary);
            await cover(choices.unit);
            expect(pageRows(choices.unit)).toEqual(usr0Rows('0'));
            const form = await emptyUnit(temporary);
            await openLatLon(form.unit);
            await cover(form.unit);
            expect(pageRows(form.unit)).toEqual([' 0A             ', ...TEMPLATE]);
        });

        // As leaving the type brings it back (the coordinator's ruling on the plan, 2026-12-31)
        it.each(COVERS.flatMap(cover => CHOICES.map(state => ({cover, state}))))(
            '$cover.name over $state.name shows a temporary waypoint the type showed last, a cursor that is on on its first cell', async ({cover, state}) => {
                const unit = await temporaryMissed();
                await state.go(unit);
                await cover.cover(unit);
                expect(pageRows(unit).slice(0, 3)).toEqual(TMP_ROWS);
                expect((await litLooks(unit)).mask).toEqual(state.mask === NO_CURSOR ? NO_CURSOR : onCell(0));
                expect(unit.errors).toEqual([]);
            });

        it.each(COVERS.flatMap(cover => [...LL, ...RD].map(state => ({cover, state}))))(
            '$cover.name over $state.name leaves it also when the type showed a temporary waypoint last', async ({cover, state}) => {
                const unit = await temporaryMissed();
                await state.go(unit);
                const before = await flashLooks(unit);
                expect(before.text[0].substring(7)).toBe(' TN             ');
                await cover.cover(unit);
                expect(await flashLooks(unit)).toEqual(before);
                expect(unit.errors).toEqual([]);
            });

        it.each(COVERS.flatMap(c => [0, 4].map(clicks => ({...c, clicks}))))(
            '$name leaves a temporary waypoint shown, and the cursor $clicks stops after the second ident cell', async ({cover, clicks}) => {
                const unit = await temporaryUnit();
                await outer(unit, clicks);
                const before = await flashLooks(unit);
                expect((await litLooks(unit)).mask).toEqual(clicks === 0 ? onCell(1) : ON_LATITUDE);
                await cover(unit);
                expect(await flashLooks(unit)).toEqual(before);
                expect(unit.errors).toEqual([]);
            });
    });

    describe('user waypoints stored', () => {
        it.each(COVERS.flatMap(c => [0, 4].map(clicks => ({...c, clicks}))))(
            '$name leaves a user waypoint shown, and the cursor $clicks stops after the second ident cell', async ({cover, clicks}) => {
                const {unit} = await usrUnit();
                unit.panel.crsr();
                await outer(unit, 1 + clicks);
                const before = await flashLooks(unit);
                expect(before.text.slice(0, 3).map(row => row.substring(7))).toEqual(NINE_B_ROWS);
                expect((await litLooks(unit)).mask).toEqual(clicks === 0 ? onCell(1) : ON_LATITUDE);
                await cover(unit);
                expect(await flashLooks(unit)).toEqual(before);
                expect(unit.errors).toEqual([]);
            });

        it.each(MSG.flatMap(cover => [...CHOICES, ...LL, ...RD].map(state => ({cover, state}))))(
            '$cover.name over $state.name leaves everything as it is', async ({cover, state}) => {
                const {unit} = await usrUnit();
                await typeNineC(unit);
                await state.go(unit);
                const before = await flashLooks(unit);
                expect(before.text[0].substring(7, 11)).toBe(' 9C ');
                expect((await litLooks(unit)).mask).toEqual(state.mask);
                await cover.cover(unit);
                expect(await flashLooks(unit)).toEqual(before);
                expect(unit.errors).toEqual([]);
            });

        it('MSG MSG leaves the creation alive: the longitude completes it', async () => {
            const {unit, props} = await usrUnit();
            await typeNineC(unit);
            await openLatLon(unit);
            await enterNorth44(unit);
            await MSG[0].cover(unit);
            await enterWest10(unit);
            expect(nineC(props)).toMatchObject({lat: 44, lon: -10});
        });

        it('a knob on the message page acts on the ident kept', async () => {
            const {unit} = await usrUnit();
            await typeNineC(unit);
            await pressKeys('msg')(unit);
            unit.panel.inner(1); //C to D
            await unit.ticks(2);
            expect(pageRows(unit)).toEqual(usr0Rows('9D'));
        });

        /** No creation is left on 9B: a click on the first ident cell, to an ident without a match, shows the choices */
        async function expectNoCreationLeft(unit: HeadlessUnit, props: PageProps): Promise<void> {
            expect(props.memory.usrPage.creation).toBeNull();
            if (mainPage(unit).getPage().isCursorActive()) {
                await press(unit, 'crsr');
            }
            await press(unit, 'crsr'); //the first cell
            unit.panel.inner(1); //9 to A, which no user waypoint has
            await unit.ticks(2);
            expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
            expect(pageRows(unit)).toEqual(usr0Rows('A'));
            expect(nineC(props)).toBeNull();
            expect(unit.errors).toEqual([]);
        }

        it.each(PAGES.flatMap(cover => CHOICES.map(state => ({cover, state}))))(
            '$cover.name over $state.name shows the last user waypoint, a cursor that is on on its first cell', async ({cover, state}) => {
                const {unit, props} = await usrUnit();
                await typeNineC(unit);
                await state.go(unit);
                await cover.cover(unit);
                expect(pageRows(unit).slice(0, 3)).toEqual(NINE_B_ROWS);
                expect((await litLooks(unit)).mask).toEqual(state.mask === NO_CURSOR ? NO_CURSOR : onCell(0));
                await expectNoCreationLeft(unit, props);
            });

        it.each(PAGES.flatMap(cover => LL.map(state => ({cover, state}))))(
            '$cover.name over $state.name ends the creation on USR 1 of the last user waypoint, the cursor on its field', async ({cover, state}) => {
                const {unit, props} = await usrUnit(2);
                await typeNineC(unit);
                await state.go(unit);
                await cover.cover(unit);
                expect(pageRows(unit).slice(0, 3)).toEqual(NINE_B_ROWS);
                expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
                expect((await litLooks(unit)).mask).toEqual(state.mask);
                await expectNoCreationLeft(unit, props);
            });

        it.each(PAGES.flatMap(cover => RD.map(state => ({cover, state}))))(
            '$cover.name over $state.name ends the creation on USR 2 of the last user waypoint, the cursor on its field', async ({cover, state}) => {
                const {unit, props} = await usrUnit(2);
                await unit.ticks(4);
                const usr2 = pageRows(unit);
                expect(usr2[1]).toMatch(/^ Ref: {4}[A-Z]{2,3} {4,5}$/);
                await typeNineC(unit);
                await state.go(unit);
                await cover.cover(unit);
                await unit.ticks(2); //the search for the reference
                expect(pageRows(unit)).toEqual(usr2);
                expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
                expect((await litLooks(unit)).mask).toEqual(state.mask);
                await expectNoCreationLeft(unit, props);
            });

        it.each(PAGES)('$name over an entry open in the form drops it with the creation', async ({cover}) => {
            const {unit, props} = await usrUnit();
            await typeNineC(unit);
            await openLatLon(unit);
            unit.panel.inner(1); //N
            unit.panel.outer(1);
            unit.panel.inner(5); //4
            await unit.ticks();
            await cover(unit);
            expect(pageRows(unit).slice(0, 3)).toEqual(NINE_B_ROWS);
            expect((await litLooks(unit)).mask).toEqual(ON_LATITUDE);
            await expectNoCreationLeft(unit, props);
        });

        it.each(PAGES)('$name over the choices comes back on the page they replaced', async ({cover}) => {
            const {unit} = await usrUnit(3);
            await typeNineC(unit);
            await cover(unit);
            expect(mainPage(unit).getPage()).toBeInstanceOf(Usr3Page);
            expect(pageRows(unit)[0]).toBe(' 9B             ');
        });

        it.each(COVERS)('the last one matched while typing counts, not the one before the entry ($name)', async ({name, cover}) => {
            const {unit} = await usrUnit();
            unit.panel.crsr();
            unit.panel.outer(1);
            unit.panel.inner(-1); //B to A: 9A
            await unit.ticks(2);
            expect(pageRows(unit)[0]).toBe(' 9A             ');
            unit.panel.outer(1);
            unit.panel.inner(1); //the third cell to A
            await unit.ticks(2);
            expect(pageRows(unit)).toEqual(usr0Rows('9AA'));
            await cover(unit);
            expect(pageRows(unit)[0]).toBe(name === 'MSG MSG' ? usr0Rows('9AA')[0] : ' 9A             ');
        });

        it.each(PAGES)('$name brings back a nearest user waypoint with its rank', async ({cover}) => {
            const {unit} = await usrUnit();
            await unit.ticks(CALC_TICK);
            await showNearest(unit, 'USR', 2);
            const shown = pageRows(unit);
            expect(shown[0]).toBe(' 9B    2        ');
            await typeNineC(unit);
            await cursorOff(unit);
            await cover(unit);
            expect(pageRows(unit)).toEqual(shown);
        });

        it('D-> offers the last user waypoint', async () => {
            const {unit} = await usrUnit();
            await typeNineC(unit);
            await pressKeys('directTo')(unit);
            expect(unit.screen.text()[2].substring(11, 16)).toBe('9B   ');
        });

        it('OBS covers nothing and leaves the choices', async () => {
            const {unit} = await usrUnit();
            await typeNineC(unit);
            unit.panel.obs();
            await unit.ticks();
            expect(pageRows(unit)).toEqual(usr0Rows('9C'));
        });

        // The type has shown no user waypoint yet: it takes its first one, as after leaving the type (a call; not read)
        it.each(PAGES.flatMap(c => [
            {...c, name: `${c.name} over the choices`, go: async () => undefined},
            {...c, name: `${c.name} over a form`, go: openLatLon},
        ]))('$name with a user waypoint stored that the type never showed: the type shows it', async ({cover, go}) => {
            const {unit, props} = await emptyUnit();
            addUserWaypoint(props, '9B', NINE_B.lat, NINE_B.lon);
            await unit.ticks();
            await go(unit);
            await cover(unit);
            await unit.ticks(2);
            expect(pageRows(unit).slice(0, 3)).toEqual(NINE_B_ROWS);
            expect(props.memory.usrPage.creation).toBeNull();
            expect(unit.errors).toEqual([]);
        });

        // The deletion leaves the type on the ident 0 with nothing to give back (Oth4Page.delete): the same rule (a call)
        it.each(PAGES.flatMap(c => [
            {...c, name: `${c.name} over the choices`, go: async () => undefined},
            {...c, name: `${c.name} over a form`, go: openLatLon},
        ]))('$name after the waypoint shown was deleted on OTH 4, with others stored: the type shows its first one', async ({cover, go}) => {
            const {unit, props} = await usrUnit();
            await showPage(unit, 'OTH', 4);
            unit.panel.crsr();
            await outer(unit, 1); //9B, below 9A
            await press(unit, 'clr');
            await press(unit, 'ent');
            expect(props.facilityRepository.get(ICAO.value('U', USER_WAYPOINT, '', '9B'))).toBeUndefined();
            await press(unit, 'crsr');
            await showPage(unit, 'USR', 0);
            expect(pageRows(unit)).toEqual(usr0Rows('0'));
            unit.panel.crsr();
            await outer(unit, 1); //the second cell
            await go(unit);
            await cover(unit);
            await unit.ticks(2);
            expect(pageRows(unit).slice(0, 3)).toEqual([' 9A             ', `   N 46${D}30.00'  `, `   E  7${D}30.00'  `]);
            expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
            expect(props.memory.usrPage.creation).toBeNull();
            expect(unit.errors).toEqual([]);
        });
    });

    it('NRST ends a form at the key also when the type never showed a user waypoint', async () => {
        const {unit, props} = await emptyUnit();
        addUserWaypoint(props, '9B', NINE_B.lat, NINE_B.lon);
        await openLatLon(unit);
        await pressKeys('nrst')(unit);
        expect(props.memory.usrPage).toMatchObject({facility: null, ident: '', creation: null});
    });

    /** 9B on USR 1 over a facility client that holds its answers from then on, the cursor on the second cell, and C clicked */
    async function pendingUnit(): Promise<{ unit: HeadlessUnit, gate: GatedFacilityClient }> {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit, props} = await poweredUnit({facilityClient: gate.asClient(), storage: {[SET5_KEY]: 'A'}});
        addUserWaypoint(props, '9B', NINE_B.lat, NINE_B.lon);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(pageRows(unit).slice(0, 3)).toEqual(NINE_B_ROWS);
        unit.panel.crsr();
        unit.panel.outer(1);
        gate.close();
        unit.panel.inner(1);
        await unit.ticks();
        expect(gate.pending().length).toBeGreaterThan(0);
        return {unit, gate};
    }

    // The unit's look-ups take time, the trainer's do not (calls, review focus 1)
    it.each(['nrst', 'directTo', 'alt'] as const)('%s: the answer of a click still to come neither changes the USR page nor closes the page over it', async key => {
        const {unit, gate} = await pendingUnit();
        await pressKeys(key)(unit);
        const over = mainPage(unit).getPage();
        await gate.drain(() => unit.ticks(0));
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(over);
        await pressKeys(...(key === 'alt' ? ['alt', 'alt'] as const : key === 'nrst' ? ['clr'] as const : ['clr', 'clr'] as const))(unit);
        expect(pageRows(unit).slice(0, 3)).toEqual(NINE_B_ROWS);
        expect(unit.errors).toEqual([]);
    });

    // With none stored a form stays, and so must the page over it: the answer would show the choices in place of the form
    it.each([
        {name: 'the choices', go: async () => undefined, rows: usr0Rows('0')},
        {name: 'the L/L form', go: openLatLon, rows: [' 0A             ', ...TEMPLATE]},
    ])('NRST with no user waypoint stored: the answer of a click over $name still to come leaves the menu and the page', async ({go, rows}) => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit} = await emptyUnit(undefined, {facilities: undefined, facilityClient: gate.asClient()});
        await go(unit);
        while (pageMask(unit)[0] !== onCell(1)[0]) {
            await outer(unit, -1);
        }
        gate.close();
        unit.panel.inner(1); //A to B
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 4)).toBe(' 0B ');
        expect(gate.pending().length).toBeGreaterThan(0);
        await pressKeys('nrst')(unit);
        const menu = mainPage(unit).getPage();
        await gate.drain(() => unit.ticks(0));
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(menu);
        await pressKeys('clr')(unit);
        expect(pageRows(unit)).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });

    it('NRST again while the first user waypoint of a type that never showed one still loads leaves the menu', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit, props} = await emptyUnit(undefined, {facilities: undefined, facilityClient: gate.asClient()});
        addUserWaypoint(props, '9B', NINE_B.lat, NINE_B.lon);
        await unit.ticks(2);
        const load = props.facilityLoader.tryGetFacility.bind(props.facilityLoader);
        let answer: () => void = () => undefined;
        const held = new Promise<void>(resolve => answer = resolve);
        props.facilityLoader.tryGetFacility = (async (...args: Parameters<typeof load>) => {
            await held;
            return load(...args);
        }) as typeof load;
        await pressKeys('nrst')(unit);
        expect(props.memory.usrPage).toMatchObject({facility: null, ident: '', creation: null});
        await pressKeys('clr', 'nrst')(unit); //The load starts in the tick that shows the page
        const menu = mainPage(unit).getPage();
        answer();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBe(menu);
        await pressKeys('clr')(unit);
        await unit.ticks(2);
        expect(pageRows(unit).slice(0, 3)).toEqual(NINE_B_ROWS);
        expect(unit.errors).toEqual([]);
    });

    it('MSG keeps the ident of a click whose answer is still to come, as it keeps one typed before', async () => {
        const {unit, gate} = await pendingUnit();
        await MSG[0].cover(unit);
        await gate.drain(() => unit.ticks(0));
        await unit.ticks();
        expect(pageRows(unit)).toEqual(usr0Rows('9C'));
        expect(unit.errors).toEqual([]);
    });
});

describe('the store full', () => {
    /** 500 user waypoints: 9A, 9B and ZQA, and W0000 on */
    function fillStore(props: PageProps): void {
        for (let i = 0; userWaypointCount(props) < 500; i++) {
            addUserWaypoint(props, `W${String(i).padStart(4, '0')}`, 40 + i / 100, 5);
        }
    }

    it('refuses Present Pos? with USR DB Full', async () => {
        const {unit, props} = await usrUnit(1, fillStore);
        expect(userWaypointCount(props)).toBe(500);
        await onChoice(unit, 2);
        unit.panel.ent();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['USR DB', ' Full ']);
        expect(userWaypointCount(props)).toBe(500);
        expect(nineC(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect((await litLooks(unit)).mask).toEqual(ON_PRESENT);
        expect(unit.errors).toEqual([]);
    });

    it('refuses the L/L template with USR DB Full', async () => {
        const {unit, props} = await usrUnit(1, fillStore);
        await onChoice(unit, 0);
        unit.panel.ent();
        await unit.ticks();
        await enterNorth44(unit);
        await enterWest10(unit);
        expect(scratchpad(unit)).toEqual(['USR DB', ' Full ']);
        expect(userWaypointCount(props)).toBe(500);
        expect(nineC(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageMask(unit)).toEqual(ON_LONGITUDE);
        expect(unit.errors).toEqual([]);
    });

    it('refuses the R/D form with USR DB Full', async () => {
        const {unit, props} = await usrUnit(1, fillStore);
        await onChoice(unit, 1);
        unit.panel.ent();
        await unit.ticks();
        await enterTra(unit);
        await enterValue(unit, '1640');
        await enterValue(unit, '0130');
        expect(scratchpad(unit)).toEqual(['USR DB', ' Full ']);
        expect(userWaypointCount(props)).toBe(500);
        expect(nineC(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageMask(unit)).toEqual(ON_DIS);
        expect(unit.errors).toEqual([]);
    });

    it('refuses the L/L template entered longitude first, and the cursor stays on the latitude', async () => {
        const {unit, props} = await usrUnit(1, fillStore);
        await onChoice(unit, 0);
        unit.panel.ent();
        unit.panel.outer(1);
        await unit.ticks();
        await enterWest10(unit);
        unit.panel.outer(-1);
        await unit.ticks();
        await enterNorth44(unit);
        expect(scratchpad(unit)).toEqual(['USR DB', ' Full ']);
        expect(userWaypointCount(props)).toBe(500);
        expect(nineC(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageMask(unit)).toEqual(ON_LATITUDE);
        expect(unit.errors).toEqual([]);
    });

    it('refuses the R/D form entered Ref, Dis, Rad, and the cursor stays on Rad', async () => {
        const {unit, props} = await usrUnit(1, fillStore);
        await onChoice(unit, 1);
        unit.panel.ent();
        await unit.ticks();
        await enterTra(unit);
        unit.panel.outer(1);
        await unit.ticks();
        await enterValue(unit, '0130');
        expect(pageMask(unit)).toEqual(ON_DIS);
        unit.panel.outer(-1);
        await unit.ticks();
        await enterValue(unit, '1640');
        expect(scratchpad(unit)).toEqual(['USR DB', ' Full ']);
        expect(userWaypointCount(props)).toBe(500);
        expect(nineC(props)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageMask(unit)).toEqual(ON_RAD);
        expect(unit.errors).toEqual([]);
    });
});

describe('the type before the user waypoint list is built', () => {
    /**
     * A unit booted over the storage of a former boot, with 9B stored, and saved as the last waypoint unless told
     * otherwise, whose facility searches are held: the user waypoint list is not built yet, while the repository has 9B
     * from the boot
     */
    async function heldListUnit(savedAsLast: boolean = true): Promise<{ unit: HeadlessUnit, props: PageProps, gate: GatedFacilityClient }> {
        const nineB = ICAO.valueToStringV2(ICAO.value('U', USER_WAYPOINT, '', '9B'));
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        gate.close();
        const storage: Record<string, string> = {[KEY + 'usr0']: `${nineB};${NINE_B.lat.toFixed(7)};${NINE_B.lon.toFixed(7)}`};
        if (savedAsLast) {
            storage[KEY + 'lastUsr'] = nineB;
        }
        const {unit, props} = await poweredUnit({facilityClient: gate.asClient(), storage});
        expect(userWaypointCount(props)).toBe(1);
        expect(props.scanlists.supScanlist.start()).toBeNull();
        await showPage(unit, 'USR', 1);
        await unit.ticks();
        return {unit, props, gate};
    }

    it('a stored waypoint is no empty state: the type shows the saved waypoint, never the ident 0', async () => {
        const {unit, gate} = await heldListUnit();
        //The power-on loaded the saved waypoint from the repository already, before the list answers (LastWaypoints)
        expect(pageRows(unit)[0]).toBe(' 9B             ');
        gate.open();
        await gate.drain(() => unit.ticks(0));
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)[0]).toBe(' 9B             ');
        expect(unit.errors).toEqual([]);
    });

    it.each(COVERS)('a page over a fresh state changes neither the page nor the cursor ($name)', async ({cover}) => {
        const {unit} = await heldListUnit(false);
        unit.panel.crsr();
        unit.panel.outer(2);
        await cover(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)[0]).toBe(BLANK);
        expect(pageMask(unit)).toEqual(onCell(2));
        expect(unit.errors).toEqual([]);
    });

    it('a fresh state shows USR 1 with a blank ident until the list answers, not USR 0', async () => {
        //Nothing saved: the type takes the list's first entry, which is still to come
        const {unit, gate} = await heldListUnit(false);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)[0]).toBe(BLANK);
        expect(pageId(unit)).toBe('USR 1 ');
        gate.open();
        await gate.drain(() => unit.ticks(0));
        expect(unit.errors).toEqual([]);
    });
});
