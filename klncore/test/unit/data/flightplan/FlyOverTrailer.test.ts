import {describe, expect, it} from 'vitest';
import {decodeFlyOverTrailer, encodeFlyOverTrailer} from '../../../../src/data/flightplan/FlyOverTrailer';

// Our own storage format, not the unit's: docs/superpowers/specs/2026-11-01-flyover-waypoints-design.md, section
// "Storage". The trailer is the leg count as two decimal digits, then one base64 character per six legs, least
// significant bit first. The expectations are literals worked out by hand from that description.
describe('fly-over trailer (characterization)', () => {
    it('is empty when no leg is a fly-over', () => {
        expect(encodeFlyOverTrailer([])).toBe('');
        expect(encodeFlyOverTrailer([false, false])).toBe('');
    });
    it('writes the count and one base64 character per six legs, least significant bit first', () => {
        expect(encodeFlyOverTrailer([false, true, false])).toBe('03C');
        expect(encodeFlyOverTrailer([false, false, false, false, false, true])).toBe('06g');
        expect(encodeFlyOverTrailer([false, false, false, false, false, false, true])).toBe('07AB');
        expect(encodeFlyOverTrailer(Array(30).fill(true))).toBe('30/////');
    });
    it('reads back what it wrote', () => {
        expect(decodeFlyOverTrailer('03C', 3)).toEqual([false, true, false]);
        expect(decodeFlyOverTrailer('07AB', 7)).toEqual([false, false, false, false, false, false, true]);
    });
    it('reads no trailer as no fly-over', () => {
        expect(decodeFlyOverTrailer('', 2)).toEqual([false, false]);
        expect(decodeFlyOverTrailer('', 3)).toEqual([false, false, false]);
    });
    it('decodes the flags of three legs', () => {
        expect(decodeFlyOverTrailer('03E', 3)).toEqual([false, false, true]);
    });
});

// #575: the read is strict. A trailer that does not decode is data that cannot be parsed, so the restore fails
describe('fly-over trailer that does not decode (#575)', () => {
    it('rejects a count that is not the number of legs', () => {
        expect(decodeFlyOverTrailer('04E', 3)).toBeNull();
        expect(decodeFlyOverTrailer('04C', 3)).toBeNull();
    });
    it('rejects a length that does not fit the legs', () => {
        expect(decodeFlyOverTrailer('03E!', 3)).toBeNull();
        expect(decodeFlyOverTrailer('03', 3)).toBeNull();
        expect(decodeFlyOverTrailer('03CA', 3)).toBeNull();
        expect(decodeFlyOverTrailer('0', 1)).toBeNull();
    });
    it('rejects a character outside base64', () => {
        expect(decodeFlyOverTrailer('03*', 3)).toBeNull();
        expect(decodeFlyOverTrailer('07*B', 7)).toBeNull();
    });
});
