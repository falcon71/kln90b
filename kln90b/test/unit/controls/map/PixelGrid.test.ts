import {describe, expect, it} from 'vitest';
import {PixelGrid} from '../../../../src/controls/map/PixelGrid';

// The grid of lit pixels the maps are drawn into (the design of session 12, 6.2: a call of the design, no manual page)
describe('PixelGrid', () => {
    it('plots and darkens within the grid', () => {
        const grid = new PixelGrid(5, 3);
        grid.plot(1, 1);
        grid.plot(2, 1);
        grid.plot(4, 2);
        grid.darken(2, 1);

        expect(grid.rows()).toEqual(['.....', '.#...', '....#']);
        expect([grid.isLit(1, 1), grid.isLit(2, 1), grid.isLit(0, 0)]).toEqual([true, false, false]);
        // A darkened pixel stays occupied: the record of what was drawn is not the picture
        expect(grid.isFree(2, 1, 1, 1)).toBe(false);
        expect(grid.isFree(3, 1, 1, 1)).toBe(true);

        grid.reset();
        expect(grid.rows()).toEqual(['.....', '.....', '.....']);
        expect(grid.isFree(0, 0, 5, 3)).toBe(true);
    });

    it('ignores pixels outside', () => {
        const grid = new PixelGrid(4, 2);
        for (const [x, y] of [[-1, 0], [4, 0], [0, -1], [0, 2], [-5, -5], [1000, 1000]]) {
            grid.plot(x, y);
            grid.darken(x, y);
            expect(grid.isLit(x, y)).toBe(false);
        }
        grid.occupy(-3, -3, 2, 2);
        grid.occupy(4, 0, 3, 2);

        expect(grid.rows()).toEqual(['....', '....']);
        expect(grid.freeCount(0, 0, 4, 2)).toBe(8);
    });

    it('isFree sees occupied boxes, not only lit pixels', () => {
        // A label occupies its whole box: the dark gaps between its letters are not free for a later label
        const grid = new PixelGrid(10, 6);
        grid.occupy(2, 1, 5, 3);
        grid.plot(2, 1);

        expect(grid.isLit(4, 2)).toBe(false);
        expect(grid.isFree(4, 2, 1, 1)).toBe(false);
        expect(grid.isFree(7, 0, 3, 6)).toBe(true);
        expect(grid.isFree(6, 3, 2, 2)).toBe(false);
        expect(grid.freeCount(0, 0, 10, 6)).toBe(60 - 15);
        expect(grid.freeCount(5, 2, 4, 3)).toBe(12 - 4);
    });

    // The KLN 89 trainer, 2026-12-08, dump J: a waypoint at the right edge kept its up-right label, which lay outside
    // the map and was not drawn, rather than taking the free side on its left. So the part of a box outside the map is
    // free: only the pixels inside it are judged
    it('judges a box partly outside the grid by its pixels inside (the trainer, 2026-12-08, dump J)', () => {
        const grid = new PixelGrid(10, 6);
        grid.occupy(0, 0, 2, 6);

        expect(grid.isFree(8, -3, 6, 6)).toBe(true);
        expect(grid.isFree(-4, 0, 5, 1)).toBe(false);
        expect(grid.freeCount(8, -3, 6, 6)).toBe(6);
        expect(grid.isFree(20, 20, 3, 3)).toBe(true);
    });

    it('sameAs and copyFrom', () => {
        const a = new PixelGrid(4, 3);
        const b = new PixelGrid(4, 3);
        expect(a.sameAs(b)).toBe(true);

        a.plot(3, 2);
        a.occupy(0, 0, 1, 1);
        expect(a.sameAs(b)).toBe(false);

        b.copyFrom(a);
        expect(b.sameAs(a)).toBe(true);
        expect(b.rows()).toEqual(['....', '....', '...#']);
        // The copy has the occupancy too
        expect(b.isFree(0, 0, 1, 1)).toBe(false);

        // Only the lit pixels make two grids differ: they are what is painted
        b.occupy(1, 1, 1, 1);
        expect(b.sameAs(a)).toBe(true);
        b.darken(3, 2);
        expect(b.sameAs(a)).toBe(false);

        expect(new PixelGrid(4, 3).sameAs(new PixelGrid(3, 4))).toBe(false);
    });
});
