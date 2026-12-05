import {describe, expect, it} from 'vitest';
import {AirportRunway, RunwayLightingType, RunwaySurfaceType} from '@microsoft/msfs-sdk';
import {getKLNLightingString, getKLNSurfaceString, isTrueHeadingRunway} from '../../../../src/data/navdata/RunwayTexts';

// Both functions read only the surface or the lighting of the runway
const rwy = (o: Partial<AirportRunway>) => o as AirportRunway;

// KLN 90B 3-44: APT 3 shows a three-letter surface code per runway. Hard surface covers asphalt, concrete, pavement, sealed
// surfaces, tarmac, brick and bitumen; the guide also lists gravel, sand, dirt, ice, steel matting, shale and snow. It
// lists turf as TRF; turf is a grass surface, so the SDK grass types and HardTurf are spec rows for it. The guide's
// hard surface also names pavement and sealed surfaces: whether the SDK's OilTreated counts as sealed is unclear, so it
// stays with the blank characterization rows (below).
const SPEC_SURFACES: [RunwaySurfaceType, string][] = [
    [RunwaySurfaceType.Concrete, 'HRD'], [RunwaySurfaceType.Asphalt, 'HRD'], [RunwaySurfaceType.Tarmac, 'HRD'],
    [RunwaySurfaceType.Brick, 'HRD'], [RunwaySurfaceType.Bituminous, 'HRD'],
    [RunwaySurfaceType.HardTurf, 'TRF'], [RunwaySurfaceType.Grass, 'TRF'], [RunwaySurfaceType.GrassBumpy, 'TRF'],
    [RunwaySurfaceType.ShortGrass, 'TRF'], [RunwaySurfaceType.LongGrass, 'TRF'],
    [RunwaySurfaceType.Gravel, 'GRV'], [RunwaySurfaceType.Sand, 'SND'], [RunwaySurfaceType.Dirt, 'DRT'],
    [RunwaySurfaceType.Ice, 'ICE'], [RunwaySurfaceType.SteelMats, 'MAT'], [RunwaySurfaceType.Shale, 'SHL'],
    [RunwaySurfaceType.Snow, 'SNW'],
];

// The SDK types the table above does not cover (water, paving that is not a runway material of the guide, ...) show
// a blank surface.
const BLANK_SURFACES = [
    RunwaySurfaceType.WaterFSX, RunwaySurfaceType.Urban, RunwaySurfaceType.Forest, RunwaySurfaceType.Coral,
    RunwaySurfaceType.OilTreated, RunwaySurfaceType.Planks, RunwaySurfaceType.WrightFlyerTrack,
    RunwaySurfaceType.Ocean, RunwaySurfaceType.Water, RunwaySurfaceType.Pond, RunwaySurfaceType.Lake,
    RunwaySurfaceType.River, RunwaySurfaceType.WasteWater, RunwaySurfaceType.Paint,
];

const name = (t: RunwaySurfaceType) => RunwaySurfaceType[t];

describe('getKLNSurfaceString (KLN 90B 3-44)', () => {
    it.each(SPEC_SURFACES.map(([s, code]) => ({n: name(s), surface: s, code})))('shows surface $n as $code (KLN 90B 3-44)', ({surface, code}) => {
        expect(getKLNSurfaceString(rwy({surface}))).toBe(code);
    });
});

// The maintainer ruled macadam a hard surface (#270); the guide does not name it (KLN 90B 3-44)
describe('getKLNSurfaceString, macadam (maintainer ruling, #270)', () => {
    it('shows Macadam as HRD', () => {
        expect(getKLNSurfaceString(rwy({surface: RunwaySurfaceType.Macadam}))).toBe('HRD');
    });
});

describe('getKLNSurfaceString, characterization of the SDK types the guide does not name', () => {
    it.each(BLANK_SURFACES.map(s => ({n: name(s), surface: s})))('shows the type $n as a blank surface', ({surface}) => {
        expect(getKLNSurfaceString(rwy({surface}))).toBe('');
    });

    // The tables above must hold every SDK value, or a new SDK member would escape them
    it('lists every SDK surface type in one of the tables', () => {
        const all = Object.values(RunwaySurfaceType).filter((v): v is RunwaySurfaceType => typeof v === 'number');
        const listed = [...SPEC_SURFACES.map(([s]) => s), RunwaySurfaceType.Macadam, ...BLANK_SURFACES];

        expect([...listed].sort((a, b) => a - b)).toEqual(all.sort((a, b) => a - b));
    });
});

