import {describe, expect, it, vi} from 'vitest';
import {GeoPoint, MapProjection} from '@microsoft/msfs-sdk';
import {BlockPainter, KLN90B_MAP_GLYPHS} from '../../../src/controls/Canvas';
import {CoordinateMapDrawContext, MapPixelContext} from '../../../src/controls/map/MapDrawContext';
import {PixelGrid} from '../../../src/controls/map/PixelGrid';
import {ZOOM_FACTOR} from '../../../src/data/Constants';

/** A map of width x height pixels with the KLN 90B's map glyphs */
function map(width: number, height: number): MapPixelContext {
    return new MapPixelContext(new PixelGrid(width, height), KLN90B_MAP_GLYPHS, {shorten: 4});
}

/** The box [left, top, right, bottom] of the lit pixels inside [x0, x1] x [y0, y1]; null when none is lit */
function litBounds(ctx: MapPixelContext, x0: number, y0: number, x1: number, y1: number): number[] | null {
    let box: number[] | null = null;
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
            if (ctx.grid.isLit(x, y)) {
                box = box === null ? [x, y, x, y] : [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
            }
        }
    }
    return box;
}

/** Lights every pixel of the map with horizontal lines */
function fillWithLines(ctx: MapPixelContext): void {
    for (let y = 0; y < ctx.height; y++) {
        ctx.drawLine(0, y, ctx.width, y); // a line leaves out its end point, here the first column outside
    }
}

describe('MapPixelContext.drawIcon', () => {
    // The real unit has whole pixels only. The aircraft diamond is rows 1 to 5 and columns 0 to 4 of its 7-pixel high,
    // 6-pixel wide cell, so centered on (5, 5) it covers display rows 3 to 7 and columns 3 to 7 (#446), each stroke one
    // pixel high.
    it('draws a symbol on whole display pixels, with its middle row on the center', () => {
        const ctx = map(11, 11);
        ctx.drawIcon(5, 5, '$');

        expect(ctx.grid.rows()).toEqual([
            '...........',
            '...........',
            '...........',
            '.....#.....',
            '....###....',
            '...#####...',
            '....###....',
            '.....#.....',
            '...........',
            '...........',
            '...........',
        ]);
    });

    // Two digits take columns 0 to 4 and 6 to 10 of their two cells: the gap between them goes on the center (#446)
    it('centers a symbol of two characters on the gap between them', () => {
        const ctx = map(15, 9);
        ctx.drawIcon(7, 4, '25');

        expect(ctx.grid.rows()).toEqual([
            '...............',
            '...###..#####..',
            '..#...#.#......',
            '......#.#......',
            '.....#..####...',
            '....#.......#..',
            '...#........#..',
            '..#####.####...',
            '...............',
        ]);
    });

    // The KLN 89 trainer, 2026-12-08, section 3: every symbol is drawn over the lines with a one-dot dark border, so a
    // line stops one pixel short of a waypoint square. The KLN 90B's waypoint square "@" is 3 by 3 around its center
    it('a line ends one pixel short of a symbol (the trainer, 2026-12-08)', () => {
        const ctx = map(16, 9);
        ctx.drawLine(0, 4, 12, 4); // columns 0 to 11
        ctx.drawIcon(12, 4, '@');

        expect(ctx.grid.rows()).toEqual([
            '................',
            '................',
            '................',
            '...........###..',
            '##########.###..',
            '...........###..',
            '................',
            '................',
            '................',
        ]);
    });

    // The trainer, 2026-12-08, section 3: the ring of the diamond follows its outline. The design of session 12, 6.2:
    // a symbol darkens its lit pixels grown by one in all eight directions, not a box
    it('the ring follows the diamond\'s shape (the trainer, 2026-12-08)', () => {
        const ctx = map(11, 11);
        fillWithLines(ctx);
        ctx.drawIcon(5, 5, '$');

        expect(ctx.grid.rows()).toEqual([
            '###########',
            '###########',
            '####...####',
            '###..#..###',
            '##..###..##',
            '##.#####.##',
            '##..###..##',
            '###..#..###',
            '####...####',
            '###########',
            '###########',
        ]);
    });

    // The design of session 12, 6.2: a symbol occupies the box of its lit pixels, so that a later label does not go
    // over it; its ring is not occupied
    it('occupies the box of its lit pixels, not its ring (a call of the design)', () => {
        const ctx = map(11, 11);
        ctx.drawIcon(5, 5, '$');

        expect(ctx.grid.isFree(3, 3, 5, 5)).toBe(false);
        expect(ctx.grid.isFree(3, 3, 1, 1)).toBe(false); // a dark corner of the diamond's box
        expect(ctx.grid.isFree(2, 2, 7, 1)).toBe(true);
        expect(ctx.grid.isFree(2, 3, 1, 5)).toBe(true);
        expect(ctx.grid.isFree(8, 3, 1, 5)).toBe(true);
        expect(ctx.grid.isFree(2, 8, 7, 1)).toBe(true);
    });
});

