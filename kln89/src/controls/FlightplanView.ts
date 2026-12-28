import {KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {automaticTop, keptTop, PlanWindow, positionInRow} from "@klncore/data/flightplan/PlanWindow";

/** A position of the sequence the rows window over: the blank end position, where the next waypoint is entered (`n:_____`) */
export const BLANK_END = -1;
/** A row with nothing */
export const EMPTY_ROW = -2;
/** An item of the plan's rows that is no waypoint: the row of an open entry, in front of the waypoint it is inserted before (4-5) */
export const ENTRY_ROW = -3;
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
 * that are no waypoint, the headers, FENCE and ENTRY_ROW (negative). The sequence S the window shows is
 * [EMPTY_ROW if leading], the items, [BLANK_END if room].
 */

/**
 * Whether S starts with an empty row: during a Direct To to waypoint 1 with nothing in front of it (`leadingEmpty`,
 * autoTop), and whenever the plan starts with a header, so that the column's label, which the header's row cannot hold, has a row above it (the KLN 89
 * trainer, 2026-12-10, q5-fpl0-or1: the cursor on `>Dis` over the approach's header in an empty top row; a SID's or a
 * STAR's header the same, design of session 20, section 8.1). An entry row in front of that header leaves the empty row
 * where it is
 */
export function hasLeadingEmpty(items: readonly number[], leadingEmpty: boolean): boolean {
    const first = items.find(item => item >= 0 || isHeader(item));
    return leadingEmpty || (first !== undefined && isHeader(first));
}

/** The rows of S in front of the items, which is also the position of the first item in S: 1 with the empty row, else 0 */
export function leadingRows(items: readonly number[], leadingEmpty: boolean): number {
    return hasLeadingEmpty(items, leadingEmpty) ? 1 : 0;
}

/** The length of S: [EMPTY_ROW if leading], the items, [BLANK_END if room] */
export function sequenceLength(items: readonly number[], room: boolean, leadingEmpty: boolean): number {
    return leadingRows(items, leadingEmpty) + items.length + (room ? 1 : 0);
}

/** What the position of S holds: a plan index, BLANK_END, EMPTY_ROW, ENTRY_ROW, a header or FENCE */
export function sequenceAt(position: number, items: readonly number[], leadingEmpty: boolean): number {
    const index = position - leadingRows(items, leadingEmpty);
    if (index < 0) {
        return EMPTY_ROW;
    }
    return index < items.length ? items[index] : BLANK_END;
}

/**
 * The position in S the bottom row holds while it lies further down: the last waypoint, the last item of 0 and up, or the
 * open entry right in front of it, which is drawn in the bottom row with the last waypoint out of view (the trainer,
 * 2026-12-28; #646); -1 without a waypoint
 */
function lastLegPosition(items: readonly number[], leadingEmpty: boolean): number {
    for (let i = items.length - 1; i >= 0; i--) {
        if (items[i] >= 0) {
            return i + leadingRows(items, leadingEmpty) - (items[i - 1] === ENTRY_ROW ? 1 : 0);
        }
    }
    return -1;
}

/** S as the core's scroll rule sees it (scrollToCursor, keptTop, positionInRow): its positions, the bottom row for the last waypoint */
export function planWindow(items: readonly number[], rows: number, room: boolean, leadingEmpty: boolean): PlanWindow {
    return {rows, length: sequenceLength(items, room, leadingEmpty), last: lastLegPosition(items, leadingEmpty)};
}

/**
 * The rows a flight plan page shows (KLN 89 4-4, 4-9, 4-13; the trainer, 2026-12-07, Q3 and Q4, and 2026-12-28): a
 * window of `rows` rows over S, from `top`, held inside S (the core's `keptTop`). The bottom row is the last waypoint while
 * that lies further down; a last waypoint the rows above show already is not shown twice (an approach that ends with its
 * MAP, whose fence follows it; Review Focus 1 of the plan of session 18). An open entry in the bottom row is drawn there
 * (#646). Rows behind the end of S are empty, so that a deletion at the end leaves a short page (#647)
 */
export function viewRows(items: readonly number[], rows: number, top: number, room: boolean, leadingEmpty: boolean): number[] {
    const window = planWindow(items, rows, room, leadingEmpty);
    const start = keptTop(top, window);
    const result: number[] = [];
    for (let row = 0; row < rows; row++) {
        const position = positionInRow(row, start, window);
        result.push(position === null ? EMPTY_ROW : sequenceAt(position, items, leadingEmpty));
    }
    return result;
}

/**
 * The first row of a plan page that opens on FPL 0 (the trainer, Q3), as a position of S: the row in front of the active
 * waypoint, whatever it is, during a leg and a Direct To alike: a waypoint, a procedure's header, the from waypoint then
 * scrolled away (the trainer, 2026-10-15, #239; 2026-12-10, q5-fpl0-rnav05 for the approach's header; a SID's or a STAR's
 * the same, design of session 20, section 8.1), or the fence (the trainer, 2026-12-28; #656). A Direct To to waypoint 1
 * with nothing in front of it shows an empty row above it; nothing active or a Direct To off the plan starts at the first
 * item. The view goes no further down than what puts the last waypoint in the bottom row (the core's `automaticTop`; the
 * trainer, 2026-12-28; #650), but never above the first item: a header that starts the plan stays on the top row (#634),
 * also during a Direct To to the waypoint after it, where the empty row above it does not show (the trainer, 2026-12-28;
 * #656)
 * @param items the plan's items, without an entry row
 * @param activeIdx the plan index of the active waypoint, -1 for none
 * @param rows the rows of the list
 * @returns the top, and whether S starts with the empty row of a Direct To to waypoint 1
 */
export function autoTop(items: readonly number[], activeIdx: number, isDirectTo: boolean, rows: number): { top: number, leadingEmpty: boolean } {
    if (isDirectTo && activeIdx === 0 && items[0] === 0) {
        return {top: 0, leadingEmpty: true};
    }
    const first = leadingRows(items, false);
    //The blank end does not move the last waypoint, so automaticTop needs no `room`
    const window = planWindow(items, rows, false, false);
    //The item in front of the active waypoint; the first one where nothing is in front, or nothing is active
    const anchor = activeIdx < 0 ? 0 : Math.max(0, items.indexOf(activeIdx) - 1);
    return {top: Math.max(first, automaticTop(first + anchor, window)), leadingEmpty: false};
}
