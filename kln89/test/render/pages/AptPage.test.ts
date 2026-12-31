import {describe, expect, it, onTestFinished} from 'vitest';
import {BoundaryType, FacilitySearchType, GeoPoint, ICAO, UnitType} from '@microsoft/msfs-sdk';
import {circularAirspace} from '@klncore/testing/navdata/airspaces';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {answerTimezone} from '@klncore/testing/sim/timezone';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {TimeStamp} from '@klncore/data/Time';
import {COVERS, flashLooks, HOME, mainPage, powerCycleToFrame, poweredUnit, poweredUnitWithoutFix, pageId} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {airport} from '@klncore/testing/navdata/builders';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {CALC_TICK, NM, showNearest} from '../../harness/nearest';
import {PageProps} from '../../../src/pages/Page';
import {Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page} from '../../../src/pages/AptPage';

const D = '\u00B0';
const LAST_APT = 'KLN89.TEST.profile_1.lastApt';

/** APT 1 without an airport, after the ident's cells (the KLN 89 trainer, 2026-12-05) */
const DASHED_APT1 = ['    -----ft', '-'.repeat(14) + '  ', '-'.repeat(14) + '  ', '---   --------  '];
/** APT 3 without an airport, after the ident's cells (the KLN 89 trainer, 2026-12-05) */
const DASHED_APT3 = ['       ----', 'UTC---(---DT)   ', '-'.repeat(16), '-------  --- ---'];
/** APT 2 without an airport (the KLN 89 trainer, 2026-12-05) */
const DASHED_APT2 = [' '.repeat(11), `   - --${D}--.--'  `, `   ----${D}--.--'  `, `>---${D}To ----nm  `];

/** A powered unit on the test database that shows APT 1, or the page given, with the airport given saved as the last one */
async function aptUnit(last: string | null = null, number: number = 1, options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const storage = last === null ? {} : {[LAST_APT]: icaoV2(testFacility(last, 'A'))};
    const booted = await poweredUnit({facilities: testDatabase(), storage, ...options});
    await showPage(booted.unit, 'APT', number);
    await booted.unit.ticks();
    return booted;
}

/** The ident in cells 8 to 11 */
function ident(unit: HeadlessUnit): string {
    return pageRows(unit)[0].substring(1, 5);
}

/** Turns the inner knob by single clicks with two display ticks between: slower than the scan's speed-up */
async function slowClicks(unit: HeadlessUnit, clicks: number): Promise<void> {
    for (let i = 0; i < Math.abs(clicks); i++) {
        unit.panel.inner(Math.sign(clicks));
        await unit.ticks(2);
    }
}

