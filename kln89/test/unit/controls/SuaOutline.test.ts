import {describe, expect, it} from 'vitest';
import {BoundaryType, LodBoundary, MapProjection} from '@microsoft/msfs-sdk';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {mulberry32} from '@klncore/testing/sim/random';
import {AirspaceArea} from '@klncore/data/navdata/AirspaceAreas';
import {BoundaryUtils} from '@klncore/data/navdata/BoundaryUtils';
import {MapPixelContext} from '@klncore/map/MapDrawContext';
import {PixelGrid} from '@klncore/map/PixelGrid';
import {plotAreaOutline} from '../../../src/controls/map/SuaOutline';
import {NAV4_HEIGHT, NAV4_WIDTH, nav4Projection} from '../../../src/data/Nav4Geometry';

/*
 * The outline of a special use airspace on NAV 4 (KLN 89 3-44), pixel by pixel. What it must light is computed here from
 * the rule, one pixel at a time: a pixel is filled when its center lies inside a sector, by the even-odd rule over all rings
 * of the sector, and a filled pixel is lit when a neighbor inside the map is not filled.
 */

/** A point in map pixels: [column, row] */
type Pixel = [number, number];

/** Takes the longitude as the column and the latitude as the row, so that a shape can be placed exactly on the pixels' centers */
const PIXELS = {
    project: (point: { lat: number, lon: number }, out: Float64Array) => {
        out[0] = point.lon;
        out[1] = point.lat;
        return out;
    },
} as unknown as MapProjection;

/** A sector of the rings, each given by its corners in pixels and closed here */
function sector(rings: Pixel[][]): LodBoundary {
    const parts = rings.map(ring => new LodBoundary(airspace('AREA', BoundaryType.ClassB, ring.map(([x, y]): [number, number] => [y, x]))));
    return {...parts[0], lods: [parts.flatMap(part => part.lods[0])]} as unknown as LodBoundary;
}

function area(...sectors: LodBoundary[]): AirspaceArea {
    return {key: 'AREA', name: 'AREA', type: BoundaryType.ClassB, sectors};
}

/** The rings of a sector in map pixels */
function projectedRings(boundary: LodBoundary, projection: MapProjection): Pixel[][] {
    return BoundaryUtils.rings(boundary).map(ring => ring.map((point): Pixel => {
        const out = projection.project(point, new Float64Array(2));
        return [out[0], out[1]];
    }));
}

/** The edges of the rings, each from one corner to the next */
const edgesOf = (rings: Pixel[][]) => rings.flatMap(ring => ring.slice(1).map((to, i): [Pixel, Pixel] => [ring[i], to]));

/**
 * Whether the center of the pixel lies inside the rings: an odd number of edges pass left of it on its row. An edge
 * counts on the rows from its upper end to just before its lower one. A center on a counted edge is inside
 */
function isFilled(edges: [Pixel, Pixel][], x: number, y: number): boolean {
    let left = 0;
    for (const [from, to] of edges) {
        const [upper, lower] = from[1] <= to[1] ? [from, to] : [to, from];
        if (upper[1] <= y && y < lower[1]) {
            //Positive: the center lies right of the edge
            const side = (x - upper[0]) * (lower[1] - upper[1]) - (y - upper[1]) * (lower[0] - upper[0]);
            if (side === 0) {
                return true;
            }
            left += side > 0 ? 1 : 0;
        }
    }
    return left % 2 === 1;
}

/** The rows of the map with the outline of the area, by the rule */
function expectedRows(outlined: AirspaceArea, projection: MapProjection): string[] {
    const sectors = outlined.sectors.map(boundary => edgesOf(projectedRings(boundary, projection)));
    const filled: boolean[][] = [];
    for (let y = 0; y < NAV4_HEIGHT; y++) {
        filled.push(Array.from({length: NAV4_WIDTH}, (_, x) => sectors.some(edges => isFilled(edges, x, y))));
    }
    return filled.map((row, y) => row.map((isInside, x) => {
        const neighbors = [filled[y][x - 1], filled[y][x + 1], filled[y - 1]?.[x], filled[y + 1]?.[x]];
        return isInside && neighbors.includes(false) ? '#' : '.';
    }).join(''));
}

/** The rows of the map after plotAreaOutline */
function plottedRows(outlined: AirspaceArea, projection: MapProjection): string[] {
    const grid = new PixelGrid(NAV4_WIDTH, NAV4_HEIGHT);
    plotAreaOutline({grid} as MapPixelContext, outlined, projection, new PixelGrid(NAV4_WIDTH, NAV4_HEIGHT));
    return grid.rows();
}

const lit = (rows: string[]) => rows.join('').split('#').length - 1;
const isOnMap = ([x, y]: Pixel) => x >= 0 && x <= NAV4_WIDTH - 1 && y >= 0 && y <= NAV4_HEIGHT - 1;

