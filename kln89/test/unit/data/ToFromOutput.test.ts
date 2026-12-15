import {describe, expect, it} from 'vitest';
import {toFromOutput} from '../../../src/data/ToFromOutput';

describe('toFromOutput', () => {
    it.each([
        // Right of the course
        [0, 84, 1],
        [0, 86, -1],
        [0, 94, -1],
        [0, 96, 2],
        // Left of it
        [100, 16, 1],
        [100, 14, -1],
        [100, 6, -1],
        [100, 4, 2],
        // Across north
        [359, 3, 1],
        [359, 93, -1],
        [2, 272, -1],
        // 2 and 268 are 94 degrees apart, still in the band; 266 is 96 apart
        [2, 268, -1],
        [2, 266, 2],
        // The self test
        [315, 130, 2],
    ])('course %d, bearing %d: %d', (course, bearing, expected) => {
        expect(toFromOutput(true, course, bearing, false)).toBe(expected);
    });

    it('the band is the angles, not the engine\'s TO or FROM: a valid engine gives the same with false', () => {
        expect(toFromOutput(false, 0, 84, false)).toBe(1);
        expect(toFromOutput(false, 0, 90, false)).toBe(-1);
        expect(toFromOutput(false, 0, 180, false)).toBe(2);
    });

    it('is -1 at exactly 85 and 95 degrees', () => {
        expect(toFromOutput(true, 0, 85, false)).toBe(-1);
        expect(toFromOutput(true, 0, 95, false)).toBe(-1);
        expect(toFromOutput(true, 0, 275, false)).toBe(-1);
        expect(toFromOutput(true, 0, 265, false)).toBe(-1);
    });

    it('is 0 while the engine is flagged, whatever the angles', () => {
        expect(toFromOutput(null, 0, 0, false)).toBe(0);
        expect(toFromOutput(null, 0, 180, false)).toBe(0);
    });

    it('is 0 without a course or a bearing', () => {
        expect(toFromOutput(true, null, 10, false)).toBe(0);
        expect(toFromOutput(true, 10, null, false)).toBe(0);
        expect(toFromOutput(false, null, null, false)).toBe(0);
    });

    // The KLN 89 trainer, 2026-12-15 (docs/kln89-trainer-record.md): TO with the desired track of an arc and the bearing 165
    // degrees apart
    it.each<[boolean | null, number | null, number | null, number]>([
        [true, 0, 87, 1],
        [true, 0, 165, 1],
        [false, 0, 93, 2],
        [false, 0, 10, 2],
        // Flagged, or without a course or a bearing, 0 as off an arc
        [null, 0, 0, 0],
        [true, null, 10, 0],
        [false, 10, null, 0],
    ])('follows the engine on a DME arc, without the band: TO %s, course %s, bearing %s: %d', (toFrom, course, bearing, expected) => {
        expect(toFromOutput(toFrom, course, bearing, true)).toBe(expected);
    });
});
