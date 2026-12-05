import {describe, expect, it} from 'vitest';
import {FacilityFrequency, FacilityFrequencyType, ICAO} from '@microsoft/msfs-sdk';
import {formatFrequency, isAfis} from '../../../../src/data/navdata/Frequencies';

function freq(type: FacilityFrequencyType, freqMHz: number, name = ''): FacilityFrequency {
    return {name, icao: '', icaoStruct: ICAO.emptyValue(), freqMHz, freqBCD16: 0, type};
}

describe('formatFrequency (KLN 90B 3-45, 3-52)', () => {
    it('shows a VHF frequency in MHz with two decimals', () => {
        expect(formatFrequency(122.6)).toBe('122.60');
        expect(formatFrequency(122.19999694824219)).toBe('122.20');
    });

    it('shows an HF frequency in kHz without a decimal point', () => {
        expect(formatFrequency(5.68)).toBe('5680');
    });

    // 30 MHz is the last HF frequency: the boundary falls on the kHz side, 30.01 is already VHF-style
    it('shows 30 MHz in kHz, and the next value above it in MHz, padded to three digits', () => {
        expect(formatFrequency(30)).toBe('30000');
        expect(formatFrequency(30.01)).toBe('030.01');
    });
});

// #481: the sim delivers AFIS services as Unicom with a name ending in INFORMATION
describe('isAfis', () => {
    it('is true for a Unicom whose name ends in INFORMATION', () => {
        expect(isAfis(freq(FacilityFrequencyType.Unicom, 118.5, 'VERNAC INFORMATION'))).toBe(true);
    });

    it('is false for any other Unicom and for another type with that name', () => {
        expect(isAfis(freq(FacilityFrequencyType.Unicom, 122.8, 'KAAA AIRPORT'))).toBe(false);
        expect(isAfis(freq(FacilityFrequencyType.Unicom, 122.8, 'VERNAC INFORMATION NORD'))).toBe(false);
        expect(isAfis(freq(FacilityFrequencyType.FSS, 118.5, 'VERNAC INFORMATION'))).toBe(false);
    });
});
