import {describe, expect, it, vi} from 'vitest';
import {GeoPoint, MapProjection} from '@microsoft/msfs-sdk';
import {CoordinateMapDrawContext, MapPixelContext, MapPixelPainter} from '../../../src/map/MapDrawContext';
import {MapGlyphs} from '../../../src/map/MapGlyphs';
import {PixelGrid} from '../../../src/map/PixelGrid';

/**
 * A glyph table of the test's own, not a unit's: pictures of 6 by 7 pixels. "@" is a 3 by 3 square in columns 1 to 3 and
 * rows 2 to 4 of its picture (so it sits on its center, as the KLN 90B's waypoint square does), "L" a block of 3 columns
 * and all 7 rows. "W" is the same block with an advance of 3.5 pixels, so that a label of several characters has a
 * fractional advance.
 */
const TABLE = [
    'U+0040 at test', '......', '......', '.###..', '.###..', '.###..', '......', '......', '',
    'U+0057 W test advance=3.5', '.###..', '.###..', '.###..', '.###..', '.###..', '.###..', '.###..', '',
    'U+004C L test', '.###..', '.###..', '.###..', '.###..', '.###..', '.###..', '.###..', '',
].join("\n");

const GLYPHS = new MapGlyphs(TABLE, {labelTop: 0, labelHeight: 7, pictureRows: 7, evidence: ['test']});

/** A map of width x height pixels with the test's glyphs and no shortening of flight plan lines */
function map(width: number, height: number, shorten = 0): MapPixelContext {
    return new MapPixelContext(new PixelGrid(width, height), GLYPHS, {shorten});
}