describe('APT 1', () => {
    it('shows ident, elevation in 10 ft steps, name, city and state', async () => {
        const {unit} = await aptUnit('KLIT');
        expect(pageRows(unit)).toEqual([
            ' KLIT      260ft',
            'ADAMS FIELD     ',
            'LITTLE ROCK     ',
            'AR              ',
        ]);
        expect(pageId(unit)).toBe('APT 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows the first airport of the list on empty settings', async () => {
        const {unit} = await aptUnit();
        expect(pageRows(unit)).toEqual([
            ' KAIG        0ft',
            'LANGLADE CO     ',
            'ANTIGO          ',
            'USA             ',
        ]);
    });

    // The KLN 89 trainer, 2026-12-31 (#716): the digits stand where they stand in feet, the m in cell 21, cell 22 blank
    it('shows the elevation in meters with SET 8 on meters', async () => {
        const {unit, props} = await aptUnit('KLIT', 1);
        props.userSettings.getSetting('altitudeUnit').set('m');
        await showPage(unit, 'APT', 2);
        await showPage(unit, 'APT', 1);
        //KLIT shows 260 ft, which are 79.2 m
        expect(pageRows(unit)[0]).toBe(' KLIT       79m ');
        //815 ft are 820 ft in the unit's tens, which are 249.9 m
        const fortWayne = await aptUnit('KFWA');
        fortWayne.props.userSettings.getSetting('altitudeUnit').set('m');
        await showPage(fortWayne.unit, 'APT', 2);
        await showPage(fortWayne.unit, 'APT', 1);
        expect(pageRows(fortWayne.unit)[0]).toBe(' KFWA      250m ');
    });

    it('cuts a long city to fourteen cells and rounds the elevation to 10 ft', async () => {
        const {unit} = await aptUnit('KHEL');
        expect(pageRows(unit)).toEqual([
            ' KHEL     1020ft',
            'RIVERVIEW HELI',
            'WISCONSIN RAPI  ',
            'WI    HELIPORT  ',
        ].map(row => row.padEnd(16, ' ')));
    });

    it.each([
        ['YSRI', 'AUS   MILITARY  '],
        ['KPRV', 'TX    PRIVATE   '],
        ['KHEL', 'WI    HELIPORT  '],
        ['LWSK', 'MCD             '],
    ])('shows the state or country and the use of %s on row 3', async (airport, row) => {
        const {unit} = await aptUnit(airport);
        expect(pageRows(unit)[3]).toBe(row);
    });

    it.each([['KHPV', 'CO'], ['KHML', 'AL']])('shows HELIPORT before PRIVATE and MILITARY (%s)', async (airport, state) => {
        const {unit} = await aptUnit(airport);
        expect(pageRows(unit)[3]).toBe(`${state}    HELIPORT  `);
    });

    it('rounds an elevation that ends in 5 ft up, whatever the conversion through meters leaves', async () => {
        //The sim stores meters: 815 ft and 1015 ft come back a little below the whole foot
        const fortWayne = await aptUnit('KFWA');
        expect(pageRows(fortWayne.unit)[0]).toBe(' KFWA      820ft');
        const heliport = await aptUnit('KHEL');
        expect(pageRows(heliport.unit)[0]).toBe(' KHEL     1020ft');
    });

    it('keeps the dashes of the elevation in their cells in meters, cell 22 blank (#716)', async () => {
        const {unit, props} = await aptUnit('KLIT');
        props.userSettings.getSetting('altitudeUnit').set('m');
        await showPage(unit, 'APT', 2);
        await showPage(unit, 'APT', 1);
        unit.panel.crsr();
        unit.panel.inner(-9); //K to B: no airport
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' B       -----m ');
    });

    // The KLN 89 trainer, 2026-12-29: the elevation in tens of feet, converted and rounded to the single meter
    it.each<[number, string, string]>([
        [800, '800ft', '244m'], // 243.8 m
        [910, '910ft', '277m'], // 277.4 m
        [880, '880ft', '268m'], // 268.2 m
        [730, '730ft', '223m'], // 222.5 m
        [770, '770ft', '235m'], // 234.7 m
        [804, '800ft', '244m'], // 804 ft are 245.1 m, but the unit holds 800 ft
        [805, '810ft', '247m'], // 246.9 m
        [-13, '-10ft', '-3m'], // -3.0 m
        [-4, '0ft', '0m'],
    ])('shows an elevation of %i ft as %s and %s', async (feet, ft, m) => {
        //The sim gives the elevation in meters
        const field = {...airport('KELV', 41, -88), altitude: feet * 0.3048};
        const {unit, props} = await aptUnit(null, 1, {
            facilities: [...testDatabase(), field],
            storage: {[LAST_APT]: icaoV2(field)},
        });
        expect(pageRows(unit)[0]).toBe(` KELV${ft.padStart(11, ' ')}`);
        props.userSettings.getSetting('altitudeUnit').set('m');
        await showPage(unit, 'APT', 2);
        await showPage(unit, 'APT', 1);
        expect(pageRows(unit)[0]).toBe(` KELV${m.padStart(10, ' ')} `);
    });

    // The sim gives -1 for an airport without an elevation; the KLN 90B shows dashes for it (Apt2Page)
    it.each<['ft' | 'm', string]>([['ft', ' KUNK    -----ft'], ['m', ' KUNK    -----m ']])('shows the dashes of the elevation for an airport of unknown elevation, in %s', async (altitudeUnit, row) => {
        const unknown = {...airport('KUNK', 41, -88), altitude: -1};
        const {unit, props} = await aptUnit(null, 1, {
            facilities: [...testDatabase(), unknown],
            storage: {[LAST_APT]: icaoV2(unknown)},
        });
        props.userSettings.getSetting('altitudeUnit').set(altitudeUnit);
        await showPage(unit, 'APT', 2);
        await showPage(unit, 'APT', 1);
        expect(pageRows(unit)[0]).toBe(row);
    });

    it('shortens a long name by the rules of 3-26 and cuts it to fourteen cells', async () => {
        const fortWayne = await aptUnit('KFWA');
        expect(pageRows(fortWayne.unit)[1]).toBe('FORT WAYNE INT  ');
        expect(pageRows(fortWayne.unit)[0]).toBe(' KFWA      820ft');
        const richmond = await aptUnit('YSRI');
        expect(pageRows(richmond.unit)[1]).toBe('RAAF BASE RICH  ');
        expect(pageRows(richmond.unit)[2]).toBe('RICHMOND        ');
        //Fifteen characters: shortened, not cut
        const big = await aptUnit('KPRV');
        expect(pageRows(big.unit)[1]).toBe('BIG N FIELD     ');
    });

    it('stops the cursor on the four cells of the ident only', async () => {
        const {unit} = await aptUnit('KLIT');
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.U..............');
        unit.panel.outer(3);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('....U...........');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('....U...........');
        expect(pageMask(unit).slice(1)).toEqual(['.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
    });
});

// The KLN 89 trainer, 2026-12-31 (report-overlay-pages.md, 1.1), #715
describe('an ident without a match under another page (#715)', () => {
    /** The first ident cell's row of the mask with the cursor on it, and a row without a cursor */
    const ON_CELL_0 = '.U..............';
    const PLAIN = '.'.repeat(16);

    it.each(COVERS.flatMap(c => ([1, 3] as const).flatMap(number => [true, false].map(cursor => ({...c, number, cursor})))))(
        '$name brings back KLIT on APT $number (cursor on: $cursor)', async ({cover, number, cursor}) => {
            const {unit} = await aptUnit('KLIT', number);
            const off = await flashLooks(unit);
            unit.panel.crsr();
            unit.panel.outer(2);
            const on = await flashLooks(unit);
            unit.panel.inner(1); //I to J
            await unit.ticks();
            if (!cursor) {
                unit.panel.crsr();
                await unit.ticks();
            }
            expect(ident(unit)).toBe('KLJ ');
            await cover(unit);
            expect(ident(unit)).toBe('KLIT');
            expect(pageMask(unit)[0]).toBe(cursor ? '...U............' : PLAIN);
            expect(await flashLooks(unit)).toEqual(cursor ? on : off);
            expect(unit.errors).toEqual([]);
        });

    it.each(COVERS)('$name brings back the last airport matched while typing', async ({cover}) => {
        const {unit} = await aptUnit('KLIT');
        unit.panel.crsr();
        unit.panel.inner(1); //K to L, the fill-in LWSK
        await unit.ticks();
        expect(ident(unit)).toBe('LWSK');
        unit.panel.inner(1); //M, no airport
        await unit.ticks();
        expect(ident(unit)).toBe('M   ');
        await cover(unit);
        expect(pageRows(unit)).toEqual([' LWSK      780ft', 'SKOPJE          ', 'SKOPJE          ', 'MCD             ']);
        expect(pageMask(unit)[0]).toBe(ON_CELL_0);
    });

    /** APT 1 with BBB, rank 2 of the nearest airports 6 NM north of HOME; AAA, rank 1, lies 3 NM north */
    async function rankTwoUnit(): Promise<HeadlessUnit> {
        const facilities = [airport('AAA', HOME.lat + NM(3), HOME.lon), airport('BBB', HOME.lat + NM(6), HOME.lon)];
        const {unit} = await poweredUnit({facilities});
        await unit.ticks(CALC_TICK);
        await showNearest(unit, 'APT', 2);
        expect(pageRows(unit)[0].substring(0, 8)).toBe(' BBB   2');
        return unit;
    }

    it.each(COVERS.flatMap(c => [true, false].map(cursor => ({...c, cursor}))))(
        '$name brings back a nearest airport with its rank (cursor on: $cursor)', async ({cover, cursor}) => {
            const unit = await rankTwoUnit();
            const off = await flashLooks(unit);
            unit.panel.crsr();
            const on = await flashLooks(unit);
            unit.panel.inner(1); //B to C
            await unit.ticks();
            if (!cursor) {
                unit.panel.crsr();
                await unit.ticks();
            }
            expect(pageRows(unit)[0].substring(0, 8)).toBe(' C      ');
            await cover(unit);
            expect(pageRows(unit)[0].substring(0, 8)).toBe(' BBB   2');
            expect(await flashLooks(unit)).toEqual(cursor ? on : off);
            //The scan goes on from the rank
            if (cursor) {
                unit.panel.crsr();
            }
            unit.panel.pullScan();
            unit.panel.inner(-1);
            await unit.ticks();
            expect(pageRows(unit)[0].substring(0, 8)).toBe(' AAA   1');
            expect(unit.errors).toEqual([]);
        });

    it.each(COVERS)('$name brings back another airport matched on the way plain, although it is in the nearest list', async ({cover}) => {
        const unit = await rankTwoUnit();
        unit.panel.crsr();
        unit.panel.inner(-1); //B to A, the fill-in AAA
        await unit.ticks();
        expect(ident(unit)).toBe('AAA ');
        const before = await flashLooks(unit);
        unit.panel.inner(-1); //9, no airport
        await unit.ticks();
        expect(ident(unit)).toBe('9   ');
        await cover(unit);
        expect(pageRows(unit)[0].substring(0, 8)).toBe(' AAA    ');
        expect(await flashLooks(unit)).toEqual(before);
    });
});

describe('APT 2', () => {
    it('shows the position and the bearing line, and CLR toggles To and Fr', async () => {
        const {unit} = await aptUnit('KLIT', 2);
        const klit = testFacility('KLIT', 'A');
        const distance = Math.round(UnitType.GA_RADIAN.convertTo(new GeoPoint(HOME.lat, HOME.lon).distance(klit.lat, klit.lon), UnitType.NMILE));
        const rows = pageRows(unit);
        expect(rows.slice(0, 3)).toEqual([' KLIT           ', `   N 34${D}43.74'  `, `   W 92${D}13.47'  `]);
        expect(rows[3]).toMatch(new RegExp(`^>[ \\d]{3}${D}To ${String(distance).padStart(4, ' ')}nm  $`));
        expect(pageId(unit)).toBe('APT 2 ');
        const to = rows[3].substring(1, 4);
        unit.panel.crsr();
        unit.panel.outer(4);
        await unit.ticks();
        expect(pageMask(unit)[3]).toBe('.UUUUUU.........');
        unit.panel.clr();
        await unit.ticks();
        const fr = pageRows(unit)[3];
        expect(fr).toMatch(new RegExp(`^>[ \\d]{3}${D}Fr ${String(distance).padStart(4, ' ')}nm  $`));
        expect(fr.substring(1, 4)).not.toBe(to);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[3].substring(5, 7)).toBe('To');
        expect(unit.errors).toEqual([]);
    });

    it('shows a position south and east', async () => {
        const {unit} = await aptUnit('YSRI', 2);
        expect(pageRows(unit).slice(1, 3)).toEqual([`   S 33${D}36.00'  `, `   E150${D}46.83'  `]);
    });

    it('keeps Fr for the airport pages when the page is shown again', async () => {
        const {unit, props} = await aptUnit('KLIT', 2);
        unit.panel.crsr();
        unit.panel.outer(4);
        unit.panel.clr();
        await unit.ticks();
        unit.panel.crsr();
        await showPage(unit, 'VOR', 2);
        expect(pageRows(unit)[3].substring(5, 7)).toBe('To');
        await showPage(unit, 'APT', 2);
        expect(pageRows(unit)[3].substring(5, 7)).toBe('Fr');
        expect(props.memory.bearingTo).toEqual({vor: true, ndb: true, int: true, apt: false, usr: true});
    });
});

describe('the APT pages', () => {
    it('the inner knob walks APT 1 to APT 8 for the same airport and wraps to APT 1', async () => {
        const {unit} = await aptUnit('KLIT');
        const ids: string[] = [];
        for (let i = 0; i < 8; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            ids.push(pageId(unit));
            if (i === 0) {
                expect(pageRows(unit)[0]).toBe(' KLIT           ');
            }
        }
        expect(ids).toEqual(['APT 2 ', 'APT 3 ', 'APT 4 ', 'APT 5 ', 'APT 6 ', 'APT 7 ', 'APT 8 ', 'APT 1 ']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt1Page);
        expect(pageRows(unit)[0]).toBe(' KLIT      260ft');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt2Page);
    });

    it('the ident is entered and scanned as on VOR 1', async () => {
        const {unit} = await aptUnit();
        expect(ident(unit)).toBe('KAIG');
        //The fill-in: the first cell from K to L finds LWSK, and back to K finds KAIG
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' LWSK      780ft');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(ident(unit)).toBe('KAIG');
        //The prefix scan with the cursor on the second cell stays within K
        unit.panel.outer(1);
        unit.panel.pullScan();
        //Within K, the last K airport stays where it is
        await slowClicks(unit, 6);
        expect(ident(unit)).toBe('KPRV');
        await slowClicks(unit, 1);
        expect(ident(unit)).toBe('KPRV');
        //The scan of the whole list with the cursor off, one step each way
        unit.panel.pushScan();
        unit.panel.crsr();
        unit.panel.pullScan();
        await slowClicks(unit, 1);
        expect(ident(unit)).toBe('LWSK');
        await slowClicks(unit, -1);
        expect(ident(unit)).toBe('KPRV');
        await slowClicks(unit, -1);
        expect(ident(unit)).toBe('KLIT');
        expect(unit.errors).toEqual([]);
    });

    it('the last airport is shown after a power cycle', async () => {
        const {unit} = await aptUnit();
        unit.panel.pullScan();
        await slowClicks(unit, 5);
        expect(ident(unit)).toBe('KLIT');
        unit.panel.pushScan();
        expect(unit.storage()[LAST_APT]).toBe(ICAO.valueToStringV2(ICAO.value('A', '', '', 'KLIT')));
        await powerCycleToFrame(unit);
        await showPage(unit, 'APT', 1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLIT      260ft');
        expect(unit.errors).toEqual([]);
    });

    it('an ident without a match shows the typed cells and the dashes of each page', async () => {
        const {unit} = await aptUnit('KLIT');
        unit.panel.crsr();
        unit.panel.inner(-9); //K to B: no airport
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' B   ' + DASHED_APT1[0], ...DASHED_APT1.slice(1)]);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        //APT 2 shows the airport APT 1 had before
        expect(pageRows(unit)[0]).toBe(' KLIT           ');
        unit.panel.crsr();
        unit.panel.inner(-9);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' B   ' + DASHED_APT2[0], ...DASHED_APT2.slice(1)]);
        expect(unit.errors).toEqual([]);
    });

    it('show a blank ident and the dashes without airports', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase().filter(f => f.icaoStruct.type !== 'A')});
        await showPage(unit, 'APT', 1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(['     ' + DASHED_APT1[0], ...DASHED_APT1.slice(1)]);
        await showPage(unit, 'APT', 2);
        expect(pageRows(unit)).toEqual(['     ' + DASHED_APT2[0], ...DASHED_APT2.slice(1)]);
        expect(unit.errors).toEqual([]);
    });

    it('a heliport is in the scan list and found by its ident', async () => {
        const {unit} = await aptUnit('KFWA');
        unit.panel.pullScan();
        await slowClicks(unit, 1);
        expect(ident(unit)).toBe('KHEL');
        unit.panel.pushScan();
        const typed = await aptUnit('KAIG');
        typed.unit.panel.crsr();
        typed.unit.panel.outer(1);
        typed.unit.panel.inner(7); //A to H: KHEL
        await typed.unit.ticks();
        expect(pageRows(typed.unit)[3]).toBe('WI    HELIPORT  ');
        expect(ident(typed.unit)).toBe('KHEL');
        expect(typed.unit.errors).toEqual([]);
    });

    it('the selector finds no user airport', async () => {
        const user = {...testFacility('KLIT', 'A'), icaoStruct: ICAO.value('A', 'XX', '', 'KUSR')};
        const {unit} = await aptUnit('KLIT', 1, {facilities: [...testDatabase(), user]});
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(9); //L to U: only the user airport
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KU  ' + DASHED_APT1[0]);
    });
});

