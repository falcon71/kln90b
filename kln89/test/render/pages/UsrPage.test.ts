import {describe, expect, it} from 'vitest';
import {ICAO, UserFacility, VorFacility} from '@microsoft/msfs-sdk';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {enterDigits, mainPage, powerCycleToFrame, poweredUnit} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {PageProps} from '../../../src/pages/Page';
import {Usr0Page, Usr1Page, Usr2Page, Usr3Page} from '../../../src/pages/UsrPage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {destination, expectedRows, fromTo, HeldReferenceSearch, heldReferenceSearches, SIM_EARTH_NM} from '../../harness/geo';
import {REMARK_LINE_LENGTH} from '../../../src/settings/KLN89BUserRemarkSettings';

const D = String.fromCharCode(0xB0);
const KEY = 'KLN89B.TEST.profile_1.';
const BEARING_LINE = new RegExp(`^>[ \\d]{3}${D}To [ \\d.]{4}nm  $`);
const BLANK = ' '.repeat(16);
const PLAIN = '.'.repeat(16);

/** The two user waypoints of the tests: ZQA at N 47 10.00 E 8 20.00, and 9A elsewhere */
const ZQA = {lat: 47 + 10 / 60, lon: 8 + 20 / 60};
const NINE_A = {lat: 46.5, lon: 7.5};

/** A powered unit with fix at HOME, ZQA and 9A stored, that shows the USR page given */
async function usrUnit(number: 1 | 3 = 1): Promise<{ unit: HeadlessUnit, props: PageProps, zqa: UserFacility, nineA: UserFacility }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    const zqa = addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
    const nineA = addUserWaypoint(props, '9A', NINE_A.lat, NINE_A.lon);
    await showPage(unit, 'USR', number);
    await unit.ticks(2);
    return {unit, props, zqa, nineA};
}

/** Shows ZQA by the pulled inner knob from 9A, the list's first waypoint, and pushes the knob back in */
async function scanToZqa(unit: HeadlessUnit): Promise<void> {
    expect(pageRows(unit)[0]).toBe(' 9A             ');
    unit.panel.pullScan();
    unit.panel.inner(1);
    await unit.ticks(2);
    unit.panel.pushScan();
    await unit.ticks();
    expect(pageRows(unit)[0]).toBe(' ZQA            ');
}

/** The slot of the storage that holds the waypoint, by its V2 ICAO */
function slotOf(unit: HeadlessUnit, facility: UserFacility): string {
    const icao = icaoV2(facility);
    const slots = Object.entries(unit.storage()).filter(([key, value]) =>
        key.startsWith(KEY + 'usr') && typeof value === 'string' && value.startsWith(icao + ';'));
    expect(slots.length).toBe(1);
    return slots[0][1] as string;
}

/** Opens the latitude, which has the cursor, and enters N 44 with ENT; the minutes take the zero fill */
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

