import {describe, expect, it} from 'vitest';
import {BoundaryAltitudeType, BoundaryType} from '@microsoft/msfs-sdk';
import {airspace} from '../../../../testing/navdata/airspaces';
import {hasTerminalCeiling, isEnRouteBlock, TERMINAL_CEILING_FT} from '../../../../src/data/navdata/TerminalAirspace';

// KLN 89 3-29, KLN 90B 3-39; the ceiling rule is the maintainer's (2026-12-06, #571). The polygon is invented.
const square: [number, number][] = [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]];
const classC = (o: {minFt?: number, maxFt?: number, maxType?: BoundaryAltitudeType}, type = BoundaryType.ClassC) => airspace('TEST', type, square, o);

describe('hasTerminalCeiling', () => {
    it('is fixed at 19 500 ft', () => {
        expect(TERMINAL_CEILING_FT).toBe(19500);
    });

    it.each([[19500, true], [8000, true], [19600, false]])('for an MSL ceiling of %i ft: %s', (maxFt, expected) => {
        expect(hasTerminalCeiling(classC({maxFt}))).toBe(expected);
    });

    // 19 500.49 ft rounds to 19 500 ft, 19 500.66 ft to 19 501 ft
    it.each([[5943.75, true], [5943.8, false]])('rounds the ceiling to whole feet: %f m is terminal: %s', (maxM, expected) => {
        const facility = {...classC({}), maxAlt: maxM};

        expect(hasTerminalCeiling(facility)).toBe(expected);
    });

    it('never compares an AGL ceiling by its number', () => {
        expect(hasTerminalCeiling(classC({maxFt: 25000, maxType: BoundaryAltitudeType.AGL}))).toBe(true);
    });

    it('is true for a ceiling stored above ground and for an unknown one', () => {
        expect(hasTerminalCeiling(classC({maxFt: 4000, maxType: BoundaryAltitudeType.AGL}))).toBe(true);
        expect(hasTerminalCeiling(classC({maxFt: 4000, maxType: BoundaryAltitudeType.Unknown}))).toBe(true);
    });

    it('is false for an unlimited ceiling', () => {
        expect(hasTerminalCeiling(classC({maxFt: 4000, maxType: BoundaryAltitudeType.Unlimited}))).toBe(false);
    });
});

describe('isEnRouteBlock', () => {
    it('is true for a Class C of FL100 to FL660', () => {
        expect(isEnRouteBlock(classC({minFt: 10000, maxFt: 66000}))).toBe(true);
    });

    it('is true for a Class B of FL100 to FL660', () => {
        expect(isEnRouteBlock(classC({minFt: 10000, maxFt: 66000}, BoundaryType.ClassB))).toBe(true);
    });

    it('is false for a Class B with a ceiling stored above ground', () => {
        expect(isEnRouteBlock(classC({minFt: 3000, maxFt: 3000, maxType: BoundaryAltitudeType.AGL}, BoundaryType.ClassB))).toBe(false);
    });

    it('is false for a Class C of 0 to 4000 ft', () => {
        expect(isEnRouteBlock(classC({minFt: 0, maxFt: 4000}))).toBe(false);
    });

    it('is false for a Restricted area of FL100 to FL660', () => {
        expect(isEnRouteBlock(classC({minFt: 10000, maxFt: 66000}, BoundaryType.Restricted))).toBe(false);
    });
});