const HOUR = 3600 * 1000;
const KLIT_LAT = 34 + 43.74 / 60;
const KLIT_LON = -(92 + 13.47 / 60);

/** The Class C around KLIT, and around KFWA a Class C inside a Class B; a TMA at LWSK and a CTA at YSRI */
function testAirspaces() {
    return [
        circularAirspace('LITTLE ROCK', BoundaryType.ClassC, [KLIT_LAT, KLIT_LON], 5),
        circularAirspace('FORT WAYNE', BoundaryType.ClassC, [40.98, -85.19], 5),
        circularAirspace('FORT WAYNE OUTER', BoundaryType.ClassB, [40.98, -85.19], 20),
        circularAirspace('SKOPJE TMA', BoundaryType.ClassD, [41.96, 21.62], 20),
        circularAirspace('SYDNEY CTA', BoundaryType.ClassE, [-33.6, 150.78], 20),
    ];
}

/**
 * Answers the sim's time zone call by the airport's latitude, after the delay given in ms on the fake clock, so that
 * two airports can be told apart. No daylight time
 */
function answerZones(zones: { lat: number, hours: number, delayMs: number }[]): void {
    coreSimEnv().coherent.replies.set('GET_TIMEZONE_INFO', (_datum: unknown, lat: unknown) => {
        const zone = zones.find(z => Math.abs(z.lat - (lat as number)) < 0.1)!;
        const answer = {utcOffset: zone.hours * HOUR, dstActive: false};
        return new Promise(resolve => setTimeout(() => resolve(answer), zone.delayMs));
    });
}

