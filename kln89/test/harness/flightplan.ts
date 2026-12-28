import {Facility, ICAO} from '@microsoft/msfs-sdk';
import {expect} from 'vitest';
import {KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {PageProps} from '../../src/pages/Page';
import {HeadlessUnit} from './boot';
import {HOME} from './pages';
import {CALC_TICK} from './nearest';
import {directTo} from './navigation';
import {pageMask, pageRows, showPage, testFacility} from './waypointPages';

/**
 * The storage of a plan as the unit saves it: the key of its slot and the V2 ICAO strings of its waypoints, joined,
 * without fly-over waypoints (their trailer is empty)
 * @param idx the plan, 0 for FPL 0
 * @param legs the plan's waypoints, in order
 */
export function savedFlightplan(idx: number, legs: Facility[]): Record<string, string> {
    return {[`KLN89.TEST.profile_1.fpl${idx}`]: legs.map(facility => ICAO.valueToStringV2(facility.icaoStruct)).join('')};
}

/**
 * Replaces the waypoints of a plan, as an edit on the FPL pages changes them: the plan publishes its change, and the
 * store writes its slot
 * @param props the props of a booted unit
 * @param idx the plan, 0 for FPL 0
 * @param legs the plan's waypoints, in order
 */
export function setFlightplan(props: PageProps, idx: number, legs: Facility[]): void {
    props.memory.flightplans[idx].loadLegs(legs.map(wpt => ({wpt, type: KLNLegType.USER})));
}

/**
 * A row of a plan's list as the page area shows it (cells 7 to 22): cell 7, the waypoint's number right-aligned in cells
 * 8 and 9, the colon, the ident in cells 11 to 15, two blanks and the value right-aligned in cells 18 to 22
 * @param cell7 the character of cell 7: a blank, the active arrow or a leg glyph
 */
export function fplRow(cell7: string, number: number, ident: string, value: string): string {
    return `${cell7}${String(number).padStart(2)}:${ident.padEnd(5)}  ${value.padStart(5)}`;
}

/** The row after a plan's last waypoint: its number and the underlined blank ident, no value */
export function blankEndRow(number: number): string {
    return fplRow(' ', number, '_____', '');
}

/** The idents of the waypoints of FPL `idx`, in order */
export function idents(props: PageProps, idx: number): string[] {
    return props.memory.flightplans[idx].getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

/** Inserts the legs into FPL 0 at the index by the core's insertLeg, in one batch, as setApproach does */
export function insertLegs(props: PageProps, index: number, legs: KLNFlightplanLeg[]): void {
    const fpl = props.memory.flightplans[0];
    fpl.startBatchInsert();
    legs.forEach((leg, i) => fpl.insertLeg(index + i, leg));
    fpl.finishBatchInsert();
}

/** The whole units the column shows for a distance */
export function whole(value: number): string {
    return String(Math.round(value));
}

/** An en route row with the column's label over its value */
export function labelRow(cell7: string, number: number, ident: string): string {
    return fplRow(cell7, number, ident, '').substring(0, 12) + '>Dis';
}

/**
 * A row of an approach waypoint (cells 7 to 22): cell 7, the number right-aligned in 8 and 9, the blank separator in 10,
 * the ident with its suffix from cell 11, the value right-aligned in 18 to 22 (the KLN 89 trainer, 2026-12-10, report
 * section 2)
 */
export function appRow(cell7: string, number: number, identAndSuffix: string, value: string): string {
    return `${cell7}${String(number).padStart(2)} ${identAndSuffix.padEnd(6)} ${value.padStart(5)}`;
}

/** An approach row with the column's label over its value */
export function appLabelRow(cell7: string, number: number, identAndSuffix: string): string {
    return appRow(cell7, number, identAndSuffix, '').substring(0, 12) + '>Dis';
}

/** Cell 7 of the page area's rows */
export function cell7(unit: HeadlessUnit): string[] {
    return pageRows(unit).map(row => row.charAt(0));
}

/** Cells 7 to 15 of the page area's rows: cell 7, the number and the ident */
export function rowHeads(unit: HeadlessUnit): string[] {
    return pageRows(unit).map(row => row.substring(0, 9));
}

/** Shows FPL `idx` and waits a calculation tick, so that the values beside the waypoints are the engine's of now */
export async function showFpl(unit: HeadlessUnit, idx: number): Promise<void> {
    await showPage(unit, 'FPL', idx);
    await unit.ticks(CALC_TICK);
}

/** showFpl for FPL 0 */
export async function showFpl0(unit: HeadlessUnit): Promise<void> {
    await showFpl(unit, 0);
}

/** A Direct To off the plan, so that no leg of FPL 0 is active and every value is dashed (4-8) */
export async function directToOffPlan(unit: HeadlessUnit, props: PageProps): Promise<void> {
    directTo(props, HOME, testFacility('KLO', 'V'));
    await unit.ticks(CALC_TICK);
}

/**
 * How a test reads a procedure's header under the cursor from one row of the page area: its name for cursorAt, or null
 * where the row is not one
 * @param row the row's cells 7 to 22
 * @param mask the row's looks
 * @param line the row, 0 for the top one
 */
export type HeaderStop = (row: string, mask: string, line: number) => string | null;

/** The readers of the cursor on a flight plan page, with the test's way to read a header */
export function flightplanCursor(headerStop: HeaderStop) {
    /**
     * Where the screen shows the cursor: `label`, the number of the row whose ident cells are underlined (the blank end's
     * too), what `headerStop` makes of a row, `mode` for the mode field of the status column (`Leg` or the OBS course;
     * design of session 13, section 8), or null without a cursor
     */
    function cursorAt(unit: HeadlessUnit): string | null {
        const rows = pageRows(unit);
        const mask = pageMask(unit);
        for (let r = 0; r < 4; r++) {
            if (mask[r] === '.............UUU') {
                return 'label';
            }
            if (mask[r] === '....UUUUU.......') {
                return rows[r].substring(1, 3).trim();
            }
            const header = headerStop(rows[r], mask[r], r);
            if (header !== null) {
                return header;
            }
        }
        expect(mask.join('')).not.toMatch(/[UuB]/);
        return /^[UuB]{3}$/.test(unit.screen.mask()[2].substring(3, 6)) ? 'mode' : null;
    }

    /** Turns the outer knob, a click at a time, and reads where the cursor is after each click */
    async function walk(unit: HeadlessUnit, clicks: number): Promise<(string | null)[]> {
        const where: (string | null)[] = [];
        for (let i = 0; i < Math.abs(clicks); i++) {
            unit.panel.outer(Math.sign(clicks));
            await unit.ticks();
            where.push(cursorAt(unit));
        }
        return where;
    }

    /** Turns the outer knob, clockwise by default, until the cursor is where wanted */
    async function walkTo(unit: HeadlessUnit, wanted: string, direction: 1 | -1 = 1): Promise<void> {
        for (let i = 0; i < 40 && cursorAt(unit) !== wanted; i++) {
            unit.panel.outer(direction);
            await unit.ticks();
        }
        expect(cursorAt(unit)).toBe(wanted);
    }

    return {cursorAt, walk, walkTo};
}