describe('USR 1', () => {
    it('shows the waypoint', async () => {
        const {unit} = await usrUnit();
        await scanToZqa(unit);
        const rows = pageRows(unit);
        expect(rows.slice(0, 3)).toEqual([' ZQA            ', `   N 47${D}10.00'  `, `   E  8${D}20.00'  `]);
        expect(rows[3]).toMatch(BEARING_LINE);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('USR 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('the cursor stops on the ident cells, the latitude, the longitude and the bearing line', async () => {
        const {unit} = await usrUnit();
        await scanToZqa(unit);
        unit.panel.crsr();
        await unit.ticks();
        const ident = (cell: number) => [
            '.'.repeat(1 + cell) + 'U' + '.'.repeat(14 - cell), PLAIN, PLAIN, PLAIN,
        ];
        expect(pageMask(unit)).toEqual(ident(0));
        const expected = [
            ident(1), ident(2), ident(3), ident(4),
            [PLAIN, '...UUUUUUUUUUU..', PLAIN, PLAIN],
            [PLAIN, PLAIN, '...UUUUUUUUUUU..', PLAIN],
            [PLAIN, PLAIN, PLAIN, '.UUUUUU.........'],
            [PLAIN, PLAIN, PLAIN, '.UUUUUU.........'],
        ];
        for (const mask of expected) {
            unit.panel.outer(1);
            await unit.ticks();
            expect(pageMask(unit)).toEqual(mask);
        }
    });

    it('a changed latitude moves the waypoint and the cursor to the longitude', async () => {
        const {unit, props, zqa} = await usrUnit();
        await scanToZqa(unit);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        await enterNorth44(unit);
        expect(props.facilityRepository.get(zqa.icaoStruct)!.lat).toBe(44);
        expect(slotOf(unit, zqa)).toBe(`${icaoV2(zqa)};44.0000000;${ZQA.lon.toFixed(7)}`);
        expect(pageRows(unit)[1]).toBe(`   N 44${D}00.00'  `);
        expect(pageMask(unit)).toEqual([PLAIN, PLAIN, '...UUUUUUUUUUU..', PLAIN]);

        //A changed longitude: W 10, and the cursor to the bearing line, which keeps the cursor on
        unit.panel.inner(1); //W
        unit.panel.outer(1);
        unit.panel.inner(2); //01
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.facilityRepository.get(zqa.icaoStruct)!.lon).toBe(-10);
        expect(slotOf(unit, zqa)).toBe(`${icaoV2(zqa)};44.0000000;-10.0000000`);
        expect(pageRows(unit)[2]).toBe(`   W 10${D}00.00'  `);
        expect(pageMask(unit)).toEqual([PLAIN, PLAIN, PLAIN, '.UUUUUU.........']);
        expect(unit.errors).toEqual([]);
    });

    it('CLR during the latitude entry brings the old value back', async () => {
        const {unit, props, zqa} = await usrUnit();
        await scanToZqa(unit);
        unit.panel.crsr();
        unit.panel.outer(5);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(3);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(`   N 2_${D}__.__'  `);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(`   N 47${D}10.00'  `);
        expect(props.facilityRepository.get(zqa.icaoStruct)!.lat).toBe(ZQA.lat);
        expect(pageMask(unit)).toEqual([PLAIN, '...UUUUUUUUUUU..', PLAIN, PLAIN]);
    });

    it('CLR on the bearing line toggles To and Fr for the USR pages alone', async () => {
        const {unit, props} = await usrUnit();
        await scanToZqa(unit);
        unit.panel.crsr();
        unit.panel.outer(7);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[3].substring(5, 7)).toBe('Fr');
        unit.panel.crsr();
        await showPage(unit, 'INT', 1);
        expect(pageRows(unit)[3].substring(5, 7)).toBe('To');
        await showPage(unit, 'USR', 1);
        expect(pageRows(unit)[3].substring(5, 7)).toBe('Fr');
        expect(props.memory.bearingTo).toEqual({vor: true, ndb: true, int: true, apt: true, usr: false});
    });

    it("drops an open coordinate entry when a scan step's answer changes the waypoint: ENT moves neither waypoint", async () => {
        const {unit, props, zqa, nineA} = await usrUnit();
        await scanToZqa(unit);
        unit.panel.pullScan();
        unit.panel.inner(-1); //ZQA back to 9A: the step runs
        unit.panel.pushScan();
        unit.panel.crsr();
        unit.panel.outer(5);
        unit.panel.inner(1); //N, open, before the step's answer
        unit.panel.outer(1);
        unit.panel.inner(5);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' 9A             ');
        expect(pageRows(unit)[1]).toBe(`   N 46${D}30.00'  `);
        unit.panel.ent();
        await unit.ticks();
        expect(props.facilityRepository.get(nineA.icaoStruct)!.lat).toBe(NINE_A.lat);
        expect(props.facilityRepository.get(zqa.icaoStruct)!.lat).toBe(ZQA.lat);
        expect(pageRows(unit)[1]).toBe(`   N 46${D}30.00'  `);
        expect(unit.errors).toEqual([]);
    });
});

