import {describe, expect, it} from 'vitest';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {
    autoTop, BLANK_END as B, EMPTY_ROW as E, ENTRY_ROW as N, FENCE as F, HEADER_APP as H, HEADER_SID as HS, HEADER_STAR as HT, hasLeadingEmpty, headerItem, headerType,
    isHeader, planWindow, viewRows,
} from '../../../src/controls/FlightplanView';
import {scrollToCursor} from '@klncore/data/flightplan/PlanWindow';

/** The items of a plan of n waypoints without an approach: their plan indices */
const legs = (n: number): number[] => Array.from({length: n}, (_, i) => i);

/** The top row after the cursor moved to the position `target` of S, as the list takes it: the core's rule */
const toStop = (top: number, target: number, rows: number, items: readonly number[], room: boolean, leadingEmpty: boolean): number =>
    scrollToCursor(top, target, planWindow(items, rows, room, leadingEmpty));

describe('viewRows, the trainer\'s views (Q3, Q4)', () => {
    it.each([
        [0, 3, 0, true, false, [B, E, E]],
        [2, 3, 0, true, false, [0, 1, B]],
        [3, 3, 0, true, false, [0, 1, 2]],
        [20, 3, 0, false, false, [0, 1, 19]],
        [1, 4, 0, true, false, [0, B, E, E]],
        [2, 4, 0, true, false, [0, 1, B, E]],
        [3, 4, 0, true, false, [0, 1, 2, B]],
        [3, 4, 0, true, true, [E, 0, 1, 2]],
        [20, 4, 0, false, false, [0, 1, 2, 19]],
        [20, 4, 16, false, false, [16, 17, 18, 19]],
        [20, 4, 2, false, false, [2, 3, 4, 19]],
        //The top row stays while it is a row of the plan, the rows behind the end empty (the report of 2026-12-28, A.3; #647)
        [20, 4, 18, false, false, [18, 19, E, E]],
        [4, 4, 2, true, false, [2, 3, B, E]],
        [3, 4, 2, true, false, [2, B, E, E]],
        [2, 4, 2, true, false, [B, E, E, E]],
        [4, 3, 3, true, false, [3, B, E]],
        [5, 3, 3, true, false, [3, 4, B]],
        [20, 4, 15, false, false, [15, 16, 17, 19]],
        [20, 4, 16, false, false, [16, 17, 18, 19]],
        [20, 4, -3, false, false, [0, 1, 2, 19]],
        [20, 4, 0, false, true, [E, 0, 1, 19]],
        [20, 4, 17, false, true, [16, 17, 18, 19]],
        [20, 4, 16, true, true, [15, 16, 17, 19]],
        //Past the plan's end one row is left (Review Focus 1 of the plan of 2026-12-28)
        [20, 4, 25, true, true, [B, E, E, E]],
        [20, 4, 25, false, false, [19, E, E, E]],
    ])('n=%i rows=%i top=%i room=%s leadingEmpty=%s', (n, rows, top, room, leading, expected) => {
        expect(viewRows(legs(n), rows, top, room, leading)).toEqual(expected);
    });

    it('shows the blank end at the bottom of a full plan with room', () => {
        expect(viewRows(legs(20), 4, 17, true, false)).toEqual([17, 18, 19, B]);
    });
});