/** The most edges of the rings that cross one row */
function mostCrossings(rings: Pixel[][]): number {
    const edges = edgesOf(rings);
    let most = 0;
    for (let y = 0; y < NAV4_HEIGHT; y++) {
        most = Math.max(most, edges.filter(([[, a], [, b]]) => Math.min(a, b) <= y && y < Math.max(a, b)).length);
    }
    return most;
}

/** What a shape must have, so that the table below really holds the cases it names */
const CASES = {
    'an edge that ends on a row': rings => edgesOf(rings).some(([a, b]) => a[1] !== b[1] && isOnMap(b) && Number.isInteger(b[1])),
    'a corner that turns back on a row, from above and from below': rings => [-1, 1].every(side => rings.some(ring => edgesOf([ring]).some(([from, [, y]], i, edges) =>
        Number.isInteger(y) && (from[1] - y) * side > 0 && (edges[(i + 1) % edges.length][1][1] - y) * side > 0))),
    'a horizontal edge on a row': rings => edgesOf(rings).some(([a, b]) => a[1] === b[1] && Number.isInteger(a[1]) && isOnMap(a) && isOnMap(b)),
    'a horizontal edge between two rows': rings => edgesOf(rings).some(([a, b]) => a[1] === b[1] && !Number.isInteger(a[1]) && isOnMap(a) && isOnMap(b)),
    'a corner between two rows': rings => rings.flat().some(point => isOnMap(point) && !Number.isInteger(point[1])),
    'an edge that crosses no row': rings => edgesOf(rings).some(([a, b]) => a[1] !== b[1] && Math.floor(a[1]) === Math.floor(b[1]) && !Number.isInteger(a[1]) && !Number.isInteger(b[1])),
    'several rings': rings => rings.length > 1,
    'a ring partly outside the map': rings => rings.some(ring => ring.some(isOnMap) && !ring.every(isOnMap)),
    'a ring above the map': rings => rings.some(ring => ring.every(([, y]) => y < 0)),
    'a ring below the map': rings => rings.some(ring => ring.every(([, y]) => y > NAV4_HEIGHT - 1)),
    'a ring beside the map, on both sides': rings => rings.some(ring => ring.every(([x]) => x < 0)) && rings.some(ring => ring.every(([x]) => x > NAV4_WIDTH - 1)),
    'more edges on a row than the buffer starts with': rings => mostCrossings(rings) > 16,
    'more corners than the buffer starts with': rings => rings.flat().length > 256,
} satisfies Record<string, (rings: Pixel[][]) => boolean>;

/** A ring of teeth that hang from the row `top`, each crossing the rows below it twice */
function comb(teeth: number, left: number, top: number, bottom: number): Pixel[] {
    const ring: Pixel[] = [[left, top]];
    for (let i = teeth - 1; i >= 0; i--) {
        ring.push([left + 2.5 * i + 2, top + 0.25], [left + 2.5 * i + 1, bottom], [left + 2.5 * i + 0.25, top + 0.5]);
    }
    return ring;
}

/** A circle as a polygon */
const circle = (corners: number, x: number, y: number, radius: number) => Array.from({length: corners}, (_, i): Pixel =>
    [x + radius * Math.cos(i * 2 * Math.PI / corners), y + radius * Math.sin(i * 2 * Math.PI / corners)]);

const box = (left: number, top: number, right: number, bottom: number): Pixel[] => [[left, top], [right, top], [right, bottom], [left, bottom]];

