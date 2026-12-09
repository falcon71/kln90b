import {afterEach, describe, expect, it, vi} from 'vitest';
import {ReceiverState, receiverState} from '@klncore/gps/ReceiverStatus';
import {flashLooks, HOME, mainPage, poweredUnit, poweredUnitWithoutFix} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {PageProps} from '../../src/pages/Page';
import {Set1Page} from '../../src/pages/Set1Page';

const DEGREE = '\u00B0';
const DOTS = '.'.repeat(23);
/** The dot column of the page bar over SET */
const SET_BAR = 136;
/** N 51 degrees 12.00' and W115 degrees 51.11' */
const ENTERED = {lat: 51 + 12 / 60, lon: -(115 + 51.11 / 60)};

/** The rows of the page area with the pair entered, and with the receiver's position at HOME */
const ENTERED_ROWS = [`   N 51${DEGREE}12.00'  `, `   W115${DEGREE}51.11'  `];
const HOME_ROWS = [`   N 47${DEGREE}00.00'  `, `   E  8${DEGREE}00.00'  `];

afterEach(() => {
    vi.restoreAllMocks();
});

/** A powered unit at SET 1: the outer knob three types on. Without a fix the aircraft is at the pair the tests enter */
async function set1Unit(withoutFix = false): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = withoutFix ? await poweredUnitWithoutFix({position: ENTERED}) : await poweredUnit();
    booted.unit.panel.outer(3);
    await booted.unit.ticks();
    return booted;
}

/** The page area's rows */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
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

/** Turns the cursor on, which puts it on the ident, and moves it to the latitude */
function cursorToLatitude(unit: HeadlessUnit): void {
    unit.panel.crsr();
    unit.panel.outer(1);
}

/** With the cursor on the latitude: enters N 51 degrees 12.00' and ENT; the cursor is on the longitude */
async function enterLatitude(unit: HeadlessUnit): Promise<void> {
    unit.panel.inner(1); // N
    unit.panel.outer(1);
    unit.panel.inner(6); // 5
    unit.panel.outer(1);
    unit.panel.inner(2); // 1
    unit.panel.outer(1);
    unit.panel.inner(2); // 1
    unit.panel.outer(1);
    unit.panel.inner(3); // 2
    unit.panel.ent();
    await unit.ticks(); // ENT is async: the cursor moves on
}

/** With the cursor on the longitude: enters W115 degrees 51.11' and ENT; the cursor is on Ok? */
async function enterLongitude(unit: HeadlessUnit): Promise<void> {
    unit.panel.inner(1); // W
    unit.panel.outer(1);
    unit.panel.inner(12); // 11
    unit.panel.outer(1);
    unit.panel.inner(6); // 5
    unit.panel.outer(1);
    unit.panel.inner(6); // 5
    unit.panel.outer(1);
    unit.panel.inner(2); // 1
    unit.panel.outer(1);
    unit.panel.inner(2); // 1
    unit.panel.outer(1);
    unit.panel.inner(2); // 1
    unit.panel.ent();
    await unit.ticks();
}

