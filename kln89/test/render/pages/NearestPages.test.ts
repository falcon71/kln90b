import {describe, expect, it} from 'vitest';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {HOME, flashLooks, mainPage, powerCycleToFrame, poweredUnit, showTestPage} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {CALC_TICK, moveAircraft, NM, showNearest} from '../../harness/nearest';
import {NearestType} from '../../../src/data/navdata/NearestLists';
import {PageType} from '../../../src/Screen';
import {Apt1Page} from '../../../src/pages/AptPage';
import {Vor1Page} from '../../../src/pages/VorPage';
import {
    ICAO, AirportFacility, AirportPrivateType, Facility, FacilityType, GeoPoint, IntersectionFacility, RunwaySurfaceType, UnitType,
    VorFacility,
} from '@microsoft/msfs-sdk';
import {isInDatabase} from '@klncore/data/navdata/DatabaseVor';
import {PageProps} from '../../../src/pages/Page';
import {WaypointPage} from '../../../src/pages/WaypointPage';

// The rank of a nearest waypoint on the pages of its type (KLN 89 3-27, 3-29; spec of session 7a, sections 8.3 and 8.4;
// the KLN 89 trainer, 2026-12-06)

/** The rank's cell: screen cell 14 of row 0, between the ident and the right part of the row */
const RANK_CELL = 14;

/** The character in the rank's cell */
function rankCell(unit: HeadlessUnit): string {
    return unit.screen.text()[0].charAt(RANK_CELL);
}

/** The ident in screen cells 8 to 12, trimmed */
function shownIdent(unit: HeadlessUnit): string {
    return unit.screen.text()[0].substring(8, 13).trim();
}

/** Two airports north of HOME: AAA rank 1 at 3 NM, BBB rank 2 at 6 NM */
const TWO_AIRPORTS = [airport('AAA', HOME.lat + NM(3), HOME.lon), airport('BBB', HOME.lat + NM(6), HOME.lon)];

/** Two airports of one prefix north of HOME: AAA rank 1 at 3 NM, AAB rank 2 at 6 NM */
const PREFIX_AIRPORTS = [airport('AAA', HOME.lat + NM(3), HOME.lon), airport('AAB', HOME.lat + NM(6), HOME.lon)];