/** Shapes in pixels: a name, the rings of each sector, and the cases they reach */
const SHAPES: [string, Pixel[][][], (keyof typeof CASES)[]][] = [
    ['a box on the centers of the pixels', [[box(10, 5, 30, 20)]], ['an edge that ends on a row', 'a horizontal edge on a row']],
    ['a box between the centers', [[box(10.5, 5.5, 30.25, 20.75)]], ['a horizontal edge between two rows', 'a corner between two rows']],
    ['a diamond with its corners on the centers', [[[[40, 4], [52, 16], [40, 28], [28, 16]]]],
        ['an edge that ends on a row', 'a corner that turns back on a row, from above and from below']],
    ['a star whose corners lie between the rows', [[[[50, 2.25], [55.5, 30.5], [35.25, 12.75], [64.75, 12.5], [44.5, 30.25]]]],
        ['a corner between two rows', 'an edge that crosses no row']],
    ['a step on one row and one between two', [[[[20, 6], [35, 6], [35, 14], [50, 14], [50, 22.5], [70, 22.5], [70, 33], [20, 33]]]],
        ['a horizontal edge on a row', 'a horizontal edge between two rows', 'an edge that ends on a row']],
    ['an area with a hole and a part of its own', [[box(10.5, 3.5, 60.5, 35.5), box(20, 10, 40, 25), box(75.5, 8, 90, 30)]], ['several rings']],
    ['rings that reach over each edge of the map', [[
        box(-20, 10.5, 15, 20.5), box(100.5, 12, 130, 22), [[40, -15], [55.5, 8], [30.5, 6]], [[60, 31], [75, 60], [45.25, 50]],
    ]], ['a ring partly outside the map', 'several rings']],
    ['a ring on the map among rings outside it', [[
        box(20, -30, 60, -2), box(20, 42, 60, 70), box(-50, 5, -3, 30), box(114, 5, 150, 30), box(50, 12, 62.5, 24.5),
    ]], ['a ring above the map', 'a ring below the map', 'a ring beside the map, on both sides']],
    ['two sectors side by side and one apart', [[box(10.5, 5, 30.5, 20)], [box(30.5, 5, 48, 26.5)], [box(80, 8, 95, 18)]], []],
    ['a comb of many teeth', [[comb(40, 5, 3, 34.5)]], ['more edges on a row than the buffer starts with']],
    ['a circle of many corners', [[circle(700, 55.3, 19.6, 15.2)]], ['more corners than the buffer starts with']],
];

describe('the outline of a special use airspace (#699)', () => {
    it.each(SHAPES)('lights the border of the pixels whose centers lie inside: %s', (_, sectors, cases) => {
        const outlined = area(...sectors.map(sector));
        const rings = outlined.sectors.flatMap(boundary => projectedRings(boundary, PIXELS));
        expect(rings).toHaveLength(sectors.flat().length);
        for (const name of cases) {
            expect(CASES[name](rings), name).toBe(true);
        }

        const expected = expectedRows(outlined, PIXELS);
        expect(lit(expected)).toBeGreaterThan(0);
        expect(plottedRows(outlined, PIXELS)).toEqual(expected);
    });

    it('has a shape for every case', () => {
        expect(new Set(SHAPES.flatMap(([, , cases]) => cases))).toEqual(new Set(Object.keys(CASES)));
    });

    // The rule by hand, for the expectation of the other tests: the lower edge of a box on a row is not filled, its sides are
    it('fills a box on the centers of the pixels up to its lower edge, its sides included', () => {
        const outlined = area(sector([box(2, 1, 6, 4)]));
        for (const rows of [plottedRows(outlined, PIXELS), expectedRows(outlined, PIXELS)]) {
            expect(rows.slice(0, 6).map(row => row.substring(0, 8))).toEqual(['........', '..#####.', '..#...#.', '..#####.', '........', '........']);
            expect(lit(rows)).toBe(12);
        }
    });

    it('lights nothing for an area around the whole map, nor for one outside it', () => {
        expect(lit(plottedRows(area(sector([box(-10, -10, 130, 60)])), PIXELS))).toBe(0);
        expect(lit(plottedRows(area(sector([box(-40, -30, -5, -4)])), PIXELS))).toBe(0);
    });

    it('draws an area across the date line', () => {
        const projection = new MapProjection(NAV4_WIDTH, NAV4_HEIGHT);
        nav4Projection(projection, {lat: 10, lon: 179.9}, 60, false, 30);
        const outlined = area(new LodBoundary(airspace('AREA', BoundaryType.ClassB, [[9.7, 179.4], [10.4, 179.6], [10.5, -179.5], [9.6, -179.7]])));
        const [ring] = projectedRings(outlined.sectors[0], projection);
        expect(ring.every(isOnMap)).toBe(true);

        const expected = expectedRows(outlined, projection);
        expect(lit(expected)).toBeGreaterThan(40);
        expect(plottedRows(outlined, projection)).toEqual(expected);
    });

    // Rings that cross themselves and each other, with corners on, between and far off the rows
    it('follows the rule for random polygons', () => {
        const random = mulberry32(699);
        const coordinate = (size: number) => {
            const value = random() * size * 1.5 - size * 0.25;
            return random() < 0.3 ? Math.round(value) : value;
        };
        let drawn = 0;
        for (let n = 0; n < 150; n++) {
            const outlined = area(...Array.from({length: 1 + Math.floor(random() * 3)}, () =>
                sector(Array.from({length: 1 + Math.floor(random() * 3)}, () =>
                    Array.from({length: 3 + Math.floor(random() * 12)}, (): Pixel => [coordinate(NAV4_WIDTH), coordinate(NAV4_HEIGHT)])))));
            const expected = expectedRows(outlined, PIXELS);
            expect(plottedRows(outlined, PIXELS), `polygon ${n}`).toEqual(expected);
            drawn += lit(expected) > 0 ? 1 : 0;
        }
        expect(drawn).toBeGreaterThan(140);
    });
});
