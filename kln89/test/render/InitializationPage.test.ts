import {afterEach, describe, expect, it, vi} from 'vitest';
import {airport} from '@klncore/testing/navdata/builders';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {DEFAULT_START} from '@klncore/testing/sim/clock';
import {flashLooks, loseFix, startedUnit} from '../harness/pages';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {PageProps} from '../../src/pages/Page';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {VfrPage} from '../../src/pages/startup/VfrPage';
import {DataBasePage} from '../../src/pages/startup/DataBasePage';
import {Reference} from '../../src/data/navdata/ReferenceAirport';

const KEY = 'KLN89B.TEST.profile_1.';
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
const VFR_PANEL = '<PlaneHTMLConfig><Instrument><Name>KLN89B</Name><Approval>VFR</Approval></Instrument></PlaneHTMLConfig>';
const DOTS = '.'.repeat(23);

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
    const {unit, props} = await startedUnit({storage: STORAGE, facilities: [KMRJ], ...options});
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
        // Default settings: no stored position and no almanac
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

    it('walks the fields by the outer knob in both directions, without a stop at WPT, and stops at the ends', async () => {
        const {unit} = await initializationUnit();
        const counterclockwise: string[][] = [];
        for (let i = 0; i < 6; i++) {
            unit.panel.outer(-1);
            counterclockwise.push(await cursorCells(unit));
        }
        expect(counterclockwise).toEqual([['r3 1-11'], ['r2 1-11'], ['r0 18-20'], ['r0 13-16'], ['r0 1-9'], ['r0 1-9']]);
        const clockwise: string[][] = [];
        for (let i = 0; i < 6; i++) {
            unit.panel.outer(1);
            clockwise.push(await cursorCells(unit));
        }
        expect(clockwise).toEqual([['r0 13-16'], ['r0 18-20'], ['r2 1-11'], ['r3 1-11'], ['r3 13-15'], ['r3 13-15']]);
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
        unit.panel.outer(-4);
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
        unit.panel.outer(-5);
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
        unit.panel.outer(-3);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(' 04 DEC 26   1952 GST  ');
        props.timezones.setLocalOffsetMinutes(720);
        unit.panel.inner(-2);
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(' 05 DEC 26   1052 LCL  ');
    });

    it('gives an accepted latitude to the receiver, moves the cursor to the longitude and searches the reference again', async () => {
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
        // The receiver takes the position shown, and searches from it
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([expect.closeTo(0.1, 9), expect.closeTo(LONGITUDE, 9)]);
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

    it('gives an accepted longitude to the receiver, moves the cursor to Ok? and searches the reference of the new position', async () => {
        const {unit, props} = await initializationUnit();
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
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([expect.closeTo(0, 9), expect.closeTo(-90.15, 9)]);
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
        expect(unit.screen.text()[3]).toBe('NAV 1 |                ');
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
        unit.panel.outer(-4);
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
        for (let i = 0; i < 4; i++) {
            unit.panel.outer(-1);
            counterclockwise.push(await cursorCells(unit));
        }
        expect(counterclockwise).toEqual([['r3 1-11'], ['r2 1-11'], ['r0 18-20'], ['r0 18-20']]);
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

    it('shows the position of the receiver: after the fix, where the aircraft is', async () => {
        const {unit, props} = await initializationUnit();
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks();
        expect(unit.screen.text().slice(2).map(row => row.substring(0, 12))).toEqual([' N 47\u00B000.00\'', ' E  8\u00B000.00\'']);
    });
});

describe('the Initialization page gives the receiver the position shown', () => {
    it('takes the longitude shown with an accepted latitude, not the stored one', async () => {
        const {unit, props} = await initializationUnit();
        // The receiver's position, shown, differs from the stored one: W 89\u00B030.00'
        props.gps.initializePosition(0, -89.5);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 12)).toBe(' W 89\u00B030.00\'');
        const initialize = vi.spyOn(props.gps, 'initializePosition');
        // N 00\u00B006.00'
        unit.panel.outer(-2);
        unit.panel.inner(1);
        unit.panel.outer(3);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(7);
        unit.panel.ent();
        expect(initialize.mock.calls).toEqual([[expect.closeTo(0.1, 9), expect.closeTo(-89.5, 9)]]);
    });

    it('takes the latitude shown with an accepted longitude, not the stored one', async () => {
        const {unit, props} = await initializationUnit();
        // The receiver's position, shown, differs from the stored one: N 0\u00B030.00'
        props.gps.initializePosition(0.5, LONGITUDE);
        await unit.ticks();
        expect(unit.screen.text()[2].substring(0, 12)).toBe(' N  0\u00B030.00\'');
        const initialize = vi.spyOn(props.gps, 'initializePosition');
        // W 090\u00B009.00'
        unit.panel.outer(-1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(10);
        unit.panel.outer(3);
        unit.panel.inner(10);
        unit.panel.ent();
        expect(initialize.mock.calls).toEqual([[expect.closeTo(0.5, 9), expect.closeTo(-90.15, 9)]]);
    });
});
