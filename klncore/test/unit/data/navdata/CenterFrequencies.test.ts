import {describe, expect, it} from 'vitest';
import {BoundaryType, LodBoundary} from '@microsoft/msfs-sdk';
import {circularAirspace} from '../../../../testing/navdata/airspaces';
import {centerFrequencies} from '../../../../src/data/navdata/CenterFrequencies';

function center(name: string, freq: number): LodBoundary {
    return new LodBoundary(circularAirspace(name, BoundaryType.Center, [50, 8], 100, {frequencyMHz: freq, frequencyName: name}));
}

describe('centerFrequencies', () => {
    it('gives the frequencies of the Centers once each, sorted (KLN 90B 3-52, #251)', () => {
        const result = centerFrequencies([center('A CTR', 132.85), center('B CTR', 118.55), center('C CTR', 132.85)]);

        expect(result.map(f => f.freqMHz)).toEqual([118.55, 132.85]);
        expect(result.map(f => f.name)).toEqual(['B CTR', 'A CTR']);
    });

    it('gives nothing for no Center', () => {
        expect(centerFrequencies([])).toEqual([]);
    });
});