describe('USR 3', () => {
    it('USR 3 shows [Remarks] in row 2 cells 9 to 17', async () => {
        const {unit} = await usrUnit(3);
        await scanToZqa(unit);
        expect(pageRows(unit)).toEqual([' ZQA            ', '  [Remarks]     ', BLANK, BLANK]);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr3Page);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('USR 3 ');
    });

    it("a remark entered on USR 3 is listed under the waypoint's ICAO", async () => {
        const {unit, props, zqa, nineA} = await usrUnit(3);
        await scanToZqa(unit);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        expect(pageMask(unit)).toEqual([PLAIN, 'U'.repeat(16), PLAIN, PLAIN]);
        unit.panel.inner(1); //A
        for (let cell = 1; cell < REMARK_LINE_LENGTH; cell++) {
            unit.panel.outer(1);
            unit.panel.inner(1); //A in every cell: the line has 16 cells, 7 to 22
        }
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.remarks.hasRemarks(zqa.icaoStruct)).toBe(true);
        expect(props.remarks.hasRemarks(nineA.icaoStruct)).toBe(false);
        expect(props.remarks.getRemarks(zqa.icaoStruct)).toEqual(['A'.repeat(16), BLANK, BLANK]);
        expect(pageRows(unit)).toEqual([' ZQA            ', 'A'.repeat(16), BLANK, BLANK]);
        expect(pageMask(unit)).toEqual([PLAIN, PLAIN, 'U'.repeat(16), PLAIN]);
        expect(unit.errors).toEqual([]);
    });

    it('a remark of a user waypoint refused by a full store lists the message of a full remark store', async () => {
        const {unit, props, zqa} = await usrUnit(3);
        await scanToZqa(unit);
        for (let i = 0; i < 100; i++) {
            props.remarks.saveRemarks(ICAO.value('A', '', '', `Q${i}`), [BLANK, BLANK, BLANK]);
        }
        unit.panel.crsr();
        unit.panel.outer(5);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.remarks.hasRemarks(zqa.icaoStruct)).toBe(false);
        expect(props.messageHandler.getMessages().map(m => m.message)).toEqual([['All Wpt Remarks Used', 'Delete on OTH 5 Page']]);
        unit.panel.inner(1);
        unit.panel.ent();
        await unit.ticks();
        expect(props.messageHandler.getMessages().length).toBe(1);
        expect(unit.errors).toEqual([]);
    });

    it("drops an open line when a scan step's answer changes the waypoint: nothing is stored for either", async () => {
        const {unit, props, zqa, nineA} = await usrUnit(3);
        await scanToZqa(unit);
        const old: [string, string, string] = ['OLD'.padEnd(16, ' '), BLANK, BLANK];
        props.remarks.saveRemarks(zqa.icaoStruct, old);
        unit.panel.pullScan();
        unit.panel.inner(-1); //ZQA back to 9A: the step runs
        unit.panel.pushScan();
        unit.panel.crsr();
        unit.panel.outer(5);
        unit.panel.inner(3); //C, open, before the step's answer
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' 9A             ', '  [Remarks]     ', BLANK, BLANK]);
        unit.panel.ent();
        await unit.ticks();
        expect(props.remarks.hasRemarks(nineA.icaoStruct)).toBe(false);
        expect(props.remarks.getRemarks(zqa.icaoStruct)).toEqual(old);
        expect(unit.errors).toEqual([]);
    });

    it("puts the cursor of a line on the first ident cell of USR 0 when a click's late answer has no match", async () => {
        const {unit} = await usrUnit(3);
        await scanToZqa(unit);
        unit.panel.crsr();
        unit.panel.inner(-1); //Z to Y: no user waypoint starts with Y; the search runs
        unit.panel.outer(5); //the cursor on line 1 before the answer
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect(pageRows(unit)).toEqual([' Y     USR at:  ', ' User Pos L/L?  ', ' User Pos R/D?  ', ' Present Pos?   ']);
        expect(pageMask(unit)).toEqual(['.U..............', PLAIN, PLAIN, PLAIN]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the user waypoint scan', () => {
    // Counter-clockwise from 9A, the first, the scan goes on into the nearest user waypoints at their last rank (KLN 89
    // 3-27, NearestPages.test.ts): both lie within 200 NM, ZQA the nearer, so 9A is rank 2
    it('the scan steps the user waypoints in alphanumeric order, digits first, stops at the last and goes on into the nearest list at the first', async () => {
        const {unit} = await usrUnit();
        expect(pageRows(unit)[0]).toBe(' 9A             ');
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' ZQA            ');
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' ZQA            ');
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' 9A             ');
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' 9A    2        ');
        expect(unit.errors).toEqual([]);
    });

    it('the last waypoint comes back after a power cycle', async () => {
        const {unit, props, zqa} = await usrUnit();
        await scanToZqa(unit);
        expect(props.userSettings.getSetting('lastUsr').get()).toBe(icaoV2(zqa));
        await powerCycleToFrame(unit);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' ZQA            ');
        expect(pageRows(unit)[1]).toBe(`   N 47${D}10.00'  `);
        expect(unit.errors).toEqual([]);
    });

    it('a waypoint created after the list was built is in the scan list: the list follows the repository', async () => {
        const {unit, props} = await usrUnit();
        expect(pageRows(unit)[0]).toBe(' 9A             ');
        addUserWaypoint(props, 'M1', 46, 9);
        await unit.ticks();
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' M1             ');
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' ZQA            ');
        expect(unit.errors).toEqual([]);
    });
});

