import {describe, expect, it} from 'vitest';
import {BoundaryAltitudeType, BoundaryType, LodBoundary} from '@microsoft/msfs-sdk';
import {airspace} from '../../../../testing/navdata/airspaces';
import {groupAirspaceAreas} from '../../../../src/data/navdata/AirspaceAreas';
import {
    areaStem, SUA_SEARCH_FILTER, SUA_SECTOR_KEY, suaLimitsFt, suaTypeOf, suaTypeOfArea, verticalPosition,
} from '../../../../src/data/navdata/SuaRules';

const SQUARE: [number, number][] = [[50, 0], [50, 0.2], [49.8, 0.2], [49.8, 0]];
const NEXT_SQUARE: [number, number][] = [[50, 0.2], [50, 0.4], [49.8, 0.4], [49.8, 0.2]];
const FL = (level: number) => level * 100;

function areaOf(...facilities: ReturnType<typeof airspace>[]) {
    return groupAirspaceAreas(facilities.map(facility => new LodBoundary(facility)), undefined, SUA_SECTOR_KEY)[0];
}

describe('suaTypeOf, the table of spec 6.1', () => {
    it('shows a Class A area with TMA in the name and a ceiling at FL195 as TMA', () => {
        expect(suaTypeOf(airspace('LONDON TMA 8', BoundaryType.ClassA, SQUARE, {minFt: FL(55), maxFt: FL(195)}))).toBe('TMA');
    });

    it('drops the same area with a ceiling of FL200', () => {
        expect(suaTypeOf(airspace('LONDON TMA 8', BoundaryType.ClassA, SQUARE, {minFt: FL(55), maxFt: FL(200)}))).toBeNull();
    });

    it('shows a Class D area with CTA in the name as CTA', () => {
        expect(suaTypeOf(airspace('FARNBOROUGH CTA 3', BoundaryType.ClassD, SQUARE, {minFt: 1500, maxFt: 4500}))).toBe('CTA');
    });

    it('takes TMA before CTA', () => {
        expect(suaTypeOf(airspace('X CTA TMA 1', BoundaryType.ClassD, SQUARE, {maxFt: 4500}))).toBe('TMA');
    });

    it('keeps a CTA stored above ground and drops one that is unlimited', () => {
        expect(suaTypeOf(airspace('LOW CTA 1', BoundaryType.ClassD, SQUARE, {maxFt: 2000, maxType: BoundaryAltitudeType.AGL}))).toBe('CTA');
        expect(suaTypeOf(airspace('HIGH CTA 1', BoundaryType.ClassD, SQUARE, {maxFt: 2000, maxType: BoundaryAltitudeType.Unlimited}))).toBeNull();
    });

    it('drops an upper CTA at FL245 to FL660', () => {
        expect(suaTypeOf(airspace('UPPER CTA', BoundaryType.ClassA, SQUARE, {minFt: FL(245), maxFt: FL(660)}))).toBeNull();
    });

    it('drops an en-route Class C block', () => {
        expect(suaTypeOf(airspace('AIRSPACE CLASS C', BoundaryType.ClassC, SQUARE, {minFt: FL(100), maxFt: FL(660)}))).toBeNull();
    });

    it('shows a Class B as CL B and a Class C as CL C', () => {
        expect(suaTypeOf(airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {minFt: 0, maxFt: 8000}))).toBe('CL B');
        expect(suaTypeOf(airspace('WICHITA', BoundaryType.ClassC, SQUARE, {minFt: 0, maxFt: 4300}))).toBe('CL C');
    });

    it('takes the words as whole words', () => {
        expect(suaTypeOf(airspace('CTAF AREA', BoundaryType.ClassD, SQUARE, {maxFt: 4000}))).toBeNull();
        expect(suaTypeOf(airspace('UTA 1', BoundaryType.ClassD, SQUARE, {maxFt: 4000}))).toBeNull();
    });

    it('drops a plain Class A, D or E area', () => {
        expect(suaTypeOf(airspace('SOMEWHERE', BoundaryType.ClassE, SQUARE, {maxFt: 4000}))).toBeNull();
        expect(suaTypeOf(airspace('SOMEWHERE', BoundaryType.ClassA, SQUARE, {maxFt: 4000}))).toBeNull();
    });

    it('shows each restrictive type always, also with a ceiling of FL660', () => {
        const high = {minFt: FL(100), maxFt: FL(660)};
        expect(suaTypeOf(airspace('R-1', BoundaryType.Restricted, SQUARE, high))).toBe('REST');
        expect(suaTypeOf(airspace('P-1', BoundaryType.Prohibited, SQUARE, high))).toBe('PROH');
        expect(suaTypeOf(airspace('W-1', BoundaryType.Warning, SQUARE, high))).toBe('WARN');
        expect(suaTypeOf(airspace('A-1', BoundaryType.Alert, SQUARE, high))).toBe('ALRT');
        expect(suaTypeOf(airspace('D-1', BoundaryType.Danger, SQUARE, high))).toBe('DNGR');
        expect(suaTypeOf(airspace('T-1', BoundaryType.Training, SQUARE, high))).toBe('TRNG');
        expect(suaTypeOf(airspace('M-1', BoundaryType.MOA, SQUARE, high))).toBe('MOA');
    });

    it('drops a Class F or G area, also with TMA or CTA in the name', () => {
        for (const type of [BoundaryType.ClassF, BoundaryType.ClassG]) {
            expect(suaTypeOf(airspace('X TMA 1', type, SQUARE, {maxFt: 4000}))).toBeNull();
            expect(suaTypeOf(airspace('X CTA 1', type, SQUARE, {maxFt: 4000}))).toBeNull();
            expect(SUA_SECTOR_KEY(airspace('X TMA 1', type, SQUARE, {maxFt: 4000}))).toBeNull();
        }
    });

    it('drops every other type', () => {
        expect(suaTypeOf(airspace('X', BoundaryType.Center, SQUARE))).toBeNull();
        expect(suaTypeOf(airspace('X', BoundaryType.Tower, SQUARE))).toBeNull();
        expect(suaTypeOf(airspace('X', BoundaryType.NationalPark, SQUARE))).toBeNull();
    });
});