describe('autoTop', () => {
    it('puts the from waypoint of the active leg at the top', () => {
        expect(autoTop(legs(20), 1, false, 4)).toEqual({top: 0, leadingEmpty: false});
        //The report of 2026-12-28, "Cursor off and the active leg": the last waypoint in the bottom row (#650)
        expect(autoTop(legs(20), 19, false, 4)).toEqual({top: 16, leadingEmpty: false});
    });

    it('puts the from waypoint of a Direct To to a later waypoint at the top, as a leg does', () => {
        expect(autoTop(legs(20), 5, true, 4)).toEqual({top: 4, leadingEmpty: false});
    });

    it('shows an empty row above a Direct To to the first waypoint', () => {
        expect(autoTop(legs(3), 0, true, 4)).toEqual({top: 0, leadingEmpty: true});
    });

    it('starts at 0 for a Direct To off the plan and with nothing active', () => {
        expect(autoTop(legs(3), -1, true, 4)).toEqual({top: 0, leadingEmpty: false});
        expect(autoTop(legs(3), -1, false, 4)).toEqual({top: 0, leadingEmpty: false});
    });

    it('starts at 0 for the first leg active', () => {
        expect(autoTop(legs(3), 0, false, 4)).toEqual({top: 0, leadingEmpty: false});
    });

    //The report of 2026-12-28, "Cursor off and the active leg": legs 2-3 of 4, 5-6 of 6, 7-8 of 8 and 11-12 of 20
    it('goes no further down than what puts the last waypoint in the bottom row (#650)', () => {
        expect(autoTop(legs(4), 2, false, 4).top).toBe(0);
        expect(autoTop(legs(6), 5, false, 4).top).toBe(2);
        expect(autoTop(legs(8), 7, false, 4).top).toBe(4);
        expect(autoTop(legs(20), 11, false, 4).top).toBe(10);
    });

    //Under `Delete FPL?` the list has three rows
    it('takes the bottom row from the rows of the list (#650)', () => {
        expect(autoTop(legs(6), 5, false, 3).top).toBe(3);
    });

    it('never goes above the header that starts a plan (#634, #650)', () => {
        expect(autoTop([HT, 0], -1, false, 4).top).toBe(1);
        expect(autoTop([HT, 0, 1, 2], 2, false, 4).top).toBe(1);
        expect(autoTop([HT, 0, 1, 2, 3], 3, false, 4).top).toBe(2);
    });

    //The active waypoint is a procedure's first, so its header is wanted on top: the limit holds there too (the report
    //of 2026-12-28, "Cursor off, addition", 1)
    it('limits the view on a procedure\'s header too (#239, #650)', () => {
        expect(autoTop([0, 1, 2, HT, 3], 3, false, 4).top).toBe(1);
        expect(autoTop([0, 1, 2, HT, 3, 4], 3, false, 4).top).toBe(2);
    });

    //The report of 2026-12-28, "Cell 7 of a header", point 6: a Direct To to the MAHP with four waypoints behind it, where
    //the limit would allow a lower top row, and with two behind it, where the limit gives the fence too. A plan leg to the
    //MAHP was not seen; it follows the same rule
    it('puts the fence on the top row when the waypoint behind it is active (#656)', () => {
        const items = [0, 1, H, 2, 3, 4, F, 5, 6, 7, 8, 9];
        expect(autoTop(items, 5, true, 4)).toEqual({top: 6, leadingEmpty: false});
        expect(autoTop(items, 5, false, 4)).toEqual({top: 6, leadingEmpty: false});
        expect(autoTop([0, 1, H, 2, 3, 4, F, 5, 6, 7], 5, true, 4)).toEqual({top: 6, leadingEmpty: false});
        //One waypoint behind it: the limit is above the fence
        expect(autoTop([0, 1, H, 2, 3, 4, F, 5, 6], 5, true, 4)).toEqual({top: 5, leadingEmpty: false});
    });

    //The report of 2026-12-28, "Delete FPL? during a Direct To to waypoint 1", the row of the STAR
    it('puts a header in front of waypoint 1 on the top row during a Direct To to it, without the empty row (#656)', () => {
        expect(autoTop([HT, 0, 1, 2], 0, true, 4)).toEqual({top: 1, leadingEmpty: false});
        expect(autoTop([HS, 0, 1, 2, 3, 4], 0, true, 4)).toEqual({top: 1, leadingEmpty: false});
    });
});

