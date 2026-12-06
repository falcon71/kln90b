import {describe, expect, it} from 'vitest';
import {filterLengthFt, shownLength, stepLength} from '../../../src/data/NearestCriteria';

// The length of SET 6 (KLN 89 3-28): 1000 to 5000 ft, or 300 to 1500 m, in steps of 100 of the unit
describe('the length of the nearest airport criteria', () => {
    it('shows the stored feet in the unit, rounded to 100 and clamped to the range', () => {
        expect(shownLength(1000, 'ft')).toBe(1000);
        expect(shownLength(5000, 'm')).toBe(1500);
        expect(shownLength(600 / 0.3048, 'ft')).toBe(2000);
        expect(shownLength(1000, 'm')).toBe(300);
        expect(shownLength(9000, 'ft')).toBe(5000);
        expect(shownLength(100, 'ft')).toBe(1000);
    });

    it('steps by 100 of the unit and wraps at the ends', () => {
        expect(stepLength(1000, 'ft', 1)).toBe(1100);
        expect(stepLength(5000, 'ft', 1)).toBe(1000);
        expect(stepLength(1000, 'ft', -1)).toBe(5000);
        expect(shownLength(stepLength(1500 / 0.3048, 'm', 1), 'm')).toBe(300);
        expect(shownLength(stepLength(984.25, 'm', 1), 'm')).toBe(400);
        expect(shownLength(stepLength(984.25, 'm', -1), 'm')).toBe(1500);
    });

    it('steps onto the ends of the range', () => {
        expect(stepLength(4900, 'ft', 1)).toBe(5000);
        expect(stepLength(1100, 'ft', -1)).toBe(1000);
        expect(shownLength(stepLength(1400 / 0.3048, 'm', 1), 'm')).toBe(1500);
        expect(shownLength(stepLength(400 / 0.3048, 'm', -1), 'm')).toBe(300);
    });

    it('steps from the shown length, not the stored one', () => {
        // 1968.5 ft shows 2000 ft, so a step gives 2100
        expect(stepLength(1968.5, 'ft', 1)).toBe(2100);
    });

    it('filters by the length the page shows, in feet', () => {
        expect(filterLengthFt(1968.5, 'ft')).toBe(2000);
        expect(filterLengthFt(5000, 'm')).toBeCloseTo(1500 / 0.3048, 6);
    });
});
