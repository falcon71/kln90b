/** A position of the sequence the rows window over: the blank end position, where the next waypoint is entered (`n:_____`) */
export const BLANK_END = -1;
/** A row with nothing */
export const EMPTY_ROW = -2;

/** The length of the sequence S: [EMPTY_ROW if leadingEmpty], 0..n-1, [BLANK_END if room] */
function sequenceLength(n: number, room: boolean, leadingEmpty: boolean): number {
    return (leadingEmpty ? 1 : 0) + n + (room ? 1 : 0);
}

function sequenceAt(position: number, n: number, leadingEmpty: boolean): number {
    const index = leadingEmpty ? position - 1 : position;
    if (index < 0) {
        return EMPTY_ROW;
    }
    return index < n ? index : BLANK_END;
}

function clampTop(top: number, m: number, rows: number): number {
    return Math.max(0, Math.min(top, m - rows));
}

/**
 * The rows a flight plan page shows (KLN 89 4-4, 4-13; the trainer, 2026-12-07, Q3 and Q4): a window of `rows` rows over
 * the sequence S = [EMPTY_ROW if leadingEmpty], 0..n-1, [BLANK_END if room]. A sequence that fits is padded with
 * EMPTY_ROW. A longer one shows S from `top` (clamped), and unless the window reaches the end of S, its last row is
 * the last waypoint, n - 1, pinned in the bottom row.
 */
export function viewRows(n: number, rows: number, top: number, room: boolean, leadingEmpty: boolean): number[] {
    const m = sequenceLength(n, room, leadingEmpty);
    const result: number[] = [];
    if (m <= rows) {
        for (let i = 0; i < rows; i++) {
            result.push(i < m ? sequenceAt(i, n, leadingEmpty) : EMPTY_ROW);
        }
        return result;
    }
    const start = clampTop(top, m, rows);
    const reachesEnd = start + rows - 1 >= m - 1;
    const shown = reachesEnd ? rows : rows - 1;
    for (let i = 0; i < shown; i++) {
        result.push(sequenceAt(start + i, n, leadingEmpty));
    }
    if (!reachesEnd) {
        result.push(n - 1);
    }
    return result;
}

/**
 * The first row of a plan page that opens on FPL 0 (the trainer, Q3): the from waypoint of the active leg at the top; a
 * Direct To to the first waypoint shows an empty row above it; nothing active or a Direct To off the plan starts at 0.
 */
export function autoTop(n: number, activeIdx: number, isDirectTo: boolean): { top: number, leadingEmpty: boolean } {
    if (activeIdx < 0) {
        return {top: 0, leadingEmpty: false};
    }
    if (isDirectTo && activeIdx === 0) {
        return {top: 0, leadingEmpty: true};
    }
    return {top: Math.max(0, Math.min(activeIdx - 1, n - 1)), leadingEmpty: false};
}

/**
 * The top row after the cursor moved to the position `target` of S (the trainer, Q4): clockwise the cursor goes down to
 * row rows - 2 and then the window scrolls; counter-clockwise the cursor stays on row 0 and the window scrolls.
 */
export function scrollTop(top: number, target: number, rows: number, direction: 1 | -1, n: number, room: boolean, leadingEmpty: boolean): number {
    const m = sequenceLength(n, room, leadingEmpty);
    const wanted = direction === 1 ? Math.max(top, target - (rows - 2)) : Math.min(top, target);
    return clampTop(wanted, m, rows);
}