describe('planWindow', () => {
    it('counts S, the empty row and the blank end included, and names the last waypoint\'s position', () => {
        expect(planWindow(legs(5), 4, true, false)).toEqual({rows: 4, length: 6, last: 4});
        expect(planWindow([H, 0, 1, 2, F, 3], 3, true, false)).toEqual({rows: 3, length: 8, last: 6});
        expect(planWindow([], 4, true, false)).toEqual({rows: 4, length: 1, last: -1});
    });

    //The report of 2026-12-28, C.3 and B.3: only the entry right in front of the last waypoint takes the bottom row from it
    it('gives the bottom row to an open entry right in front of the last waypoint (#646)', () => {
        expect(planWindow([0, 1, 2, 3, N, 4], 4, true, false).last).toBe(4);
        expect(viewRows([0, 1, 2, 3, N, 4], 4, 1, true, false)).toEqual([1, 2, 3, N]);
        expect(toStop(1, 4, 4, [0, 1, 2, 3, N, 4], true, false)).toBe(1);

        expect(viewRows([0, 1, 2, N, 3, 4], 4, 1, true, false)).toEqual([1, 2, N, 4]);
        expect(viewRows([0, 1, 2, 3, N], 4, 1, true, false)).toEqual([1, 2, 3, N]);
        expect(planWindow([0, 1, 2, 3, N], 4, true, false).last).toBe(3);
        //An en route entry in front of the header: the header is between it and the last waypoint
        expect(planWindow([0, 1, N, HT, 2], 4, true, false).last).toBe(4);
        //After the header, with the empty row that S starts with
        expect(planWindow([HT, N, 0], 4, true, false)).toEqual({rows: 4, length: 5, last: 2});
    });
});

describe('scrollToCursor over planWindow', () => {
    it('down the plan the cursor goes to row rows - 2 and then scrolls', () => {
        expect(toStop(0, 2, 4, legs(20), false, false)).toBe(0);
        expect(toStop(0, 3, 4, legs(20), false, false)).toBe(1);
        expect(toStop(1, 4, 4, legs(20), false, false)).toBe(2);
    });

    it('up the plan the cursor stays on row 0 and scrolls', () => {
        expect(toStop(5, 4, 4, legs(20), false, false)).toBe(4);
        expect(toStop(5, 6, 4, legs(20), false, false)).toBe(5);
    });

    it('the last waypoint takes the bottom row (the trainer, 2026-12-28, #645)', () => {
        expect(toStop(0, 4, 4, legs(5), true, false)).toBe(1);
        expect(toStop(1, 5, 4, legs(5), true, false)).toBe(2);
    });

    it('the blank end goes into the bottom row', () => {
        expect(toStop(16, 20, 4, legs(20), true, false)).toBe(17);
    });

    it('does not scroll a sequence that fits', () => {
        expect(toStop(0, 2, 4, legs(2), true, false)).toBe(0);
    });

    //The report of 2026-12-28, A.3: from the blank row alone every click scrolls one row
    it('up from the blank row alone every click scrolls one row (#647)', () => {
        expect(toStop(2, 1, 4, legs(2), true, false)).toBe(1);
        expect(toStop(1, 0, 4, legs(2), true, false)).toBe(0);
    });

    it('keeps the top on a move inside the window', () => {
        expect(toStop(5, 6, 4, legs(20), false, false)).toBe(5);
    });

    it('counts the leading empty row in the sequence', () => {
        //S has 20 positions for n = 19, 21 for n = 20: the last ones in the bottom row give the tops 16 and 17
        expect(toStop(10, 19, 4, legs(19), false, true)).toBe(16);
        expect(toStop(0, 3, 4, legs(20), false, true)).toBe(1);
        expect(toStop(0, 20, 4, legs(20), false, true)).toBe(17);
    });
});

/** KUGN NDB 23 on an empty FPL 0 (the KLN 89 trainer, 2026-12-10): the header, UGi UGf RW23m, the fence, UGh */
const NDB_23 = [H, 0, 1, 2, F, 3];
/** BAE C29, then NDB 23, then KUGN */
const EN_ROUTE_AND_NDB_23 = [0, 1, H, 2, 3, 4, F, 5, 6];
/** Three en route waypoints, then an approach that ends with its MAP: the fence is the last item (Review Focus 1) */
const MAP_LAST = [0, 1, 2, H, 3, 4, 5, F];

