import {describe, expect, it} from 'vitest';
import {formatFly} from '../../../src/pages/Nav1Page';
import {formatEte} from '../../../src/data/Format';

// The thresholds of Fly are a call of the design of session 8a, section 10; the documented rule takes them on the
// rounded value, so that a value never shows more cells than its range has

describe('formatFly', () => {
    it('takes the threshold on the rounded value: 9.996 shows 10.0, 99.96 shows 100', () => {
        expect(formatFly(9.994)).toBe('  9.99');
        expect(formatFly(9.996)).toBe('  10.0');
        expect(formatFly(99.94)).toBe('  99.9');
        expect(formatFly(99.96)).toBe('   100');
    });

    it('stops whole numbers at 9999, and shows dashes for none', () => {
        expect(formatFly(12345)).toBe('  9999');
        expect(formatFly(null)).toBe('  --.-');
        expect(formatFly(Number.NaN)).toBe('  --.-');
    });
});

describe('formatEte', () => {
    it('truncates: the seconds below a minute, the minutes above', () => {
        expect(formatEte(59.9)).toBe(':59');
        expect(formatEte(0.4)).toBe(':00');
        expect(formatEte(60)).toBe('0:01');
        expect(formatEte(3599.9)).toBe('0:59');
        expect(formatEte(359999)).toBe('99:59');
    });

    it('shows dashes from 100 hours, and for none or a negative value (a call: the KLN 90B\'s rule)', () => {
        expect(formatEte(360000)).toBe('--:--');
        expect(formatEte(null)).toBe('--:--');
        expect(formatEte(-1)).toBe('--:--');
    });
});
