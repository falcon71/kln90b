/** A position of the sequence the rows window over: the blank end position, where the next waypoint is entered (`n:_____`) */
export const BLANK_END = -1;
/** A row with nothing */
export const EMPTY_ROW = -2;
/** An item of the plan's rows that is no waypoint: the header in front of an approach's first waypoint (5-7, 5-9) */
export const HEADER = -4;
/** An item of the plan's rows that is no waypoint: the fence `*NO WPT SEQ` after the approach's MAP (5-8) */
export const FENCE = -5;

/*
 * The items are the plan's rows in order, before the window: the plan index of each waypoint (0 and up), and the rows
 * that are no waypoint, HEADER, FENCE and the list's entry row (negative). The sequence S the window shows is
 * [EMPTY_ROW if leading], the items, [BLANK_END if room].
 */

/**
 * Whether S starts with an empty row: during a Direct To to waypoint 1 (`leadingEmpty`, autoTop), and whenever the plan
 * starts with an approach's header, so that the column's label, which the header's row cannot hold, has a row above it
 * (the KLN 89 trainer, 2026-12-10, q5-fpl0-or1: the cursor on `>Dis` over the header in an empty top row). An entry row
 * in front of that header leaves the empty row where it is
 */
export function hasLeadingEmpty(items: readonly number[], leadingEmpty: boolean): boolean {
    return leadingEmpty || items.find(item => item >= 0 || item === HEADER) === HEADER;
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

function clampTop(top: number, m: number, rows: number): number {
    return Math.max(0, Math.min(top, m - rows));
}

/**
 * The rows a flight plan page shows (KLN 89 4-4, 4-13; the trainer, 2026-12-07, Q3 and Q4): a window of `rows` rows over
 * S. A sequence that fits is padded with EMPTY_ROW. A longer one shows S from `top` (clamped), and unless the window
 * reaches the end of S, its last row is the last waypoint, pinned in the bottom row. A last waypoint the rows above
 * show already is not pinned twice: the window shows S on to its bottom row (an approach that ends with its MAP, whose
 * fence follows it; Review Focus 1 of the plan of session 18)
 */
export function viewRows(items: readonly number[], rows: number, top: number, room: boolean, leadingEmpty: boolean): number[] {
    const m = sequenceLength(items, room, leadingEmpty);
    const result: number[] = [];
    if (m <= rows) {
        for (let i = 0; i < rows; i++) {
            result.push(i < m ? sequenceAt(i, items, leadingEmpty) : EMPTY_ROW);
        }
        return result;
    }
    const start = clampTop(top, m, rows);
    const reachesEnd = start + rows - 1 >= m - 1;
    const lastLeg = lastLegPosition(items, leadingEmpty);
    const pinned = !reachesEnd && lastLeg > start + rows - 2;
    const shown = pinned ? rows - 1 : rows;
    for (let i = 0; i < shown; i++) {
        result.push(sequenceAt(start + i, items, leadingEmpty));
    }
    if (pinned) {
        result.push(sequenceAt(lastLeg, items, leadingEmpty));
    }
    return result;
}

/**
 * The first row of a plan page that opens on FPL 0 (the trainer, Q3), as a position of S: the from waypoint of the active
 * leg at the top; a Direct To to the first waypoint shows an empty row above it; nothing active or a Direct To off the
 * plan starts at the first item. When the active waypoint is an approach's first, the header takes the top row and the
 * from waypoint is scrolled away (the trainer, 2026-10-15, #239; 2026-12-10, q5-fpl0-rnav05 for the header on top)
 * @param items the plan's items, without an entry row
 * @param activeIdx the plan index of the active waypoint, -1 for none
 * @returns the top, and whether S starts with the empty row of a Direct To to the first waypoint
 */
export function autoTop(items: readonly number[], activeIdx: number, isDirectTo: boolean): { top: number, leadingEmpty: boolean } {
    if (isDirectTo && activeIdx === 0) {
        return {top: 0, leadingEmpty: true};
    }
    const offset = hasLeadingEmpty(items, false) ? 1 : 0;
    if (activeIdx < 0) {
        return {top: offset, leadingEmpty: false};
    }
    const at = items.indexOf(activeIdx);
    if (at > 0 && items[at - 1] === HEADER) {
        return {top: offset + at - 1, leadingEmpty: false};
    }
    let n = 0;
    for (const item of items) {
        n += item >= 0 ? 1 : 0;
    }
    const from = Math.max(0, Math.min(activeIdx - 1, n - 1));
    return {top: offset + Math.max(0, items.indexOf(from)), leadingEmpty: false};
}

/**
 * The top row after the cursor moved to the position `target` of S (the trainer, Q4): clockwise the cursor goes down to
 * row rows - 2 and then the window scrolls, a row a click; counter-clockwise the cursor stays on row 0 and the window
 * scrolls. A click that skips a row that is no stop (the fence) scrolls one row only where the target then shows in the
 * bottom row as the pinned last waypoint (the trainer, 2026-12-10, q5-fpl0-or6: the cursor on `4 UGh` in the bottom row
 * under `*NO WPT SEQ`); otherwise the target goes to row rows - 2
 */
export function scrollTop(top: number, target: number, rows: number, direction: 1 | -1, items: readonly number[], room: boolean, leadingEmpty: boolean): number {
    const m = sequenceLength(items, room, leadingEmpty);
    if (direction === -1) {
        return clampTop(Math.min(top, target), m, rows);
    }
    const lowest = target - (rows - 2);
    if (top >= lowest) {
        return clampTop(top, m, rows);
    }
    const next = top + 1;
    const oneRow = target - next === rows - 1 && target === lastLegPosition(items, leadingEmpty);
    return clampTop(oneRow ? next : lowest, m, rows);
}