describe('the items of an approach (design of session 18, section 8.1; the trainer, 2026-12-10)', () => {
    it.each([
        //q1-ent-add: the from waypoint UGi on top, the header above it, UGh pinned in the bottom row
        [2, [0, 1, 2, 3]],
        //q5-fpl0-or1: the empty row that a plan starting with a header has, the header, UGi, UGh pinned
        [0, [E, H, 0, 3]],
        //or4, or6 and or7
        [1, [H, 0, 1, 3]],
        [3, [1, 2, F, 3]],
        [4, [2, F, 3, B]],
    ])('NDB 23 alone from top %i', (top, expected) => {
        expect(viewRows(NDB_23, 4, top, true, false)).toEqual(expected);
    });

    it('pins the last waypoint, not the fence after it, and never twice', () => {
        expect(viewRows(MAP_LAST, 4, 3, true, false)).toEqual([H, 3, 4, 5]);
        expect(viewRows(MAP_LAST, 4, 4, true, false)).toEqual([3, 4, 5, F]);
        expect(viewRows(MAP_LAST, 4, 5, true, false)).toEqual([4, 5, F, B]);
        //Past the end the last row of S is left, the fence (#647)
        expect(viewRows(MAP_LAST, 4, 9, false, false)).toEqual([F, E, E, E]);
    });

    it('autoTop: the from waypoint on top, the header when the active waypoint is the approach\'s first (#239)', () => {
        expect(autoTop(NDB_23, 1, true, 4)).toEqual({top: 2, leadingEmpty: false});
        expect(autoTop(EN_ROUTE_AND_NDB_23, 2, false, 4)).toEqual({top: 2, leadingEmpty: false});
        expect(autoTop(EN_ROUTE_AND_NDB_23, 2, true, 4)).toEqual({top: 2, leadingEmpty: false});
        expect(autoTop(EN_ROUTE_AND_NDB_23, 3, false, 4)).toEqual({top: 3, leadingEmpty: false});
        //The from waypoint would be on top (7): the last waypoint stays in the bottom row (the report of 2026-12-28,
        //"Cursor off and the active leg"; #650)
        expect(autoTop(EN_ROUTE_AND_NDB_23, 6, false, 4)).toEqual({top: 5, leadingEmpty: false});
    });

    it('autoTop: nothing active shows the first item, the header of a plan that starts with it (q5-fpl0-rnav05)', () => {
        expect(autoTop(NDB_23, -1, false, 4)).toEqual({top: 1, leadingEmpty: false});
    });

    //The report of 2026-12-28, "Delete FPL? during a Direct To to waypoint 1", read with a STAR (#656)
    it('autoTop: a Direct To to the first waypoint of a plan that starts with the approach shows the header on top, no empty row', () => {
        expect(autoTop(NDB_23, 0, true, 4)).toEqual({top: 1, leadingEmpty: false});
    });

    it('a click past the fence onto the pinned last waypoint scrolls one row (q5-fpl0-or6)', () => {
        expect(toStop(2, 6, 4, NDB_23, true, false)).toBe(3);
        expect(toStop(3, 7, 4, NDB_23, true, false)).toBe(4);
    });

    it('a click past the fence onto a waypoint the bottom row does not show puts it in row 2', () => {
        expect(toStop(3, 7, 4, EN_ROUTE_AND_NDB_23, true, false)).toBe(5);
        expect(viewRows(EN_ROUTE_AND_NDB_23, 4, 5, true, false)).toEqual([4, F, 5, 6]);
        //From the MAP that is last, past the fence, to the blank end
        expect(toStop(4, 8, 4, MAP_LAST, true, false)).toBe(5);
    });
});

/**
 * `KUGN [SID 1 2 3 4] BAE [STAR 6 7 8 9 10] [NDB 01L 11 12 13 F 14] KMKE`, the plan of FplSidStar.test.ts: three headers
 * (design of session 20, section 8.1)
 */
const THREE = [0, HS, 1, 2, 3, 4, 5, HT, 6, 7, 8, 9, 10, H, 11, 12, 13, F, 14, 15];
/** A STAR alone, as a load onto an empty FPL 0 makes it before its airport is added */
const STAR_FIRST = [HT, 0, 1, 2];