describe('SET 1', () => {
    it('shows the label, the position of the receiver and no Ok? with the cursor off', async () => {
        const {unit} = await set1Unit();
        expect(unit.screen.text()).toEqual([
            '--.-nm|INIT POS:       ',
            `------|${HOME_ROWS[0]}`,
            `   Leg|${HOME_ROWS[1]}`,
            'SET 1 |                ',
        ]);
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(SET_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(unit.errors).toEqual([]);
    });

    it('shows Ok? with the cursor on and puts the cursor on the blank ident', async () => {
        const {unit} = await set1Unit();
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual([
            'INIT POS:       ',
            HOME_ROWS[0],
            HOME_ROWS[1],
            '           Ok?  ',
        ]);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(await cursorCells(unit)).toEqual(['r0 16-20']);
        expect(looks.dark[0].substring(16, 21)).toBe('uuuuu');
        unit.panel.crsr();
        await unit.ticks();
        expect(page(unit)[3]).toBe('                ');
    });

    it('walks the ident, latitude, longitude and Ok? with the outer knob, and Leg before the ident; stops at both ends', async () => {
        const {unit} = await set1Unit();
        unit.panel.crsr();
        const cells: string[][] = [];
        for (const direction of [1, 1, 1, 1, -1, -1, -1, -1, -1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        // Counter-clockwise past the ident to Leg, the mode field of the frame, which stops it (session 13, 8.3)
        expect(cells).toEqual([['r1 10-20'], ['r2 10-20'], ['r3 18-20'], ['r3 18-20'], ['r2 10-20'], ['r1 10-20'],
            ['r0 16-20'], ['r2 3-5'], ['r2 3-5']]);
    });

    it('shows the entered pair, longitude degrees below 100 blank-padded, and gives nothing to the receiver before Ok?', async () => {
        const {unit, props} = await set1Unit();
        const initialize = vi.spyOn(props.gps, 'initializePosition');
        cursorToLatitude(unit);
        await enterLatitude(unit);
        await unit.ticks();
        expect(page(unit).slice(1, 3)).toEqual([ENTERED_ROWS[0], HOME_ROWS[1]]);
        await enterLongitude(unit);
        await unit.ticks();
        expect(page(unit)).toEqual(['INIT POS:       ', ENTERED_ROWS[0], ENTERED_ROWS[1], '           Ok?  ']);
        expect(await cursorCells(unit)).toEqual(['r3 18-20']);
        expect(initialize).not.toHaveBeenCalled();
    });

    it('shows a longitude below 100 degrees with a blank for the hundreds', async () => {
        const {unit} = await set1Unit();
        cursorToLatitude(unit);
        unit.panel.outer(1);
        unit.panel.inner(1); // W
        unit.panel.outer(1);
        unit.panel.inner(1); // 00
        unit.panel.outer(1);
        unit.panel.inner(9); // 8
        unit.panel.ent();
        await unit.ticks();
        expect(page(unit)[2]).toBe(`   W  8${DEGREE}00.00'  `);
    });

    it('gives the pair shown to the receiver at ENT on Ok?, turns the cursor off and hides Ok?', async () => {
        const {unit, props} = await set1Unit();
        const initialize = vi.spyOn(props.gps, 'initializePosition');
        cursorToLatitude(unit);
        await enterLatitude(unit);
        await enterLongitude(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(initialize).toHaveBeenCalledTimes(1);
        expect(initialize).toHaveBeenCalledWith(expect.closeTo(ENTERED.lat, 9), expect.closeTo(ENTERED.lon, 9));
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([expect.closeTo(ENTERED.lat, 9), expect.closeTo(ENTERED.lon, 9)]);
        expect(page(unit)).toEqual(['INIT POS:       ', ENTERED_ROWS[0], ENTERED_ROWS[1], '                ']);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 1 ');
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]); // no underline: the cursor is off
        expect(unit.errors).toEqual([]);
    });

    it('gives the receiver\'s longitude with an entered latitude', async () => {
        const {unit, props} = await set1Unit();
        const initialize = vi.spyOn(props.gps, 'initializePosition');
        cursorToLatitude(unit);
        await enterLatitude(unit);
        unit.panel.outer(1);
        unit.panel.ent();
        expect(initialize).toHaveBeenCalledWith(expect.closeTo(ENTERED.lat, 9), expect.closeTo(HOME.lon, 9));
    });

    it('forgets an entry that CRSR leaves without Ok?', async () => {
        const {unit, props} = await set1Unit();
        const initialize = vi.spyOn(props.gps, 'initializePosition');
        cursorToLatitude(unit);
        await enterLatitude(unit);
        await enterLongitude(unit);
        await unit.ticks();
        expect(page(unit).slice(1, 3)).toEqual(ENTERED_ROWS);
        unit.panel.crsr();
        await unit.ticks();
        expect(page(unit).slice(1, 3)).toEqual(HOME_ROWS);
        expect(initialize).not.toHaveBeenCalled();
    });

    it('restarts the search without a fix and has a fix at the entered position', async () => {
        const {unit, props} = await set1Unit(true);
        // The pilot's first position is wrong by far; the aircraft is at the pair the pilot enters
        props.gps.initializePosition(HOME.lat, HOME.lon);
        const restart = vi.spyOn(props.gps.search, 'start');
        expect([ReceiverState.Acquisition, ReceiverState.Init]).toContain(receiverState(props.gps, 2));
        cursorToLatitude(unit);
        await enterLatitude(unit);
        await enterLongitude(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(restart).toHaveBeenCalledTimes(1);
        expect(restart.mock.calls[0][0].lat).toBeCloseTo(ENTERED.lat, 9);
        expect(props.gps.isValid()).toBe(false);
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([expect.closeTo(ENTERED.lat, 9), expect.closeTo(ENTERED.lon, 9)]);
        expect([ReceiverState.Acquisition, ReceiverState.Init]).toContain(receiverState(props.gps, 2));
        // The almanac was erased: its search takes about 20 minutes
        let seconds = 0;
        while (!props.gps.isValid() && seconds < 3000) {
            await unit.advance(1000);
            seconds++;
        }
        expect(props.gps.isValid()).toBe(true);
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([expect.closeTo(ENTERED.lat, 3), expect.closeTo(ENTERED.lon, 3)]);
        expect(unit.errors).toEqual([]);
    });

    it('shows the measured position again at the next calculation tick when there is a fix', async () => {
        const {unit, props} = await set1Unit();
        cursorToLatitude(unit);
        await enterLatitude(unit);
        await enterLongitude(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(props.gps.isValid()).toBe(true);
        expect(page(unit).slice(1, 3)).toEqual(ENTERED_ROWS);
        await unit.advance(1000);
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([expect.closeTo(HOME.lat, 6), expect.closeTo(HOME.lon, 6)]);
        await unit.ticks();
        expect(page(unit).slice(1, 3)).toEqual(HOME_ROWS);
    });
});
