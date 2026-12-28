import {describe, expect, it} from 'vitest';
import {automaticTop, keptTop, PlanWindow, positionInRow, scrollToCursor} from '../../../../src/data/flightplan/PlanWindow';

/** A plan of n waypoints with the blank row behind them */
const plan = (n: number, rows: number): PlanWindow => ({rows, length: n + 1, last: n - 1});
/** What the rows show, waypoints from 1 */
const shown = (top: number, w: PlanWindow) => Array.from({length: w.rows}, (_, r) => positionInRow(r, top, w)).map(p => p === null ? null : p + 1);

// The rows and the cursor of the flight plan pages (KLN 90B 4-3, 4-8, KLN 89 4-3, 4-9, the KLN 89 trainer, 2026-12-28)
describe('PlanWindow', () => {
    it.each([ // [rows, waypoints, top, target, expected top]
        [4, 5, 0, 2, 0], [4, 5, 0, 3, 1],            // down: the row above the bottom row
        [4, 5, 1, 4, 1], [4, 5, 1, 5, 2],            // the last waypoint and the blank row: the bottom row
        [3, 5, 1, 3, 2], [3, 5, 2, 4, 2], [3, 5, 2, 5, 3], // a numbered plan of the KLN 89
        [6, 8, 1, 6, 2], [6, 8, 2, 7, 2], [6, 8, 2, 8, 3], // the KLN 90B
        [4, 5, 2, 1, 1], [4, 5, 2, 3, 2],            // up: the top row; inside the page nothing
        [4, 2, 0, 2, 0],                             // a plan that fits
    ])('scrollToCursor: %i rows, %i waypoints, top %i, cursor to %i', (rows, n, top, target, expected) => {
        expect(scrollToCursor(top, target, plan(n, rows))).toBe(expected);
    });

    it('positionInRow: the last waypoint in the bottom row, then the rows to the blank one, then nothing', () => {
        expect(shown(0, plan(5, 4))).toEqual([1, 2, 3, 5]);
        expect(shown(1, plan(5, 4))).toEqual([2, 3, 4, 5]);
        expect(shown(2, plan(5, 4))).toEqual([3, 4, 5, 6]);
        expect(shown(2, plan(4, 4))).toEqual([3, 4, 5, null]);
        expect(shown(2, plan(2, 4))).toEqual([3, null, null, null]);
    });

    it('positionInRow: a position behind the last waypoint is not pinned (a fence, KLN 90B 6-5)', () => {
        // waypoints 0 to 5, a fence at 6, the blank row at 7
        const w = {rows: 4, length: 8, last: 5};
        expect([0, 1, 2, 3].map(r => positionInRow(r, 0, w))).toEqual([0, 1, 2, 5]);
        expect([0, 1, 2, 3].map(r => positionInRow(r, 3, w))).toEqual([3, 4, 5, 6]);
    });

    it('keptTop: stays while one row of the plan is left', () => {
        expect(keptTop(2, plan(4, 4))).toBe(2);
        expect(keptTop(2, plan(2, 4))).toBe(2);
        expect(keptTop(9, plan(2, 4))).toBe(2);
        expect(keptTop(-1, plan(2, 4))).toBe(0);
    });

    it('automaticTop: no further than the last waypoint in the bottom row', () => {
        expect(automaticTop(4, plan(6, 4))).toBe(2);
        expect(automaticTop(10, plan(20, 4))).toBe(10);
        expect(automaticTop(1, plan(3, 4))).toBe(0);
        expect(automaticTop(6, plan(8, 6))).toBe(2);
    });
});
