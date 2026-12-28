import {afterEach, describe, expect, it, vi} from 'vitest';
import {GPSSatelliteState} from '@microsoft/msfs-sdk';
import {mainPage, poweredUnit, startedUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {fixSnrs, keepSatellites, RELEASE_MS, removeSatellite, restoreSatellite} from '../harness/satellites';
import {PageProps} from '../../src/pages/Page';
import {Oth2Page} from '../../src/pages/Oth2Page';
import * as status from '@klncore/gps/ReceiverStatus';

const HEADER = 'SV Hlt Sg El  Az';
const BLANK = ' '.repeat(16);
/** An empty row of the first sub-page (the video of a real unit) */
const DASHED = '  * --  - -- ---';
const DOTS = '.'.repeat(23);
/** The mask of a row whose SV number, page columns 1 and 2, has the cursor: lit, or on the dark tick */
const SV_CURSOR = ['.......UU..............', '.......uu..............'];
/** The dot column of the page bar over OTH */
const OTH_BAR = 151;

/**
 * The satellites at HOME on the frozen sky of the tests, without 14, whose elevation of 9.5 degrees would round either
 * way: seven, three sub-pages. Their elevations and azimuths are the sky's; their SNRs are fixed by SNRS
 */
const SEVEN = [1, 8, 10, 16, 21, 23, 27];
/** The SNRs of the rows of SEVEN, chosen for one digit each: 30 reads 4 (SignalDigit.ts) */
const SNRS: Record<number, number> = {1: 30, 8: 51, 10: 41, 16: 38.9, 21: 44, 23: 33, 27: 29};

afterEach(() => {
    vi.restoreAllMocks();
});

/** The page area's rows: 16 cells each, right of the status column and the divider */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** The page id or *CRSR* in the status column's bottom row */
function pageId(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/**
 * The page row (1 to 3) whose SV number has the cursor, or null without a cursor. Throws on a look anywhere else, so
 * that a cursor on another cell or on two rows fails the test
 */
function cursorRow(unit: HeadlessUnit): number | null {
    const mask = unit.screen.mask();
    let found: number | null = null;
    mask.forEach((row, i) => {
        if (row === DOTS) {
            return;
        }
        if (i === 0 || !SV_CURSOR.includes(row) || found !== null) {
            throw new Error(`cursorRow: unexpected mask ${JSON.stringify(mask)}`);
        }
        found = i;
    });
    return found;
}

/** From the frame at NAV 1 to OTH 2: the outer knob four types on, the inner knob one page on */
async function toOth2(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(4);
    unit.panel.inner(1);
    await unit.ticks();
}

/** A powered unit with a fix whose receiver has only the given satellites, with the SNRs of SNRS, at OTH 2 */
async function oth2Unit(prns: readonly number[]): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit();
    fixSnrs(booted.props, SNRS);
    keepSatellites(booted.props, prns);
    await booted.unit.advance(RELEASE_MS);
    await toOth2(booted.unit);
    return booted;
}

describe('OTH 2', () => {
    it('lists seven satellites in SV order on three sub-pages with the id OTH+2, the last with two blank rows', async () => {
        const {unit} = await oth2Unit(SEVEN);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth2Page);
        expect(page(unit)).toEqual([
            HEADER,
            '01  Gd  4 25 271',
            '08  Gd  9 76 282',
            '10  Gd  7 48  57',
        ]);
        expect(pageId(unit)).toBe('OTH+2 ');
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(OTH_BAR);

        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)).toEqual([
            HEADER,
            '16  Gd  6 10 184',
            '21  Gd  8 55 284',
            '23  Gd  5 18  47',
        ]);
        expect(pageId(unit)).toBe('OTH+2 ');

        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)).toEqual([
            HEADER,
            '27  Gd  3 57 141',
            BLANK,
            BLANK,
        ]);
        expect(pageId(unit)).toBe('OTH+2 ');
        expect(unit.errors).toEqual([]);
    });

    it('walks OTH 1, its sub-pages and OTH 3 with the inner knob, and comes back from OTH 3 on its last sub-page', async () => {
        const {unit} = await oth2Unit(SEVEN);
        unit.panel.inner(2);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH 3 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH+2 ');
        expect(page(unit)[1]).toBe('27  Gd  3 57 141');
        unit.panel.inner(-2);
        await unit.ticks();
        expect(page(unit)[1]).toBe('01  Gd  4 25 271');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH 1 ');
        // From OTH 1 the knob enters on the first sub-page, and two quick clicks reach the second
        unit.panel.inner(2);
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH+2 ');
        expect(page(unit)[1]).toBe('16  Gd  6 10 184');
    });

    it('has one sub-page and the id OTH 2 with three satellites', async () => {
        const {unit} = await oth2Unit([1, 8, 10]);
        expect(page(unit)).toEqual([
            HEADER,
            '01  Gd  4 25 271',
            '08  Gd  9 76 282',
            '10  Gd  7 48  57',
        ]);
        expect(pageId(unit)).toBe('OTH 2 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH 3 ');
    });

    it('dashes the empty rows of its first sub-page', async () => {
        const {unit} = await oth2Unit([1]);
        expect(page(unit)).toEqual([HEADER, '01  Gd  4 25 271', DASHED, DASHED]);
        expect(pageId(unit)).toBe('OTH 2 ');
    });

    it('shows three dashed rows without a satellite, and CRSR puts the cursor on Leg, its one stop (session 13, 8.2)', async () => {
        const {unit} = await oth2Unit([]);
        expect(page(unit)).toEqual([HEADER, DASHED, DASHED, DASHED]);
        expect(pageId(unit)).toBe('OTH 2 ');
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('*CRSR*');
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, `...UUU${'.'.repeat(17)}`, DOTS]);
        expect(unit.errors).toEqual([]);
    });

    it('lists the channels of a blind search with an empty receiver memory, starred with dashes, and survives a minute of ticks', async () => {
        const {unit, props} = await startedUnit({fastGps: false, position: undefined, almanac: false});
        mainPage(unit).popOverlayPage();
        await toOth2(unit);
        expect(props.gps.isValid()).toBe(false);
        const row = (prn: number) => `${String(prn).padStart(2, '0')}* --  - -- ---`;
        // The eight channels the receiver searches first, PRNs 1 to 8 (the SDK's order), none tracked: every row is
        // starred with dashed health and signal, elevation and azimuth. Eight rows make three sub-pages, so the id has the +
        const subPages = [[1, 2, 3], [4, 5, 6], [7, 8]];
        const assertBlind = async () => {
            for (let i = 0; i < subPages.length; i++) {
                const prns = subPages[i];
                expect(page(unit)).toEqual([HEADER, ...[0, 1, 2].map(r => prns[r] === undefined ? BLANK : row(prns[r]))]);
                expect(pageId(unit)).toBe('OTH+2 ');
                unit.panel.inner(1);
                await unit.ticks();
            }
            expect(pageId(unit)).toBe('OTH 3 ');
            unit.panel.inner(-1);
            await unit.ticks();
            unit.panel.inner(-2);
            await unit.ticks();
            expect(page(unit)[1]).toBe(row(1));
        };
        await assertBlind();
        for (let i = 0; i < 60; i++) {
            await unit.advance(1000);
        }
        expect(unit.errors).toEqual([]);
        expect(props.gps.isValid()).toBe(false);
        await assertBlind();
    });

    it('stars a satellite predicted during the acquisition and dashes its health and signal', async () => {
        const {unit, props} = await startedUnit({fastGps: false});
        mainPage(unit).popOverlayPage();
        await toOth2(unit);
        expect(props.gps.isValid()).toBe(false);
        expect(page(unit)).toEqual([
            HEADER,
            '01* --  - 25 271',
            '08* --  - 76 282',
            '10* --  - 48  57',
        ]);
        expect(pageId(unit)).toBe('OTH+2 ');
    });

    it('stars a satellite it lost after tracking it, and keeps its health and its signal digit', async () => {
        const {unit, props} = await oth2Unit(SEVEN);
        vi.spyOn(props.gps.signals, 'isLost').mockImplementation(prn => prn === 8);
        // At once, while the SDK still holds it in use
        await unit.ticks();
        expect(page(unit)[2]).toBe('08* Gd  9 76 282');
        // And once the SDK has given it up
        await unit.advance(RELEASE_MS);
        expect(props.gps.solution.satellites).toBe(6);
        expect(page(unit)).toEqual([
            HEADER,
            '01  Gd  4 25 271',
            '08* Gd  9 76 282',
            '10  Gd  7 48  57',
        ]);
    });

    it('deselects the satellite under the cursor with an inner step either way, and selects it again', async () => {
        const {unit, props} = await oth2Unit(SEVEN);
        expect(props.gps.solution.satellites).toBe(7);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('*CRSR*');
        expect(cursorRow(unit)).toBe(1);
        unit.panel.outer(1);
        await unit.ticks();
        expect(cursorRow(unit)).toBe(2);

        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[2]).toBe('08  Ds  9 76 282');
        expect(props.gps.isDeselected(8)).toBe(true);
        await unit.advance(1000);
        expect(props.gps.solution.satellites).toBe(6);
        // The cursor stays on the field and the page on its sub-page
        expect(cursorRow(unit)).toBe(2);
        expect(page(unit)[1]).toBe('01  Gd  4 25 271');

        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[2]).toBe('08  Gd  9 76 282');
        expect(props.gps.isDeselected(8)).toBe(false);
        await unit.advance(1000);
        expect(props.gps.solution.satellites).toBe(7);

        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[2]).toBe('08  Ds  9 76 282');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[2]).toBe('08  Gd  9 76 282');
        expect(unit.errors).toEqual([]);
    });

    it('stops the cursor at the first and the last SV number of the sub-page shown', async () => {
        const {unit} = await oth2Unit(SEVEN);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        expect(cursorRow(unit)).toBe(3);
        unit.panel.outer(-2);
        await unit.ticks();
        expect(cursorRow(unit)).toBe(1);
        // Counter-clockwise on from the first SV number to Leg, the mode field of the frame (session 13, 8.3)
        unit.panel.outer(-3);
        await unit.ticks();
        expect(unit.screen.mask()[2].substring(3, 6)).toMatch(/^[Uu]{3}$/);
        unit.panel.outer(1);
        await unit.ticks();
        expect(cursorRow(unit)).toBe(1);
    });

    it('puts the cursor only on the rows that have a satellite', async () => {
        const {unit} = await oth2Unit([1]);
        unit.panel.crsr();
        unit.panel.outer(2);
        await unit.ticks();
        expect(cursorRow(unit)).toBe(1);
    });

    it('turns the sub-pages with the inner knob again once the cursor is off, a deselection kept', async () => {
        const {unit, props} = await oth2Unit(SEVEN);
        unit.panel.crsr();
        unit.panel.inner(1);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH+2 ');
        expect(page(unit)[1]).toBe('01  Ds  4 25 271');
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[1]).toBe('16  Gd  6 10 184');
        expect(props.gps.isDeselected(1)).toBe(true);
    });

    it('keeps the order of its rows while the cursor is on, and sorts them again when it goes off', async () => {
        const {unit, props} = await oth2Unit([1, 8, 16, 21]);
        unit.panel.crsr();
        await unit.ticks();
        restoreSatellite(props, 10);
        await unit.advance(RELEASE_MS * 2);
        expect(props.gps.channelRows().map(row => row.prn)).toContain(10);
        // Satellite 10 comes back after the others, not between 8 and 16
        expect(page(unit)).toEqual([HEADER, '01  Gd  4 25 271', '08  Gd  9 76 282', '16  Gd  6 10 184']);
        expect(pageId(unit)).toBe('*CRSR*');
        unit.panel.crsr();
        await unit.ticks();
        expect(page(unit)[3]).toMatch(/^10/);
        expect(page(unit)[1]).toBe('01  Gd  4 25 271');
        expect(page(unit)[2]).toBe('08  Gd  9 76 282');
    });

    it('keeps the cursor on a field that exists when the satellite of the third row leaves', async () => {
        const {unit, props} = await oth2Unit(SEVEN);
        unit.panel.crsr();
        unit.panel.outer(2);
        await unit.ticks();
        removeSatellite(props, 10);
        await unit.advance(RELEASE_MS);
        expect(unit.errors).toEqual([]);
        expect(page(unit)).toEqual([HEADER, '01  Gd  4 25 271', '08  Gd  9 76 282', '16  Gd  6 10 184']);
        expect(pageId(unit)).toBe('*CRSR*');
        expect(cursorRow(unit)).toBe(3);
        // The field acts on the satellite it shows
        unit.panel.inner(1);
        await unit.ticks();
        expect(props.gps.isDeselected(16)).toBe(true);
        expect(props.gps.isDeselected(10)).toBe(false);
    });

    it('shows the sub-page before when the one shown empties under the cursor', async () => {
        const {unit, props} = await oth2Unit(SEVEN);
        unit.panel.inner(2);
        unit.panel.crsr();
        await unit.ticks();
        expect(page(unit)[1]).toBe('27  Gd  3 57 141');
        removeSatellite(props, 27);
        await unit.advance(RELEASE_MS);
        expect(unit.errors).toEqual([]);
        expect(page(unit)).toEqual([HEADER, '16  Gd  6 10 184', '21  Gd  8 55 284', '23  Gd  5 18  47']);
        // The cursor stays on, on the first row of the sub-page shown; off, the id is back
        expect(pageId(unit)).toBe('*CRSR*');
        expect(cursorRow(unit)).toBe(1);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH+2 ');
    });

    it('shows the first sub-page with the id OTH 2 when the second empties with the cursor off', async () => {
        const {unit, props} = await oth2Unit([1, 8, 10, 16]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)).toEqual([HEADER, '16  Gd  6 10 184', BLANK, BLANK]);
        expect(pageId(unit)).toBe('OTH+2 ');
        removeSatellite(props, 16);
        await unit.advance(RELEASE_MS);
        expect(page(unit)).toEqual([HEADER, '01  Gd  4 25 271', '08  Gd  9 76 282', '10  Gd  7 48  57']);
        expect(pageId(unit)).toBe('OTH 2 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH 3 ');
    });

    it('turns the cursor off when the last satellite leaves under it', async () => {
        const {unit, props} = await oth2Unit([1]);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('*CRSR*');
        removeSatellite(props, 1);
        await unit.advance(RELEASE_MS);
        expect(unit.errors).toEqual([]);
        expect(page(unit)).toEqual([HEADER, DASHED, DASHED, DASHED]);
        expect(pageId(unit)).toBe('OTH 2 ');
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
    });

    it('takes the cursor off a row in the display tick that empties it', async () => {
        const {unit} = await oth2Unit([1]);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorRow(unit)).toBe(1);
        vi.spyOn(status, 'receiverRows').mockReturnValue([]);
        await unit.ticks();
        expect(page(unit)).toEqual([HEADER, DASHED, DASHED, DASHED]);
        expect(cursorRow(unit)).toBeNull();
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH 2 ');
    });

    it('shows Ds for a satellite deselected before the receiver ever tracked it', async () => {
        const {unit, props} = await startedUnit({fastGps: false});
        mainPage(unit).popOverlayPage();
        await toOth2(unit);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(props.gps.isDeselected(1)).toBe(true);
        expect(page(unit)[1]).toBe('01* Ds  - 25 271');
    });

    it('lists at most eight satellites, the first eight the receiver gives', async () => {
        const {unit} = await oth2Unit(SEVEN);
        const row = (prn: number): status.SatelliteRow => ({
            prn, state: GPSSatelliteState.InUse, snr: 45, elevationDeg: 45, azimuthDeg: 90, trackedSincePowerOn: true, deselected: false,
        });
        vi.spyOn(status, 'receiverRows').mockReturnValue([12, 2, 11, 3, 10, 4, 9, 5, 1, 6].map(row));
        const numbers = () => page(unit).slice(1).map(r => r.substring(0, 2));
        await unit.ticks();
        expect(numbers()).toEqual(['02', '03', '04']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(numbers()).toEqual(['05', '09', '10']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(numbers()).toEqual(['11', '12', '  ']);
        expect(page(unit)[3]).toBe(BLANK);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH 3 ');
    });
    describe('rows the receiver gives', () => {
        /** A row of the receiver: in use, heard since the power-on, at 45 degrees elevation and 90 azimuth, SNR 45 */
        const row = (prn: number, change: Partial<status.SatelliteRow> = {}): status.SatelliteRow => ({
            prn, state: GPSSatelliteState.InUse, snr: 45, elevationDeg: 45, azimuthDeg: 90, trackedSincePowerOn: true,
            deselected: false, ...change,
        });

        /** OTH 2 over the given rows, no signal lost */
        async function rowsUnit(rows: status.SatelliteRow[]): Promise<{ unit: HeadlessUnit, props: PageProps }> {
            const booted = await poweredUnit();
            vi.spyOn(booted.props.gps.signals, 'isLost').mockReturnValue(false);
            vi.spyOn(status, 'receiverRows').mockReturnValue(rows);
            await toOth2(booted.unit);
            return booted;
        }

        it('dashes the elevation and the azimuth the receiver does not know, apart from the health and the signal', async () => {
            const {unit} = await rowsUnit([
                row(7, {trackedSincePowerOn: false, state: GPSSatelliteState.None, elevationDeg: null, azimuthDeg: null}),
                row(9, {elevationDeg: null, azimuthDeg: null}),
            ]);
            expect(page(unit)).toEqual([HEADER, '07* --  - -- ---', '09  Gd  9 -- ---', DASHED]);
        });

        it('pads an elevation below 10 with a blank, and shows an azimuth that rounds to 360 as 0', async () => {
            const {unit} = await rowsUnit([row(5, {elevationDeg: 5, azimuthDeg: 359.6}), row(6, {elevationDeg: 90, azimuthDeg: 7})]);
            expect(page(unit)).toEqual([HEADER, '05  Gd  9  5   0', '06  Gd  9 90   7', DASHED]);
        });

        it('stars a satellite heard since the power-on whose state is not an acquired one', async () => {
            const {unit} = await rowsUnit([row(3, {state: GPSSatelliteState.None}), row(4, {state: GPSSatelliteState.Acquired})]);
            expect(page(unit)).toEqual([HEADER, '03* Gd  9 45  90', '04  Gd  9 45  90', DASHED]);
        });

        it('stars a satellite in use that the receiver never marked tracked, as a fake satellite of a spoofer', async () => {
            const {unit} = await rowsUnit([row(3, {trackedSincePowerOn: false})]);
            expect(page(unit)).toEqual([HEADER, '03* --  - 45  90', DASHED, DASHED]);
        });

        it('sorts the satellites that come together while the cursor is on, after the rows it keeps', async () => {
            const {unit} = await rowsUnit([row(1), row(2), row(3), row(4)]);
            unit.panel.inner(1);
            unit.panel.crsr();
            await unit.ticks();
            expect(page(unit)).toEqual([HEADER, '04  Gd  9 45  90', BLANK, BLANK]);
            vi.spyOn(status, 'receiverRows').mockReturnValue([row(4), row(3), row(2), row(1), row(30), row(20)]);
            await unit.ticks();
            expect(page(unit)).toEqual([HEADER, '04  Gd  9 45  90', '20  Gd  9 45  90', '30  Gd  9 45  90']);
            expect(pageId(unit)).toBe('*CRSR*');
        });
    });

    it('toggles the satellite under the cursor with a digit key, as an inner step does, and refuses a letter', async () => {
        const {unit, props} = await oth2Unit(SEVEN);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        const cursor = mainPage(unit).getPage().cursorController;
        expect(cursor.keyboard('A')).toBe(false);
        expect(cursor.keyboard(' ')).toBe(false);
        await unit.ticks();
        expect(page(unit)[2]).toBe('08  Gd  9 76 282');
        expect(cursor.keyboard('8')).toBe(true);
        await unit.ticks();
        expect(page(unit)[2]).toBe('08  Ds  9 76 282');
        expect(props.gps.isDeselected(8)).toBe(true);
        expect(cursorRow(unit)).toBe(2);
        expect(cursor.keyboard('3')).toBe(true);
        await unit.ticks();
        expect(page(unit)[2]).toBe('08  Gd  9 76 282');
        expect(unit.errors).toEqual([]);
    });
});