describe('SUA_SEARCH_FILTER', () => {
    it('holds Class A to E and the seven restrictive types, nothing else', () => {
        const wanted = [BoundaryType.ClassA, BoundaryType.ClassB, BoundaryType.ClassC, BoundaryType.ClassD, BoundaryType.ClassE,
            BoundaryType.MOA, BoundaryType.Restricted, BoundaryType.Prohibited, BoundaryType.Warning, BoundaryType.Alert,
            BoundaryType.Danger, BoundaryType.Training];
        const held: number[] = [];
        for (let type = 0; type < 32; type++) {
            if ((SUA_SEARCH_FILTER & (1 << type)) !== 0) {
                held.push(type);
            }
        }
        expect(held).toEqual([...wanted].sort((a, b) => a - b));
    });
});

describe('SUA_SECTOR_KEY, spec 6.2', () => {
    it('keys the numbered sectors of one TMA alike', () => {
        const a = airspace('LONDON TMA 8', BoundaryType.ClassA, SQUARE, {maxFt: FL(195)});
        const b = airspace('LONDON TMA 24', BoundaryType.ClassD, SQUARE, {maxFt: FL(195)});
        expect(SUA_SECTOR_KEY(a)).toBe('TMA|LONDON');
        expect(SUA_SECTOR_KEY(b)).toBe('TMA|LONDON');
    });

    it('keys a CTA by the words before it', () => {
        expect(SUA_SECTOR_KEY(airspace('SAINT GERMAIN CTA 3', BoundaryType.ClassD, SQUARE, {maxFt: 4500}))).toBe('CTA|SAINT GERMAIN');
    });

    it('keys a Class B or C by its type and name, and anything else by null', () => {
        expect(SUA_SECTOR_KEY(airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {maxFt: 8000}))).toBe(`${BoundaryType.ClassB}|KANSAS CITY`);
        expect(SUA_SECTOR_KEY(airspace('KANSAS CITY', BoundaryType.ClassC, SQUARE, {maxFt: 8000}))).toBe(`${BoundaryType.ClassC}|KANSAS CITY`);
        expect(SUA_SECTOR_KEY(airspace('TRUMAN A MOA', BoundaryType.MOA, SQUARE))).toBeNull();
        expect(SUA_SECTOR_KEY(airspace('SOMEWHERE', BoundaryType.ClassD, SQUARE))).toBeNull();
    });
});