/**
 * The KLN 89 trainer, 2026-12-08 (report-session-12-nav4.md, F1, dumps L5 and L6), on the KLN 90B's glyphs: the label
 * faces away from the reference point; on the right its first lit column is the symbol's rightmost lit column + 2, on
 * the left its last lit column the symbol's leftmost lit column - 1, above its bottom lit row the symbol's top lit row
 * - 2, below its top lit row the symbol's bottom lit row + 2. The waypoint square "@" around (cx, cy) lights cx - 1 to
 * cx + 1; the label "AB" lights 11 columns (A, a blank column, B) and 7 rows.
 */
describe('MapPixelContext.drawLabel', () => {
    const REF = 30;

    function labelAt(cx: number, cy: number, text = 'AB'): number[] | null {
        const ctx = map(60, 60);
        ctx.drawIcon(cx, cy, '@');
        ctx.drawLabel(cx, cy, text, REF, REF, '@');
        // The label's pixels: everything lit but the square
        for (let y = cy - 1; y <= cy + 1; y++) {
            for (let x = cx - 1; x <= cx + 1; x++) {
                ctx.grid.darken(x, y);
            }
        }
        return litBounds(ctx, 0, 0, 59, 59);
    }

    // F1 and L6, on the KLN 90B's glyphs (both units place their labels so, the maintainer, 2026-12-08)
    it('puts the label up-right of a symbol above and right of the reference', () => {
        expect(labelAt(40, 20)).toEqual([43, 11, 53, 17]);
    });

    // L6: the label's first LIT column is two right of the square's last. The map's 1 lights columns 1 to 3 of its
    // picture, the H columns 1 to 4, so such a label is placed by its first lit column, not by the picture's edge
    it('starts a label up-right at its first lit pixel, also one beginning with 1 (the trainer, 2026-12-08, L6)', () => {
        expect(labelAt(40, 20, '1A')).toEqual([43, 11, 52, 17]); // the 1's stem to the A's right column
        expect(labelAt(40, 20, 'H1')).toEqual([43, 11, 51, 17]); // the H starts in column 1 of its picture too
    });

    // F1 and section 4 of the report
    it('puts the label up-left of a symbol above and left of it', () => {
        expect(labelAt(20, 20)).toEqual([8, 11, 18, 17]);
    });

    // F1 and L5
    it('puts the label down-left of a symbol level with it and left of it', () => {
        expect(labelAt(20, 30)).toEqual([8, 33, 18, 39]);
    });

    // F1
    it('puts the label down-right of a symbol below it on its column', () => {
        expect(labelAt(30, 40)).toEqual([33, 43, 43, 49]);
    });

    // A runway's end on APT 3 and Super NAV 5 has no symbol: its point is the box (a call of the design)
    it('keeps a label without a symbol at the same distances from its point (a call of the design)', () => {
        const ctx = map(60, 60);
        ctx.drawLabel(40, 20, 'AB', REF, REF);

        expect(litBounds(ctx, 0, 0, 59, 59)).toEqual([42, 12, 52, 18]);
    });

    // F1: two waypoints that both wanted up-right; the later one's label went up-left
    it('a later label flips away from an earlier one when the other side is free', () => {
        const ctx = map(60, 60);
        ctx.drawIcon(40, 20, '@');
        ctx.drawLabel(40, 20, 'AB', REF, REF, '@'); // columns 43 to 53, rows 11 to 17
        ctx.drawIcon(34, 20, '@');
        ctx.drawLabel(34, 20, 'B', REF, REF, '@'); // up-right would be columns 37 to 41, cleared 36 to 42

        // The B on the left: its last lit column 32, one left of the square's 33
        expect(litBounds(ctx, 36, 10, 41, 18)).toBeNull();
        expect(litBounds(ctx, 0, 0, 32, 59)).toEqual([28, 11, 32, 17]);
    });

    // F1, one reading (A at -7, +4 went up-right, its up-left box across its incoming leg): a line counts as drawn
    // before the label. A call of the design from that one reading
    it('a label flips away from a line in its corner (a call of the design from one trainer reading)', () => {
        const ctx = map(60, 60);
        ctx.drawLine(45, 14, 50, 14);
        ctx.drawIcon(40, 20, '@');
        ctx.drawLabel(40, 20, 'AB', REF, REF, '@');

        expect(litBounds(ctx, 0, 0, 38, 59)).toEqual([28, 11, 38, 17]);
    });

    // The trainer, 2026-12-08, section 4: a label is drawn with a one-dot dark box around its glyphs that erases what
    // was drawn before, so the later label wins and cuts the earlier one
    it('a later label cuts an earlier one (the trainer, 2026-12-08)', () => {
        const ctx = map(60, 30);
        // The reference at the bottom left: every label wants up-right
        ctx.drawIcon(10, 20, '@');
        ctx.drawLabel(10, 20, 'AAA', 0, 29, '@'); // columns 13 to 29, rows 11 to 17
        ctx.drawIcon(14, 24, '@');
        // Up-left, its box would lie over the first square and label too: it stays up-right, columns 17 to 21, rows 15 to
        // 21, and clears columns 16 to 22, rows 14 to 22
        ctx.drawLabel(14, 24, 'B', 0, 29, '@');

        expect(ctx.grid.rows().slice(10, 23).map(row => row.slice(12, 31))).toEqual([
            '...................',
            '..###...###...###..',
            '.#...#.#...#.#...#.',
            '.#...#.#...#.#...#.',
            '.###.......#.#####.', // rows 14 to 17 of the A's cut in columns 16 to 22
            '.#...####..#.#...#.',
            '.#...#...#.#.#...#.',
            '.#...#...#.#.#...#.',
            '.....####..........',
            '.....#...#.........',
            '.....#...#.........',
            '.....####..........',
            '...................',
        ]);
    });

    // The trainer, 2026-12-08, section 4: a label running off the map is clipped, not moved and not dropped
    it('clips a label at every edge (the trainer, 2026-12-08)', () => {
        const ctx = map(30, 20);
        ctx.drawLabel(25, 3, 'AB', 15, 10); // up-right: columns 27 to 37, rows -5 to 1: the A's bottom rows
        ctx.drawLabel(3, 16, 'AB', 15, 10); // down-left: columns -8 to 2, rows 18 to 24

        expect(ctx.grid.rows()).toEqual([
            '...........................#..',
            '...........................#..',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '..............................',
            '##............................', // the B's top rows, from column -2; the A lies outside
            '..#...........................',
        ]);
    });
});