/** The dates of the time zone calls so far */
function zoneDates(): string[] {
    return coreSimEnv().coherent.calls.filter(call => call.name === 'GET_TIMEZONE_INFO')
        .map(call => new Date(call.args[0] as number).toISOString().substring(0, 10));
}

describe('APT 3', () => {
    it('shows CL C, the zone, a blank fuel row and ILS with GPS', async () => {
        answerTimezone(-6, [2, 3, 4, 5, 6, 7, 8, 9]);
        const {unit} = await aptUnit('KLIT', 3, {airspaces: testAirspaces()});
        await unit.ticks(4);
        expect(pageRows(unit)).toEqual([
            ' KLIT       CL C',
            'UTC-06(-05DT)   ',
            ' '.repeat(16),
            'ILS      GPS    ',
        ]);
        expect(pageId(unit)).toBe('APT 3 ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt3Page);
        expect(unit.errors).toEqual([]);
    });

    it.each([
        ['KFWA', 'CL B'],
        ['LWSK', 'TMA'],
        ['YSRI', 'CTA'],
        ['KAIG', ''],
    ])('shows the environment of %s right aligned to cell 22', async (airport, environment) => {
        const {unit} = await aptUnit(airport, 3, {airspaces: testAirspaces()});
        await unit.ticks(4);
        expect(pageRows(unit)[0]).toBe(` ${airport}` + environment.padStart(11, ' '));
    });

    it.each([
        ['YSRI', 'NP APR          '],
        ['KAIG', 'NO APR          '],
    ])('shows the approaches of %s', async (airport, row) => {
        const {unit} = await aptUnit(airport, 3);
        expect(pageRows(unit)[3]).toBe(row);
    });

    it('shows a zone without daylight time, east and west, and cuts a half-hour zone to the whole hour', async () => {
        answerTimezone(5.5);
        const {unit} = await aptUnit('LWSK', 3);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('UTC+05          ');
        answerTimezone(-3.5);
        await showPage(unit, 'APT', 2);
        await showPage(unit, 'APT', 3);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('UTC-03          ');
    });

    it('asks for the zone at the unit\'s time and at the longest day of the airport\'s hemisphere', async () => {
        //January by the unit's clock, while the fake Date is June: -03 in January, +02 otherwise
        coreSimEnv().coherent.replies.set('GET_TIMEZONE_INFO', (datum: unknown) =>
            ({utcOffset: (new Date(datum as number).getUTCMonth() === 0 ? -3 : 2) * HOUR, dstActive: false}));
        const {unit, props} = await poweredUnitWithoutFix({facilities: testDatabase(), storage: {[LAST_APT]: icaoV2(testFacility('KLIT', 'A'))}});
        props.clock.set(TimeStamp.create(Date.UTC(2027, 0, 15, 12)));
        await showPage(unit, 'APT', 3);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('UTC-03          ');
        expect(zoneDates()).toEqual(['2027-01-15', '2027-06-21']);
        //South: the longest day is in December
        coreSimEnv().coherent.calls.length = 0;
        unit.panel.crsr();
        unit.panel.inner(14); //K to Y: YSRI
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 5)).toBe(' YSRI');
        expect(zoneDates()).toEqual(['2027-01-15', '2027-12-21']);
        expect(unit.errors).toEqual([]);
    });

    it('shows the zone only after the sim answered', async () => {
        answerZones([{lat: KLIT_LAT, hours: -6, delayMs: 2000}]);
        const {unit} = await aptUnit('KLIT', 3);
        expect(pageRows(unit)[1]).toBe(' '.repeat(16));
        await unit.ticks(10);
        expect(pageRows(unit)[1]).toBe('UTC-06          ');
        expect(unit.errors).toEqual([]);
    });

    it('never shows the zone or environment of the airport before', async () => {
        //KLIT's answers come late, KPRV's zone at once; the airspace searches run one after the other
        answerZones([{lat: KLIT_LAT, hours: -6, delayMs: 3000}, {lat: 30.5, hours: -5, delayMs: 0}]);
        const {unit} = await aptUnit('KLIT', 3, {airspaces: testAirspaces(), airspaceSearchDelayMs: 2000});
        expect(pageRows(unit)[0]).toBe(' KLIT           ');
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KPRV           ');
        unit.panel.pushScan();
        for (let i = 0; i < 32; i++) {
            await unit.ticks();
            const rows = pageRows(unit);
            expect(rows[0]).toBe(' KPRV           ');
            expect(rows[1]).not.toContain('-06');
        }
        expect(pageRows(unit)[1]).toBe('UTC-05          ');
        expect(unit.errors).toEqual([]);
    });

    it('blanks the former airport\'s environment and zone until the new airport\'s answers come', async () => {
        //KLIT's answers come first; KPRV's airspace search takes 2 s, its zone 3 s
        answerZones([{lat: KLIT_LAT, hours: -6, delayMs: 0}, {lat: 30.5, hours: -5, delayMs: 3000}]);
        const airspaces = [...testAirspaces(), circularAirspace('AUSTIN', BoundaryType.ClassB, [30.5, -97.5], 20)];
        const {unit} = await aptUnit('KLIT', 3, {airspaces, airspaceSearchDelayMs: 2000});
        await unit.ticks(12);
        expect(pageRows(unit).slice(0, 2)).toEqual([' KLIT       CL C', 'UTC-06          ']);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.pushScan();
        expect(pageRows(unit).slice(0, 2)).toEqual([' KPRV           ', ' '.repeat(16)]);
        await unit.ticks(4);
        expect(pageRows(unit).slice(0, 2)).toEqual([' KPRV           ', ' '.repeat(16)]);
        await unit.ticks(5);
        expect(pageRows(unit).slice(0, 2)).toEqual([' KPRV       CL B', ' '.repeat(16)]);
        await unit.ticks(4);
        expect(pageRows(unit).slice(0, 2)).toEqual([' KPRV       CL B', 'UTC-05          ']);
        expect(unit.errors).toEqual([]);
    });

    it('reports a failed zone call of the page shown, and none of a page left', async () => {
        const failZones = () => coreSimEnv().coherent.replies.set('GET_TIMEZONE_INFO', () =>
            new Promise((_resolve, reject) => setTimeout(() => reject(new Error('zone failed')), 2000)));
        failZones();
        const shown = await aptUnit('KLIT', 3);
        await shown.unit.ticks(12);
        expect(shown.unit.errors.map(e => e.message)).toEqual(['zone failed']);
        //A new boot empties the sim's replies
        const left = await aptUnit('KLIT', 3);
        failZones();
        await showPage(left.unit, 'APT', 2);
        await showPage(left.unit, 'APT', 3);
        //The page asked anew; it is left before the call fails
        await showPage(left.unit, 'APT', 2);
        await left.unit.ticks(12);
        expect(left.unit.errors).toEqual([]);
    });

    it('reports an error of the environment\'s own code', async () => {
        //An airspace without a name: environmentText fails on it
        const nameless = circularAirspace(undefined as unknown as string, BoundaryType.ClassC, [KLIT_LAT, KLIT_LON], 5);
        const {unit} = await aptUnit('KLIT', 3, {airspaces: [nameless]});
        await unit.ticks(4);
        expect(unit.errors.map(e => e.constructor.name)).toEqual(['TypeError']);
    });

    it('stays blank and shows no error when the airspace search is not ready, and asks again when it is built again', async () => {
        //The boot does not wait for the boundary session: until it has opened, the search fails
        const client = new MemoryFacilityClient(testDatabase(), testAirspaces());
        const open = client.startNearestSearchSessionWithIcaoStructs.bind(client);
        client.startNearestSearchSessionWithIcaoStructs = (type: FacilitySearchType) => type === FacilitySearchType.Boundary
            ? new Promise(resolve => setTimeout(() => resolve(open(type)), 10000))
            : open(type);
        const {unit} = await aptUnit('KLIT', 3, {facilityClient: client as unknown as ActualFacilityClient});
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLIT           ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt3Page);
        await unit.ticks(48);
        //The page does not ask again for the same airport
        expect(pageRows(unit)[0]).toBe(' KLIT           ');
        await showPage(unit, 'APT', 2);
        await showPage(unit, 'APT', 3);
        await unit.ticks(4);
        expect(pageRows(unit)[0]).toBe(' KLIT       CL C');
        expect(unit.errors).toEqual([]);
    });

    it('shows the dashes for an ident without a match and without airports', async () => {
        const {unit} = await aptUnit('KLIT', 3);
        unit.panel.crsr();
        unit.panel.inner(-9); //K to B: no airport
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' B   ' + DASHED_APT3[0], ...DASHED_APT3.slice(1)]);
        const empty = await poweredUnit({facilities: testDatabase().filter(f => f.icaoStruct.type !== 'A')});
        await showPage(empty.unit, 'APT', 3);
        await empty.unit.ticks();
        expect(pageRows(empty.unit)).toEqual(['     ' + DASHED_APT3[0], ...DASHED_APT3.slice(1)]);
        expect(unit.errors).toEqual([]);
    });

    it('shows the first airport of the list on empty settings', async () => {
        const {unit} = await aptUnit(null, 3);
        expect(pageRows(unit)[0]).toBe(' KAIG           ');
        expect(pageRows(unit)[3]).toBe('NO APR          ');
        expect(unit.errors).toEqual([]);
    });

    it('stops the cursor on the four cells of the ident only', async () => {
        const {unit} = await aptUnit('KLIT', 3);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('....U...........');
        expect(pageMask(unit).slice(1)).toEqual(['.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
    });
});