/** The box [left, top, right, bottom] of the lit pixels of the grid; null when none is lit */
function litBounds(ctx: MapPixelContext): number[] | null {
    let box: number[] | null = null;
    for (let y = 0; y < ctx.height; y++) {
        for (let x = 0; x < ctx.width; x++) {
            if (ctx.grid.isLit(x, y)) {
                box = box === null ? [x, y, x, y] : [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
            }
        }
    }
    return box;
}

describe('MapPixelContext symbols and labels (the test\'s own glyphs, a call of the design of session 12)', () => {
    it('draws a symbol on whole pixels, its middle row on the center', () => {
        const ctx = map(9, 9);
        ctx.drawIcon(4, 4, '@');

        expect(ctx.grid.rows()).toEqual([
            '.........',
            '.........',
            '.........',
            '...###...',
            '...###...',
            '...###...',
            '.........',
            '.........',
            '.........',
        ]);
    });

    it('a line ends one pixel short of a symbol', () => {
        const ctx = map(14, 9);
        ctx.drawLine(0, 4, 10, 4); // columns 0 to 9
        ctx.drawIcon(10, 4, '@');

        expect(ctx.grid.rows()[4]).toBe('########.###..');
    });

    it('puts a label up-right of a symbol above and right of the reference, two columns from it', () => {
        const ctx = map(40, 40);
        ctx.drawIcon(10, 20, '@');
        ctx.drawLabel(10, 20, 'L', 0, 39, '@');
        for (let y = 19; y <= 21; y++) {
            for (let x = 9; x <= 11; x++) {
                ctx.grid.darken(x, y);
            }
        }

        // The square lit columns 9 to 11 and rows 19 to 21: the label's first lit column is 13 and its last row 17
        expect(litBounds(ctx)).toEqual([13, 11, 15, 17]);
    });

    it('keeps a label without a symbol two pixels from its point', () => {
        const ctx = map(40, 40);
        ctx.drawLabel(10, 20, 'L', 0, 39);

        expect(litBounds(ctx)).toEqual([12, 12, 14, 18]);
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

describe('MapPixelContext.drawLabel outline and occupied box (the test\'s own glyphs, a call of the design of session 12)', () => {
    // The label's point (10, 20) with the reference below left: the label of "L" lights columns 12 to 14, rows 12 to 18
    it('darkens a pixel one outside the label on every side, and no more', () => {
        const ctx = map(40, 40);
        for (const y of [10, 11, 19, 20]) {
            ctx.drawLine(0, y, 40, y);
        }
        for (const x of [10, 11, 15, 16]) {
            ctx.drawLine(x, 0, x, 40);
        }
        ctx.drawLabel(10, 20, 'L', 0, 39);

        // At column 13 and row 15 the lines cross the label's rows and columns only at their ends
        expect([ctx.grid.isLit(13, 10), ctx.grid.isLit(13, 11), ctx.grid.isLit(13, 19), ctx.grid.isLit(13, 20)])
            .toEqual([true, false, false, true]);
        expect([ctx.grid.isLit(10, 15), ctx.grid.isLit(11, 15), ctx.grid.isLit(15, 15), ctx.grid.isLit(16, 15)])
            .toEqual([true, false, false, true]);
    });

    // The first label occupies its lit box grown by one pixel: columns 11 to 15, rows 11 to 19. The second point's
    // up-right label would clear columns 11 to 15 and rows 19 to 27: it touches the first one's ring only, and flips left
    it('a later label flips away from the grown box of an earlier one, not only its lit pixels', () => {
        const ctx = map(40, 40);
        ctx.drawLabel(10, 20, 'L', 0, 39);
        ctx.drawLabel(10, 28, 'L', 0, 39);

        expect(litBounds(ctx)).toEqual([7, 12, 14, 26]);
        expect([ctx.grid.isLit(8, 23), ctx.grid.isLit(13, 23)]).toEqual([true, false]); // the second label's columns 7 to 9
    });

    it('measures a label of several characters by their advances, a fractional one floored at each origin', () => {
        const ctx = map(40, 40);
        ctx.drawLabel(10, 20, 'LWL', 0, 39);

        // L from column 6 on its first lit 1: origins 0, 6 and floor(9.5) = 9; lit columns 1 to 3, 7 to 9 and 10 to 12
        expect(litBounds(ctx)).toEqual([12, 12, 23, 18]);
    });
});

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
    // The design of session 12, 6.3: the canvas is painted only when the grid differs from the grid painted last
    it('paints through the painter only when the grid changed (a call of the design)', () => {
        const ctx = map(9, 9);
        const painter: MapPixelPainter = {paint: vi.fn()};
        const canvas = {} as CanvasRenderingContext2D;
        const draw = () => {
            ctx.reset();
            ctx.drawIcon(4, 4, '@');
        };

        draw();
        expect(ctx.paint(canvas, painter)).toBe(true);
        draw();
        expect(ctx.paint(canvas, painter)).toBe(false);
        expect(painter.paint).toHaveBeenCalledTimes(1);
        expect(painter.paint).toHaveBeenCalledWith(canvas, ctx.grid);

        ctx.reset();
        ctx.drawIcon(5, 4, '@');
        expect(ctx.paint(canvas, painter)).toBe(true);
        expect(painter.paint).toHaveBeenCalledTimes(2);
    });

    it('calls onFill when the page has drawn the whole map', () => {
        const onFill = vi.fn();
        const ctx = new MapPixelContext(new PixelGrid(5, 5), GLYPHS, {shorten: 0, onFill});
        ctx.fill();

        expect(onFill).toHaveBeenCalledTimes(1);
    });
});

describe('CoordinateMapDrawContext', () => {
    /** A flight plan line from pixel (3, 5) to pixel (endX, 5) of a 30 by 11 map, drawn with this shortening */
    function flightplanRow(shorten: number, endX = 26): string {
        const ctx = map(30, 11, shorten);
        const projection = new MapProjection(30, 11);
        projection.set({target: new GeoPoint(47, 8), range: 0.0001, rotation: 0});
        const from = projection.invert(new Float64Array([3, 5]), new GeoPoint(0, 0));
        const to = projection.invert(new Float64Array([endX, 5]), new GeoPoint(0, 0));
        new CoordinateMapDrawContext(ctx, projection).drawFlightplanLine(from, to);
        return ctx.grid.rows()[5];
    }

    // The shortening is the unit's option: the KLN 90B stops its flight plan lines short of the waypoints, a unit that
    // passes 0 draws them up to the waypoints
    it('stops a flight plan line short of its waypoints by the unit\'s shorten, not at all with 0 (a call of the design)', () => {
        expect(flightplanRow(4)).toBe('.......' + '#'.repeat(15) + '........');
        expect(flightplanRow(0)).toBe('...' + '#'.repeat(23) + '....');
    });

    // Pins the existing behavior (the rule of the code the KLN 90B had, no manual or trainer reading): a line whose
    // extent is at most twice the shortening in both directions is too short to show anything and is not drawn at all
    it('draws no flight plan line of at most twice the shorten in length, one pixel more draws (pins existing behavior)', () => {
        expect(flightplanRow(4, 10)).toBe('.'.repeat(30)); // 7 pixels long
        expect(flightplanRow(4, 11)).toBe('.'.repeat(30)); // 8 pixels long, twice the shorten
        expect(flightplanRow(4, 12)).toBe('.......#......................'); // 9 pixels long: column 7 only
    });
});