describe('the header items of a SID, a STAR and an approach (design of session 20, section 8.1)', () => {
    it('isHeader takes the three headers and nothing else', () => {
        expect([H, HS, HT].map(isHeader)).toEqual([true, true, true]);
        expect([B, E, F, -3, 0, 5].map(isHeader)).toEqual([false, false, false, false, false, false]);
    });

    it('headerItem and headerType map each procedure type to its header and back', () => {
        expect(headerItem(KLNLegType.APP)).toBe(-4);
        expect(headerItem(KLNLegType.SID)).toBe(-6);
        expect(headerItem(KLNLegType.STAR)).toBe(-7);
        expect(headerType(-4)).toBe(KLNLegType.APP);
        expect(headerType(-6)).toBe(KLNLegType.SID);
        expect(headerType(-7)).toBe(KLNLegType.STAR);
        expect(() => headerItem(KLNLegType.USER)).toThrow();
        expect(() => headerType(F)).toThrow();
    });

    it('a plan that starts with any header has the empty row above it, one that starts with a waypoint none', () => {
        expect(hasLeadingEmpty(STAR_FIRST, false)).toBe(true);
        expect(hasLeadingEmpty([HS, 0, 1], false)).toBe(true);
        expect(hasLeadingEmpty(THREE, false)).toBe(false);
        expect(viewRows(STAR_FIRST, 4, 0, true, false)).toEqual([E, HT, 0, 2]);
    });

    it('the window passes the three headers in order, the last waypoint pinned', () => {
        expect(viewRows(THREE, 4, 0, true, false)).toEqual([0, HS, 1, 15]);
        expect(viewRows(THREE, 4, 5, true, false)).toEqual([4, 5, HT, 15]);
        expect(viewRows(THREE, 4, 11, true, false)).toEqual([9, 10, H, 15]);
    });

    it('autoTop: the header on top when the active waypoint is the first of a SID or a STAR (#239)', () => {
        expect(autoTop(THREE, 6, false, 4)).toEqual({top: 7, leadingEmpty: false});
        expect(autoTop(THREE, 1, false, 4)).toEqual({top: 1, leadingEmpty: false});
        expect(autoTop(THREE, 7, false, 4)).toEqual({top: 8, leadingEmpty: false});
        expect(autoTop(STAR_FIRST, 0, false, 4)).toEqual({top: 1, leadingEmpty: false});
    });
});

/** Header, waypoint and blank end: with the empty row above them exactly the four rows of FPL 0 */
describe('a procedure waypoint alone, which fits with the empty row and without it (#634; the trainer, 2026-12-28)', () => {
    describe.each([['a SID', HS], ['a STAR', HT], ['an approach', H]])('%s', (_name, header) => {
        const items = [header, 0];

        it('opens with the header on the top row', () => {
            expect(autoTop(items, -1, false, 4)).toEqual({top: 1, leadingEmpty: false});
            expect(viewRows(items, 4, 1, true, false)).toEqual([header, 0, B, E]);
        });

        //Below the header the rows stay as well: the rule of the report of 2026-12-28, A.3, which read it on en route rows;
        //with a header alone it was not read (#647)
        it('shows the empty row from top 0, and the waypoint and the blank end alone from below the header', () => {
            expect(viewRows(items, 4, 0, true, false)).toEqual([E, header, 0, B]);
            expect(viewRows(items, 4, 2, true, false)).toEqual([0, B, E, E]);
            expect(viewRows(items, 4, 3, true, false)).toEqual([B, E, E, E]);
        });

        it('no click down the plan scrolls, since every row shows', () => {
            expect([1, 2, 3].map(target => toStop(0, target, 4, items, true, false))).toEqual([0, 0, 0]);
            expect([2, 3].map(target => toStop(1, target, 4, items, true, false))).toEqual([1, 1]);
        });

        it('a click up the plan onto a row that shows does not scroll', () => {
            expect([2, 1].map(target => toStop(1, target, 4, items, true, false))).toEqual([1, 1]);
            expect(toStop(0, 1, 4, items, true, false)).toBe(0);
        });
    });

    //A top row kept over a deletion scrolls the empty row of a Direct To to waypoint 1 away too: the rule of the report of
    //2026-12-28, A.3, not read with that empty row (#647). The cursor alone does not, as every row shows
    it('the empty row of a Direct To to waypoint 1 stays with the cursor where everything fits', () => {
        expect([1, 2, 3].map(target => toStop(0, target, 4, legs(2), true, true))).toEqual([0, 0, 0]);
        expect(viewRows(legs(2), 4, 1, true, true)).toEqual([0, 1, B, E]);
    });
});