/** The small t between the ends of a runway numbered by true heading (docs/font.md, `small-t`) */
const SMALL_T = '\u1D1B';
const BLANK = ' '.repeat(16);
/** APT 4 and APT 5 for an ident without a match, after the ident's cells (the KLN 89 trainer, 2026-12-05) */
const NO_MATCH = [' '.repeat(11), '  No Matching   ', '   Waypoint     ', BLANK];

/** The variation of the sim's model, east positive, by the position, for this test only */
function variation(degrees: (lat: number, lon: number) => number): void {
    const env = coreSimEnv();
    const before = env.magvar;
    env.magvar = degrees;
    onTestFinished(() => {
        env.magvar = before;
    });
}

/** The sub-pages of ZBAA's APT 4, longest runway first (the harness gives them in no order) */
const ZBAA_APT4 = [
    [' ZBAA    18L/36R', '13000ft  HRD LPC', '         18 /36 ', '12467ft  HRD L  '],
    [' ZBAA    09R/27L', '10141ft  HRD LPT', '         04 /22 ', ' 8000ft  TRF    '],
    [' ZBAA    14 /32 ', ' 7500ft  GRV L  ', '         10 /28 ', ' 2500ft         '],
    [' ZBAA    12 /30 ', '  600ft  DRT    ', BLANK, BLANK],
];

