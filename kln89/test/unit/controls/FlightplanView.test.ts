import {describe, expect, it} from 'vitest';
import {autoTop, BLANK_END as B, EMPTY_ROW as E, scrollTop, viewRows} from '../../../src/controls/FlightplanView';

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
        [20, 4, 18, false, false, [16, 17, 18, 19]],
        [5, 3, 3, true, false, [3, 4, B]],
        [20, 4, 15, false, false, [15, 16, 17, 19]],
        [20, 4, 16, false, false, [16, 17, 18, 19]],
        [20, 4, -3, false, false, [0, 1, 2, 19]],
        [20, 4, 0, false, true, [E, 0, 1, 19]],
        [20, 4, 17, false, true, [16, 17, 18, 19]],
        [20, 4, 16, true, true, [15, 16, 17, 19]],
        [20, 4, 25, true, true, [17, 18, 19, B]],
    ])('n=%i rows=%i top=%i room=%s leadingEmpty=%s', (n, rows, top, room, leading, expected) => {
        expect(viewRows(n, rows, top, room, leading)).toEqual(expected);
    });

    it('shows the blank end at the bottom of a full plan with room', () => {
        expect(viewRows(20, 4, 17, true, false)).toEqual([17, 18, 19, B]);
    });
});

describe('autoTop', () => {
    it('puts the from waypoint of the active leg at the top', () => {
        expect(autoTop(20, 1, false)).toEqual({top: 0, leadingEmpty: false});
        expect(autoTop(20, 19, false)).toEqual({top: 18, leadingEmpty: false});
    });

    it('puts the from waypoint of a Direct To to a later waypoint at the top, as a leg does', () => {
        expect(autoTop(20, 5, true)).toEqual({top: 4, leadingEmpty: false});
    });

    it('shows an empty row above a Direct To to the first waypoint', () => {
        expect(autoTop(3, 0, true)).toEqual({top: 0, leadingEmpty: true});
    });

    it('starts at 0 for a Direct To off the plan and with nothing active', () => {
        expect(autoTop(3, -1, true)).toEqual({top: 0, leadingEmpty: false});
        expect(autoTop(3, -1, false)).toEqual({top: 0, leadingEmpty: false});
    });

    it('starts at 0 for the first leg active', () => {
        expect(autoTop(3, 0, false)).toEqual({top: 0, leadingEmpty: false});
    });
});

describe('scrollTop', () => {
    it('clockwise lets the cursor go down to row rows - 2 and then scrolls', () => {
        expect(scrollTop(0, 2, 4, 1, 20, false, false)).toBe(0);
        expect(scrollTop(0, 3, 4, 1, 20, false, false)).toBe(1);
        expect(scrollTop(1, 4, 4, 1, 20, false, false)).toBe(2);
    });

    it('counter-clockwise keeps the cursor on row 0 and scrolls', () => {
        expect(scrollTop(5, 4, 4, -1, 20, false, false)).toBe(4);
        expect(scrollTop(5, 6, 4, -1, 20, false, false)).toBe(5);
    });

    it('never scrolls past the end of the sequence', () => {
        expect(scrollTop(16, 20, 4, 1, 20, true, false)).toBe(17);
    });

    it('does not scroll a sequence that fits, whatever the top was', () => {
        expect(scrollTop(0, 2, 4, 1, 2, true, false)).toBe(0);
        expect(scrollTop(3, 1, 4, -1, 2, true, false)).toBe(0);
    });

    it('keeps the top on a clockwise move inside the window', () => {
        expect(scrollTop(5, 6, 4, 1, 20, false, false)).toBe(5);
    });

    it('counts the leading empty row in the sequence', () => {
        //S has 20 positions for n = 19, 21 for n = 20: the largest tops are 16 and 17
        expect(scrollTop(10, 25, 4, 1, 19, false, true)).toBe(16);
        expect(scrollTop(0, 3, 4, 1, 20, false, true)).toBe(1);
        expect(scrollTop(0, 20, 4, 1, 20, false, true)).toBe(17);
    });
});