/**
 * The pixels of a line by the textbook's Bresenham (Wikipedia, "Bresenham's line algorithm", all cases), walked step
 * by step from its first point and without its last, as MapPixelContext draws its lines, kept to a map of width x
 * height pixels. Dashes: a counter that runs over every step of every dashed line, lit for 4 steps of 6.
 */
function textbookLine(x0: number, y0: number, x1: number, y1: number, width: number, height: number,
                      dash: { count: number } | null = null): string[] {
    const pixels: string[] = [];
    const plot = (x: number, y: number) => {
        if (dash !== null) {
            dash.count = (dash.count + 1) % 6;
            if (dash.count > 3) return;
        }
        if (x >= 0 && x < width && y >= 0 && y < height) pixels.push(`${x},${y}`);
    };
    if (Math.abs(y1 - y0) < Math.abs(x1 - x0)) {
        if (x0 > x1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
        const dx = x1 - x0, dy = Math.abs(y1 - y0), yi = y1 < y0 ? -1 : 1;
        let D = 2 * dy - dx, y = y0;
        for (let x = x0; x < x1; x++) {
            plot(x, y);
            if (D > 0) { y += yi; D += 2 * (dy - dx); } else { D += 2 * dy; }
        }
    } else {
        if (y0 > y1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
        const dx = Math.abs(x1 - x0), dy = y1 - y0, xi = x1 < x0 ? -1 : 1;
        let D = 2 * dx - dy, x = x0;
        for (let y = y0; y < y1; y++) {
            plot(x, y);
            if (D > 0) { x += xi; D += 2 * (dx - dy); } else { D += 2 * dx; }
        }
    }
    return pixels;
}

/** The lit pixels of a map as "x,y", sorted */
const litPixels = (ctx: MapPixelContext): string[] => {
    const lit: string[] = [];
    ctx.grid.rows().forEach((row, y) => [...row].forEach((c, x) => c === '#' && lit.push(`${x},${y}`)));
    return lit.sort();
};

describe('MapPixelContext.drawLine', () => {
    // A leg to a waypoint far off the map at a small range: only the part on the map is walked (a call of the design:
    // the tick cost of the root CLAUDE.md). The pixels on the map are those of the step-by-step walk: the lines of
    // slope 1/2 hit the walk's ties, where it keeps its row
    it('a line to a point far off the map plots only inside, in under 1 ms (a call of the design)', () => {
        const W = 99, H = 78;
        const far = 99 * 1000;
        const lines = [
            [49, 39, 49 + far, 39 + far / 2], // a slope of 1/2 from the center to the right and down
            [49, 39, 49 - far, 39 - far / 2], // the same line the other way, walked from its far end
            [-far, -far / 3 + 7, 60, 7], // from far left, slope 1/3
            [20, 30, 20 + 1234, 30 - far], // steep, to far above, walked from its far end
            [-far, 80 + far * 2 / 3, 98, 11], // steep, from far below left
            [-far, 40, far, 40], // across the whole map
            [20, 30, 20 - 1234, 31 + far], // steep, from the map to far below
            [5, 5, 90, 70], // on the map
        ];
        for (const [x0, y0, x1, y1] of lines) {
            const ctx = map(W, H);
            ctx.drawLine(x0, y0, x1, y1);
            expect(litPixels(ctx)).toEqual(textbookLine(x0, y0, x1, y1, W, H).sort());
        }

        // The dashes run on over the steps off the map, as the walk would count them: every far line, then one on the
        // map, which shows where the count stands after the steep line to far below (its 98 953 steps off the map are
        // not a multiple of the 6 of a dash)
        const dashed = map(W, H);
        const dash = {count: 0};
        const expected: string[] = [];
        for (const [x0, y0, x1, y1] of [...lines.slice(0, 5), lines[6], lines[7]]) {
            dashed.drawLine(x0, y0, x1, y1, true);
            expected.push(...textbookLine(x0, y0, x1, y1, W, H, dash));
        }
        expect(litPixels(dashed)).toEqual([...new Set(expected)].sort());

        // Only the map's pixels are walked
        const plots = vi.spyOn(PixelGrid.prototype, 'plot');
        const fresh = map(W, H);
        const start = performance.now();
        for (let i = 0; i < 10; i++) {
            fresh.drawLine(49, 39, 49 + far, 39 + far / 2);
            fresh.drawLine(-far, -far, 49, 39);
            fresh.drawLine(20, 30, 20 - 1234, 31 + far);
        }
        const perLine = (performance.now() - start) / 30;
        expect(plots.mock.calls.length / 30).toBeLessThanOrEqual(W);
        plots.mockRestore();
        expect(perLine).toBeLessThan(1);
    });
});

describe('MapPixelContext.paint', () => {
    /** A 2D context with spies on what paint calls */
    function fakeCanvas() {
        return {clearRect: vi.fn(), fillRect: vi.fn(), fillStyle: ''};
    }

    // The design of session 12, 6.3: the canvas is painted only when the grid differs from the grid painted last, a
    // clear and one square of ZOOM_FACTOR canvas pixels per lit pixel, in the display's green
    it('paints only when the grid changed (a call of the design)', () => {
        const ctx = map(11, 11);
        const painter = new BlockPainter(ZOOM_FACTOR, '#00D109');
        const canvas = fakeCanvas();
        const draw = () => {
            ctx.reset();
            ctx.drawIcon(5, 5, '$');
        };

        draw();
        expect(ctx.paint(canvas as unknown as CanvasRenderingContext2D, painter)).toBe(true);
        draw();
        expect(ctx.paint(canvas as unknown as CanvasRenderingContext2D, painter)).toBe(false);

        expect(canvas.clearRect.mock.calls).toEqual([[0, 0, 11 * ZOOM_FACTOR, 11 * ZOOM_FACTOR]]);
        expect(canvas.fillRect).toHaveBeenCalledTimes(13); // the 13 pixels of the diamond
        expect(canvas.fillRect).toHaveBeenCalledWith(5 * ZOOM_FACTOR, 3 * ZOOM_FACTOR, ZOOM_FACTOR, ZOOM_FACTOR);
        expect(canvas.fillStyle).toBe('#00D109');

        ctx.reset();
        ctx.drawIcon(6, 5, '$');
        expect(ctx.paint(canvas as unknown as CanvasRenderingContext2D, painter)).toBe(true);
        expect(canvas.clearRect).toHaveBeenCalledTimes(2);
        expect(canvas.fillRect).toHaveBeenCalledTimes(26);
    });
});

// APT 3 draws no aircraft: its labels face away from the middle pixel of its map, column 49 and row 39 of 99 x 78, the
// default reference of the drawing context (a call of the design of session 12, 6.2). The rule is the trainer's
// (F1): right on the reference's column, up one row above it
describe('CoordinateMapDrawContext.drawLabel', () => {
    /** The lit box of the label A of a point that projects onto the pixel (x, y) of a 99 x 78 map */
    function labelOfPixel(x: number, y: number): number[] | null {
        const ctx = map(99, 78);
        const projection = new MapProjection(99, 78);
        projection.set({target: new GeoPoint(47, 8), range: 0.0001, rotation: 0});
        const coord = projection.invert(new Float64Array([x, y]), new GeoPoint(0, 0));
        new CoordinateMapDrawContext(ctx, projection).drawLabel(coord, 'A');
        return litBounds(ctx, 0, 0, 98, 77);
    }

    it('faces the labels away from the middle pixel of the map until a reference is set (APT 3, a call of the design)', () => {
        expect(labelOfPixel(49, 20)).toEqual([51, 12, 55, 18]); // on the middle column: right
        expect(labelOfPixel(48, 20)).toEqual([43, 12, 47, 18]); // one column left of it: left
        expect(labelOfPixel(60, 38)).toEqual([62, 30, 66, 36]); // one row above the middle row: up
        expect(labelOfPixel(60, 39)).toEqual([62, 41, 66, 47]); // on the middle row: down
    });
});
