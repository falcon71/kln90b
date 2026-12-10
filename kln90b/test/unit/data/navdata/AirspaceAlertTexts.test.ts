import {describe, expect, it} from 'vitest';
import {BoundaryType, LodBoundary} from '@microsoft/msfs-sdk';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {groupAirspaceAreas} from '@klncore/data/navdata/AirspaceAreas';
import {SUA_SECTOR_KEY} from '@klncore/data/navdata/SuaRules';
import {formatAirspaceName, formatAirspaceTypeName} from '../../../../src/data/navdata/AirspaceAlertTexts';

const SQUARE: [number, number][] = [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]];
const NEXT_SQUARE: [number, number][] = [[47.3, 7.9], [47.3, 8.1], [47.1, 8.1], [47.1, 7.9]];

const areaOf = (...facilities: ReturnType<typeof airspace>[]) =>
    groupAirspaceAreas(facilities.map(f => new LodBoundary(f)), undefined, SUA_SECTOR_KEY)[0];

// 3-39: the abbreviations of the SUA types, as the AIRSPACE ALERT message and the TRI 2, 4 and 6 lists show them. CAUT
// has no counterpart in the sim's navdata, so it cannot occur
describe('SUA type abbreviations (3-39)', () => {
    it.each([
        [BoundaryType.ClassB, 'CL B'],
        [BoundaryType.ClassC, 'CL C'],
        [BoundaryType.Alert, 'ALRT'],
        [BoundaryType.Danger, 'DNGR'],
        [BoundaryType.MOA, 'MOA'],
        [BoundaryType.Prohibited, 'PROH'],
        [BoundaryType.Restricted, 'REST'],
        [BoundaryType.Training, 'TRNG'],
        [BoundaryType.Warning, 'WARN'],
    ])('BoundaryType %i is %s (3-39)', (type, abbreviation) => {
        expect(formatAirspaceTypeName(areaOf(airspace('AREA', type, SQUARE, {maxFt: 5000})))).toBe(abbreviation);
    });

    // #582: the sim files a TMA or CTA as a Class A to E with the word in its name
    it.each([
        ['LONDON TMA 1', BoundaryType.ClassA, 'TMA'],
        ['ALPHA TMA', BoundaryType.ClassE, 'TMA'],
        ['ALPHA CTA', BoundaryType.ClassD, 'CTA'],
        ['ALPHA CTA 2', BoundaryType.ClassC, 'CTA'],
    ])('%s of BoundaryType %i is %s (3-39, #582)', (name, type, abbreviation) => {
        expect(formatAirspaceTypeName(areaOf(airspace(name, type, SQUARE, {maxFt: 5000})))).toBe(abbreviation);
    });
});

// #582: a TMA or CTA shows the words before TMA or CTA, so that the type does not show twice (as the KLN 89's SUA 1,
// KLN 89 3-30); any other area its name as it is
describe('the name of an area (#582)', () => {
    it('names a TMA of two sectors by its stem', () => {
        const area = areaOf(
            airspace('LONDON TMA 1', BoundaryType.ClassA, SQUARE, {maxFt: 6000}),
            airspace('LONDON TMA 8', BoundaryType.ClassD, NEXT_SQUARE, {maxFt: 11500}));

        expect(formatAirspaceName(area)).toBe('LONDON');
    });

    it('names a CTA by its stem', () => {
        expect(formatAirspaceName(areaOf(airspace('ALPHA CTA', BoundaryType.ClassE, SQUARE, {maxFt: 5500})))).toBe('ALPHA');
    });

    it('keeps the name of a Class B and of a restricted area as it is', () => {
        expect(formatAirspaceName(areaOf(airspace('SEATTLE CLASS B', BoundaryType.ClassB, SQUARE, {maxFt: 10000})))).toBe('SEATTLE CLASS B');
        expect(formatAirspaceName(areaOf(airspace('R-4501A', BoundaryType.Restricted, SQUARE, {maxFt: 2199})))).toBe('R-4501A');
    });

    // A TMA whose name has no words before TMA keeps its name
    it('keeps the name of a TMA without a stem', () => {
        expect(formatAirspaceName(areaOf(airspace('TMA 1', BoundaryType.ClassA, SQUARE, {maxFt: 6000})))).toBe('TMA 1');
    });
});
