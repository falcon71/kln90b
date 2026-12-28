import {KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {automaticTop, PlanWindow, positionInRow} from "@klncore/data/flightplan/PlanWindow";

/** A position of the sequence the rows window over: the blank end position, where the next waypoint is entered (`n:_____`) */
export const BLANK_END = -1;
/** A row with nothing */
export const EMPTY_ROW = -2;
/** An item of the plan's rows that is no waypoint: the header in front of an approach's first waypoint (5-7, 5-9) */
export const HEADER_APP = -4;
/** An item of the plan's rows that is no waypoint: the fence `*NO WPT SEQ` after the approach's MAP (5-8) */
export const FENCE = -5;
/** The header in front of a SID's first waypoint (5-33; design of session 20, section 8.1) */
export const HEADER_SID = -6;
/** The header in front of a STAR's first waypoint (5-33; the trainer, 2026-12-11, section 7) */
export const HEADER_STAR = -7;

/** Whether the item is the header of a procedure: an approach's, a SID's or a STAR's */
export function isHeader(item: number): boolean {
    return item === HEADER_APP || item === HEADER_SID || item === HEADER_STAR;
}

/**
 * The procedure type whose header the item is
 * @throws Error for an item that is no header
 */
export function headerType(item: number): KLNLegType {
    switch (item) {
        case HEADER_APP:
            return KLNLegType.APP;
        case HEADER_SID:
            return KLNLegType.SID;
        case HEADER_STAR:
            return KLNLegType.STAR;
        default:
            throw new Error(`headerType: ${item} is no header`);
    }
}

/**
 * The header item of the procedure type
 * @throws Error for an en route leg, which has no header
 */
export function headerItem(type: KLNLegType): number {
    switch (type) {
        case KLNLegType.APP:
            return HEADER_APP;
        case KLNLegType.SID:
            return HEADER_SID;
        case KLNLegType.STAR:
            return HEADER_STAR;
        default:
            throw new Error('headerItem: an en route leg has no header');
    }
}

/*
 * The items are the plan's rows in order, before the window: the plan index of each waypoint (0 and up), and the rows
 * that are no waypoint, the headers, FENCE and the list's entry row (negative). The sequence S the window shows is
 * [EMPTY_ROW if leading], the items, [BLANK_END if room].
 */

/**
 * Whether S starts with an empty row: during a Direct To to waypoint 1 (`leadingEmpty`, autoTop), and whenever the plan
 * starts with a header, so that the column's label, which the header's row cannot hold, has a row above it (the KLN 89
 * trainer, 2026-12-10, q5-fpl0-or1: the cursor on `>Dis` over the approach's header in an empty top row; a SID's or a
 * STAR's header the same, design of session 20, section 8.1). An entry row in front of that header leaves the empty row
 * where it is
 */
export function hasLeadingEmpty(items: readonly number[], leadingEmpty: boolean): boolean {
    const first = items.find(item => item >= 0 || isHeader(item));
    return leadingEmpty || (first !== undefined && isHeader(first));
}

/** The length of S */
function sequenceLength(items: readonly number[], room: boolean, leadingEmpty: boolean): number {
    return (hasLeadingEmpty(items, leadingEmpty) ? 1 : 0) + items.length + (room ? 1 : 0);
}

function sequenceAt(position: number, items: readonly number[], leadingEmpty: boolean): number {
    const index = hasLeadingEmpty(items, leadingEmpty) ? position - 1 : position;
    if (index < 0) {
        return EMPTY_ROW;
    }
    return index < items.length ? items[index] : BLANK_END;
}

/** The position in S of the last waypoint, the last item of 0 and up; -1 without one */
function lastLegPosition(items: readonly number[], leadingEmpty: boolean): number {
    for (let i = items.length - 1; i >= 0; i--) {
        if (items[i] >= 0) {
            return i + (hasLeadingEmpty(items, leadingEmpty) ? 1 : 0);
        }
    }
    return -1;
}

/**
 * The top, held inside S: the last window ends with S. A plan that starts with a header may always have the header on the
 * top row, also where S fits on the page with its empty row, which is a procedure's only waypoint alone in FPL 0 (#634; the
 * trainer, 2026-12-27 and 2026-12-28). The empty row of a Direct To to waypoint 1 is never scrolled away there
 */
export function clampTop(top: number, rows: number, items: readonly number[], room: boolean, leadingEmpty: boolean): number {
    const highest = Math.max(hasLeadingEmpty(items, false) ? 1 : 0, sequenceLength(items, room, leadingEmpty) - rows);
    return Math.max(0, Math.min(top, highest));
}

/** S as the core's scroll rule sees it (scrollToCursor, positionInRow): its positions, the bottom row for the last waypoint */
export function planWindow(items: readonly number[], rows: number, room: boolean, leadingEmpty: boolean): PlanWindow {
    return {rows, length: sequenceLength(items, room, leadingEmpty), last: lastLegPosition(items, leadingEmpty)};
}

/**
 * The rows a flight plan page shows (KLN 89 4-4, 4-9, 4-13; the trainer, 2026-12-07, Q3 and Q4, and 2026-12-28): a
 * window of `rows` rows over S, from `top` (clampTop). The bottom row is the last waypoint while that lies further down;
 * a last waypoint the rows above show already is not shown twice (an approach that ends with its MAP, whose fence follows
 * it; Review Focus 1 of the plan of session 18). Rows behind the end of S are empty
 */
export function viewRows(items: readonly number[], rows: number, top: number, room: boolean, leadingEmpty: boolean): number[] {
    const window = planWindow(items, rows, room, leadingEmpty);
    const start = clampTop(top, rows, items, room, leadingEmpty);
    const result: number[] = [];
    for (let row = 0; row < rows; row++) {
        const position = positionInRow(row, start, window);
        result.push(position === null ? EMPTY_ROW : sequenceAt(position, items, leadingEmpty));
    }
    return result;
}

/**
 * The first row of a plan page that opens on FPL 0 (the trainer, Q3), as a position of S: the from waypoint of the active
 * leg at the top; a Direct To to the first waypoint shows an empty row above it; nothing active or a Direct To off the
 * plan starts at the first item. When the active waypoint is a procedure's first, its header takes the top row and the
 * from waypoint is scrolled away (the trainer, 2026-10-15, #239; 2026-12-10, q5-fpl0-rnav05 for the approach's header on
 * top; a SID's or a STAR's the same, design of session 20, section 8.1). The view goes no further down than what puts the
 * last waypoint in the bottom row (the core's `automaticTop`; the trainer, 2026-12-28; #650), but never above the first
 * item: a header that starts the plan stays on the top row (#634)
 * @param items the plan's items, without an entry row
 * @param activeIdx the plan index of the active waypoint, -1 for none
 * @param rows the rows of the list
 * @returns the top, and whether S starts with the empty row of a Direct To to the first waypoint
 */
export function autoTop(items: readonly number[], activeIdx: number, isDirectTo: boolean, rows: number): { top: number, leadingEmpty: boolean } {
    if (isDirectTo && activeIdx === 0) {
        return {top: 0, leadingEmpty: true};
    }
    const first = hasLeadingEmpty(items, false) ? 1 : 0;
    //The blank end does not move the last waypoint, so automaticTop needs no `room`
    const window = planWindow(items, rows, false, false);
    return {top: Math.max(first, automaticTop(first + anchorItem(items, activeIdx), window)), leadingEmpty: false};
}

/** The index of the item the view on the active leg wants on the top row: the first one with nothing active */
function anchorItem(items: readonly number[], activeIdx: number): number {
    if (activeIdx < 0) {
        return 0;
    }
    const at = items.indexOf(activeIdx);
    if (at > 0 && isHeader(items[at - 1])) {
        return at - 1;
    }
    let n = 0;
    for (const item of items) {
        n += item >= 0 ? 1 : 0;
    }
    const from = Math.max(0, Math.min(activeIdx - 1, n - 1));
    return Math.max(0, items.indexOf(from));
}
