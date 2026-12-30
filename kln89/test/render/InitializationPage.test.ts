import {afterEach, describe, expect, it, vi} from 'vitest';
import {airport} from '@klncore/testing/navdata/builders';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {DEFAULT_START} from '@klncore/testing/sim/clock';
import {flashLooks, loseFix, mainPage, START_UP_MS, startedUnit, NAV1_EMPTY} from '../harness/pages';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {PageProps} from '../../src/pages/Page';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {VfrPage} from '../../src/pages/startup/VfrPage';
import {DataBasePage} from '../../src/pages/startup/DataBasePage';
import {Reference} from '../../src/data/navdata/ReferenceAirport';
import {StartupDuplicateWaypointPage} from '../../src/pages/startup/StartupDuplicateWaypointPage';
import {WaypointConfirmPage} from '../../src/pages/WaypointConfirmPage';
import {UserWaypointCreationPage} from '../../src/pages/UserWaypointCreationPage';
import {testDatabase} from '../harness/navdata';
import {SET5_KEY, typeIdent} from '../harness/identEntry';
import {GatedFacilityClient} from '../harness/GatedFacilityClient';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';

const KEY = 'KLN89.TEST.profile_1.';
/** W 89\u00B055.09' */
const LONGITUDE = -(89 + 55.09 / 60);
/**
 * The airport lies on the equator west of the position: the position is due east of it, the true radial 090. 0.231833
 * degrees of longitude are 13.93 NM (60.107 NM a degree, the SDK's earth radius) or 25.81 km
 */
const KMRJ = airport('KMRJ', 0, -90.15);
/** The clock shows 04 DEC 26 22:52 when the start-up pages appear, 24.34 s after the power-on */
const CLOCK_OFFSET = Date.UTC(2026, 11, 4, 22, 52, 0) - DEFAULT_START.getTime();
/** The stored settings of the layout: the clock, and the position on the equator at W 89\u00B055.09' */
const STORAGE = {[KEY + 'clockOffset']: CLOCK_OFFSET, [KEY + 'lastLatitude']: 0, [KEY + 'lastLongitude']: LONGITUDE};
const VFR_PANEL = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Approval>VFR</Approval></Instrument></PlaneHTMLConfig>';
const DOTS = '.'.repeat(23);
const D = '\u00B0';

afterEach(() => {
    coreSimEnv().magvar = () => 0;
    vi.restoreAllMocks();
});

/** A search whose end the test chooses */
interface Deferred {
    resolve: (reference: Reference | null) => void;
    reject: (error: Error) => void;
}

/** Makes every search of the reference wait until the test ends it; returns the searches in the order they start */
function deferSearches(props: PageProps): { searches: Deferred[], calls: number[][] } {
    const searches: Deferred[] = [];
    const calls: number[][] = [];
    vi.spyOn(props.referenceAirport, 'find').mockImplementation((lat, lon) => {
        calls.push([lat, lon]);
        return new Promise((resolve, reject) => searches.push({resolve, reject}));
    });
    return {searches, calls};
}

/**
 * Starts a unit, sets the variation to 12\u00B0 east everywhere, so that the radial 090 true is 078 magnetic, and runs the
 * start-up to the Initialization page. A test that defers the searches does so in beforeEnt
 */
async function initializationUnit(options: BootOptions = {}, beforeEnt: (props: PageProps) => void = () => undefined): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await startedUnit({fastGps: false, storage: STORAGE, facilities: [KMRJ], ...options});
    coreSimEnv().magvar = () => 12;
    beforeEnt(props);
    unit.panel.ent();
    await unit.ticks();
    return {unit, props};
}

/** The cells the cursor underlines on the lit tick: `r<row> <first>-<last>`, one entry per underlined run */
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

function overlayPage(unit: HeadlessUnit): unknown {
    return unit.core.pageManager.getMainPage()!.getOverlayPage();
}