/** KLO as navdata.ts gives it: N 47 27.42 E 8 32.73, the variation 3 E; ZQA's nearest VOR */
const KLO = {lat: 47 + 27.42 / 60, lon: 8 + 32.73 / 60, eastVariation: 3};
/** TRA: N 47 41.37 E 8 26.22, the variation 2 W */
const TRA = {lat: 47 + 41.37 / 60, lon: 8 + 26.22 / 60, eastVariation: -2};
/** A user waypoint in Australia, more than 1000 NM from every VOR of the test database */
const FAR = {lat: -33, lon: 150};
/** A user waypoint on the VOR KLO: its own nearest VOR at 0 NM */
const ON_KLO = {lat: KLO.lat, lon: KLO.lon};
/** The Ref field of USR 2: row 1, cells 16 to 20 of the screen */
const REF_ROW = 1;
const REF_COLUMN = 16;
const DASHED_USR2 = [' Ref:    _____  ', ` Rad:   ---.-${D}  `, ' Dis:  -----nm  '];
/** The cursor on Ref, Rad and Dis */
const ON_REF = [PLAIN, '.........UUUUU..', PLAIN, PLAIN];
const ON_RAD = [PLAIN, PLAIN, '........UUUUUU..', PLAIN];
const ON_DIS = [PLAIN, PLAIN, PLAIN, '.......UUUUUUU..'];

/** A powered unit with fix at HOME, ZQA, 9A, ZQK (on KLO) and ZZF (at FAR) stored, SET 5 at A, that shows USR 2 of the ident given */
async function usr2Unit(ident = 'ZQA', configure?: (props: PageProps) => void): Promise<{ unit: HeadlessUnit, props: PageProps, zqa: UserFacility, far: UserFacility }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
    const zqa = addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
    addUserWaypoint(props, '9A', NINE_A.lat, NINE_A.lon);
    addUserWaypoint(props, 'ZQK', ON_KLO.lat, ON_KLO.lon);
    const far = addUserWaypoint(props, 'ZZF', FAR.lat, FAR.lon);
    configure?.(props);
    await showPage(unit, 'USR', 2);
    await unit.ticks(2);
    await scanTo(unit, ident);
    return {unit, props, zqa, far};
}

/** Scans with the pulled inner knob from the list's start until the ident shows, and pushes the knob back in */
async function scanTo(unit: HeadlessUnit, ident: string): Promise<void> {
    unit.panel.pullScan();
    for (let i = 0; i < 5 && pageRows(unit)[0].trim() !== ident; i++) {
        unit.panel.inner(1);
        await unit.ticks(2);
    }
    unit.panel.pushScan();
    await unit.ticks(2);
    expect(pageRows(unit)[0].trim()).toBe(ident);
}

/** Turns the cursor on and moves it the given number of fields on from the first ident cell: 5 Ref, 6 Rad, 7 Dis */
async function cursorTo(unit: HeadlessUnit, fields: number): Promise<void> {
    unit.panel.crsr();
    unit.panel.outer(fields);
    await unit.ticks();
}

