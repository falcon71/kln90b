/// <reference types="node" />
import {beforeAll, describe, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {LatLonInterface} from '@microsoft/msfs-sdk';
import {MSA, MsaGrid} from '../../../src/services/MSA';
import {msaOf} from '../../../testing/nav/msaGrid';
import {installFakeXhr} from '../../../testing/sim/FakeXhr';
import {MSA_SOURCE} from '../../../tools/msaAsset.mjs';
import {distanceNm, pointFrom} from '../../../testing/flight/geo';

const BASE_PATH = 'html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B';

// The grid comes from klncore/assets, whatever resources folder the fake is given
installFakeXhr({resourcesDir: '.'});

describe('MSA with duplicate waypoints (#8 4cbe2b5)', () => {
    // The grid value is read from the first-degree grid in klncore/assets/msa.json (row 47 + 60, column 8 + 180, in hundreds of feet).
    // It is data the project ships and no manual page states it, so the value is characterization.
    it('(characterization) gives the grid value of the cell around 47.5N 8.5E', async () => {
        const msa = new MSA();
        await msa.init(BASE_PATH);
        expect(msa.getMSA({lat: 47.5, lon: 8.5})).toBe(11800);
    });

    // 3-33: the route's ESA is the highest MSA along the route. A leg between two identical waypoints has no length,
    // so its MSA is the one of the point.
    it('gives the MSA of the point for a leg between two identical waypoints', async () => {
        const msa = new MSA();
        await msa.init(BASE_PATH);
        const p = {lat: 47.5, lon: 8.5};
        expect(msa.getMSAFromTo(p, {...p})).toBe(11800);
    });

    it('gives the MSA of the point for a route that consists of two identical waypoints', async () => {
        const msa = new MSA();
        await msa.init(BASE_PATH);
        const p = {lat: 47.5, lon: 8.5};
        expect(msa.getMSAForRoute([p, {...p}])).toBe(11800);
    });
});

// 3-33: the MSA is the Grid MORA of the one degree by one degree sector around the position, dashed where it is not
// defined; the ESA is the highest sector MSA from the present position to the active waypoint (and on along FPL 0 in
// Leg mode). The project ships its own grid (klncore/assets/msa.json, generated from open data, see MSA.ts), which
// the service reads through FakeXhr. Expected values come from the file, read here with fs, never from the service.

const GRID: MsaGrid = JSON.parse(readFileSync(MSA_SOURCE, 'utf-8'));

/**
 * The file entry of the sector whose south-west corner is (lat, lon), whole degrees. The layout (row 0 = 60S, column 0
 * = 180W) is anchored on geography by the first test below, not taken from MSA.ts.
 */
const sector = (lat: number, lon: number) => GRID.rows[lat + 60][lon + 180] * 100;

let msa: MSA;
beforeAll(async () => {
    msa = new MSA();
    await msa.init(BASE_PATH);
});

describe('MSA.init', () => {
    // The boot shows its error page for a load that fails
    it('rejects when the file cannot be loaded', async () => {
        const missing = class {
            static readonly DONE = 4;
            readonly readyState = 4;
            readonly status = 404;
            readonly responseText = '{}';
            onreadystatechange: (() => void) | null = null;
            open(): void {}
            send(): void {
                this.onreadystatechange!();
            }
        };
        vi.stubGlobal('XMLHttpRequest', missing);
        try {
            await expect(new MSA().init(BASE_PATH)).rejects.toContain('404');
        } finally {
            vi.unstubAllGlobals();
        }
    });
});

describe('MSA grid file (characterization of the shipped data)', () => {
    // Anchors the layout of the file on two summits, independent of the service: the highest sector of the whole grid
    // is the one of Mount Everest (27.99N 86.93E, 29032 ft), and the highest sector of the Andes block around
    // Aconcagua (32.65S 70.01W, 22838 ft) is the one that contains it. 134 rows from 60S, 360 columns from 180W.
    it('has its highest sectors where Everest and Aconcagua are (characterization)', () => {
        expect(GRID.rows.length).toBe(134);
        expect(GRID.rows.every(r => r.length === 360)).toBe(true);
        const max = Math.max(...GRID.rows.flat()) * 100;
        expect(sector(27, 86)).toBe(max);
        expect(max).toBeGreaterThanOrEqual(29032);
        const andes = [-34, -33, -32].flatMap(lat => [-72, -71, -70].map(lon => sector(lat, lon)));
        expect(sector(-33, -71)).toBe(Math.max(...andes));
        expect(sector(-33, -71)).toBeGreaterThanOrEqual(22838);
    });
});

describe('MSA.getMSA', () => {
    // 3-33: the MSA of a position is the one of its sector
    it('gives the sector of Everest for a position on the summit (3-33)', () => {
        expect(msa.getMSA({lat: 27.99, lon: 86.93})).toBe(sector(27, 86));
    });

    // 3-33: in the southern and western hemisphere the sector is the one south and west of the position, so Aconcagua
    // at 32.65S 70.01W lies in the sector from 33S 71W. The sector a truncating index would read differs.
    it('gives the sector south-west of a position in the southern and western hemisphere (3-33)', () => {
        expect(sector(-33, -71)).not.toBe(sector(-32, -70));
        expect(msa.getMSA({lat: -32.65, lon: -70.01})).toBe(sector(-33, -71));
    });

    // 3-33: sectors are one degree: the middles of the sectors from 46N 8E, 47N 8E and 47N 7E read three values
    it('gives the sector of a position in the middle of it (3-33)', () => {
        expect(new Set([sector(46, 8), sector(47, 8), sector(47, 7)]).size).toBe(3);
        expect(msa.getMSA({lat: 46.5, lon: 8.5})).toBe(sector(46, 8));
        expect(msa.getMSA({lat: 47.5, lon: 8.5})).toBe(sector(47, 8));
        expect(msa.getMSA({lat: 47.5, lon: 7.5})).toBe(sector(47, 7));
    });

    // KLN 89 trainer, 2026-12-13 (#597): the reach of 5 NM takes in all four sectors at a corner
    it('gives the highest of the four sectors at a corner (#597)', () => {
        expect(msa.getMSA({lat: 47, lon: 8})).toBe(Math.max(sector(47, 8), sector(46, 8), sector(47, 7), sector(46, 7)));
    });

    // KLN 90B 3-1: the unit navigates from 60S to 74N; KLN 90B 3-33, KLN 89 3-59: outside that area the MSA is dashed,
    // which is null here. The South Sandwich Islands (Montagu at 58.4S 26.4W, 4495 ft) lie in the part the old grid
    // lacked: their sector is neither dashes nor open water
    it('has an MSA from 60S to 74N and none beyond (#196)', () => {
        expect(msa.getMSA({lat: -60, lon: 10})).toBe(1000);
        expect(msa.getMSA({lat: -60.01, lon: 10})).toBeNull();
        expect(msa.getMSA({lat: 73.99, lon: -40.5})).toBe(sector(73, -41));
        expect(msa.getMSA({lat: 74, lon: -40.5})).toBeNull();
        expect(msa.getMSA({lat: -58.5, lon: -26.5})).toBeGreaterThanOrEqual(5500);
    });

    // 180E and 180W are the same meridian. The old file had a 361st column, all 1000 ft, which the service read for
    // lon = 180 exactly (#182); the file of #196 has none, and the reach of 5 NM takes in the sectors on both sides (Fiji)
    it('gives the higher of the sectors on both sides for a position on the date line at 180E (#182, #597)', () => {
        expect(msa.getMSA({lat: -16.5, lon: 180})).toBe(Math.max(sector(-17, -180), sector(-17, 179)));
    });

    // 3-33: the sibling of the test above: 179.5W reads column 0, which differs from the last column, from 179E
    it('reads the sector from 180W just east of the date line (sibling of #182, 3-33)', () => {
        expect(sector(-17, -180)).not.toBe(sector(-17, 179));
        expect(msa.getMSA({lat: -16.5, lon: -179.5})).toBe(sector(-17, -180));
    });
});

// KLN 89 trainer, ALT 1, 2026-12-13 and 2026-10-26 (docs/kln89-trainer-record.md): the MSA is the highest cell within about
// 5 NM north, south, east and west, a box and not a circle. The values around N44 W86 are the trainer's readings there
describe('MSA.getMSA reaches 5 NM around the position (#597)', () => {
    const trainer = msaOf({'44/-86': 4100, '43/-86': 2900, '43/-85': 2900, '44/-85': 3400, '44/-87': 2600});

    it.each([
        ['4.90 NM south of the higher cell', 43 + 55.10 / 60, -85.5, 4100],
        ['5.10 NM south of it', 43 + 54.90 / 60, -85.5, 2900],
        ['4 NM south and 4 NM east of its corner', 43 + 56 / 60, -(84 + 54.44 / 60), 4100],
        ['4.9 NM south and 4.9 NM east of its corner, outside a circle of 5 NM', 43 + 55.10 / 60, -(84 + 53.20 / 60), 4100],
        ['6.99 minutes of longitude west of it', 44.5, -(86 + 6.99 / 60), 4100],
        ['7.00 minutes of longitude west of it', 44.5, -(86 + 7.00 / 60), 2600],
    ])('%s', (_name, lat, lon, expected) => {
        expect(trainer.getMSA({lat, lon})).toBe(expected);
    });

    it('reaches north and east as it does south and west', () => {
        const north = msaOf({'10/20': 5000});
        expect(north.getMSA({lat: 9.92, lon: 20.5})).toBe(5000);
        expect(north.getMSA({lat: 9.91, lon: 20.5})).toBe(1000);
        expect(north.getMSA({lat: 11.08, lon: 20.5})).toBe(5000);
        expect(north.getMSA({lat: 11.09, lon: 20.5})).toBe(1000);
        expect(north.getMSA({lat: 10.5, lon: 19.92})).toBe(5000);
        expect(north.getMSA({lat: 10.5, lon: 19.91})).toBe(1000);
        expect(north.getMSA({lat: 10.5, lon: 21.08})).toBe(5000);
        expect(north.getMSA({lat: 10.5, lon: 21.09})).toBe(1000);
    });

    it('reaches over the date line from both sides, and no farther', () => {
        const fiji = msaOf({'-17/-180': 5000, '-18/179': 7000, '-17/0': 9000});
        expect(fiji.getMSA({lat: -16.5, lon: 179.95})).toBe(5000);
        expect(fiji.getMSA({lat: -16.5, lon: 179.8})).toBe(1000);
        expect(fiji.getMSA({lat: -17.5, lon: -179.95})).toBe(7000);
        expect(fiji.getMSA({lat: -17.5, lon: -179.8})).toBe(1000);
    });

    it('gives no MSA for a position that is not a number', () => {
        expect(msaOf({}).getMSA({lat: NaN, lon: 10})).toBeNull();
        expect(msaOf({}).getMSA({lat: 10, lon: NaN})).toBeNull();
    });

    it('does not count what lies beyond the coverage', () => {
        const edges = msaOf({'-60/10': 2000, '73/10': 3000});
        expect(edges.getMSA({lat: -59.95, lon: 10.5})).toBe(2000);
        expect(edges.getMSA({lat: 73.95, lon: 10.5})).toBe(3000);
        expect(edges.getMSA({lat: 74, lon: 10.5})).toBeNull();
        expect(edges.getMSA({lat: -60.01, lon: 10.5})).toBeNull();
    });
});

/** A leg of 30 NM due south from 47.2N 8.5E, from the sector from 47N 8E into the higher sector from 46N 8E */
const SHORT_FROM = {lat: 47.2, lon: 8.5};
const SHORT_TO = pointFrom(SHORT_FROM, 180, 30);

describe('MSA.getMSAFromTo (the ESA of one leg)', () => {
    // 3-33: the ESA of a leg is the highest sector MSA from the start to the end, so the end's sector counts. The
    // service sampled every 40 NM from the start (f = 0, 40 NM / d, ...) and never the end point itself, so on a leg
    // shorter than 40 NM it read the start sector only.
    it('includes the sector of the end of a short leg (#181)', () => {
        expect(msa.getMSAFromTo(SHORT_FROM, SHORT_TO)).toBe(sector(46, 8));
    });

    // 3-33: the passing sibling of the pin above: the leg is 30 NM long and ends in the sector from 46N, which is
    // higher than the start sector, and a leg of the same length inside one sector gives that sector
    it('has a short leg into a higher sector, and a short leg inside one sector gives it (sibling of #181, 3-33)', () => {
        expect(distanceNm(SHORT_FROM, SHORT_TO)).toBeCloseTo(30, 6);
        expect(SHORT_TO.lat).toBeGreaterThan(46);
        expect(SHORT_TO.lat).toBeLessThan(47);
        expect(sector(46, 8)).toBeGreaterThan(sector(47, 8));
        const inside = {lat: 46.95, lon: 8.5};
        expect(msa.getMSAFromTo(inside, pointFrom(inside, 180, 30))).toBe(sector(46, 8));
    });

    // 3-33: a leg along 46.5N from 5.5E to 9.5E crosses the sectors from 5E to 9E. The highest of them (from 7E) is
    // in the middle, so the end-point gap of the pin above plays no part. The service samples the leg with
    // intermediatePoint, whose latitude collapsed toward the equator (#97), so it read sectors far south of the leg.
    it('gives the highest sector a long leg crosses (#97)', () => {
        expect(msa.getMSAFromTo({lat: 46.5, lon: 5.5}, {lat: 46.5, lon: 9.5})).toBe(sector(46, 7));
    });

    // 3-33: the geometry behind the test above: the highest crossed sector is the middle one, from 7E
    it('has its highest crossed sector in the middle of the long leg (sibling of #97, 3-33)', () => {
        const crossed = [5, 6, 7, 8, 9].map(lon => sector(46, lon));
        expect(Math.max(...crossed)).toBe(sector(46, 7));
        expect(sector(46, 9)).toBeLessThan(sector(46, 7));
    });

    // 3-33, #8: a leg without length has the MSA of its point
    it('gives the sector of the point for a leg without length (3-33)', () => {
        const p = {lat: 46.5, lon: 7.5};
        expect(msa.getMSAFromTo(p, {...p})).toBe(sector(46, 7));
    });

    // KLN 89 trainer, 2026-12-17 (#597): the ends read their MSA, which at a corner is the highest of four sectors
    it('counts the four sectors at an end on a corner (#597)', () => {
        const corner = {lat: 46, lon: 11};
        const other = {lat: 45.6, lon: 10.7};
        const expected = Math.max(sector(45, 10), sector(46, 11), sector(46, 10), sector(45, 11));
        expect(expected).toBeGreaterThan(Math.max(sector(45, 10), sector(46, 11)));
        expect(msa.getMSAFromTo(other, corner)).toBe(expected);
        expect(msa.getMSAFromTo(corner, other)).toBe(expected);
    });

    // characterization: a leg with an end outside the grid has no ESA (dashes), because one sample is undefined
    it('has no ESA for a leg that starts outside the grid (characterization)', () => {
        expect(msa.getMSAFromTo({lat: -61, lon: 10}, {lat: -59, lon: 10})).toBeNull();
    });
});

describe('MSA.getMSAForRoute', () => {
    // 3-33: the ESA along the route is the highest MSA of its legs. The route is A, B, B: from A in the sector from 47N 8E
    // to B in the higher sector from 46N 8E, then a leg without length at B (#8)
    it('gives the highest MSA of its legs (3-33)', () => {
        const a = {lat: 47.2, lon: 8.4};
        const b = {lat: 46.8, lon: 8.5};
        expect(sector(46, 8)).toBeGreaterThan(sector(47, 8));
        expect(msa.getMSAForRoute([a, b, {...b}])).toBe(sector(46, 8));
        expect(msa.getMSAForRoute([a, {...a}])).toBe(sector(47, 8));
    });

    // characterization: a route of one waypoint has no legs; the service returns 0, not null. NAV 3 reads 0 as "no
    // value" (Nav3Page.calculateESA: `esaAlongRoute ? ... : null`), see the NAV 3 pin.
    it('returns 0 for a route of one waypoint (characterization)', () => {
        expect(msa.getMSAForRoute([{lat: 46.5, lon: 7.5}])).toBe(0);
    });

    // characterization: a leg outside the grid makes the whole route's ESA null
    it('returns null when a leg is outside the grid (characterization)', () => {
        const p = {lat: -61, lon: 10};
        expect(msa.getMSAForRoute([{lat: 46.5, lon: 7.5}, {lat: 46.5, lon: 7.5}, p, {...p}])).toBeNull();
    });
});

/** The cells whose value decides the ESA of a leg: one cell at a time is the only high one of a test grid */
function cellsRead(from: LatLonInterface, to: LatLonInterface): string {
    const service = msaOf({});
    const rows = (service as unknown as { grid: MsaGrid }).grid.rows;
    const read: string[] = [];
    for (let i = 0; i < rows.length; i++) {
        for (let j = 0; j < rows[i].length; j++) {
            rows[i][j] = 90;
            if (service.getMSAFromTo(from, to) === 9000) {
                read.push(`${i - 60}/${j - 180}`);
            }
            rows[i][j] = 10;
        }
    }
    return read.join(' ');
}

// The expected cells come from a model of the KLN 89 trainer's routine, written from its program in another language. The
// model gave the ESA the trainer shows on CAL 1 for ten trips out of ten (2026-12-17, docs/kln89-trainer-record.md); the
// first four legs are trips of that check. Where a latitude or longitude falls along the walk the routine looks one degree
// too far; that slip is copied on purpose (the maintainer, 2026-12-17)
describe('MSA.getMSAFromTo reads the cells the KLN 89 trainer reads (#597)', () => {
    it.each([
        ['KMWC to KENW, the slip reads 41/-88 (trainer 3500 ft)', {lat: 43.111, lon: -88.034}, {lat: 42.596, lon: -87.928},
            '40/-88 41/-88 42/-89 42/-88 43/-89 43/-88'],
        ['58C to 61C, the slip misses 43/-90 (trainer 2800 ft, not 3400)', {lat: 42.873, lon: -89.076}, {lat: 42.963, lon: -88.818},
            '42/-90 42/-89 43/-89'],
        ['KVOK to Y72, the cell north within 5 NM (trainer 4200 ft)', {lat: 43.933, lon: -90.267}, {lat: 43.975, lon: -90.483},
            '43/-91 44/-91'],
        ['OBK to GRB, the slip reads 41/-88 (trainer 3500 ft)', {lat: 42.224, lon: -87.952}, {lat: 44.555, lon: -88.195},
            '40/-88 41/-88 42/-89 42/-88 43/-89 43/-88 44/-89'],
        ['north-east', {lat: 44.3, lon: 7.3}, {lat: 45.5, lon: 8.1},
            '44/7 45/7 45/8'],
        ['south-west, the same leg back', {lat: 45.5, lon: 8.1}, {lat: 44.3, lon: 7.3},
            '44/7 45/7 45/8'],
        ['south-east', {lat: 45.4, lon: 7.2}, {lat: 44.2, lon: 8.6},
            '43/8 44/7 44/8 45/7'],
        ['steep south-east', {lat: 46.7, lon: 7.8}, {lat: 43.6, lon: 8.4},
            '43/8 44/8 45/7 45/8 46/7 46/8'],
        ['shallow south-east', {lat: 45.15, lon: 5.3}, {lat: 44.85, lon: 9.4},
            '44/6 44/7 44/8 44/9 45/5 45/6 45/7 45/8'],
        ['due south', {lat: 47.2, lon: 8.5}, {lat: 46.7, lon: 8.5},
            '46/8 47/8'],
        ['due west', {lat: 46.5, lon: 9.5}, {lat: 46.5, lon: 5.5},
            '46/5 46/6 46/7 46/8 46/9'],
        ['southern and western', {lat: -32.3, lon: -71.6}, {lat: -33.4, lon: -70.2},
            '-34/-71 -33/-72 -33/-71'],
        ['over the equator and Greenwich', {lat: -0.6, lon: -0.7}, {lat: 0.8, lon: 1.3},
            '-1/-1 -1/0 0/-1 0/0 0/1'],
        ['long, over its vertex', {lat: 60.2, lon: 0.3}, {lat: 60.2, lon: 40.3},
            '60/0 60/1 60/2 60/3 60/4 60/5 60/6 60/7 60/33 60/34 60/35 60/36 60/37 60/38 60/39 60/40 61/5 61/6 61/7 61/8 61/9 61/10 61/11 61/12 61/13 61/14 61/15 61/16 61/17 61/18 61/19 61/20 61/21 61/22 61/23 61/24 61/25 61/26 61/27 61/28 61/29 61/30 61/31 61/32 61/33 61/34'],
        ['long, north-west', {lat: 34.1, lon: -118.3}, {lat: 48.3, lon: -135.2},
            '33/-119 33/-118 34/-120 34/-119 35/-121 35/-120 36/-122 36/-121 36/-120 37/-123 37/-122 37/-121 38/-124 38/-123 38/-122 39/-125 39/-124 39/-123 40/-126 40/-125 41/-127 41/-126 42/-128 42/-127 43/-130 43/-129 43/-128 44/-131 44/-130 44/-129 45/-132 45/-131 46/-134 46/-133 46/-132 47/-135 47/-134 48/-136 48/-135'],
        ['near the east edge of its sector', {lat: 44.3, lon: 8.9}, {lat: 44.6, lon: 8.91},
            '44/8 44/9'],
        ['clear of all edges', {lat: 44.3, lon: 8.5}, {lat: 44.6, lon: 8.6},
            '44/8'],
        ['long, due north: one piece', {lat: 58, lon: -79}, {lat: 63, lon: -79},
            '57/-80 57/-79 58/-80 58/-79 59/-80 59/-79 60/-80 60/-79 61/-80 61/-79 62/-80 62/-79 63/-80 63/-79'],
        ['a cell only the crossing of a meridian reads', {lat: -36.8626, lon: 5.2477}, {lat: -36.9585, lon: 4.8581},
            '-38/4 -38/5 -37/4 -37/5'],
        ['a cell only the point beside a parallel reads', {lat: -17.1034, lon: -58.2409}, {lat: -16.8992, lon: -58.0614},
            '-18/-59 -18/-58 -17/-59 -17/-58'],
        ['the slip beside a parallel', {lat: -8.0022, lon: 15.1223}, {lat: -7.8707, lon: 14.9728},
            '-9/15 -8/14 -8/15'],
        ['more than ten pieces', {lat: 67.4179, lon: -84.6895}, {lat: 38.9817, lon: -107.725},
            '38/-108 39/-108 40/-108 40/-107 41/-108 41/-107 42/-107 42/-106 43/-107 43/-106 44/-106 44/-105 45/-106 45/-105 46/-105 46/-104 47/-105 47/-104 48/-104 48/-103 49/-104 49/-103 50/-103 50/-102 51/-103 51/-102 52/-102 52/-101 53/-101 53/-100 54/-101 54/-100 55/-100 55/-99 56/-99 56/-98 57/-98 57/-97 58/-97 58/-96 59/-96 59/-95 60/-96 60/-95 60/-94 61/-94 61/-93 62/-93 62/-92 63/-92 63/-91 63/-90 64/-91 64/-90 64/-89 65/-89 65/-88 65/-87 66/-88 66/-87 66/-86 67/-86 67/-85'],
        ['almost along a parallel', {lat: -23.2979, lon: 170.0037}, {lat: -23.5335, lon: 169.9475},
            '-24/169 -24/170 -23/169 -23/170'],
        ['an end on a whole degree', {lat: 49.9, lon: 99.6}, {lat: 50, lon: 99.7},
            '49/99 50/99'],
        ['a cell only the end of a piece reads', {lat: 34.3556, lon: 114.6221}, {lat: 31.7266, lon: 117.4453},
            '31/117 32/115 32/116 32/117 33/114 33/115 33/116 34/114 34/115'],
        ['steep and long, in pieces', {lat: 45.4344, lon: -32.9921}, {lat: 32.3419, lon: -33.3986},
            '32/-34 33/-34 34/-34 35/-34 36/-34 37/-34 38/-34 39/-34 40/-34 41/-34 42/-34 42/-33 43/-34 43/-33 44/-34 44/-33 45/-34 45/-33 46/-34 46/-33'],
    ])('%s', (_name, from, to, cells) => {
        expect(cellsRead(from, to)).toBe(cells);
    });

    it('reads the same cells over the date line as elsewhere, in both directions', () => {
        const shifted = cellsRead({lat: 51.8, lon: -4.6}, {lat: 53.3, lon: 2.7}); // 180 degrees east of the leg below
        const there = cellsRead({lat: 51.8, lon: 175.4}, {lat: 53.3, lon: -177.3});
        const back = cellsRead({lat: 53.3, lon: -177.3}, {lat: 51.8, lon: 175.4});
        const onTheOtherSide = shifted.split(' ').map(c => c.split('/').map(Number))
            .map(([lat, lon]) => `${lat}/${lon < 0 ? lon + 180 : lon - 180}`);
        expect(there.split(' ').sort()).toEqual(onTheOtherSide.sort());
        expect(there.split(' ')).toContain('52/179');
        expect(there.split(' ')).toContain('52/-180');
        expect(back).toBe(there);
    });

    // KLN 90B 3-33, KLN 89 3-59: dashes outside the coverage. A leg between 73.5N 0E and 73.5N 60E rises to 75.6N
    it('has no ESA for a leg that leaves the coverage between its ends', () => {
        expect(msaOf({}).getMSAFromTo({lat: 73.5, lon: 0}, {lat: 73.5, lon: 60})).toBeNull();
    });

    // The latitude at the meridian of the end, computed again there, rounds to a hair below 60S
    it('keeps its ESA for a leg that ends on 60S and on a whole meridian', () => {
        const from = {lat: -57.43483230717117, lon: 92.48953202983157};
        expect(msaOf({}).getMSAFromTo(from, {lat: -60, lon: 94})).toBe(1000);
        expect(msaOf({}).getMSAFromTo({lat: -60, lon: 94}, from)).toBe(1000);
    });

    // South-east from 58.6S 10.9E the slip looks beyond the next parallel, past 60S: that point is no part of the leg
    it('keeps its ESA where only the slip looks outside the coverage', () => {
        const from = {lat: -58.6, lon: 10.9};
        const to = {lat: -59.9, lon: 11.1};
        expect(msaOf({'-60/11': 3000}).getMSAFromTo(from, to)).toBe(3000);
    });
});