describe('the Initialization page', () => {
    it('shows the date, the time, the zone, the position and the reference, with the cursor on Ok?', async () => {
        const {unit} = await initializationUnit();
        const looks = await flashLooks(unit);
        expect(looks.text).toEqual([
            ' 04 DEC 26   2252 UTC  ',
            ' WPT:         Ref KMRJ ',
            ' N  0\u00B000.00\'     78\u00B0Fr ',
            ' W 89\u00B055.09\' Ok?  14nm ',
        ]);
        expect(looks.lit).toEqual([DOTS, DOTS, DOTS, '.............UUU.......']);
        expect(looks.dark).toEqual([DOTS, DOTS, DOTS, '.............BBB.......']);
        expect(overlayPage(unit)).toBeInstanceOf(InitializationPage);
        expect(unit.errors).toEqual([]);
    });

    it('keeps the reference blank while the search runs and shows it after the next tick once it ends', async () => {
        let deferred: ReturnType<typeof deferSearches> | undefined;
        const {unit} = await initializationUnit({}, props => deferred = deferSearches(props));
        await unit.ticks(4);
        expect(unit.screen.text()).toEqual([
            ' 04 DEC 26   2252 UTC  ',
            ' WPT:         Ref      ',
            ' N  0\u00B000.00\'           ',
            ' W 89\u00B055.09\' Ok?       ',
        ]);
        expect(deferred!.calls).toEqual([[0, expect.closeTo(LONGITUDE, 9)]]);
        deferred!.searches[0].resolve({ident: 'KXYZ', radialMag: 5, distanceNm: 153.4});
        await unit.ticks();
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref KXYZ ',
            ' N  0\u00B000.00\'      5\u00B0Fr ',
            ' W 89\u00B055.09\' Ok? 153nm ',
        ]);
    });

    it('shows dashes for the radial at the airport itself', async () => {
        const {unit} = await initializationUnit({storage: {...STORAGE, [KEY + 'lastLongitude']: -90.15}});
        await unit.ticks();
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref KMRJ ',
            ' N  0\u00B000.00\'    ---\u00B0Fr ',
            ' W 90\u00B009.00\' Ok?   0nm ',
        ]);
    });

    it('leaves the reference blank without an airport in reach', async () => {
        const {unit} = await initializationUnit({facilities: []});
        await unit.ticks(2);
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref      ',
            ' N  0\u00B000.00\'           ',
            ' W 89\u00B055.09\' Ok?       ',
        ]);
    });

    it('leaves the reference blank at the default position 0\u00B0 0\u00B0, far from the airport', async () => {
        // A receiver without a memory: no stored position and no almanac
        const {unit} = await initializationUnit({position: undefined, almanac: false, storage: {[KEY + 'clockOffset']: CLOCK_OFFSET}});
        await unit.ticks(2);
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref      ',
            ' N  0\u00B000.00\'           ',
            ' E  0\u00B000.00\' Ok?       ',
        ]);
    });

    it('shows the distance in kilometers by SET 8', async () => {
        const {unit} = await initializationUnit({storage: {...STORAGE, [KEY + 'distanceUnit']: 'km'}});
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe(' W 89\u00B055.09\' Ok?  26km ');
    });

    it('cuts an ident longer than five cells at the end of the row', async () => {
        let deferred: ReturnType<typeof deferSearches> | undefined;
        const {unit} = await initializationUnit({}, props => deferred = deferSearches(props));
        deferred!.searches[0].resolve({ident: 'ABCDEFG', radialMag: 360, distanceNm: 0.4});
        await unit.ticks();
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref ABCDE',
            ' N  0\u00B000.00\'    360\u00B0Fr ',
            ' W 89\u00B055.09\' Ok?   0nm ',
        ]);
    });

    it('walks the fields by the outer knob in both directions, WPT between the zone and the latitude, and stops at the ends', async () => {
        const {unit} = await initializationUnit();
        const counterclockwise: string[][] = [];
        for (let i = 0; i < 7; i++) {
            unit.panel.outer(-1);
            counterclockwise.push(await cursorCells(unit));
        }
        expect(counterclockwise).toEqual([['r3 1-11'], ['r2 1-11'], ['r1 6-10'], ['r0 18-20'], ['r0 13-16'], ['r0 1-9'], ['r0 1-9']]);
        const clockwise: string[][] = [];
        for (let i = 0; i < 7; i++) {
            unit.panel.outer(1);
            clockwise.push(await cursorCells(unit));
        }
        expect(clockwise).toEqual([['r0 13-16'], ['r0 18-20'], ['r1 6-10'], ['r2 1-11'], ['r3 1-11'], ['r3 13-15'], ['r3 13-15']]);
        expect(overlayPage(unit)).toBeInstanceOf(InitializationPage);
    });

    it('turns the cursor off with CRSR, where ENT does nothing, and on again on the date', async () => {
        const {unit} = await initializationUnit();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual([]);
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeInstanceOf(InitializationPage);
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r0 1-9']);
    });

    it('sets the clock to an entered time in the zone with the seconds at zero, and shows it', async () => {
        const {unit, props} = await initializationUnit({storage: {...STORAGE, [KEY + 'timezone']: 5}});
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   1752 EST  ');
        unit.panel.outer(-5);
        unit.panel.inner(15);
        unit.panel.outer(1);
        unit.panel.inner(4);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   1430 EST  ');
        const now = props.clock.now();
        expect([now.getYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()]).toEqual([2026, 11, 4, 19, 30, 0]);
        expect(await cursorCells(unit)).toEqual(['r0 18-20']);
    });

    it('sets the date in the zone', async () => {
        const {unit, props} = await initializationUnit();
        unit.panel.outer(-6);
        unit.panel.inner(7);
        unit.panel.outer(1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(3);
        unit.panel.outer(1);
        unit.panel.inner(7);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(' 07 JAN 26   2252 UTC  ');
        const now = props.clock.now();
        expect([now.getYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()]).toEqual([2026, 0, 7, 22, 52]);
    });

    it('changes the hour and the date shown at once with the zone', async () => {
        const {unit, props} = await initializationUnit();
        unit.panel.outer(-4);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   1952 GST  ');
        props.timezones.setLocalOffsetMinutes(720);
        unit.panel.inner(-2);
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(' 05 DEC 26   1052 LCL  ');
    });

    it('takes an accepted latitude, moves the cursor to the longitude and searches the reference again', async () => {
        let deferred: ReturnType<typeof deferSearches> | undefined;
        const {unit, props} = await initializationUnit({}, p => deferred = deferSearches(p));
        deferred!.searches[0].resolve({ident: 'KMRJ', radialMag: 78, distanceNm: 13.93});
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe(' WPT:         Ref KMRJ ');
        // N 00\u00B006.00'
        unit.panel.outer(-2);
        unit.panel.inner(1);
        unit.panel.outer(3);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(7);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()).toEqual([
            ' 04 DEC 26   2252 UTC  ',
            ' WPT:         Ref      ',
            ' N  0\u00B006.00\'           ',
            ' W 89\u00B055.09\' Ok?       ',
        ]);
        // The receiver keeps its position until Ok? (#639)
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([0, expect.closeTo(LONGITUDE, 9)]);
        expect(deferred!.calls).toEqual([[0, expect.closeTo(LONGITUDE, 9)], [expect.closeTo(0.1, 9), expect.closeTo(LONGITUDE, 9)]]);
        expect(await cursorCells(unit)).toEqual(['r3 1-11']);
        deferred!.searches[1].resolve({ident: 'KNEW', radialMag: 67, distanceNm: 15.2});
        await unit.ticks();
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref KNEW ',
            ' N  0\u00B006.00\'     67\u00B0Fr ',
            ' W 89\u00B055.09\' Ok?  15nm ',
        ]);
    });

    it('takes an accepted longitude, moves the cursor to Ok? and searches the reference of the new position', async () => {
        const {unit} = await initializationUnit();
        // W 090\u00B009.00': the airport
        unit.panel.outer(-1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(10);
        unit.panel.outer(3);
        unit.panel.inner(10);
        unit.panel.ent();
        await unit.ticks(2);
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref KMRJ ',
            ' N  0\u00B000.00\'    ---\u00B0Fr ',
            ' W 90\u00B009.00\' Ok?   0nm ',
        ]);
        expect(await cursorCells(unit)).toEqual(['r3 13-15']);
    });

    it('drops the result of a search that a newer one replaced', async () => {
        let deferred: ReturnType<typeof deferSearches> | undefined;
        const {unit} = await initializationUnit({}, p => deferred = deferSearches(p));
        unit.panel.outer(-2);
        unit.panel.inner(1);
        unit.panel.ent();
        deferred!.searches[0].resolve({ident: 'KOLD', radialMag: 78, distanceNm: 13.93});
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe(' WPT:         Ref      ');
        deferred!.searches[1].resolve({ident: 'KNEW', radialMag: 78, distanceNm: 13.93});
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe(' WPT:         Ref KNEW ');
    });

    it('logs a failed search and leaves the reference blank', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        let deferred: ReturnType<typeof deferSearches> | undefined;
        const {unit} = await initializationUnit({}, p => deferred = deferSearches(p));
        const failure = new Error('the navdata session failed');
        deferred!.searches[0].reject(failure);
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe(' WPT:         Ref      ');
        expect(consoleError.mock.calls).toEqual([['The reference airport of the Initialization page could not be searched', failure]]);
        expect(unit.errors).toEqual([]);
    });

    it('goes on to the Data Base page with ENT on Ok?', async () => {
        const {unit} = await initializationUnit();
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        expect(unit.screen.text()[0]).toBe('INTERNATIONAL Data Base');
        expect(unit.screen.text()[3]).toBe('      Acknowledge?     ');
    });

    it('goes on to the VFR page with the approval VFR, and from there to the Data Base page', async () => {
        const {unit} = await initializationUnit({panelXml: VFR_PANEL});
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeInstanceOf(VfrPage);
        expect(unit.screen.text()[1]).toBe('  GPS For VFR Use Only ');
        expect(unit.screen.mask()[3]).toMatch(/^\.{6}[UB]{12}\.{5}$/);
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeNull();
        expect(unit.screen.text()[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
    });

    it('publishes no error, logs nothing and writes nothing when a search ends after the page was left', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        let deferred: ReturnType<typeof deferSearches> | undefined;
        const {unit} = await initializationUnit({}, p => deferred = deferSearches(p));
        unit.panel.ent();
        await unit.ticks();
        const storage = unit.storage();
        deferred!.searches[0].resolve({ident: 'KLAT', radialMag: 78, distanceNm: 13.93});
        await unit.ticks(2);
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        expect(unit.screen.text()[0]).toBe('INTERNATIONAL Data Base');
        expect(deferred!.calls).toEqual([[0, expect.closeTo(LONGITUDE, 9)]]);
        expect(unit.storage()).toEqual(storage);
        expect(consoleError).not.toHaveBeenCalled();
        expect(unit.errors).toEqual([]);
    });

    it('runs the time shown: a minute later it shows the next minute', async () => {
        const {unit} = await initializationUnit();
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   2252 UTC  ');
        await unit.advance(60000);
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   2253 UTC  ');
    });

    it('runs the date shown across midnight in the zone', async () => {
        // 04:59 UTC of 05 DEC is 23:59 EST of 04 DEC when the page appears
        const offset = Date.UTC(2026, 11, 5, 4, 59, 0) - DEFAULT_START.getTime();
        const {unit} = await initializationUnit({storage: {...STORAGE, [KEY + 'clockOffset']: offset, [KEY + 'timezone']: 5}});
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   2359 EST  ');
        await unit.advance(60000);
        expect(unit.screen.text()[0]).toBe(' 05 DEC 26   0000 EST  ');
    });

    it('holds an open time entry while the clock runs, and shows the running time again after CLR', async () => {
        const {unit} = await initializationUnit();
        unit.panel.outer(-5);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   00__ UTC  ');
        await unit.advance(60000);
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   00__ UTC  ');
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   2253 UTC  ');
    });
});