// KLN 90B 3-44: the lighting column shows L for lighting sunset to sunrise, LPC for pilot controlled lighting and LPT for part
// time or on request lighting, and nothing for a runway without lighting. The page's column is three cells wide, so
// the code pads the strings to three.
describe('getKLNLightingString (KLN 90B 3-44)', () => {
    it.each([
        [RunwayLightingType.FullTime, 'L  '],
        [RunwayLightingType.Frequency, 'LPC'],
        [RunwayLightingType.PartTime, 'LPT'],
        [RunwayLightingType.None, '   '],
    ].map(([l, text]) => ({n: RunwayLightingType[l as RunwayLightingType], lighting: l as RunwayLightingType, text})))('shows lighting $n as "$text" (KLN 90B 3-44)', ({lighting, text}) => {
        expect(getKLNLightingString(rwy({lighting}))).toBe(text);
    });
});

describe('getKLNLightingString, characterization of the SDK types the guide does not name', () => {
    it('shows unknown lighting as blank', () => {
        expect(getKLNLightingString(rwy({lighting: RunwayLightingType.Unknown}))).toBe('   ');
    });
});

describe('the runway texts of a whole runway', () => {
    it('names a hard, a turf and a water runway and each lighting', () => {
        const hard = rwy({surface: RunwaySurfaceType.Asphalt, lighting: RunwayLightingType.FullTime});
        const turf = rwy({surface: RunwaySurfaceType.Grass, lighting: RunwayLightingType.Frequency});
        const water = rwy({surface: RunwaySurfaceType.Water, lighting: RunwayLightingType.PartTime});

        expect([hard, turf, water].map(getKLNSurfaceString)).toEqual(['HRD', 'TRF', '']);
        expect([hard, turf, water].map(getKLNLightingString)).toEqual(['L  ', 'LPC', 'LPT']);
    });
});

// KLN 89 3-48: a runway numbered by true heading shows a small t between its ends. The sim has no flag for it, so the
// rule compares the number with the true and the magnetic direction (the maintainer, 2026-12-05, #568). Variation is
// east positive; the records give the true heading of the primary end.
describe('isTrueHeadingRunway (KLN 89 3-48)', () => {
    const named = (designation: string, direction: number) => rwy({designation, direction});

    it('is true for BGTL 8-26 at 84.9 true with 37 W: the number fits true, not magnetic (122)', () => {
        expect(isTrueHeadingRunway(named('8-26', 84.9), -37)).toBe(true);
    });

    it('is true for CYRB 17-35 at 166.7 true with 22 W (magnetic 188.7)', () => {
        expect(isTrueHeadingRunway(named('17-35', 166.7), -22)).toBe(true);
    });

    it('is false for KORD 4-22 at 39.5 true with 3.5 W: the number fits both, a normal runway', () => {
        expect(isTrueHeadingRunway(named('4-22', 39.5), -3.5)).toBe(false);
    });

    it('is false for a runway whose number fits neither direction', () => {
        expect(isTrueHeadingRunway(named('8-26', 130), -5)).toBe(false);
    });

    it('is false for a magnetically numbered runway with a large variation', () => {
        expect(isTrueHeadingRunway(named('12-30', 163), -37)).toBe(false); //magnetic 200, the number 120 fits neither
        expect(isTrueHeadingRunway(named('20-02', 163), -37)).toBe(false); //the number 200 fits only the magnetic direction
    });

    it('wraps at north: 36-18 at 2 true with 30 E is true (magnetic 332)', () => {
        expect(isTrueHeadingRunway(named('36-18', 2), 30)).toBe(true);
        expect(isTrueHeadingRunway(named('36-18', 2), 0)).toBe(false); //fits both
    });

    it('reads the number of a runway with a letter and a one-way designation', () => {
        expect(isTrueHeadingRunway(named('08L-26R', 84.9), -37)).toBe(true);
        expect(isTrueHeadingRunway(named('', 84.9), -37)).toBe(false);
    });

    it('takes 10 degrees as inside and more as outside', () => {
        expect(isTrueHeadingRunway(named('8-26', 90), -37)).toBe(true);
        expect(isTrueHeadingRunway(named('8-26', 90.1), -37)).toBe(false);
    });

    it('decides by the sign of the variation: west adds to the true direction, east subtracts', () => {
        expect(isTrueHeadingRunway(named('8-26', 85), -8)).toBe(true); //magnetic 93, 13 off
        expect(isTrueHeadingRunway(named('8-26', 75), 8)).toBe(true); //magnetic 67, 13 off
    });

    it('takes exactly 10 degrees off the magnetic direction as fitting it', () => {
        expect(isTrueHeadingRunway(named('8-26', 85), -5)).toBe(false); //magnetic 90, exactly 10 off
        expect(isTrueHeadingRunway(named('8-26', 85), -5.1)).toBe(true); //magnetic 90.1
    });

    it('reads the number only at the start of the designation', () => {
        //an unanchored reading would take the 1 of A1-19: it fits the true 10 and not the magnetic 340
        expect(isTrueHeadingRunway(named('A1-19', 10), 30)).toBe(false);
    });
});