describe('the rank of a nearest waypoint', () => {
    it('shows the rank in cell 14 on every page of the type', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        addUserWaypoint(props, 'MYWPT', HOME.lat + NM(5), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);

        const pages: [NearestType & PageType, number][] = [['APT', 6], ['VOR', 2], ['NDB', 2], ['INT', 2], ['USR', 3]];
        for (const [type, count] of pages) {
            await showNearest(unit, type);
            for (let number = 1; number <= count; number++) {
                await showPage(unit, type, number);
                expect(`${type} ${number}: ${rankCell(unit)}`).toBe(`${type} ${number}: 1`);
            }
        }
    });

    it('flashes the rank', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');

        const looks = await flashLooks(unit);
        expect(looks.text[0].charAt(RANK_CELL)).toBe('1');
        expect(looks.lit[0].charAt(RANK_CELL)).toBe('.');
        expect(looks.dark[0].charAt(RANK_CELL)).toBe('B');
    });

    // At HOME: NNN 6 NM, S1 12 NM, S2 18 NM. At S2: S2 0 NM, S1 6 NM, NNN 24 NM
    it('keeps the airport when the ranking changes', async () => {
        const facilities = [
            airport('NNN', HOME.lat + NM(6), HOME.lon),
            airport('S1', HOME.lat - NM(12), HOME.lon),
            airport('S2', HOME.lat - NM(18), HOME.lon),
        ];
        const {unit, props} = await poweredUnit({facilities});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        expect(shownIdent(unit)).toBe('NNN');
        expect(rankCell(unit)).toBe('1');

        moveAircraft(HOME.lat - NM(18), HOME.lon);
        await unit.ticks(CALC_TICK);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK + 1);

        expect(props.nearestLists.list('APT').map(w => w.facility.icaoStruct.ident.trim())).toEqual(['S2', 'S1', 'NNN']);
        expect(shownIdent(unit)).toBe('NNN');
        expect(rankCell(unit)).toBe('3');
    });

    // At HOME the target TTT is rank 1 at 5 NM; 30 NM south of HOME the nine others lie within 10 NM and TTT at 35 NM
    it('turns plain when the waypoint leaves the nine, and stays plain when moved back', async () => {
        const others = Array.from({length: 9}, (_, i) => airport(`O${i}`, HOME.lat - NM(22 + i * 2), HOME.lon));
        const {unit, props} = await poweredUnit({facilities: [airport('TTT', HOME.lat + NM(5), HOME.lon), ...others]});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        expect(rankCell(unit)).toBe('1');

        moveAircraft(HOME.lat - NM(30), HOME.lon);
        await unit.ticks(CALC_TICK);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK + 1);
        expect(props.nearestLists.list('APT').map(w => w.facility.icaoStruct.ident.trim())).not.toContain('TTT');
        expect(shownIdent(unit)).toBe('TTT');
        expect(rankCell(unit)).toBe(' ');
        expect(props.memory.aptPage.nearest).toBe(false);

        moveAircraft(HOME.lat, HOME.lon);
        await unit.ticks(CALC_TICK);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK + 1);
        expect(props.nearestLists.list('APT')[0].facility.icaoStruct.ident.trim()).toBe('TTT');
        expect(shownIdent(unit)).toBe('TTT');
        expect(rankCell(unit)).toBe(' ');
        expect(props.memory.aptPage.nearest).toBe(false);
    });

    // Typed on the keyboard over BBB, rank 2: the fill-in of A is AAA, the list's rank 1
    it('shows no rank for a waypoint reached by its ident', async () => {
        const {unit} = await poweredUnit({facilities: TWO_AIRPORTS});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT', 2);
        expect(rankCell(unit)).toBe('2');

        unit.panel.keyboard();
        await unit.ticks();
        unit.panel.type('A');
        await unit.ticks(2);

        expect(shownIdent(unit)).toBe('AAA');
        expect(rankCell(unit)).toBe(' ');
    });

    it('comes back plain after a power cycle', async () => {
        const {unit} = await poweredUnit({facilities: TWO_AIRPORTS});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT', 2);
        expect(rankCell(unit)).toBe('2');

        await powerCycleToFrame(unit);
        await unit.ticks(CALC_TICK);
        await showPage(unit, 'APT', 1);
        await unit.ticks();

        expect(shownIdent(unit)).toBe('BBB');
        expect(rankCell(unit)).toBe(' ');
    });

    // One click on the first ident cell of AAA, rank 1: the fill-in of B is BBB, the list's rank 2
    it('drops the rank after a click on an ident cell', async () => {
        const {unit} = await poweredUnit({facilities: TWO_AIRPORTS});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        expect(rankCell(unit)).toBe('1');

        unit.panel.crsr();
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks(2);

        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(shownIdent(unit)).toBe('BBB');
        expect(rankCell(unit)).toBe(' ');
    });

    it('shows no rank on a page shown for its approval, although the type shows the same airport as a nearest one', async () => {
        const {unit, props} = await poweredUnit({facilities: TWO_AIRPORTS});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        expect(rankCell(unit)).toBe('1');

        await showTestPage(unit, new Apt1Page(props, TWO_AIRPORTS[0] as AirportFacility));
        await unit.ticks();

        expect(shownIdent(unit)).toBe('AAA');
        expect(rankCell(unit)).toBe(' ');
    });

    // The outer knob and CRSR end an approval this way (WaypointPage.makeCurrent); BBB is the list's rank 2
    it('drops the rank when an approval makes its airport the current one', async () => {
        const {unit, props} = await poweredUnit({facilities: TWO_AIRPORTS});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        expect(rankCell(unit)).toBe('1');

        new Apt1Page(props, TWO_AIRPORTS[1] as AirportFacility).makeCurrent();
        await unit.ticks();

        expect(shownIdent(unit)).toBe('BBB');
        expect(rankCell(unit)).toBe(' ');
    });

    // The lists search on the calculation tick whatever page shows (spec of session 7a, section 8.3)
    it('stays plain when the waypoint left the nine and came back while another page showed', async () => {
        const others = Array.from({length: 9}, (_, i) => airport(`O${i}`, HOME.lat - NM(22 + i * 2), HOME.lon));
        const {unit, props} = await poweredUnit({facilities: [airport('TTT', HOME.lat + NM(5), HOME.lon), ...others]});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        expect(rankCell(unit)).toBe('1');
        await showPage(unit, 'VOR', 1);

        moveAircraft(HOME.lat - NM(30), HOME.lon);
        await unit.ticks(CALC_TICK);
        props.nearestLists.requestSearch();
        await unit.ticks(2 * CALC_TICK);
        expect(props.nearestLists.list('APT').map(w => w.facility.icaoStruct.ident.trim())).not.toContain('TTT');
        moveAircraft(HOME.lat, HOME.lon);
        await unit.ticks(CALC_TICK);
        props.nearestLists.requestSearch();
        await unit.ticks(2 * CALC_TICK);
        expect(props.nearestLists.list('APT')[0].facility.icaoStruct.ident.trim()).toBe('TTT');

        await showPage(unit, 'APT', 1);
        await unit.ticks();
        expect(shownIdent(unit)).toBe('TTT');
        expect(rankCell(unit)).toBe(' ');
    });

    // AAA rank 1, AAB rank 2, also the scan list's AAA and AAB. Clockwise past the last rank the scan leaves the nearest
    // list for the scan list's first entry, a plain waypoint, although the nearest list holds it (spec section 8.7)
    it('drops the rank after a step of the scan with the cursor off out of the nearest list', async () => {
        const {unit} = await poweredUnit({facilities: PREFIX_AIRPORTS});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT', 2);
        expect(shownIdent(unit)).toBe('AAB');
        expect(rankCell(unit)).toBe('2');

        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);

        expect(shownIdent(unit)).toBe('AAA');
        expect(rankCell(unit)).toBe(' ');
    });

    // The prefix scan runs through the data base list, not the nearest list (spec section 8.5)
    it('drops the rank after a step of the prefix scan', async () => {
        const {unit} = await poweredUnit({facilities: PREFIX_AIRPORTS});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        expect(rankCell(unit)).toBe('1');

        unit.panel.crsr();
        unit.panel.outer(1); // the second ident cell: the prefix A
        await unit.ticks();
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);

        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(shownIdent(unit)).toBe('AAB');
        expect(rankCell(unit)).toBe(' ');
    });

    // Two intersections DUPIN: the one of LS lies near HOME and is the list's rank 1, the one of ED 300 NM away
    it('matches the waypoint by its ICAO, not by its ident', async () => {
        const near = intersection('DUPIN', HOME.lat + NM(3), HOME.lon, {region: 'LS'});
        const far = intersection('DUPIN', HOME.lat + NM(300), HOME.lon, {region: 'ED'});
        const {unit, props} = await poweredUnit({facilities: [near, far]});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'INT');
        expect(rankCell(unit)).toBe('1');

        (mainPage(unit).getPage() as WaypointPage<Facility>).showNearest(far as IntersectionFacility);
        await unit.ticks();

        expect((props.memory.intPage.facility as Facility).icaoStruct.region).toBe('ED');
        expect(rankCell(unit)).toBe(' ');
        expect(props.memory.intPage.nearest).toBe(false);
    });

    it('refuses to show a nearest waypoint on a page shown for its approval', async () => {
        const {unit, props} = await poweredUnit({facilities: TWO_AIRPORTS});
        await unit.ticks(CALC_TICK);

        const approval = new Apt1Page(props, TWO_AIRPORTS[0] as AirportFacility);
        expect(() => approval.showNearest(TWO_AIRPORTS[1] as AirportFacility)).toThrow(/showNearest/);
    });
});

// The nearest layouts of APT 1, APT 2, VOR 1 and NDB 1 and their cursor stops (KLN 89 3-45, 3-46, 3-49, 3-51; spec of
// session 7a, sections 8.4 and 8.5; the KLN 89 trainer, 2026-12-06)

const D = '\u00B0';

/**
 * The magnetic bearing, three cells, from HOME to a waypoint due north of it: the true bearing 0 less the variation of
 * the unit's model at HOME, the one value the expectation takes from the unit
 */
function bearingNorth(props: PageProps): string {
    const mag = props.magvar.trueToMag(0);
    return String(Math.round(((mag % 360) + 360) % 360) % 360).padStart(3, ' ');
}

/** The bearing line, `To`, of a waypoint 3 NM due north of HOME */
function bearingLine(props: PageProps): string {
    return `>${bearingNorth(props)}${D}To  3.0nm  `;
}

/**
 * AAA 3 NM north, rank 1, private, with a shorter grass runway listed before its longest one; BBB 6 NM north, rank 2
 */