describe('the Initialization page, the lock of the date and the time while the receiver has a fix (3-60)', () => {
    it('skips the date and the time with a fix, and turned on again the cursor starts on the zone', async () => {
        const {unit, props} = await initializationUnit();
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        expect(props.gps.isValid()).toBe(true);
        expect(await cursorCells(unit)).toEqual(['r3 13-15']);
        const counterclockwise: string[][] = [];
        for (let i = 0; i < 5; i++) {
            unit.panel.outer(-1);
            counterclockwise.push(await cursorCells(unit));
        }
        expect(counterclockwise).toEqual([['r3 1-11'], ['r2 1-11'], ['r1 6-10'], ['r0 18-20'], ['r0 18-20']]);
        unit.panel.crsr();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r0 18-20']);
        expect(unit.errors).toEqual([]);
    });

    it('lets the pilot finish a date entry under the cursor when the fix comes, and locks the date once the cursor left it, the time at once', async () => {
        const {unit, props} = await initializationUnit();
        unit.panel.crsr();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r0 1-9']);
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        expect(props.gps.isValid()).toBe(true);
        expect(await cursorCells(unit)).toEqual(['r0 1-9']);
        const setClock = vi.spyOn(props.gps, 'setClock');
        // 07 JAN 26
        unit.panel.inner(7);
        unit.panel.outer(1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(3);
        unit.panel.outer(1);
        unit.panel.inner(7);
        unit.panel.ent();
        expect(setClock).toHaveBeenCalledTimes(1);
        const set = setClock.mock.calls[0][0];
        expect([set.getYear(), set.getMonth(), set.getDate()]).toEqual([2026, 0, 7]);
        // The time was locked while the cursor was on the date, so ENT moves the cursor on to the zone, and the date is
        // locked behind it. The next calculation tick replaces the entered date by the satellites' time
        await unit.advance(1000);
        expect(unit.screen.text()[0]).toBe(' 01 JUN 26   1200 UTC  ');
        expect(await cursorCells(unit)).toEqual(['r0 18-20']);
        unit.panel.outer(-1);
        expect(await cursorCells(unit)).toEqual(['r0 18-20']);
        expect(unit.errors).toEqual([]);
    });

    it('unlocks the date and the time when the fix is lost while the page shows', async () => {
        const {unit, props} = await initializationUnit();
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r0 18-20']);
        loseFix(props);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r0 1-9']);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r0 13-16']);
        expect(unit.errors).toEqual([]);
    });
});

