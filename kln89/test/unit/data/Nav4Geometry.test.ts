import {GeoPoint, MapProjection, UnitType} from '@microsoft/msfs-sdk';
import {describe, expect, it} from 'vitest';
import {
    aircraftPixel, NAV4_HEIGHT, NAV4_WIDTH, nav4AutoRangeMap, nav4Projection, pixelsPerRange,
} from '../../../src/data/Nav4Geometry';
import {chooseAutoRange} from '@klncore/map/AutoRange';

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

/** The rule itself and the trainer's readings are held in klncore/test/unit/map/AutoRange.test.ts */
describe('Nav4Geometry: the map AUTO measures in (the KLN 89 trainer, 2027-01-01, #662)', () => {
    const LEG = {obs: false, approach: false};

    it('north up 50 NM is 60 above and below, and 25 to a side', () => {
        const map = nav4AutoRangeMap('N');
        expect(chooseAutoRange([[0, 50]], null, map, LEG)).toBe(60);
        expect(chooseAutoRange([[0, -50]], null, map, LEG)).toBe(60);
        expect(chooseAutoRange([[50, 0]], null, map, LEG)).toBe(25);
        expect(chooseAutoRange([[-50, 0]], null, map, LEG)).toBe(25);
    });

    it.each(['DTK', 'TK', 'HDG'] as const)('%s up 50 NM is 60 ahead, 30 to a side and 240 behind', orientation => {
        const map = nav4AutoRangeMap(orientation);
        expect(chooseAutoRange([[0, 50]], null, map, LEG)).toBe(60);
        expect(chooseAutoRange([[50, 0]], null, map, LEG)).toBe(30);
        expect(chooseAutoRange([[-50, 0]], null, map, LEG)).toBe(30);
        expect(chooseAutoRange([[0, -50]], null, map, LEG)).toBe(240);
    });
});