const NEAREST_AIRPORTS = [
    airport('AAA', HOME.lat + NM(3), HOME.lon, {
        name: 'CAPITOL', city: 'BROOKFIELD, Wisconsin', region: 'K5', elevationFt: 850, privateType: AirportPrivateType.Private,
        runways: [{heading: 90, lengthFt: 3230, surface: RunwaySurfaceType.Grass}, {heading: 30, lengthFt: 3500}],
    }),
    airport('BBB', HOME.lat + NM(6), HOME.lon, {name: 'BRAVO', city: 'BRAVO, Wisconsin', region: 'K5', elevationFt: 900}),
];

const NO_CURSOR = '.'.repeat(16);
/** The cursor on the bearing field: its six cells from cell 8 */
const ON_BEARING = '.UUUUUU.........';

/** The mask of a row of the page area with the cursor on one cell, given by its screen cell */
function onCell(cell: number): string {
    return '.'.repeat(cell - 7) + 'U' + '.'.repeat(22 - cell);
}

/** APT 1 or APT 2 with the airport of the rank in NEAREST_AIRPORTS as a nearest one */
async function nearestAirportUnit(rank: number, page: number = 1): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities: NEAREST_AIRPORTS});
    await unit.ticks(CALC_TICK);
    await showNearest(unit, 'APT', rank);
    await showPage(unit, 'APT', page);
    await unit.ticks();
    return {unit, props};
}

/**
 * The mask of the page area, with the rank's flash on its dark tick (B in cell 14) read as lit: the cursor's place reads
 * the same at every tick
 */
function cursorMask(unit: HeadlessUnit): string[] {
    const mask = pageMask(unit);
    const rank = RANK_CELL - 7;
    return [mask[0].charAt(rank) === 'B' ? mask[0].substring(0, rank) + '.' + mask[0].substring(rank + 1) : mask[0], ...mask.slice(1)];
}

/** Turns the outer knob clockwise once and returns the mask of the page area */
async function outerRight(unit: HeadlessUnit): Promise<string[]> {
    unit.panel.outer(1);
    await unit.ticks();
    return cursorMask(unit);
}

describe('the nearest layouts', () => {
    it('lays out nearest APT 1', async () => {
        const {unit, props} = await nearestAirportUnit(1);
        expect(pageRows(unit)).toEqual([' AAA   1   850ft', 'CAPITOL         ', ' 3500ft  HRD    ', bearingLine(props)]);
    });

    it('lays out nearest APT 2', async () => {
        const {unit, props} = await nearestAirportUnit(1, 2);
        expect(pageRows(unit)).toEqual([' AAA   1        ', 'BROOKFIELD      ', 'WI    PRIVATE   ', bearingLine(props)]);
    });

    // A click forth and back on the first ident cell reaches AAA by its ident: a plain airport
    it('lays out APT 1 and APT 2 plain again once the airport is reached by its ident', async () => {
        const {unit} = await nearestAirportUnit(1);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks(2);
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' AAA       850ft', 'CAPITOL         ', 'BROOKFIELD      ', 'WI    PRIVATE   ']);
        unit.panel.crsr();
        await showPage(unit, 'APT', 2);
        await unit.ticks();
        expect(pageRows(unit)[1]).toMatch(/^ {3}N 47/);
    });

    // The approval's makeCurrent clears the type's nearest state on the very airport APT 1 shows, so nothing else changes
    it('lays out APT 1 plain again when an approval of the same airport makes it the current one', async () => {
        const {unit, props} = await nearestAirportUnit(1);
        new Apt1Page(props, props.memory.aptPage.facility as AirportFacility).makeCurrent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' AAA       850ft', 'CAPITOL         ', 'BROOKFIELD      ', 'WI    PRIVATE   ']);
    });

    it('lays out nearest VOR 1 and NDB 1', async () => {
        const facilities = [
            vor('VVV', HOME.lat + NM(3), HOME.lon, {frequencyMHz: 116.4, name: 'BADGER'}),
            ndb('NNN', HOME.lat + NM(3), HOME.lon, {frequencyKHz: 359, name: 'WAUKESHA'}),
        ];
        const {unit, props} = await poweredUnit({facilities});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'VOR');
        expect(pageRows(unit)).toEqual([' VVV   1 116.40 ', 'BADGER          ', ' '.repeat(16), bearingLine(props)]);
        await showNearest(unit, 'NDB');
        expect(pageRows(unit)).toEqual([' NNN   1    359 ', 'WAUKESHA        ', ' '.repeat(16), bearingLine(props)]);
    });

    it('keeps INT 1 and USR 1 plain but for the rank', async () => {
        const {unit, props} = await poweredUnit({facilities: [intersection('INTXX', HOME.lat + NM(3), HOME.lon)]});
        addUserWaypoint(props, 'MYWPT', HOME.lat + NM(5), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);
        for (const type of ['INT', 'USR'] as const) {
            await showPage(unit, type, 1);
            await unit.ticks();
            const plain = pageRows(unit);
            expect(plain[1]).toMatch(/^ {3}N 47/);
            await showNearest(unit, type);
            const ranked = plain[0].substring(0, 7) + '1' + plain[0].substring(8);
            expect(pageRows(unit)).toEqual([ranked, ...plain.slice(1)]);
        }
    });
});

