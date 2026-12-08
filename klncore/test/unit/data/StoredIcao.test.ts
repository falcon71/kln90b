import {describe, expect, it} from 'vitest';
import {parseIcaoStringV2} from '../../../src/data/StoredIcao';

// Contract source: the stored V2 ICAO string of the user waypoint and flight plan slots (kln90b/docs/architecture.md,
// Core 7): type (1), region (2), airport (8), ident (8), each left-aligned and padded with blanks (#575)
describe('parseIcaoStringV2', () => {
    it('reads an airport, whose region and airport are blank', () => {
        const value = parseIcaoStringV2('A          KAAA    ');
        expect(value?.type).toBe('A');
        expect(value?.ident).toBe('KAAA');
    });

    it('reads an intersection with its region', () => {
        const value = parseIcaoStringV2('WK1        ABC     ');
        expect(value?.type).toBe('W');
        expect(value?.region).toBe('K1');
        expect(value?.ident).toBe('ABC');
    });

    it('reads an ident with a blank inside (#343)', () => {
        expect(parseIcaoStringV2('UXX        A B     ')?.ident).toBe('A B');
    });

    it('reads a terminal intersection with its airport', () => {
        const value = parseIcaoStringV2('WK1LONGAPT TERM    ');
        expect(value?.airport).toBe('LONGAPT');
        expect(value?.ident).toBe('TERM');
    });

    it('rejects a V1 airport cut at 19 characters', () => {
        expect(parseIcaoStringV2('A      KAAA VK1    ')).toBeNull();
    });

    it('rejects a type that is no stored waypoint', () => {
        expect(parseIcaoStringV2('QK1        ABC     ')).toBeNull();
    });

    it('rejects a short string', () => {
        expect(parseIcaoStringV2('W          ')).toBeNull();
    });

    it('rejects a blank ident', () => {
        expect(parseIcaoStringV2('WK1                ')).toBeNull();
    });

    it('rejects an ident with a leading blank', () => {
        expect(parseIcaoStringV2('WK1         ABC    ')).toBeNull();
    });
});
