import {describe, expect, it} from 'vitest';
import {AirportRunway, RunwayLightingType, RunwaySurfaceType} from '@microsoft/msfs-sdk';
import {getKLNLightingString, getKLNSurfaceString} from '../../../../src/data/navdata/RunwayTexts';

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