// The KLN 89 trainer, 2026-12-31 (#714): the nearest state of a type outlives an ident without a match
describe('an ident without a match typed over a nearest waypoint', () => {
    const DASHED_BEARING = `>---${D}To ----nm  `;

    /** The first ident cell clicked once clockwise, to a character without a match, and the cursor off */
    async function typeMiss(unit: HeadlessUnit): Promise<void> {
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
    }

    /** VVV 3 NM north of HOME, rank 1, and XXW 6 NM north, rank 2, on VOR 1, with an ident without a match typed over VVV */
    async function missOverVvv(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const facilities = [vor('VVV', HOME.lat + NM(3), HOME.lon), vor('XXW', HOME.lat + NM(6), HOME.lon)];
        const {unit, props} = await poweredUnit({facilities});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'VOR');
        await typeMiss(unit);
        expect(identAndRank(unit)).toBe('W  ');
        return {unit, props};
    }

    it('keeps the nearest layouts of APT 1 and APT 2, dashed and without a rank', async () => {
        const {unit} = await poweredUnit({facilities: [NEAREST_AIRPORTS[0]]});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        await typeMiss(unit);
        expect(pageRows(unit)).toEqual([' B       -----ft', '--------------  ', '-----ft  --- ---', DASHED_BEARING]);
        (mainPage(unit).getPage().props as PageProps).userSettings.getSetting('altitudeUnit').set('m');
        await showNearest(unit, 'APT');
        await typeMiss(unit);
        expect(pageRows(unit)[2]).toBe('-----m   --- ---'); //the trainer, SET 8 on m
        (mainPage(unit).getPage().props as PageProps).userSettings.getSetting('altitudeUnit').set('ft');

        await showNearest(unit, 'APT');
        await showPage(unit, 'APT', 2);
        await unit.ticks();
        await typeMiss(unit);
        expect(pageRows(unit)).toEqual([' B              ', '--------------  ', '---   --------  ', DASHED_BEARING]);
    });

    it('keeps the nearest layouts of VOR 1 and NDB 1, dashed and without a rank', async () => {
        const {unit} = await poweredUnit({facilities: [vor('VVV', HOME.lat + NM(3), HOME.lon), ndb('NNN', HOME.lat + NM(3), HOME.lon)]});
        await unit.ticks(CALC_TICK);
        for (const [type, row0] of [['VOR', ' W       ---.-- '], ['NDB', ' O       ----.- ']] as const) {
            await showNearest(unit, type);
            await typeMiss(unit);
            expect(pageRows(unit)).toEqual([row0, '--------------  ', ' '.repeat(16), DASHED_BEARING]);
        }
        expect(unit.errors).toEqual([]);
    });

    it('gives the waypoint back with its rank when the page is left, to another type and to the other page', async () => {
        const {unit} = await missOverVvv();
        await showPage(unit, 'NDB', 1);
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        expect(identAndRank(unit)).toBe('VVV 1');
        await typeMiss(unit);
        await showPage(unit, 'VOR', 2);
        await unit.ticks();
        expect(identAndRank(unit)).toBe('VVV 1');
    });

    it('ends the nearest state when the ident matches the same waypoint again', async () => {
        const {unit, props} = await missOverVvv();
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(identAndRank(unit)).toBe('VVV  ');
        expect(props.memory.vorPage.nearest).toBe(false);
        expect(pageRows(unit)[2]).toMatch(/^ {3}N 47/);
    });

    // 3 NM north of XXW that one is the nearest, VVV rank 2: a counter-clockwise step goes to rank 1
    it('steps from the rank the last match has at the step', async () => {
        const {unit, props} = await missOverVvv();
        moveAircraft(HOME.lat + NM(9), HOME.lon);
        await unit.ticks(CALC_TICK);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK + 1);
        unit.panel.pullScan();
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(identAndRank(unit)).toBe('XXW 1');
    });

    it('turns plain for good when the last match leaves the list, and scans the scan list from it', async () => {
        const {unit, props} = await missOverVvv();
        const search = async (lat: number): Promise<void> => {
            moveAircraft(lat, HOME.lon);
            await unit.ticks(CALC_TICK);
            props.nearestLists.requestSearch();
            await unit.ticks(CALC_TICK + 1);
        };
        await search(HOME.lat - NM(400));
        expect(pageRows(unit).slice(2)).toEqual([`   - --${D}--.--'  `, `   ----${D}--.--'  `]);
        await search(HOME.lat);
        expect(props.nearestLists.list('VOR').length).toBe(2);
        expect(props.memory.vorPage.nearest).toBe(false);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(identAndRank(unit)).toBe('XXW  ');
    });
});

describe('the cursor on a nearest page', () => {
    it('stops on the rank of APT 1 at rank 1, then on the bearing field', async () => {
        const {unit} = await nearestAirportUnit(1);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorMask(unit)).toEqual([onCell(8), NO_CURSOR, NO_CURSOR, NO_CURSOR]);
        for (const cell of [9, 10, 11, 14]) {
            expect(await outerRight(unit)).toEqual([onCell(cell), NO_CURSOR, NO_CURSOR, NO_CURSOR]);
        }
        expect(await outerRight(unit)).toEqual([NO_CURSOR, NO_CURSOR, NO_CURSOR, ON_BEARING]);
        expect(await outerRight(unit)).toEqual([NO_CURSOR, NO_CURSOR, NO_CURSOR, ON_BEARING]);
    });

    it('does nothing on the rank with the inner knob, CLR and ENT', async () => {
        const {unit, props} = await nearestAirportUnit(1);
        unit.panel.crsr();
        unit.panel.outer(4);
        await unit.ticks();
        expect(cursorMask(unit)[0]).toBe(onCell(14));
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([' AAA   1   850ft', 'CAPITOL         ', ' 3500ft  HRD    ', bearingLine(props)]);
        expect(cursorMask(unit)[0]).toBe(onCell(14));
        expect(mainPage(unit).getPage().pageNumber).toBe(1);
    });

    it('has no rank stop at rank 2', async () => {
        const {unit} = await nearestAirportUnit(2);
        expect(pageRows(unit)[0]).toBe(' BBB   2   900ft');
        unit.panel.crsr();
        unit.panel.outer(3);
        await unit.ticks();
        expect(cursorMask(unit)[0]).toBe(onCell(11));
        expect(await outerRight(unit)).toEqual([NO_CURSOR, NO_CURSOR, NO_CURSOR, ON_BEARING]);
    });

    it('stops on the rank of APT 2 at rank 1, then on the bearing field', async () => {
        const {unit} = await nearestAirportUnit(1, 2);
        unit.panel.crsr();
        unit.panel.outer(3);
        await unit.ticks();
        expect(cursorMask(unit)[0]).toBe(onCell(11));
        expect(await outerRight(unit)).toEqual([onCell(14), NO_CURSOR, NO_CURSOR, NO_CURSOR]);
        expect(await outerRight(unit)).toEqual([NO_CURSOR, NO_CURSOR, NO_CURSOR, ON_BEARING]);
    });

    it('stops on the ident of nearest VOR 1, then on the bearing field', async () => {
        const {unit} = await poweredUnit({facilities: [vor('VVV', HOME.lat + NM(3), HOME.lon)]});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'VOR');
        unit.panel.crsr();
        unit.panel.outer(2);
        await unit.ticks();
        expect(cursorMask(unit)[0]).toBe(onCell(10));
        expect(await outerRight(unit)).toEqual([NO_CURSOR, NO_CURSOR, NO_CURSOR, ON_BEARING]);
    });

    it('stops on the ident of nearest NDB 1, then on the bearing field', async () => {
        const {unit} = await poweredUnit({facilities: [ndb('NNN', HOME.lat + NM(3), HOME.lon)]});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'NDB');
        unit.panel.crsr();
        unit.panel.outer(2);
        await unit.ticks();
        expect(cursorMask(unit)[0]).toBe(onCell(10));
        expect(await outerRight(unit)).toEqual([NO_CURSOR, NO_CURSOR, NO_CURSOR, ON_BEARING]);
    });

    it('toggles To and Fr on nearest APT 1 and stays nearest', async () => {
        const {unit, props} = await nearestAirportUnit(1);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        expect(cursorMask(unit)[3]).toBe(ON_BEARING);
        unit.panel.clr();
        await unit.ticks();
        const rows = pageRows(unit);
        expect(rows.slice(0, 3)).toEqual([' AAA   1   850ft', 'CAPITOL         ', ' 3500ft  HRD    ']);
        expect(rows[3]).toMatch(new RegExp(`^>[ \\d]{3}${D}Fr  3\\.0nm  $`));
        expect(props.memory.aptPage.nearest).toBe(true);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe(bearingLine(props));
    });

    // At HOME the target VVV is rank 1 at 3 NM; 30 NM south of HOME the nine others lie within 10 NM and VVV at 33 NM
    it('moves the cursor to the first ident cell when the bearing field disappears', async () => {
        const others = Array.from({length: 9}, (_, i) => vor(`O${i}`, HOME.lat - NM(22 + i * 2), HOME.lon));
        const {unit, props} = await poweredUnit({facilities: [vor('VVV', HOME.lat + NM(3), HOME.lon), ...others]});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'VOR');
        unit.panel.crsr();
        unit.panel.outer(3);
        await unit.ticks();
        expect(cursorMask(unit)[3]).toBe(ON_BEARING);

        moveAircraft(HOME.lat - NM(30), HOME.lon);
        await unit.ticks(CALC_TICK);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK + 1);

        expect(props.memory.vorPage.nearest).toBe(false);
        expect(pageRows(unit)[2]).toMatch(/^ {3}N 47/);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(cursorMask(unit)).toEqual([onCell(8), NO_CURSOR, NO_CURSOR, NO_CURSOR]);
    });
});