/** The sub-pages of ZBAA's APT 5: the sim's order without the ILS frequency */
const ZBAA_APT5 = [
    [' ZBAA           ', 'ATIS   127.60   ', 'AFIS   122.80   ', 'GRND   121.70   '],
    [' ZBAA           ', 'TWR    118.50   ', 'CLR    121.95   ', 'APR    120.30   '],
    [' ZBAA           ', 'RDO    8867     ', BLANK, BLANK],
];

const ZSSS_APT4 = [' ZSSS    14 /32 ', ' 3300ft  HRD    ', BLANK, BLANK];
const ZSSS_APT5 = [' ZSSS           ', 'ATIS   132.25   ', 'GRND   121.65   ', 'TWR    118.10   '];

describe('APT 4', () => {
    it('shows two runways per sub-page, longest first, as APT+4', async () => {
        const {unit} = await aptUnit('ZBAA', 4);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt4Page);
        expect(pageRows(unit)).toEqual(ZBAA_APT4[0]);
        expect(pageId(unit)).toBe('APT+4 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT4[1]);
        expect(pageId(unit)).toBe('APT+4 ');
        expect(unit.errors).toEqual([]);
    });

    it('lists all seven runways of an airport on four sub-pages, then goes on to APT 5', async () => {
        const {unit} = await aptUnit('ZBAA', 3);
        const pages: string[][] = [];
        for (let i = 0; i < 4; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            expect(pageId(unit)).toBe('APT+4 ');
            pages.push(pageRows(unit));
        }
        expect(pages).toEqual(ZBAA_APT4);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT+5 ');
        //Back from APT 5: the last sub-page, then the one before it
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT4[3]);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT4[2]);
        expect(unit.errors).toEqual([]);
    });

    it('pads a one-digit runway number (14 /32) and shows APT 4 without + for one sub-page', async () => {
        const {unit} = await aptUnit('ZSSS', 4);
        expect(pageRows(unit)).toEqual(ZSSS_APT4);
        expect(pageId(unit)).toBe('APT 4 ');
        //Two runways still fit one sub-page
        const dalian = await aptUnit('ZYTL', 4);
        expect(pageRows(dalian.unit)).toEqual([' ZYTL    10 /28 ', '10827ft  HRD    ', '         10 /28 ', ' 3000ft  HRD    ']);
        expect(pageId(dalian.unit)).toBe('APT 4 ');
    });

    it('shows the length in meters', async () => {
        const {unit, props} = await aptUnit('ZSSS', 4);
        props.userSettings.getSetting('altitudeUnit').set('m');
        await showPage(unit, 'APT', 3);
        await showPage(unit, 'APT', 4);
        expect(pageRows(unit)[1]).toBe(' 1006m   HRD    ');
        const beijing = await aptUnit('ZBAA', 4);
        beijing.props.userSettings.getSetting('altitudeUnit').set('m');
        await showPage(beijing.unit, 'APT', 3);
        await showPage(beijing.unit, 'APT', 4);
        expect(pageRows(beijing.unit)[1]).toBe(' 3962m   HRD LPC');
    });

    it('shows *No Runway Data for a heliport', async () => {
        const {unit} = await aptUnit('KHEL', 4);
        expect(pageRows(unit)).toEqual([' KHEL           ', '*No Runway Data ', BLANK, BLANK]);
        expect(pageId(unit)).toBe('APT 4 ');
        expect(unit.errors).toEqual([]);
    });

    it('marks a runway numbered by true heading with the small t, by the variation at the runway', async () => {
        //14-32 at 144 true: 152 magnetic with 8 W at ZSSS's runway, which the number 140 does not fit; 8 E elsewhere, also
        //at the unit's position and at 0/0
        variation((lat, lon) => Math.abs(lat - 31.2) < 0.01 && Math.abs(lon - 121.33) < 0.01 ? -8 : 8);
        const west = await aptUnit('ZSSS', 4);
        expect(pageRows(west.unit)[0]).toBe(` ZSSS    14 ${SMALL_T}32 `);
        //136 magnetic with 8 E: the number fits both, a normal runway
        variation(() => 8);
        const east = await aptUnit('ZSSS', 4);
        expect(pageRows(east.unit)[0]).toBe(' ZSSS    14 /32 ');
        expect(east.unit.errors).toEqual([]);
    });

    it('shows No Matching Waypoint for an ident without a match, and APT 4 without +', async () => {
        const {unit} = await aptUnit('ZBAA', 4);
        unit.panel.crsr();
        unit.panel.inner(-24); //Z to B: no airport
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' B   ' + NO_MATCH[0], ...NO_MATCH.slice(1)]);
        //The page id shows with the cursor off
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 4 ');
        expect(unit.errors).toEqual([]);
        const empty = await poweredUnit({facilities: testDatabase().filter(f => f.icaoStruct.type !== 'A')});
        await showPage(empty.unit, 'APT', 4);
        await empty.unit.ticks();
        expect(pageRows(empty.unit)).toEqual(['     ' + NO_MATCH[0], ...NO_MATCH.slice(1)]);
    });

    it('stops the cursor on the four cells of the ident only', async () => {
        const {unit} = await aptUnit('ZBAA', 4);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('....U...........');
        expect(pageMask(unit).slice(1)).toEqual(['.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
    });
});