describe('the position of the Initialization page (#639; the KLN 89 trainer, 2026-12-30)', () => {
    /** An airport 6 NM south of the aircraft of the test world, which is at N 47\u00B0 E 8\u00B0 */
    const KNEA = airport('KNEA', 46.9, 8);
    const AT_POWER_ON = [' WPT:         Ref KMRJ ', ' N  0\u00B000.00\'     78\u00B0Fr ', ' W 89\u00B055.09\' Ok?  14nm '];

    /** From Ok?: N 00\u00B006.00' */
    function enterLatitude(unit: HeadlessUnit): void {
        unit.panel.outer(-2);
        unit.panel.inner(1);
        unit.panel.outer(3);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(7);
        unit.panel.ent();
    }

    /** From Ok?: W 090\u00B009.00' */
    function enterLongitude(unit: HeadlessUnit): void {
        unit.panel.outer(-1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(10);
        unit.panel.outer(3);
        unit.panel.inner(10);
        unit.panel.ent();
    }

    it('keeps the position and its reference when the first fix comes while the page shows', async () => {
        const {unit, props} = await initializationUnit({facilities: [KMRJ, KNEA]});
        await unit.ticks();
        expect(unit.screen.text().slice(1)).toEqual(AT_POWER_ON);
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(40);
        // The receiver is at the aircraft
        expect(props.gps.isValid()).toBe(true);
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([expect.closeTo(47, 3), expect.closeTo(8, 3)]);
        expect(unit.screen.text().slice(1)).toEqual(AT_POWER_ON);
        expect(unit.errors).toEqual([]);
    });

    it('keeps an entered position and its reference while the receiver has a fix elsewhere', async () => {
        const {unit, props} = await initializationUnit({facilities: [KMRJ, KNEA]});
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(8);
        enterLongitude(unit);
        await unit.ticks(40);
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref KMRJ ',
            ' N  0\u00B000.00\'    ---\u00B0Fr ',
            ' W 90\u00B009.00\' Ok?   0nm ',
        ]);
        expect(unit.errors).toEqual([]);
    });

    it('keeps the longitude shown with an accepted latitude while the receiver has a fix elsewhere', async () => {
        const {unit, props} = await initializationUnit({facilities: [KMRJ, KNEA]});
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(8);
        enterLatitude(unit);
        await unit.ticks(8);
        expect(unit.screen.text().slice(2).map(row => row.substring(0, 12))).toEqual([' N  0\u00B006.00\'', ' W 89\u00B055.09\'']);
        expect(unit.screen.text()[1]).toBe(' WPT:         Ref KMRJ ');
        expect(unit.errors).toEqual([]);
    });

    it('gives the entered pair to the receiver with Ok?, once, and not before', async () => {
        const {unit, props} = await initializationUnit();
        const initialize = vi.spyOn(props.gps, 'initializePosition');
        enterLatitude(unit);
        await unit.ticks();
        unit.panel.outer(1);
        enterLongitude(unit);
        await unit.ticks(12);
        expect(initialize).not.toHaveBeenCalled();
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        expect(initialize.mock.calls).toEqual([[expect.closeTo(0.1, 9), expect.closeTo(-90.15, 9)]]);
    });

    it('leaves the receiver alone with Ok? when the pilot entered no position, so that its search goes on', async () => {
        const {unit, props} = await initializationUnit();
        const initialize = vi.spyOn(props.gps, 'initializePosition');
        unit.panel.ent();
        await unit.ticks();
        expect(overlayPage(unit)).toBeInstanceOf(DataBasePage);
        expect(initialize).not.toHaveBeenCalled();
    });
});