// Fix round 1 of the review: the rank's look under the cursor, APT 2's rank stop at rank 2, and the cursor's jump to the
// first ident cell when its nearest field goes (spec of session 7a, section 8.5; the KLN 89 trainer, 2026-12-06)
describe('the cursor on a nearest field that goes', () => {
    it('keeps the underline of the rank lit under the cursor while its digit goes dark', async () => {
        const {unit} = await nearestAirportUnit(1);
        unit.panel.crsr();
        unit.panel.outer(4);
        await unit.ticks();

        const looks = await flashLooks(unit);
        expect(looks.text[0].charAt(RANK_CELL)).toBe('1');
        expect(looks.lit[0].charAt(RANK_CELL)).toBe('U');
        expect(looks.dark[0].charAt(RANK_CELL)).toBe('u');
    });

    it('has no rank stop on APT 2 at rank 2', async () => {
        const {unit} = await nearestAirportUnit(2, 2);
        expect(pageRows(unit)[0]).toBe(' BBB   2        ');
        unit.panel.crsr();
        unit.panel.outer(3);
        await unit.ticks();
        expect(cursorMask(unit)[0]).toBe(onCell(11));
        expect(await outerRight(unit)).toEqual([NO_CURSOR, NO_CURSOR, NO_CURSOR, ON_BEARING]);
    });

    // At HOME the target is rank 1 at 3 NM; 30 NM south of HOME the nine others lie within 10 NM and the target at 33 NM
    it('moves the cursor to the first ident cell when the bearing field of NDB 1 disappears', async () => {
        const others = Array.from({length: 9}, (_, i) => ndb(`O${i}`, HOME.lat - NM(22 + i * 2), HOME.lon));
        const {unit, props} = await poweredUnit({facilities: [ndb('NNN', HOME.lat + NM(3), HOME.lon), ...others]});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'NDB');
        unit.panel.crsr();
        unit.panel.outer(3);
        await unit.ticks();
        expect(cursorMask(unit)[3]).toBe(ON_BEARING);

        moveAircraft(HOME.lat - NM(30), HOME.lon);
        await unit.ticks(CALC_TICK);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK + 1);

        expect(props.memory.ndbPage.nearest).toBe(false);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(cursorMask(unit)).toEqual([onCell(8), NO_CURSOR, NO_CURSOR, NO_CURSOR]);
    });

    it('moves the cursor to the first ident cell when the bearing field of APT 1 disappears', async () => {
        const others = Array.from({length: 9}, (_, i) => airport(`O${i}`, HOME.lat - NM(22 + i * 2), HOME.lon));
        const {unit, props} = await poweredUnit({facilities: [airport('TTT', HOME.lat + NM(3), HOME.lon), ...others]});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT');
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        expect(cursorMask(unit)[3]).toBe(ON_BEARING);

        moveAircraft(HOME.lat - NM(30), HOME.lon);
        await unit.ticks(CALC_TICK);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK + 1);

        expect(props.memory.aptPage.nearest).toBe(false);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(cursorMask(unit)).toEqual([onCell(8), NO_CURSOR, NO_CURSOR, NO_CURSOR]);
    });

    // The aircraft leaves every airport by 400 NM: the ranking stays until the search, which finds none: the page keeps
    // AAA, plain, and the rank stop goes with the list, the cursor on the ident
    for (const page of [1, 2]) {
        it(`moves the cursor to the first ident cell when the rank stop of APT ${page} goes with the list`, async () => {
            const {unit, props} = await nearestAirportUnit(1, page);
            unit.panel.crsr();
            unit.panel.outer(4);
            await unit.ticks();
            expect(cursorMask(unit)[0]).toBe(onCell(14));

            moveAircraft(HOME.lat + NM(400), HOME.lon);
            await unit.ticks(CALC_TICK);
            props.nearestLists.requestSearch();
            await unit.ticks(CALC_TICK + 1);

            expect(props.nearestLists.list('APT')).toEqual([]);
            expect(props.memory.aptPage.nearest).toBe(false);
            expect(shownIdent(unit)).toBe('AAA');
            expect(rankCell(unit)).toBe(' ');
            expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
            expect(cursorMask(unit)).toEqual([onCell(8), NO_CURSOR, NO_CURSOR, NO_CURSOR]);
        });
    }
});