/** The waypoint's position as the repository holds it */
function positionOf(props: PageProps, facility: UserFacility): { lat: number, lon: number } {
    const stored = props.facilityRepository.get(facility.icaoStruct)!;
    return {lat: stored.lat, lon: stored.lon};
}

/** Enters TRA into Ref, which has the cursor, and approves it on its VOR 1 */
async function enterTra(unit: HeadlessUnit): Promise<void> {
    await typeIdent(unit, 'TRA', REF_ROW, REF_COLUMN);
    unit.panel.ent();
    await unit.ticks();
    expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    unit.panel.ent();
    await unit.ticks();
}

describe('USR 2', () => {
    it('shows the nearest VOR with the magnetic radial and the distance', async () => {
        const {unit} = await usr2Unit();
        expect(pageRows(unit)).toEqual([' ZQA            ', ...expectedRows(KLO, 'KLO', ZQA)]);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('USR 2 ');
        expect(unit.errors).toEqual([]);
    });

    it('the cursor stops on the ident cells, Ref, Rad and Dis', async () => {
        const {unit} = await usr2Unit();
        unit.panel.crsr();
        unit.panel.outer(4);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['.....U..........', PLAIN, PLAIN, PLAIN]);
        for (const mask of [ON_REF, ON_RAD, ON_DIS, ON_DIS]) {
            unit.panel.outer(1);
            await unit.ticks();
            expect(pageMask(unit)).toEqual(mask);
        }
    });

    it('dashes the three values and keeps all three cursor stops without a VOR within 1000 NM', async () => {
        const {unit} = await usr2Unit('ZZF');
        expect(pageRows(unit)).toEqual([' ZZF            ', ...DASHED_USR2]);
        await cursorTo(unit, 5);
        expect(pageMask(unit)).toEqual(ON_REF);
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(ON_RAD);
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(ON_DIS);
        expect(unit.errors).toEqual([]);
    });

    it('searches the nearest VOR for the waypoint given back when the type is left from the USR 0 that replaced USR 2', async () => {
        const {unit} = await usr2Unit();
        unit.panel.crsr();
        unit.panel.inner(-1); //Z to Y: no user waypoint starts with Y
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.outer(-1);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageRows(unit)).toEqual([' ZQA            ', ...expectedRows(KLO, 'KLO', ZQA)]);
        expect(unit.errors).toEqual([]);
    });

    it('dashes the radial and shows 0.0 for a waypoint on its reference (the check of 2026-12-05, Q12)', async () => {
        const {unit} = await usr2Unit('ZQK');
        expect(pageRows(unit)).toEqual([' ZQK            ', ' Ref:    KLO    ', ` Rad:   ---.-${D}  `, ' Dis:    0.0nm  ']);
        expect(unit.errors).toEqual([]);
    });

    it('a radial on a waypoint on its reference places it at the distance 0: it stays', async () => {
        const {unit, props} = await usr2Unit('ZQK');
        const zqk = props.facilityRepository.get(ICAO.value('U', USER_WAYPOINT, '', 'ZQK')) as UserFacility;
        await cursorTo(unit, 6);
        await enterDigits(unit, '0900');
        unit.panel.ent();
        await unit.ticks();
        const position = positionOf(props, zqk);
        expect(position.lat).toBeCloseTo(ON_KLO.lat, 9);
        expect(position.lon).toBeCloseTo(ON_KLO.lon, 9);
        expect(pageRows(unit)).toEqual([' ZQK            ', ' Ref:    KLO    ', ` Rad:    90.0${D}  `, ' Dis:    0.0nm  ']);
        expect(pageMask(unit)).toEqual(ON_DIS);
        expect(unit.errors).toEqual([]);
    });

    //A call after #286: the trainer was not checked for a distance without a radial on a waypoint on its reference
    it('a distance on a waypoint on its reference is taken and moves nothing, the radial staying dashed', async () => {
        const {unit, props} = await usr2Unit('ZQK');
        const zqk = props.facilityRepository.get(ICAO.value('U', USER_WAYPOINT, '', 'ZQK')) as UserFacility;
        await cursorTo(unit, 7);
        await enterDigits(unit, '0100');
        unit.panel.ent();
        await unit.ticks();
        expect(positionOf(props, zqk)).toEqual(ON_KLO);
        expect(pageRows(unit)).toEqual([' ZQK            ', ' Ref:    KLO    ', ` Rad:   ---.-${D}  `, ' Dis:   10.0nm  ']);
        expect(pageMask(unit)).toEqual(ON_DIS);
        expect(unit.errors).toEqual([]);
    });

    it('a new radial moves the waypoint along it at the shown distance; the cursor goes to Dis', async () => {
        const {unit, props, zqa} = await usr2Unit();
        const before = pageRows(unit);
        await cursorTo(unit, 6);
        await enterDigits(unit, '3133');
        unit.panel.ent();
        await unit.ticks();
        //313.3 magnetic by KLO's 3 east is 316.3 true, at the distance KLO had from ZQA
        const expected = destination(KLO, 316.3, fromTo(KLO, ZQA, SIM_EARTH_NM).nm);
        const moved = positionOf(props, zqa);
        expect(moved.lat).toBeCloseTo(expected.lat, 7);
        expect(moved.lon).toBeCloseTo(expected.lon, 7);
        expect(pageRows(unit)).toEqual([' ZQA            ', ' Ref:    KLO    ', ` Rad:   313.3${D}  `, before[3]]);
        expect(pageMask(unit)).toEqual(ON_DIS);
        expect(unit.errors).toEqual([]);
    });

    it('a new distance moves the waypoint along the shown radial; the cursor stays on Dis', async () => {
        const {unit, props, zqa} = await usr2Unit();
        const before = pageRows(unit);
        await cursorTo(unit, 7);
        await enterDigits(unit, '0100');
        unit.panel.ent();
        await unit.ticks();
        const expected = destination(KLO, fromTo(KLO, ZQA).bearing, 10);
        const moved = positionOf(props, zqa);
        expect(moved.lat).toBeCloseTo(expected.lat, 7);
        expect(moved.lon).toBeCloseTo(expected.lon, 7);
        expect(pageRows(unit)).toEqual([before[0], before[1], before[2], ' Dis:   10.0nm  ']);
        expect(pageMask(unit)).toEqual(ON_DIS);
    });

    it('a new Ref keeps the position, recomputes Rad and Dis, and puts the cursor on Rad; while Ref is typed Rad and Dis keep their numbers', async () => {
        const {unit, props, zqa} = await usr2Unit();
        const before = pageRows(unit);
        await cursorTo(unit, 5);
        await typeIdent(unit, 'TRA', REF_ROW, REF_COLUMN);
        expect(pageRows(unit)).toEqual([before[0], ' Ref:    TRA    ', before[2], before[3]]);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
        expect(pageRows(unit)).toEqual([' ZQA            ', ...expectedRows(TRA, 'TRA', ZQA)]);
        expect(positionOf(props, zqa)).toEqual(ZQA);
        expect(pageMask(unit)).toEqual(ON_RAD);
        expect(unit.errors).toEqual([]);
    });

    it('a radial after a new Ref moves the waypoint from that Ref, by its variation', async () => {
        const {unit, props, zqa} = await usr2Unit();
        await cursorTo(unit, 5);
        await enterTra(unit);
        await enterDigits(unit, '0900');
        unit.panel.ent();
        await unit.ticks();
        //90.0 magnetic by TRA's 2 west is 88.0 true, at the distance TRA had from ZQA
        const expected = destination(TRA, 88, fromTo(TRA, ZQA, SIM_EARTH_NM).nm);
        const moved = positionOf(props, zqa);
        expect(moved.lat).toBeCloseTo(expected.lat, 7);
        expect(moved.lon).toBeCloseTo(expected.lon, 7);
        expect(pageRows(unit)[1]).toBe(' Ref:    TRA    ');
        expect(pageRows(unit)[2]).toBe(` Rad:    90.0${D}  `);
    });

    it('without a VOR a typed Rad or Dis is accepted and the waypoint does not move (#286)', async () => {
        const {unit, props, far} = await usr2Unit('ZZF');
        await cursorTo(unit, 6);
        await enterDigits(unit, '1000');
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' ZZF            ', ' Ref:    _____  ', ` Rad:   100.0${D}  `, ' Dis:  -----nm  ']);
        expect(pageMask(unit)).toEqual(ON_DIS);
        await enterDigits(unit, '0050');
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' ZZF            ', ' Ref:    _____  ', ` Rad:   100.0${D}  `, ' Dis:    5.0nm  ']);
        expect(positionOf(props, far)).toEqual(FAR);
        //After leaving the page the values are dashes again
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' ZZF            ', ...DASHED_USR2]);
        expect(unit.errors).toEqual([]);
    });

    it('CLR and ENT on a closed field do nothing', async () => {
        const {unit, props, zqa} = await usr2Unit();
        const before = pageRows(unit);
        await cursorTo(unit, 5);
        for (const mask of [ON_REF, ON_RAD, ON_DIS]) {
            expect(pageMask(unit)).toEqual(mask);
            unit.panel.clr();
            await unit.ticks();
            unit.panel.ent();
            await unit.ticks(2);
            expect(pageRows(unit)).toEqual(before);
            expect(pageMask(unit)).toEqual(mask);
            expect(mainPage(unit).getPage()).toBeInstanceOf(Usr2Page);
            unit.panel.outer(1);
            await unit.ticks();
        }
        expect(positionOf(props, zqa)).toEqual(ZQA);
        expect(unit.errors).toEqual([]);
    });

    it('CLR during an open radial entry brings the old value back', async () => {
        const {unit, props, zqa} = await usr2Unit();
        const before = pageRows(unit);
        await cursorTo(unit, 6);
        await enterDigits(unit, '12');
        expect(pageRows(unit)[2]).toBe(` Rad:   12_._${D}  `);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual(before);
        expect(pageMask(unit)).toEqual(ON_RAD);
        expect(positionOf(props, zqa)).toEqual(ZQA);
    });

    it('the entered values stay while the page stays; USR 1 and back shows the nearest VOR again', async () => {
        const {unit} = await usr2Unit();
        const nearest = pageRows(unit);
        await cursorTo(unit, 5);
        await enterTra(unit);
        const entered = [' ZQA            ', ...expectedRows(TRA, 'TRA', ZQA)];
        expect(pageRows(unit)).toEqual(entered);
        unit.panel.crsr();
        await unit.ticks(8);
        expect(pageRows(unit)).toEqual(entered);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(nearest);
    });

    //The core's nearest search serializes its calls, so a gated facility client cannot answer a later search first:
    //the test holds `nearestVor.find` itself, as the tests of INT 2 do
    it('a late answer of the nearest VOR search changes nothing after the waypoint moved', async () => {
        let calls: HeldReferenceSearch[] = [];
        const {unit, props, zqa} = await usr2Unit('ZQA', p => calls = heldReferenceSearches(p));
        //The search for ZQA, still open
        const forZqa = calls[calls.length - 1];
        expect(forZqa.lat).toBeCloseTo(ZQA.lat, 6);
        expect(pageRows(unit)).toEqual([' ZQA            ', ...DASHED_USR2]);
        //The waypoint moves while the page stays (an approval's USR 1 over this page can move it): the page searches again
        const moved = {lat: TRA.lat + 0.05, lon: TRA.lon};
        props.facilityRepository.update(zqa, waypoint => {
            waypoint.lat = moved.lat;
            waypoint.lon = moved.lon;
        });
        await unit.ticks(2);
        const forMoved = calls[calls.length - 1];
        expect(forMoved).not.toBe(forZqa);
        expect(forMoved.lat).toBeCloseTo(moved.lat, 6);
        forMoved.answer(testFacility('TRA', 'V') as VorFacility);
        await unit.ticks();
        forZqa.answer(testFacility('KLO', 'V') as VorFacility);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' ZQA            ', ...expectedRows(TRA, 'TRA', moved)]);
        expect(unit.errors).toEqual([]);
    });

    it('keeps an entered Ref when the search for the nearest VOR answers after it', async () => {
        let calls: HeldReferenceSearch[] = [];
        const {unit} = await usr2Unit('ZQA', p => calls = heldReferenceSearches(p));
        const forZqa = calls[calls.length - 1];
        await cursorTo(unit, 5);
        await enterTra(unit);
        const entered = [' ZQA            ', ...expectedRows(TRA, 'TRA', ZQA)];
        expect(pageRows(unit)).toEqual(entered);
        forZqa.answer(testFacility('KLO', 'V') as VorFacility);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(entered);
    });

    it('keeps a radial typed before the search for the nearest VOR answers', async () => {
        let calls: HeldReferenceSearch[] = [];
        const {unit, props, zqa} = await usr2Unit('ZQA', p => calls = heldReferenceSearches(p));
        const forZqa = calls[calls.length - 1];
        await cursorTo(unit, 6);
        await enterDigits(unit, '1000');
        unit.panel.ent();
        await unit.ticks();
        const typed = [' ZQA            ', ' Ref:    _____  ', ` Rad:   100.0${D}  `, ' Dis:  -----nm  '];
        expect(pageRows(unit)).toEqual(typed);
        forZqa.answer(testFacility('KLO', 'V') as VorFacility);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(typed);
        expect(positionOf(props, zqa)).toEqual(ZQA);
    });

    it('keeps a distance typed before the search for the nearest VOR answers', async () => {
        let calls: HeldReferenceSearch[] = [];
        const {unit, props, zqa} = await usr2Unit('ZQA', p => calls = heldReferenceSearches(p));
        const forZqa = calls[calls.length - 1];
        await cursorTo(unit, 7);
        await enterDigits(unit, '0100');
        unit.panel.ent();
        await unit.ticks();
        const typed = [' ZQA            ', ' Ref:    _____  ', ` Rad:   ---.-${D}  `, ' Dis:   10.0nm  '];
        expect(pageRows(unit)).toEqual(typed);
        forZqa.answer(testFacility('KLO', 'V') as VorFacility);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(typed);
        expect(positionOf(props, zqa)).toEqual(ZQA);
    });

    it('a move of the waypoint while the page stays after an entry shows the nearest VOR of the new position', async () => {
        const {unit, props, zqa} = await usr2Unit();
        await cursorTo(unit, 5);
        await enterTra(unit);
        expect(pageRows(unit)).toEqual([' ZQA            ', ...expectedRows(TRA, 'TRA', ZQA)]);
        //Moved from outside the page (an approval's USR 1 over it): near KLO, whose search answers
        const moved = {lat: KLO.lat - 0.1, lon: KLO.lon};
        props.facilityRepository.update(zqa, waypoint => {
            waypoint.lat = moved.lat;
            waypoint.lon = moved.lon;
        });
        await unit.ticks(3);
        expect(pageRows(unit)).toEqual([' ZQA            ', ...expectedRows(KLO, 'KLO', moved)]);
        expect(unit.errors).toEqual([]);
    });

    it('a new USR 2 after a move on USR 1 shows only the answer of its own search', async () => {
        let calls: HeldReferenceSearch[] = [];
        const {unit, props, zqa} = await usr2Unit('ZQA', p => calls = heldReferenceSearches(p));
        const forZqa = calls[calls.length - 1];
        unit.panel.inner(-1); //USR 1
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.outer(5);
        unit.panel.inner(1); //N
        unit.panel.outer(1);
        unit.panel.inner(5); //4
        unit.panel.outer(1);
        unit.panel.inner(7); //6
        unit.panel.ent();
        await unit.ticks();
        expect(positionOf(props, zqa).lat).toBe(46);
        unit.panel.crsr();
        unit.panel.inner(1); //USR 2 again: a new search for the moved waypoint
        await unit.ticks(2);
        const forMoved = calls[calls.length - 1];
        expect(forMoved).not.toBe(forZqa);
        expect(forMoved.lat).toBe(46);
        forZqa.answer(testFacility('KLO', 'V') as VorFacility);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' ZQA            ', ...DASHED_USR2]);
        forMoved.answer(null);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' ZQA            ', ...DASHED_USR2]);
        expect(unit.errors).toEqual([]);
    });
});