describe('APT 5', () => {
    it('shows three frequencies per sub-page as APT+5', async () => {
        const {unit} = await aptUnit('ZBAA', 5);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt5Page);
        const pages: string[][] = [pageRows(unit)];
        expect(pageId(unit)).toBe('APT+5 ');
        for (let i = 0; i < 2; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            expect(pageId(unit)).toBe('APT+5 ');
            pages.push(pageRows(unit));
        }
        expect(pages).toEqual(ZBAA_APT5);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 6 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows HF in kHz, AFIS by name (#481), RDO for FSS and leaves out ILS frequencies', async () => {
        const {unit} = await aptUnit('ZBAA', 5);
        //The ILS frequency comes second in the sim's list
        expect(pageRows(unit)[1]).toBe('ATIS   127.60   ');
        expect(pageRows(unit)[2]).toBe('AFIS   122.80   ');
        unit.panel.inner(2);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('RDO    8867     ');
        expect(unit.errors).toEqual([]);
    });

    it('shows APT 5 without + when the frequencies fit one sub-page', async () => {
        const {unit} = await aptUnit('ZSSS', 5);
        expect(pageRows(unit)).toEqual(ZSSS_APT5);
        expect(pageId(unit)).toBe('APT 5 ');
    });

    it('without comm frequencies shows APT 5 without +', async () => {
        //ZYTL has only an ILS frequency, KAIG none
        const {unit} = await aptUnit('ZYTL', 5);
        expect(pageId(unit)).toBe('APT 5 ');
        const antigo = await aptUnit('KAIG', 5);
        expect(pageId(antigo.unit)).toBe('APT 5 ');
    });

    //The KLN 89 trainer, 2026-12-13, with a modified data base in which Y72 has no frequencies
    it('without comm frequencies shows COMM Freq, Data Not, Available (#598)', async () => {
        //ZYTL has only an ILS frequency, KAIG none
        const notice = ['  COMM Freq     ', '  Data Not      ', '  Available     '];
        const {unit} = await aptUnit('ZYTL', 5);
        expect(pageRows(unit)).toEqual([' ZYTL           ', ...notice]);
        const antigo = await aptUnit('KAIG', 5);
        expect(pageRows(antigo.unit)).toEqual([' KAIG           ', ...notice]);
    });

    it('shows No Matching Waypoint for an ident without a match, and APT 5 without +', async () => {
        const {unit} = await aptUnit('ZBAA', 5);
        unit.panel.crsr();
        unit.panel.inner(-24); //Z to B: no airport
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' B   ' + NO_MATCH[0], ...NO_MATCH.slice(1)]);
        //The page id shows with the cursor off
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 5 ');
        expect(unit.errors).toEqual([]);
    });

    it('stops the cursor on the four cells of the ident only', async () => {
        const {unit} = await aptUnit('ZBAA', 5);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('....U...........');
        expect(pageMask(unit).slice(1)).toEqual(['.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
    });
});