/** The WPT field: row 1, cells 6 to 10 */
const WPT_ROW = 1;
const WPT_COLUMN = 6;

describe('the WPT field of the Initialization page', () => {
    /** The Initialization page over the test database and KMRJ; SET 5 at the character given */
    async function wptUnit(set5 = 'A', beforeEnt: (props: PageProps) => void = () => undefined, options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const booted = await initializationUnit({facilities: [KMRJ, ...testDatabase()], storage: {...STORAGE, [SET5_KEY]: set5}, ...options}, beforeEnt);
        await booted.unit.ticks();
        return booted;
    }

    /** Moves the cursor from Ok? to WPT, types the ident and presses ENT */
    async function enterWpt(unit: HeadlessUnit, ident: string, fromOk = true): Promise<void> {
        if (fromOk) {
            unit.panel.outer(-3);
            await unit.ticks();
        }
        await typeIdent(unit, ident, WPT_ROW, WPT_COLUMN);
        unit.panel.ent();
        await unit.ticks(2);
    }

    /**
     * No approval, no Duplicate Waypoint page, no creation of a user waypoint (WPT: keeps its own unknown, spec of session
     * 6, section 7): the Initialization page shows
     */
    function onInitializationPage(unit: HeadlessUnit): void {
        expect(overlayPage(unit)).toBeInstanceOf(InitializationPage);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(WaypointConfirmPage);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(UserWaypointCreationPage);
    }

    it('takes the VOR TRA with one ENT: its position, the ident kept, the reference searched again, the cursor on Ok?', async () => {
        let deferred: ReturnType<typeof deferSearches> | undefined;
        const {unit, props} = await wptUnit('A', p => deferred = deferSearches(p));
        deferred!.searches[0].resolve({ident: 'KMRJ', radialMag: 78, distanceNm: 13.93});
        await unit.ticks();
        await enterWpt(unit, 'TRA');
        onInitializationPage(unit);
        expect(unit.screen.text()).toEqual([
            ' 04 DEC 26   2252 UTC  ',
            ' WPT: TRA     Ref      ',
            ` N 47${D}41.37'           `,
            ` E  8${D}26.22' Ok?       `,
        ]);
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([0, expect.closeTo(LONGITUDE, 9)]);
        expect(deferred!.calls).toEqual([[0, expect.closeTo(LONGITUDE, 9)], [expect.closeTo(47 + 41.37 / 60, 9), expect.closeTo(8 + 26.22 / 60, 9)]]);
        expect(await cursorCells(unit)).toEqual(['r3 13-15']);
        deferred!.searches[1].resolve({ident: 'LSZH', radialMag: 190, distanceNm: 8.2});
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe(' WPT: TRA     Ref LSZH ');
        unit.panel.ent();
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([expect.closeTo(47 + 41.37 / 60, 9), expect.closeTo(8 + 26.22 / 60, 9)]);
        expect(unit.errors).toEqual([]);
    });

    it('takes the NDB AIG and shows its airport as the reference', async () => {
        const {unit} = await wptUnit();
        await enterWpt(unit, 'AIG');
        await unit.ticks();
        onInitializationPage(unit);
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT: AIG     Ref KAIG ',
            ` N 45${D}09.00'    ---${D}Fr `,
            ` W 89${D}06.60' Ok?   0nm `,
        ]);
        expect(await cursorCells(unit)).toEqual(['r3 13-15']);
    });

    it('takes the intersection ADAME', async () => {
        const {unit} = await wptUnit();
        await enterWpt(unit, 'ADAME');
        onInitializationPage(unit);
        expect(unit.screen.text().slice(1).map(row => row.substring(0, 12))).toEqual([' WPT: ADAME ', ` N 47${D}43.20'`, ` E  8${D}24.00'`]);
        expect(await cursorCells(unit)).toEqual(['r3 13-15']);
    });

    it('starts every first click at the SET 5 character, also on an ident taken before', async () => {
        const {unit} = await wptUnit('K');
        unit.panel.outer(-3);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[1].substring(0, 12)).toBe(' WPT: KAIG  ');
        expect((await flashLooks(unit)).lit[1].substring(6, 11)).toBe('IUUUU');
        unit.panel.ent();
        await unit.ticks(2);
        expect(unit.screen.text()[1]).toBe(' WPT: KAIG    Ref KAIG ');
        expect(await cursorCells(unit)).toEqual(['r3 13-15']);
        unit.panel.outer(-3);
        unit.panel.inner(-1); //J, one before K: no waypoint starts with J
        await unit.ticks();
        expect(unit.screen.text()[1].substring(0, 12)).toBe(' WPT: J     ');
    });

    it('shows NoSuch / Wpt for an unknown ident over the latitude and the longitude until the next input', async () => {
        const {unit} = await wptUnit();
        await enterWpt(unit, 'AIG');
        await unit.ticks();
        const before = unit.screen.text();
        await enterWpt(unit, 'Q');
        const looks = await flashLooks(unit);
        expect(looks.text).toEqual([
            before[0],
            ' WPT: Q       Ref KAIG ',
            'NoSuch      ' + before[2].substring(12),
            ' Wpt        ' + before[3].substring(12),
        ]);
        expect(looks.lit.slice(2)).toEqual(['IIIIII' + '.'.repeat(17), 'IIIIII' + '.'.repeat(17)]);
        expect(looks.lit[1].substring(6, 11)).toBe('IUUUU');
        onInitializationPage(unit);
        await unit.advance(30000);
        expect(unit.screen.text().slice(2)).toEqual(['NoSuch      ' + before[2].substring(12), ' Wpt        ' + before[3].substring(12)]);
        //The next knob: the message goes, the entry closes with the ident taken last, and the cursor moves on
        unit.panel.outer(1);
        await unit.ticks();
        expect(unit.screen.text()).toEqual(before.map((row, index) => index === 1 ? ' WPT: AIG     Ref KAIG ' : row));
        expect(await cursorCells(unit)).toEqual(['r2 1-11']);
        expect(unit.errors).toEqual([]);
    });

    it('removes the message with CLR, which closes the entry, the field blank without an ident taken', async () => {
        const {unit} = await wptUnit();
        await enterWpt(unit, 'Q');
        expect(unit.screen.text()[2].substring(0, 6)).toBe('NoSuch');
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref KMRJ ',
            ` N  0${D}00.00'     78${D}Fr `,
            ` W 89${D}55.09' Ok?  14nm `,
        ]);
        expect(await cursorCells(unit)).toEqual(['r1 6-10']);
    });

    it('removes the message with the inner knob, whose click then opens a new entry', async () => {
        const {unit} = await wptUnit('B');
        await enterWpt(unit, 'Q');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[1].substring(0, 12)).toBe(' WPT: BADAN ');
        expect(unit.screen.text()[2]).toBe(` N  0${D}00.00'     78${D}Fr `);
    });

    it('lists a duplicated ident on a full-screen page and takes the row ENT chooses, without approval', async () => {
        const {unit} = await wptUnit();
        await enterWpt(unit, 'KLO');
        expect(overlayPage(unit)).toBeInstanceOf(StartupDuplicateWaypointPage);
        const looks = await flashLooks(unit);
        expect(looks.text).toEqual([
            '       KLO   Typ Area  ',
            '        2  1 VOR CHE?  ',
            '           2 NDB MCD?  ',
            ' '.repeat(23),
        ]);
        expect(looks.lit).toEqual([DOTS, '..........' + 'U'.repeat(11) + '..', DOTS, DOTS]);
        expect(looks.dark).toEqual([DOTS, '..........' + 'B'.repeat(11) + '..', DOTS, DOTS]);
        unit.panel.outer(1);
        unit.panel.ent();
        await unit.ticks(2);
        onInitializationPage(unit);
        expect(unit.screen.text().slice(1).map(row => row.substring(0, 12))).toEqual([' WPT: KLO   ', ` N 41${D}57.00'`, ` E 21${D}36.00'`]);
        expect(await cursorCells(unit)).toEqual(['r3 13-15']);
        expect(unit.errors).toEqual([]);
    });

    it('returns with the old ident and position at CLR on the duplicate list', async () => {
        const {unit} = await wptUnit();
        await enterWpt(unit, 'TRA');
        await enterWpt(unit, 'KLO');
        expect(overlayPage(unit)).toBeInstanceOf(StartupDuplicateWaypointPage);
        unit.panel.clr();
        await unit.ticks(2);
        onInitializationPage(unit);
        expect(unit.screen.text().slice(1).map(row => row.substring(0, 12))).toEqual([' WPT: TRA   ', ` N 47${D}41.37'`, ` E  8${D}26.22'`]);
        expect(await cursorCells(unit)).toEqual(['r1 6-10']);
        //The page keeps its state: the cursor walks on as before
        unit.panel.outer(3);
        expect(await cursorCells(unit)).toEqual(['r3 13-15']);
    });

    it('removes the message with ENT, which does nothing else', async () => {
        const {unit} = await wptUnit();
        await enterWpt(unit, 'Q');
        unit.panel.ent();
        await unit.ticks(2);
        onInitializationPage(unit);
        expect(unit.screen.text().slice(1)).toEqual([
            ' WPT:         Ref KMRJ ',
            ` N  0${D}00.00'     78${D}Fr `,
            ` W 89${D}55.09' Ok?  14nm `,
        ]);
        expect(await cursorCells(unit)).toEqual(['r1 6-10']);
    });

    it('does nothing with the inner knob, the pulled knob and CRSR on the duplicate list', async () => {
        const {unit} = await wptUnit();
        await enterWpt(unit, 'KLO');
        unit.panel.inner(1);
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.inner(-1);
        unit.panel.pushScan();
        const looks = await flashLooks(unit);
        expect(overlayPage(unit)).toBeInstanceOf(StartupDuplicateWaypointPage);
        expect(looks.text[1]).toBe('        2  1 VOR CHE?  ');
        expect(looks.lit[1]).toBe('..........' + 'U'.repeat(11) + '..');
        unit.panel.ent();
        await unit.ticks(2);
        expect(unit.screen.text()[2].substring(0, 12)).toBe(` N 47${D}27.42'`);
    });

    it('drops a look-up at ENT that answers after a power cycle, and shows no list over the new start-up', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient([KMRJ, ...testDatabase()]));
        const {unit, props} = await wptUnit('A', () => undefined, {facilityClient: gate.asClient()});
        unit.panel.outer(-3);
        await unit.ticks();
        await typeIdent(unit, 'KLO', WPT_ROW, WPT_COLUMN);
        gate.close();
        unit.panel.ent();
        await unit.ticks();
        expect(gate.descriptions()).toEqual(['search KLO']);
        unit.panel.power();
        unit.panel.power();
        gate.open();
        await unit.advance(START_UP_MS);
        await unit.ticks(2);
        expect(overlayPage(unit)).toBeInstanceOf(SelfTestPage);
        expect(props.gps.coords.lat).toBeCloseTo(0, 9);
        expect(unit.errors).toEqual([]);
    });
});