describe('grouping with SUA_SECTOR_KEY', () => {
    it('joins adjacent TMA sectors of different classes into one TMA named by its stem', () => {
        const area = areaOf(
            airspace('LONDON TMA 1', BoundaryType.ClassA, SQUARE, {maxFt: FL(195)}),
            airspace('LONDON TMA 2', BoundaryType.ClassD, NEXT_SQUARE, {maxFt: FL(195)}));
        expect(area.sectors.length).toBe(2);
        expect(suaTypeOfArea(area)).toBe('TMA');
        expect(area.key).toBe('TMA|LONDON');
    });
});

describe('verticalPosition, spec 6.4', () => {
    const cylinder = () => areaOf(airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {minFt: 3000, maxFt: 8000}));
    const moa = () => areaOf(airspace('TRUMAN A MOA', BoundaryType.MOA, SQUARE, {minFt: 8000, maxFt: 17999}));

    it('puts a cylinder at 9000 ft above and at 1000 ft inside, whatever its floors', () => {
        expect(verticalPosition(cylinder(), 9000)).toBe('above');
        expect(verticalPosition(cylinder(), 1000)).toBe('inside');
        expect(verticalPosition(cylinder(), 8000)).toBe('inside');
    });

    it('puts a MOA from 8000 to 17999 ft below, inside and above', () => {
        expect(verticalPosition(moa(), 5000)).toBe('below');
        expect(verticalPosition(moa(), 10000)).toBe('inside');
        expect(verticalPosition(moa(), 18500)).toBe('above');
    });

    it('is inside at the limits themselves', () => {
        expect(verticalPosition(moa(), 8000)).toBe('inside');
        expect(verticalPosition(moa(), 17999)).toBe('inside');
    });

    it('is inside below a floor stored MSL at 0 ft, the surface', () => {
        const area = areaOf(airspace('R-4501A', BoundaryType.Restricted, SQUARE, {minFt: 0, maxFt: 2199}));
        expect(verticalPosition(area, -50)).toBe('inside');
        expect(verticalPosition(area, 2500)).toBe('above');
    });

    it('is inside without an altitude', () => {
        expect(verticalPosition(moa(), null)).toBe('inside');
        expect(verticalPosition(cylinder(), null)).toBe('inside');
    });

    it('counts a floor above ground as the surface and a ceiling above ground or unlimited as unlimited', () => {
        const agl = areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {
            minFt: 500, minType: BoundaryAltitudeType.AGL, maxFt: 3000, maxType: BoundaryAltitudeType.AGL,
        }));
        expect(verticalPosition(agl, -50)).toBe('inside');
        expect(verticalPosition(agl, 60000)).toBe('inside');
        const unlimited = areaOf(airspace('R-2', BoundaryType.Restricted, SQUARE, {minFt: 7000, maxFt: 0, maxType: BoundaryAltitudeType.Unlimited}));
        expect(verticalPosition(unlimited, 60000)).toBe('inside');
        expect(verticalPosition(unlimited, 6000)).toBe('below');
    });

    it('takes the cylinder as unlimited when a sector has a ceiling above ground', () => {
        const area = areaOf(airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {maxFt: 1000, maxType: BoundaryAltitudeType.AGL}));
        expect(verticalPosition(area, 15000)).toBe('inside');
    });

    it('stretches the limits by the buffer both ways (KLN 89 3-70)', () => {
        const area = areaOf(airspace('TRUMAN A MOA', BoundaryType.MOA, SQUARE, {minFt: 5000, maxFt: 12000}));
        expect(verticalPosition(area, 4000, 1000)).toBe('inside');
        expect(verticalPosition(area, 13000, 1000)).toBe('inside');
        expect(verticalPosition(area, 3999, 1000)).toBe('below');
        expect(verticalPosition(area, 13001, 1000)).toBe('above');
        expect(verticalPosition(area, 3999)).toBe('below');
        expect(verticalPosition(area, 12001)).toBe('above');
    });

    it('stretches a cylinder\'s ceiling by the buffer and leaves a limit that is none', () => {
        const cylinder = areaOf(airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {minFt: 3000, maxFt: 8000}));
        expect(verticalPosition(cylinder, 9000, 1000)).toBe('inside');
        expect(verticalPosition(cylinder, 9001, 1000)).toBe('above');
        expect(verticalPosition(cylinder, -500, 1000)).toBe('inside');
        const unlimited = areaOf(airspace('R-2', BoundaryType.Restricted, SQUARE, {minFt: 7000, maxFt: 0, maxType: BoundaryAltitudeType.Unlimited}));
        expect(verticalPosition(unlimited, 60000, 1000)).toBe('inside');
        expect(verticalPosition(unlimited, 5999, 1000)).toBe('below');
        expect(verticalPosition(unlimited, 6000, 1000)).toBe('inside');
    });
});