describe('the sub-pages of APT 4 and APT 5', () => {
    it('an ident without a match starts APT 4 at its one sub-page: the inner knob goes back to APT 3', async () => {
        const {unit} = await aptUnit('ZBAA', 4);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT4[2]);
        unit.panel.crsr();
        unit.panel.inner(-24); //Z to B: no airport
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 4 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 3 ');
        expect(unit.errors).toEqual([]);
    });

    it('an ident without a match starts APT 5 at its one sub-page: the inner knob goes back to APT 4', async () => {
        const {unit} = await aptUnit('ZBAA', 5);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT5[2]);
        unit.panel.crsr();
        unit.panel.inner(-24); //Z to B: no airport
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 5 ');
        unit.panel.inner(-1);
        await unit.ticks();
        //APT 4 shows the airport the page had before, at its last sub-page
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt4Page);
        expect(pageRows(unit)).toEqual(ZBAA_APT4[3]);
        expect(unit.errors).toEqual([]);
    });

    it('a new airport starts APT 4 at the first sub-page and the page id follows (a scan step)', async () => {
        const {unit} = await aptUnit('ZBAA', 4);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT4[2]);
        //ZSSS follows ZBAA in the list: one runway
        unit.panel.pullScan();
        await slowClicks(unit, 1);
        expect(pageRows(unit)).toEqual(ZSSS_APT4);
        expect(pageId(unit)).toBe('APT 4 ');
        unit.panel.pushScan();
        //One sub-page: the inner knob goes on to APT 5 at once
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 5 ');
        expect(pageRows(unit)).toEqual(ZSSS_APT5);
        expect(unit.errors).toEqual([]);
    });

    it('a scan back to an airport with more runways starts at its first sub-page', async () => {
        const {unit} = await aptUnit('ZBAA', 4);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.pullScan();
        await slowClicks(unit, 1);
        await slowClicks(unit, -1);
        expect(pageRows(unit)).toEqual(ZBAA_APT4[0]);
        expect(pageId(unit)).toBe('APT+4 ');
        unit.panel.pushScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT4[1]);
        expect(unit.errors).toEqual([]);
    });

    it('a new airport starts APT 5 at the first sub-page and the page id follows (a click)', async () => {
        const {unit} = await aptUnit('ZBAA', 5);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT5[2]);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(17); //ZB to ZS: ZSSS
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZSSS_APT5);
        //The page id shows with the cursor off
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 5 ');
        //Back to ZB: ZBAA at its first sub-page
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(-17);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT5[0]);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('APT+5 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(ZBAA_APT5[1]);
        expect(unit.errors).toEqual([]);
    });
});
