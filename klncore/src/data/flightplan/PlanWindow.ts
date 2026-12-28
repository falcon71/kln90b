/**
 * The window of a flight plan page: the list is longer than the page, so the page shows rows from a top position on.
 * These functions work on positions only; which positions a plan has, the cursor's stops and the drawing are the
 * unit's. They run in the display ticks. The bottom row is the last row the list has on the page.
 * KLN 90B 4-3 and 4-8, KLN 89 4-3 and 4-9, the KLN 89 trainer, 2026-12-28.
 */
export interface PlanWindow {
    /** The rows the list has on the page */
    readonly rows: number;
    /** The positions of the plan's list, the blank row at its end included */
    readonly length: number;
    /**
     * The position the bottom row holds while it lies further down: the last waypoint, or an open entry right in front of
     * it, which the bottom row then shows (the KLN 89 trainer, 2026-12-28); -1 without a waypoint
     */
    readonly last: number;
}

/**
 * The top position after the cursor moved to `target`. Onto a position above the page it is the top row. Further down it
 * stops in the row above the bottom row; the last waypoint and what follows it take the bottom row
 * (the KLN 89 trainer, 2026-12-28)
 */
export function scrollToCursor(top: number, target: number, window: PlanWindow): number {
    if (target < top) {
        return target;
    }
    const cursorRow = target >= window.last ? window.rows - 1 : window.rows - 2;
    return Math.max(top, target - cursorRow);
}

/** A kept top position, held inside the plan: at least the last position stays on the page (the KLN 89 trainer, 2026-12-28) */
export function keptTop(top: number, window: PlanWindow): number {
    return Math.max(0, Math.min(top, window.length - 1));
}

/**
 * The top position of a view the unit sets by itself: no further down than what puts the last waypoint in the bottom row
 * (KLN 90B 4-8, KLN 89 4-9, the KLN 89 trainer, 2026-12-28)
 */
export function automaticTop(top: number, window: PlanWindow): number {
    return Math.max(0, Math.min(top, window.last - (window.rows - 1)));
}

/**
 * The position a row of the page shows, null for an empty row. The bottom row holds the last waypoint while that lies
 * further down (KLN 90B 4-8, KLN 89 4-9, the KLN 89 trainer, 2026-12-28)
 */
export function positionInRow(row: number, top: number, window: PlanWindow): number | null {
    const position = top + row;
    if (row === window.rows - 1 && window.last > position) {
        return window.last;
    }
    return position < window.length ? position : null;
}
