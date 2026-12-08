import {GeoPoint, MapProjection, UnitType} from '@microsoft/msfs-sdk';
import {describe, expect, it} from 'vitest';
import {
    aircraftPixel, chooseAutoRange, NAV4_HEIGHT, NAV4_WIDTH, nav4Projection, pixelsPerRange,
} from '../../../src/data/Nav4Geometry';

const HERE = new GeoPoint(47, 8);

/** Where a point at the distance and bearing from the aircraft lands, as a [column, row] of fractions of pixels */
function projectAt(orientation: 'N' | 'DTK' | 'TK', rangeNm: number, bearing: number, distanceNm: number, rotationTrue = 0): [number, number] {
    const projection = new MapProjection(NAV4_WIDTH, NAV4_HEIGHT);
    nav4Projection(projection, HERE, rangeNm, orientation, rotationTrue);
    const point = new GeoPoint(0, 0);
    HERE.offset(bearing, UnitType.NMILE.convertTo(distanceNm, UnitType.GA_RADIAN), point);
    const out = new Float64Array(2);
    projection.project(point, out);
    return [out[0], out[1]];
}

describe('Nav4Geometry: the projection (the KLN 89 trainer, 2026-12-08, report section 1)', () => {
    it('the aircraft pixel and the pixels per range are 56/20 and 20 north up, 56/29 and 29 DTK up and TK up', () => {
        expect(aircraftPixel('N')).toEqual([56, 20]);
        expect(aircraftPixel('DTK')).toEqual([56, 29]);
        expect(aircraftPixel('TK')).toEqual([56, 29]);
        expect(pixelsPerRange('N')).toBe(20);
        expect(pixelsPerRange('DTK')).toBe(29);
        expect(pixelsPerRange('TK')).toBe(29);
    });

    it('the aircraft lands on its pixel', () => {
        expect(projectAt('N', 10, 0, 0)).toEqual([56, 20].map(v => expect.closeTo(v, 6)));
        const dtk = projectAt('DTK', 10, 0, 0, 95);
        expect(dtk[0]).toBeCloseTo(56, 6);
        expect(dtk[1]).toBeCloseTo(29, 6);
    });

    it('a point at R due north is 20 rows above the aircraft north up', () => {
        const [x, y] = projectAt('N', 10, 0, 10);
        expect(x).toBeCloseTo(56, 1);
        expect(y).toBeCloseTo(0, 1);
    });

    it('a point at R due north is 29 rows above the aircraft DTK up', () => {
        const [x, y] = projectAt('DTK', 10, 0, 10, 0);
        expect(x).toBeCloseTo(56, 1);
        expect(y).toBeCloseTo(0, 1);
    });

    it('north up ignores the rotation: R due north stays 20 rows above the aircraft whatever the track (a call of the design)', () => {
        const [x, y] = projectAt('N', 10, 0, 10, 95);
        expect(x).toBeCloseTo(56, 1);
        expect(y).toBeCloseTo(0, 1);
    });

    it('a point at R due east is 20 columns right of the aircraft north up', () => {
        const [x, y] = projectAt('N', 10, 90, 10);
        expect(x).toBeCloseTo(76, 1);
        expect(y).toBeCloseTo(20, 1);
    });

    it('a point at R due east is 29 columns right of the aircraft DTK up and TK up', () => {
        for (const orientation of ['DTK', 'TK'] as const) {
            const [x, y] = projectAt(orientation, 10, 90, 10, 0);
            expect(x).toBeCloseTo(85, 1);
            expect(y).toBeCloseTo(29, 1);
        }
    });

    it('a point at R due south is 20 rows below the aircraft north up, and due west 20 columns left (a call of the design, from the equal scale; the trainer measured north and east)', () => {
        const south = projectAt('N', 10, 180, 10);
        expect(south[0]).toBeCloseTo(56, 1);
        expect(south[1]).toBeCloseTo(40, 1);
        const west = projectAt('N', 10, 270, 10);
        expect(west[0]).toBeCloseTo(36, 1);
        expect(west[1]).toBeCloseTo(20, 1);
    });

    it('DTK up turns by the true track: a point on that bearing lies straight above (the trainer turned DTK up by the true course)', () => {
        const [x, y] = projectAt('DTK', 10, 95, 10, 95);
        expect(x).toBeCloseTo(56, 1);
        expect(y).toBeCloseTo(0, 1);
        //A point 90 degrees to the right of the track lies to the right
        const [rx, ry] = projectAt('TK', 10, 185, 10, 95);
        expect(rx).toBeCloseTo(85, 1);
        expect(ry).toBeCloseTo(29, 1);
    });
});

