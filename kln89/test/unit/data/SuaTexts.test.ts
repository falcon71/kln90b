// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest';
import {BoundaryAltitudeType, BoundaryType, EventBus, LodBoundary} from '@microsoft/msfs-sdk';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {groupAirspaceAreas} from '@klncore/data/navdata/AirspaceAreas';
import {SUA_SECTOR_KEY} from '@klncore/data/navdata/SuaRules';
import {suaLimits, suaName} from '../../../src/data/navdata/SuaTexts';
import {UnitFormat} from '../../../src/data/UnitFormat';
import {KLN89BUserSettings} from '../../../src/settings/KLN89BUserSettings';

const SQUARE: [number, number][] = [[50, 0], [50, 0.2], [49.8, 0.2], [49.8, 0]];
const NEXT_SQUARE: [number, number][] = [[50, 0.2], [50, 0.4], [49.8, 0.4], [49.8, 0.2]];
const FL = (level: number) => level * 100;

function unitFormat(altitudeUnit: 'ft' | 'm' = 'ft'): UnitFormat {
    const settings = new KLN89BUserSettings(new EventBus());
    settings.getSetting('altitudeUnit').set(altitudeUnit);
    return new UnitFormat(settings);
}

function areaOf(...facilities: ReturnType<typeof airspace>[]) {
    return groupAirspaceAreas(facilities.map(facility => new LodBoundary(facility)), undefined, SUA_SECTOR_KEY)[0];
}

describe('suaName of a grouped TMA', () => {
    it('names two adjacent sectors of different classes by their stem', () => {
        const area = areaOf(
            airspace('LONDON TMA 1', BoundaryType.ClassA, SQUARE, {maxFt: FL(195)}),
            airspace('LONDON TMA 2', BoundaryType.ClassD, NEXT_SQUARE, {maxFt: FL(195)}));
        expect(suaName(area)).toBe('LONDON');
    });
});

describe('suaName', () => {
    it('drops a trailing word that repeats the type', () => {
        expect(suaName(areaOf(airspace('TRUMAN A MOA', BoundaryType.MOA, SQUARE)))).toBe('TRUMAN A');
    });

    it('keeps a name that does not end in its type', () => {
        expect(suaName(areaOf(airspace('R-4501E', BoundaryType.Restricted, SQUARE)))).toBe('R-4501E');
    });

    it('cuts a long name to 16 cells in the unit character set', () => {
        expect(suaName(areaOf(airspace('ABCDEFGHIJKLMNOPQRST', BoundaryType.Warning, SQUARE)))).toBe('ABCDEFGHIJKLMNOP');
        expect(suaName(areaOf(airspace('abc, d.e', BoundaryType.Warning, SQUARE)))).toBe('ABC DE');
    });

    it('keeps the type word when it is the whole name', () => {
        expect(suaName(areaOf(airspace('MOA', BoundaryType.MOA, SQUARE)))).toBe('MOA');
    });
});

describe('suaLimits, spec 7.1', () => {
    it('shows a Class B as below its ceiling', () => {
        expect(suaLimits(areaOf(airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {minFt: 0, maxFt: 8000})), unitFormat())).toBe('Below 8000ft');
    });

    it('shows a cylinder by the highest ceiling of its sectors', () => {
        const area = areaOf(
            airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {minFt: 0, maxFt: 8000}),
            airspace('KANSAS CITY', BoundaryType.ClassB, NEXT_SQUARE, {minFt: 3000, maxFt: 12000}));
        expect(suaLimits(area, unitFormat())).toBe('Below 12000ft');
    });

    it('shows a floor at the surface and a ceiling MSL as below', () => {
        const area = areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {minFt: 0, minType: BoundaryAltitudeType.AGL, maxFt: 4300}));
        expect(suaLimits(area, unitFormat())).toBe('Below 4300ft');
    });

    it('shows a floor MSL and an unlimited ceiling as above', () => {
        const area = areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {minFt: 7000, maxFt: 0, maxType: BoundaryAltitudeType.Unlimited}));
        expect(suaLimits(area, unitFormat())).toBe('Above 7000ft');
    });

    it('shows floor and ceiling MSL as both', () => {
        expect(suaLimits(areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {minFt: 1000, maxFt: 17999})), unitFormat())).toBe('1000ft-18000ft');
    });

    it('is blank from the surface to unlimited', () => {
        const area = areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {
            minFt: 0, minType: BoundaryAltitudeType.AGL, maxFt: 0, maxType: BoundaryAltitudeType.Unlimited,
        }));
        expect(suaLimits(area, unitFormat())).toBe('');
    });

    it('counts a floor stored MSL at 0 ft as the surface', () => {
        const below = areaOf(airspace('R-4501A', BoundaryType.Restricted, SQUARE, {minFt: 0, maxFt: 2199}));
        expect(suaLimits(below, unitFormat())).toBe('Below 2200ft');
        const open = areaOf(airspace('R-4501B', BoundaryType.Restricted, SQUARE, {minFt: 0, maxFt: 0, maxType: BoundaryAltitudeType.Unlimited}));
        expect(suaLimits(open, unitFormat())).toBe('');
    });

    it('is blank for a cylinder with a ceiling above ground in one sector', () => {
        const area = areaOf(
            airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {maxFt: 8000}),
            airspace('KANSAS CITY', BoundaryType.ClassB, NEXT_SQUARE, {maxFt: 1000, maxType: BoundaryAltitudeType.AGL}));
        expect(suaLimits(area, unitFormat())).toBe('');
    });

    // The KLN 89 trainer, 2026-12-29: the limits are held in hundreds of feet, and the meters come from those
    it.each<[number, number, string, string]>([
        [1049, 4949, '1000ft-4900ft', '300m-1490m'], // 1000 ft are 304.8 m, 4900 ft 1493.5 m
        [1050, 4950, '1100ft-5000ft', '340m-1520m'], // 1100 ft are 335.3 m, 5000 ft 1524 m
    ])('rounds the limits %i and %i ft to the nearest 100 ft', (minFt, maxFt, feet, meters) => {
        const area = areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {minFt, maxFt}));
        expect(suaLimits(area, unitFormat())).toBe(feet);
        expect(suaLimits(area, unitFormat('m'))).toBe(meters);
    });

    it('shows a limit just below zero as 0', () => {
        const area = areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {minFt: 0, maxFt: -20}));
        expect(suaLimits(area, unitFormat())).toBe('Below 0ft');
        expect(suaLimits(area, unitFormat('m'))).toBe('Below 0m');
    });

    it('writes the altitudes in meters of SET 8', () => {
        expect(suaLimits(areaOf(airspace('KANSAS CITY', BoundaryType.ClassB, SQUARE, {minFt: 0, maxFt: 8000})), unitFormat('m'))).toBe('Below 2440m');
        expect(suaLimits(areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {minFt: 1000, maxFt: 17999})), unitFormat('m'))).toBe('300m-5490m');
    });
});
