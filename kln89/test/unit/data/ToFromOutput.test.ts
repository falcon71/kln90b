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
        expect(toFromOutput(true, course, bearing)).toBe(expected);
    });

    it('the band is the angles, not the engine\'s TO or FROM: a valid engine gives the same with false', () => {
        expect(toFromOutput(false, 0, 84)).toBe(1);
        expect(toFromOutput(false, 0, 90)).toBe(-1);
        expect(toFromOutput(false, 0, 180)).toBe(2);
    });

    it('is -1 at exactly 85 and 95 degrees', () => {
        expect(toFromOutput(true, 0, 85)).toBe(-1);
        expect(toFromOutput(true, 0, 95)).toBe(-1);
        expect(toFromOutput(true, 0, 275)).toBe(-1);
        expect(toFromOutput(true, 0, 265)).toBe(-1);
    });

    it('is 0 while the engine is flagged, whatever the angles', () => {
        expect(toFromOutput(null, 0, 0)).toBe(0);
        expect(toFromOutput(null, 0, 180)).toBe(0);
    });

    it('is 0 without a course or a bearing', () => {
        expect(toFromOutput(true, null, 10)).toBe(0);
        expect(toFromOutput(true, 10, null)).toBe(0);
        expect(toFromOutput(false, null, null)).toBe(0);
    });
});
