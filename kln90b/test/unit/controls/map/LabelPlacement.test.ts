import {describe, expect, it} from 'vitest';
import {PixelGrid} from '../../../../src/controls/map/PixelGrid';
import {awayFromReference, LitBox} from '../../../../src/controls/map/LabelPlacement';

/**
 * The KLN 89 trainer, 2026-12-08 (docs/kln89-trainer-data/2026-12-08/report-session-12-nav4.md): the KLN 89's map, 112 by
 * 40 pixels with the aircraft north up at (56, 20) as the reference, and a label of 13 by 5 lit pixels (three letters of
 * its small font). The symbol is the waypoint's filled 3 by 3 square around (cx, cy). Its label's lit pixels (dumps L5
 * and L6): on the right from column cx + 3, on the left up to column cx - 2, above in rows cy - 7 to cy - 3, below in
 * rows cy + 3 to cy + 7. Which corner (F1): away from the aircraft, up when the symbol is at least one row above it.
 */
const REF_X = 56;
const REF_Y = 20;
const W = 13;
const H = 5;

const square = (cx: number, cy: number): LitBox => ({left: cx - 1, top: cy - 1, right: cx + 1, bottom: cy + 1});

function place(cx: number, cy: number, grid = new PixelGrid(112, 40)): [number, number] {
    return awayFromReference(cx, cy, square(cx, cy), W, H, REF_X, REF_Y, grid, [0, 0]);
}

describe('awayFromReference', () => {
    // F1 (KMWC up-right) and L6 (BAE: first lit column cx + 3, rows cy - 7 to cy - 3)
    it('up-right for a symbol above and right', () => {
        expect(place(70, 10)).toEqual([73, 3]);
    });

    // F1 (KUES up-left) and the report's section 4 (BAE up-left, its box ending at cx - 2)
    it('up-left above and left', () => {
        expect(place(40, 10)).toEqual([26, 3]);
    });

    // F1 (level is down) and L5 (KENW down-left: last lit column cx - 2, rows cy + 3 to cy + 7)
    it('down-left level and left', () => {
        expect(place(40, 20)).toEqual([26, 23]);
    });

    // F1: on the aircraft's column is right (BAE at 0 went up-right), below is down (Y78 and 62C went down-right)
    it('down-right below and on the column', () => {
        expect(place(56, 30)).toEqual([59, 33]);
    });

    // F1: 02C one column left of the aircraft got its label on the left (and BJB one right on the right)
    it('one column left of the reference is left', () => {
        expect(place(55, 30)).toEqual([41, 33]);
        expect(place(57, 30)).toEqual([60, 33]);
    });

    // F1: KMWC one dot above the aircraft got its label above, A level with it below
    it('one row above is up', () => {
        expect(place(70, 19)).toEqual([73, 12]);
        expect(place(70, 20)).toEqual([73, 23]);
    });

    // F1: of two waypoints both wanting up-right, the later one's label went up-left. The box that is judged is the
    // label's lit box grown by one pixel, the box it darkens (a call of the design, 6.2)
    it('flips when the box is occupied and the other side is free', () => {
        const grid = new PixelGrid(112, 40);
        grid.occupy(85, 7, 1, 1); // the up-right box grown by one is columns 72 to 86, rows 2 to 8

        expect(place(70, 10, grid)).toEqual([56, 3]);
    });

    // The report's section 4: the later label wins and cuts the earlier one where it cannot go elsewhere
    it('stays when both sides are occupied', () => {
        const grid = new PixelGrid(112, 40);
        grid.occupy(86, 8, 1, 1);
        grid.occupy(55, 2, 1, 1); // the up-left box grown by one is columns 55 to 69

        expect(place(70, 10, grid)).toEqual([73, 3]);
    });

    // The ring between a symbol and its label is not occupied: a free map does not flip
    it('does not flip for the pixel just outside the grown box (a call of the design)', () => {
        const grid = new PixelGrid(112, 40);
        grid.occupy(87, 7, 1, 1);
        grid.occupy(72, 9, 1, 1);

        expect(place(70, 10, grid)).toEqual([73, 3]);
    });

    // Dump J: the label of a waypoint at the right edge stayed up-right, outside the map, though the left side was free
    it('stays on its side when its box leaves the map (the trainer, 2026-12-08, dump J)', () => {
        expect(place(109, 12)).toEqual([112, 5]);
    });

    it('takes the lit box of any symbol: the label keeps its distance to the box (a call of the design)', () => {
        const grid = new PixelGrid(112, 40);
        // A symbol 5 wide and 5 high around (70, 30): right of it from column 74, below it from row 34
        expect(awayFromReference(70, 30, {left: 68, top: 28, right: 72, bottom: 32}, W, H, REF_X, REF_Y, grid, [0, 0]))
            .toEqual([74, 34]);
        // A bare point as its own box of one pixel, left and above
        expect(awayFromReference(40, 10, {left: 40, top: 10, right: 40, bottom: 10}, W, H, REF_X, REF_Y, grid, [0, 0]))
            .toEqual([27, 4]);
    });
});