describe('suaLimitsFt', () => {
    it('gives a cylinder no floor and its highest ceiling', () => {
        const area = areaOf(
            airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {minFt: 0, maxFt: 8000}),
            airspace('KANSAS CITY', BoundaryType.ClassB, NEXT_SQUARE, {minFt: 3000, maxFt: 12000}));
        expect(suaLimitsFt(area)).toEqual({floorFt: null, ceilingFt: 12000});
    });

    it('gives a restrictive area its floor and ceiling, null for the surface and for unlimited', () => {
        expect(suaLimitsFt(areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {minFt: 1000, maxFt: 17999}))))
            .toEqual({floorFt: 1000, ceilingFt: 17999});
        expect(suaLimitsFt(areaOf(airspace('R-4501A', BoundaryType.Restricted, SQUARE, {minFt: 0, maxFt: 2199}))))
            .toEqual({floorFt: null, ceilingFt: 2199});
        expect(suaLimitsFt(areaOf(airspace('R-2', BoundaryType.Restricted, SQUARE, {minFt: 7000, maxFt: 0, maxType: BoundaryAltitudeType.Unlimited}))))
            .toEqual({floorFt: 7000, ceilingFt: null});
    });
});

// #582: both units show a TMA or CTA by its stem (KLN 89 3-30; the KLN 90B by the same rule)
describe('areaStem', () => {
    it('gives the words before the word of the area\'s name', () => {
        expect(areaStem(areaOf(airspace('SAINT GERMAIN CTA 3', BoundaryType.ClassD, SQUARE, {maxFt: 4500})), 'CTA')).toBe('SAINT GERMAIN');
    });

    // The copy LTMA has the shortest name, which gives the area its name and lacks the word; the sector's name has it
    it('takes a sector\'s name when the area\'s name lacks the word', () => {
        const area = areaOf(
            airspace('LONDON TMA 1', BoundaryType.ClassA, SQUARE, {maxFt: FL(195)}),
            airspace('LTMA', BoundaryType.ClassA, SQUARE, {maxFt: FL(195)}));
        expect(area.name).toBe('LTMA'); // Precondition
        expect(areaStem(area, 'TMA')).toBe('LONDON');
    });

    it('is null when no name has the word', () => {
        expect(areaStem(areaOf(airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {maxFt: 8000})), 'TMA')).toBeNull();
    });
});
