import {describe, expect, it} from 'vitest';
import {NAV4_RANGE_LABELS_KM, NAV4_RANGES_NM, stepRange} from '../../../src/data/MapRanges';

describe('MapRanges', () => {
    it('the steps of the trainer in NM and km (the KLN 89 trainer, 2026-12-08)', () => {
        expect(NAV4_RANGES_NM).toEqual([1, 2, 3, 5, 7, 10, 12, 15, 17, 20, 25, 30, 40, 60, 80, 100, 120, 160, 240, 320, 500]);
        expect(NAV4_RANGE_LABELS_KM).toEqual([2, 4, 6, 9, 13, 18, 22, 28, 32, 37, 46, 55, 75, 110, 150, 185, 220, 300, 440, 600, 925]);
        expect(NAV4_RANGE_LABELS_KM.length).toBe(NAV4_RANGES_NM.length);
        expect(stepRange(5, 1)).toBe(7);
        expect(stepRange(5, -1)).toBe(3);
        expect(stepRange(17, 1)).toBe(20);
    });

    it('a range outside the list steps from the nearest range below it (a call of the design: a saved range that is not in the list)', () => {
        expect(stepRange(6, 1)).toBe(7);
        expect(stepRange(6, -1)).toBe(3);
    });

    it('AUTO wraps between 500 and 1 both ways (the KLN 89 trainer, 2026-12-08)', () => {
        expect(stepRange(500, 1)).toBe(0);
        expect(stepRange(0, 1)).toBe(1);
        expect(stepRange(1, -1)).toBe(0);
        expect(stepRange(0, -1)).toBe(500);
    });
});