// The continuous nearest airport (KLN 89 3-29; spec of session 7a, section 8.6; the KLN 89 trainer, 2026-12-06): 7 NM
// north of HOME BBB lies 1 NM away and becomes rank 1, AAA 4 NM away rank 2
describe('the continuous nearest airport', () => {
    for (const page of [1, 2]) {
        it(`follows the new nearest airport on APT ${page} with the cursor on the rank`, async () => {
            const {unit, props} = await nearestAirportUnit(1, page);
            unit.panel.crsr();
            unit.panel.outer(4);
            await unit.ticks();
            expect(cursorMask(unit)[0]).toBe(onCell(14));

            moveAircraft(HOME.lat + NM(7), HOME.lon);
            await unit.ticks(CALC_TICK * 3);

            //BBB is nearer now, but the ranking changes only with a search: the page keeps AAA at rank 1
            expect(props.nearestLists.list('APT')[0].facility.icaoStruct.ident).toBe('AAA');
            expect(shownIdent(unit)).toBe('AAA');
            expect(rankCell(unit)).toBe('1');
            expect(cursorMask(unit)[0]).toBe(onCell(14));

            props.nearestLists.requestSearch();
            await unit.ticks(CALC_TICK + 1);

            expect(shownIdent(unit)).toBe('BBB');
            expect(rankCell(unit)).toBe('1');
            expect(props.memory.aptPage.nearest).toBe(true);
            expect(props.memory.aptPage.facility?.icaoStruct.ident).toBe('BBB');
            expect(unit.storage()['KLN89.TEST.profile_1.lastApt']).toBe(ICAO.valueToStringV2(props.nearestLists.list('APT')[0].facility.icaoStruct));
            expect(unit.storage()['KLN89.TEST.profile_1.lastApt']).not.toBe(ICAO.valueToStringV2(ICAO.value('A', '', '', 'AAA')));
            expect(cursorMask(unit)[0]).toBe(onCell(14));
        });

        // The follow is one-shot: once the cursor is back on the ident by CRSR, a later re-ranking does not follow
        it(`follows only once on APT ${page}, not after the cursor left the rank`, async () => {
            const {unit, props} = await nearestAirportUnit(1, page);
            unit.panel.crsr();
            unit.panel.outer(4);
            await unit.ticks();
            moveAircraft(HOME.lat + NM(7), HOME.lon);
            await unit.ticks(CALC_TICK);
            props.nearestLists.requestSearch();
            await unit.ticks(CALC_TICK + 1);
            expect(shownIdent(unit)).toBe('BBB');

            unit.panel.crsr();
            await unit.ticks();
            unit.panel.crsr();
            await unit.ticks();
            expect(cursorMask(unit)[0]).toBe(onCell(8));

            moveAircraft(HOME.lat + NM(3), HOME.lon);
            await unit.ticks(CALC_TICK);
            props.nearestLists.requestSearch();
            await unit.ticks(CALC_TICK + 1);

            expect(props.nearestLists.list('APT')[0].facility.icaoStruct.ident).toBe('AAA');
            expect(shownIdent(unit)).toBe('BBB');
            expect(rankCell(unit)).toBe('2');
            expect(cursorMask(unit)[0]).toBe(onCell(8));
        });

        it(`keeps its airport on APT ${page} with the cursor on the ident`, async () => {
            const {unit, props} = await nearestAirportUnit(1, page);
            unit.panel.crsr();
            await unit.ticks();
            expect(cursorMask(unit)[0]).toBe(onCell(8));

            moveAircraft(HOME.lat + NM(7), HOME.lon);
            await unit.ticks(CALC_TICK);
            props.nearestLists.requestSearch();
            await unit.ticks(CALC_TICK + 1);

            expect(shownIdent(unit)).toBe('AAA');
            expect(rankCell(unit)).toBe('2');
            expect(cursorMask(unit)[0]).toBe(onCell(8));
        });

        it(`keeps its airport on APT ${page} with the cursor off`, async () => {
            const {unit, props} = await nearestAirportUnit(1, page);
            moveAircraft(HOME.lat + NM(7), HOME.lon);
            await unit.ticks(CALC_TICK);
            props.nearestLists.requestSearch();
            await unit.ticks(CALC_TICK + 1);

            expect(shownIdent(unit)).toBe('AAA');
            expect(rankCell(unit)).toBe('2');
        });
    }
});

/** The radius of the nearest search (3-26) */
const RADIUS_NM = 200;

/**
 * The idents of the VORs of the facilities within 200 NM of the position, nearest first, at most nine: the VOR list's
 * ranks, derived from the data and not from the list
 */
function vorRanks(facilities: Facility[], at: { lat: number, lon: number }): string[] {
    const here = new GeoPoint(at.lat, at.lon);
    return facilities
        .filter(f => ICAO.getFacilityTypeFromValue(f.icaoStruct) === FacilityType.VOR && isInDatabase(f))
        .map(f => ({ident: f.icaoStruct.ident.trim(), nm: UnitType.GA_RADIAN.convertTo(here.distance(f.lat, f.lon), UnitType.NMILE)}))
        .filter(w => w.nm <= RADIUS_NM)
        .sort((a, b) => a.nm - b.nm)
        .slice(0, 9)
        .map(w => w.ident);
}

/**
 * Turns the inner knob, pulled or not as it is, by single clicks with two display ticks between: slower than the scan's
 * speed-up (VorPage.test.ts)
 */
async function slowClicks(unit: HeadlessUnit, clicks: number): Promise<void> {
    for (let i = 0; i < Math.abs(clicks); i++) {
        unit.panel.inner(Math.sign(clicks));
        await unit.ticks(2);
    }
}

/** The ident and the rank shown, as 'KLO 1'; a plain waypoint as 'BAE  ' */
function identAndRank(unit: HeadlessUnit): string {
    return `${shownIdent(unit)} ${rankCell(unit)}`;
}

/** A powered unit on the facilities at the position, after a search of the lists, on VOR 1 with the knob pulled */
async function scanningVorUnit(facilities: Facility[], position = HOME): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities, position});
    await unit.ticks(CALC_TICK);
    await showPage(unit, 'VOR', 1);
    await unit.ticks();
    unit.panel.pullScan();
    return {unit, props};
}