describe('the end of the NoSuch / Wpt message by any control of the unit but the power knob', () => {
    /** The rows of the Initialization page after the message ended, with the field blank */
    function rowsWithoutMessage(): string[] {
        return [
            ' WPT:         Ref KMRJ ',
            ` N  0${D}00.00'     78${D}Fr `,
            ` W 89${D}55.09' Ok?  14nm `,
        ];
    }

    /**
     * The Initialization page with the message for the unknown ident Q
     * @param pulled whether the inner knob is pulled out before ENT, so that the message shows with the knob pulled
     */
    async function withMessage(pulled = false): Promise<HeadlessUnit> {
        const {unit} = await initializationUnit({facilities: [KMRJ, ...testDatabase()], storage: {...STORAGE, [SET5_KEY]: 'A'}});
        await unit.ticks();
        unit.panel.outer(-3);
        await unit.ticks();
        await typeIdent(unit, 'Q', 1, 6);
        if (pulled) {
            unit.panel.pullScan();
        }
        unit.panel.ent();
        await unit.ticks(2);
        expect(unit.screen.text().slice(2).map(row => row.substring(0, 6))).toEqual(['NoSuch', ' Wpt  ']);
        return unit;
    }

    it('ends with CRSR, which turns the cursor off', async () => {
        const unit = await withMessage();
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.text().slice(1)).toEqual(rowsWithoutMessage());
        expect(await cursorCells(unit)).toEqual([]);
        expect(overlayPage(unit)).toBeInstanceOf(InitializationPage);
    });

    it('ends with a turn of the pulled inner knob', async () => {
        //The real sequence: the knob is pulled before the message shows, and the turn, which the core sends as the
        //internal scan event, ends it
        const unit = await withMessage(true);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[2]).toBe(rowsWithoutMessage()[1]);
        //The turn acts as the inner knob on the field: a new entry at SET 5
        expect(unit.screen.text()[1].substring(0, 12)).toBe(' WPT: ADAME ');
    });

    it('stays with an event the unit does not know', async () => {
        const unit = await withMessage();
        unit.panel.send('NOT_AN_EVENT');
        await unit.ticks();
        expect(unit.screen.text().slice(2).map(row => row.substring(0, 6))).toEqual(['NoSuch', ' Wpt  ']);
        expect(unit.errors).toEqual([]);
    });

    it('stays with an event of another instrument', async () => {
        const unit = await withMessage();
        //The ENT button of a G1000's PFD, which every instrument of the panel hears
        unit.panel.send('AS1000_PFD_ENT_Push');
        await unit.ticks();
        expect(unit.screen.text().slice(2).map(row => row.substring(0, 6))).toEqual(['NoSuch', ' Wpt  ']);
        expect(unit.errors).toEqual([]);
    });

    it('ends with the pull of the inner knob', async () => {
        const unit = await withMessage();
        unit.panel.pullScan();
        await unit.ticks();
        expect(unit.screen.text().slice(1)).toEqual(rowsWithoutMessage());
        expect(await cursorCells(unit)).toEqual(['r1 6-10']);
    });

    it('ends with MSG, which does nothing else on the start-up page', async () => {
        const unit = await withMessage();
        unit.panel.msg();
        await unit.ticks();
        expect(unit.screen.text().slice(1)).toEqual(rowsWithoutMessage());
        expect(await cursorCells(unit)).toEqual(['r1 6-10']);
        expect(overlayPage(unit)).toBeInstanceOf(InitializationPage);
        expect(unit.errors).toEqual([]);
    });
});