describe('Nav4Geometry: AUTO', () => {
    it('7.31 NM due east chooses 5 (the trainer, report section 2)', () => {
        expect(chooseAutoRange([[7.31, 0]], null)).toBe(5);
    });

    it('a waypoint 13.4 NM away at a bearing of 81 degrees, 13.23 right and 2.10 up, chooses 7 (the trainer, report section 2)', () => {
        expect(chooseAutoRange([[13.23, 2.10]], null)).toBe(7);
    });

    it('10.7 NM east steps 7 to 5, 43 pixels (the trainer, report section 2)', () => {
        expect(chooseAutoRange([[10.7, 0]], 7)).toBe(5);
    });

    it('6.4 NM east steps 5 to 3 (the trainer, report section 2)', () => {
        expect(chooseAutoRange([[6.4, 0]], 5)).toBe(3);
    });

    it('10.8 NM east keeps 7 and 6.5 NM east keeps 5, just outside the steps (the trainer, F3: the step lay at 42.6 to 43.0 dots)', () => {
        expect(chooseAutoRange([[10.8, 0]], 7)).toBe(7);
        expect(chooseAutoRange([[6.5, 0]], 5)).toBe(5);
    });

    it('a waypoint west of the aircraft chooses as one east of it (a call of the design: the trainer measured the east side only)', () => {
        expect(chooseAutoRange([[-7.31, 0]], null)).toBe(5);
    });

    it('keeps 10 with the waypoint at 52 pixels right, 2.6 R (the trainer, F3; the keep-box value is a call of the design)', () => {
        expect(chooseAutoRange([[26, 0]], 10)).toBe(10);
    });

    it('leaves 10 upward once the waypoint passes the keep-box (a call of the design)', () => {
        expect(chooseAutoRange([[26.5, 0]], 10)).toBe(15);
    });

    it('the next waypoint 26 NM south of the active one widens the range (a call of the design: vertical 0.9 R)', () => {
        expect(chooseAutoRange([[7.31, 0], [7.31, -26]], null)).toBe(30);
        expect(chooseAutoRange([[7.31, 0], [7.31, -26]], 25)).toBe(30);
    });

    it('the vertical limit is 0.9 R to choose and 1 R to keep, up as well as down (a call of the design)', () => {
        expect(chooseAutoRange([[0, 9]], null)).toBe(10);
        expect(chooseAutoRange([[0, 9.1]], null)).toBe(12);
        expect(chooseAutoRange([[0, -9.1]], null)).toBe(12);
        expect(chooseAutoRange([[0, 10]], 10)).toBe(10);
        expect(chooseAutoRange([[0, 10.1]], 10)).toBe(12);
    });

    it('nothing active keeps the range, and starts at 10 (a call of the design)', () => {
        expect(chooseAutoRange([], 25)).toBe(25);
        expect(chooseAutoRange([], null)).toBe(10);
    });

    it('a point further than the largest range chooses 500 (a call of the design)', () => {
        expect(chooseAutoRange([[5000, 0]], null)).toBe(500);
        expect(chooseAutoRange([[5000, 0]], 100)).toBe(500);
    });
});