// The scan with the pulled inner knob and the cursor off reaches the nearest list in front of the scan list (KLN 89 3-27,
// 3-28; the KLN 89 trainer, 2026-12-05; spec of session 7a, section 8.7). BAE is the first entry of the VOR list, far
// from HOME; the VORs near HOME make the nearest list
describe('the scan into the nearest list', () => {
    it('goes from the first entry into the nearest list at its last rank', async () => {
        const ranks = vorRanks(testDatabase(), HOME);
        expect(ranks.length).toBeGreaterThan(3); //the walks below need four ranks
        const {unit, props} = await scanningVorUnit(testDatabase());
        expect(identAndRank(unit)).toBe('BAE  ');

        await slowClicks(unit, -1);

        expect(identAndRank(unit)).toBe(`${ranks[ranks.length - 1]} ${ranks.length}`);
        expect(props.memory.vorPage.nearest).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('walks down the ranks and stops at rank 1', async () => {
        const ranks = vorRanks(testDatabase(), HOME);
        const {unit} = await scanningVorUnit(testDatabase());
        await slowClicks(unit, -1);

        const shown: string[] = [];
        for (let i = 0; i < ranks.length; i++) {
            await slowClicks(unit, -1);
            shown.push(identAndRank(unit));
        }

        const expected = ranks.map((ident, i) => `${ident} ${i + 1}`).reverse().slice(1);
        expect(shown).toEqual([...expected, `${ranks[0]} 1`]);
        expect(unit.errors).toEqual([]);
    });

    it('steps one rank per click however fast the knob turns', async () => {
        const ranks = vorRanks(testDatabase(), HOME);
        const {unit} = await scanningVorUnit(testDatabase());
        await slowClicks(unit, -1);

        //Steps of 1, 1 and 2 in the scan list (VorPage.test.ts, the speed-up)
        unit.panel.inner(-3);
        await unit.ticks();

        expect(identAndRank(unit)).toBe(`${ranks[ranks.length - 4]} ${ranks.length - 3}`);
    });

    it('goes clockwise to the next rank, and leaves the list past the last rank to the first entry', async () => {
        const ranks = vorRanks(testDatabase(), HOME);
        const {unit, props} = await scanningVorUnit(testDatabase());
        await slowClicks(unit, -2);
        expect(identAndRank(unit)).toBe(`${ranks[ranks.length - 2]} ${ranks.length - 1}`);

        await slowClicks(unit, 1);
        expect(identAndRank(unit)).toBe(`${ranks[ranks.length - 1]} ${ranks.length}`);

        await slowClicks(unit, 1);
        expect(identAndRank(unit)).toBe('BAE  ');
        expect(props.memory.vorPage.nearest).toBe(false);

        await slowClicks(unit, 1);
        expect(identAndRank(unit)).toBe('BAL  ');
        expect(unit.errors).toEqual([]);
    });

    it('does nothing counter-clockwise at the first entry with an empty list', async () => {
        const nowhere = {lat: 0, lon: 0};
        expect(vorRanks(testDatabase(), nowhere)).toEqual([]);
        const {unit, props} = await scanningVorUnit(testDatabase(), nowhere);
        expect(props.nearestLists.list('VOR')).toEqual([]);
        expect(identAndRank(unit)).toBe('BAE  ');

        await slowClicks(unit, -1);

        expect(identAndRank(unit)).toBe('BAE  ');
        expect(props.memory.vorPage.nearest).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, session 4 block of 2026-12-05: with the knob pulled and the cursor on the first character the
    // scan runs over the whole list, as with the cursor off; so it reaches the nearest list too (spec section 8.7)
    it('goes from the first entry into the nearest list at its last rank with the cursor on the first ident cell', async () => {
        const ranks = vorRanks(testDatabase(), HOME);
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        unit.panel.crsr(); //CRSR lands on the first ident cell
        unit.panel.pullScan();
        await unit.ticks();
        expect(identAndRank(unit)).toBe('BAE  ');

        await slowClicks(unit, -1);

        expect(identAndRank(unit)).toBe(`${ranks[ranks.length - 1]} ${ranks.length}`);
        expect(props.memory.vorPage.nearest).toBe(true);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    // B to A in the first ident cell: no VOR starts with A, and BAE, the first entry, stays the scan's start (#202)
    it('goes into the nearest list from an ident without a match whose last match is the first entry', async () => {
        const ranks = vorRanks(testDatabase(), HOME);
        const {unit} = await scanningVorUnit(testDatabase());
        unit.panel.pushScan();
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(identAndRank(unit)).toBe('A  ');
        unit.panel.crsr();
        unit.panel.pullScan();

        await slowClicks(unit, -1);

        expect(identAndRank(unit)).toBe(`${ranks[ranks.length - 1]} ${ranks.length}`);
    });

    // The KLN 89 trainer, 2026-12-31: from RHI at rank 3, its ident changed to one without a match, a step went to rank 4
    // or 2, and from AUW at rank 1 to AUW itself. The first cell is clicked once, to a character no VOR starts with
    it.each([
        {rank: 3, direction: 1, arrives: 4},
        {rank: 2, direction: -1, arrives: 1},
        {rank: 3, direction: -1, arrives: 2},
    ])('goes on in the nearest list from an ident without a match after rank $rank ($direction, #714)', async o => {
        const ranks = vorRanks(testDatabase(), HOME);
        const {unit} = await scanningVorUnit(testDatabase());
        unit.panel.pushScan();
        await showNearest(unit, 'VOR', o.rank);
        await unit.ticks();
        expect(identAndRank(unit)).toBe(`${ranks[o.rank - 1]} ${o.rank}`);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toContain('---.--');
        unit.panel.crsr();
        unit.panel.pullScan();

        await slowClicks(unit, o.direction);

        expect(identAndRank(unit)).toBe(`${ranks[o.arrives - 1]} ${o.arrives}`);
    });

    // AAA is rank 1 and the scan list's first entry, MMM rank 2 (the trainer's AUW; #714)
    it.each([
        {rank: 1, direction: -1, arrives: ['AAA 1', 'AAA 1']},
        {rank: 1, direction: 1, arrives: ['MMM 2', 'AAA  ']},
        {rank: 2, direction: 1, arrives: ['AAA  ', 'MMM  ']},
    ])('steps from an ident without a match after rank $rank at the ends of the nearest list ($direction, #714)', async o => {
        const {unit} = await scanningVorUnit([vor('AAA', HOME.lat + NM(3), HOME.lon), vor('MMM', HOME.lat + NM(6), HOME.lon)]);
        unit.panel.pushScan();
        await showNearest(unit, 'VOR', o.rank);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.pullScan();
        for (const arrives of o.arrives) {
            await slowClicks(unit, o.direction);
            expect(identAndRank(unit)).toBe(arrives);
        }
        expect(unit.errors).toEqual([]);
    });

    // The last rank is the scan list's first entry (#714)
    it('leaves a list whose last rank is the first entry from an ident without a match: the same waypoint, plain', async () => {
        const {unit} = await scanningVorUnit([vor('AAA', HOME.lat + NM(3), HOME.lon)]);
        unit.panel.pushScan();
        await showNearest(unit, 'VOR');
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(identAndRank(unit)).toBe('B  ');
        unit.panel.crsr();
        unit.panel.pullScan();
        await slowClicks(unit, 1);
        expect(identAndRank(unit)).toBe('AAA  ');
        expect(pageRows(unit)[2]).toMatch(/^ {3}N 47/);
    });

    // AAA, the first entry, 300 NM north of HOME; NNN, the list's only VOR, 3 NM north
    it('leaves a list of one clockwise to the first entry', async () => {
        const facilities = [vor('AAA', HOME.lat + NM(300), HOME.lon), vor('NNN', HOME.lat + NM(3), HOME.lon)];
        expect(vorRanks(facilities, HOME)).toEqual(['NNN']);
        const {unit} = await scanningVorUnit(facilities);
        expect(identAndRank(unit)).toBe('AAA  ');

        await slowClicks(unit, -1);
        expect(identAndRank(unit)).toBe('NNN 1');
        await slowClicks(unit, -1);
        expect(identAndRank(unit)).toBe('NNN 1');

        await slowClicks(unit, 1);
        expect(identAndRank(unit)).toBe('AAA  ');
        expect(unit.errors).toEqual([]);
    });

    it('does not wrap from the end of the scan list into the nearest list', async () => {
        const {unit, props} = await scanningVorUnit(testDatabase());
        expect(props.nearestLists.list('VOR').length).toBeGreaterThan(0);
        await slowClicks(unit, 5);
        expect(identAndRank(unit)).toBe('ZUE  ');

        await slowClicks(unit, 1);

        expect(identAndRank(unit)).toBe('ZUE  ');
        expect(props.memory.vorPage.nearest).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    // A click before the step of the scan list showed its VOR: the nearest step drops the step that is still to come
    it('drops a step of the scan list that is still to come for a step into the nearest list', async () => {
        const ranks = vorRanks(testDatabase(), HOME);
        const {unit} = await scanningVorUnit(testDatabase());

        unit.panel.inner(1); //BAE to BAL, still to come
        unit.panel.inner(-1); //BAE is shown: into the nearest list
        await unit.ticks(2);

        expect(identAndRank(unit)).toBe(`${ranks[ranks.length - 1]} ${ranks.length}`);
    });

    // A counter-clockwise click while the step out of the list still loads goes back to the last rank, as from the first
    // entry the step goes to
    it('goes back to the last rank counter-clockwise while the step out of the list still loads', async () => {
        const ranks = vorRanks(testDatabase(), HOME);
        const {unit, props} = await scanningVorUnit(testDatabase());
        await slowClicks(unit, -1);

        unit.panel.inner(1); //out of the list to BAE, still to come
        unit.panel.inner(-1); //back to the last rank
        await unit.ticks(2);

        expect(identAndRank(unit)).toBe(`${ranks[ranks.length - 1]} ${ranks.length}`);
        expect(props.memory.vorPage.nearest).toBe(true);
    });

    // A clockwise click while the step out of the list still loads goes on in the scan list from its first entry
    it('goes on in the scan list clockwise while the step out of the list still loads', async () => {
        const {unit, props} = await scanningVorUnit(testDatabase());
        await slowClicks(unit, -1);

        unit.panel.inner(1); //out of the list to BAE, still to come
        unit.panel.inner(1); //BAE to BAL
        await unit.ticks(2);

        expect(identAndRank(unit)).toBe('BAL  ');
        expect(props.memory.vorPage.nearest).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    // Once a step of the scan list follows the step out, counter-clockwise steps back in the scan list
    it('steps back in the scan list counter-clockwise after a step that followed the step out of the list', async () => {
        const {unit, props} = await scanningVorUnit(testDatabase());
        await slowClicks(unit, -1);

        unit.panel.inner(1); //out of the list to BAE, still to come
        unit.panel.inner(1); //BAE to BAL
        unit.panel.inner(-1); //BAL back to BAE
        await unit.ticks(2);

        expect(identAndRank(unit)).toBe('BAE  ');
        expect(props.memory.vorPage.nearest).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    // An approval scans its scan list alone: at the first entry nothing lies in front of it
    it('does not scan into the nearest list on a page shown for its approval', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        expect(props.nearestLists.list('VOR').length).toBeGreaterThan(0);
        await showTestPage(unit, new Vor1Page(props, testFacility('BAE', 'V') as VorFacility));
        await unit.ticks();
        expect(identAndRank(unit)).toBe('BAE  ');
        unit.panel.pullScan();

        await slowClicks(unit, -1);

        expect(identAndRank(unit)).toBe('BAE  ');
        expect(props.memory.vorPage.nearest).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    // AAA, the first entry and the list's only VOR, 3 NM north of HOME; ZZZ 300 NM north
    it('shows the last rank plain when it is the first entry, clockwise', async () => {
        const facilities = [vor('AAA', HOME.lat + NM(3), HOME.lon), vor('ZZZ', HOME.lat + NM(300), HOME.lon)];
        expect(vorRanks(facilities, HOME)).toEqual(['AAA']);
        const {unit, props} = await scanningVorUnit(facilities);
        expect(identAndRank(unit)).toBe('AAA  ');
        await slowClicks(unit, -1);
        expect(identAndRank(unit)).toBe('AAA 1');

        await slowClicks(unit, 1);

        expect(identAndRank(unit)).toBe('AAA  ');
        expect(props.memory.vorPage.nearest).toBe(false);
        await slowClicks(unit, 1);
        expect(identAndRank(unit)).toBe('ZZZ  ');
        expect(unit.errors).toEqual([]);
    });

    // 0FAR, the first entry, 250 NM north of HOME; UA, UB and UC 10, 20 and 30 NM north make the list (the trainer,
    // 2026-12-05)
    it('scans the user waypoints into their nearest list', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        addUserWaypoint(props, '0FAR', HOME.lat + NM(250), HOME.lon);
        addUserWaypoint(props, 'UA', HOME.lat + NM(10), HOME.lon);
        addUserWaypoint(props, 'UB', HOME.lat + NM(20), HOME.lon);
        addUserWaypoint(props, 'UC', HOME.lat + NM(30), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(identAndRank(unit)).toBe('0FAR  ');
        unit.panel.pullScan();

        const shown: string[] = [];
        for (let i = 0; i < 4; i++) {
            await slowClicks(unit, -1);
            shown.push(identAndRank(unit));
        }
        expect(shown).toEqual(['UC 3', 'UB 2', 'UA 1', 'UA 1']);

        await slowClicks(unit, 3);
        expect(identAndRank(unit)).toBe('0FAR  ');
        expect(props.memory.usrPage.nearest).toBe(false);
        expect(unit.errors).toEqual([]);
    });
});
