import {describe, expect, it} from 'vitest';
import {formatBearing3, formatCourse3, formatDistance4, formatLatitude, formatLongitude, formatSpeed} from '../../../src/data/Format';

describe('formatLatitude and formatLongitude', () => {
    it('format degrees and minutes in eleven cells', () => {
        expect(formatLatitude(43 + 7.01 / 60)).toBe('N 43\u00B007.01\'');
        expect(formatLongitude(-(88 + 17.06 / 60))).toBe('W 88\u00B017.06\'');
        expect(formatLongitude(-133.5)).toBe('W133\u00B030.00\'');
        expect(formatLatitude(-0.5)).toBe('S  0\u00B030.00\'');
        expect(formatLongitude(8.5)).toBe('E  8\u00B030.00\'');
    });

    it('read N and E on the equator and the meridian, and E and W at 180', () => {
        expect(formatLatitude(0)).toBe('N  0\u00B000.00\'');
        expect(formatLongitude(0)).toBe('E  0\u00B000.00\'');
        expect(formatLongitude(180)).toBe('E180\u00B000.00\'');
        expect(formatLongitude(-180)).toBe('W180\u00B000.00\'');
    });

    it('show dashes without a value', () => {
        expect(formatLatitude(null)).toBe('- --\u00B0--.--\'');
        expect(formatLongitude(null)).toBe('----\u00B0--.--\'');
    });

    it('never round the minutes to 60.00', () => {
        expect(formatLatitude(43 + 59.999 / 60)).toBe('N 44\u00B000.00\'');
        expect(formatLongitude(-(88 + 59.996 / 60))).toBe('W 89\u00B000.00\'');
    });
});

describe('formatDistance4', () => {
    it('has one decimal below 100 and none from 100 on', () => {
        expect(formatDistance4(25)).toBe('25.0');
        expect(formatDistance4(5.66)).toBe(' 5.7');
        expect(formatDistance4(149.4)).toBe(' 149');
        expect(formatDistance4(99.96)).toBe(' 100');
        expect(formatDistance4(99.94)).toBe('99.9');
    });

    it('clamps at 9999 and shows dashes for null', () => {
        expect(formatDistance4(9999)).toBe('9999');
        expect(formatDistance4(12345)).toBe('9999');
        expect(formatDistance4(null)).toBe('----');
        expect(formatDistance4(NaN)).toBe('----');
        expect(formatDistance4(Infinity)).toBe('----');
    });

    it('shows a negative distance as zero', () => {
        expect(formatDistance4(-3)).toBe(' 0.0');
    });
});

describe('formatBearing3', () => {
    it('pads with blanks and wraps 360 to 0', () => {
        expect(formatBearing3(315)).toBe('315');
        expect(formatBearing3(25.6)).toBe(' 26');
        expect(formatBearing3(8)).toBe('  8');
        expect(formatBearing3(0)).toBe('  0');
        expect(formatBearing3(359.6)).toBe('  0');
        expect(formatBearing3(null)).toBe('---');
        expect(formatBearing3(NaN)).toBe('---');
        expect(formatBearing3(-10)).toBe('350');
        expect(formatBearing3(359.5)).toBe('  0');
        expect(formatBearing3(359.4)).toBe('359');
    });
});

describe("formatCourse3 and formatSpeed (NAV 4's status row 3 and menu: the KLN 89 trainer, 2026-12-08, sections 5 and 7)", () => {
    it('a course in three digits with leading zeros, rounded, dashes without one', () => {
        expect([formatCourse3(86), formatCourse3(95.4), formatCourse3(5), formatCourse3(359.6), formatCourse3(-1), formatCourse3(null)])
            .toEqual(['086', '095', '005', '000', '359', '---']);
    });

    it('a speed right-aligned in its cells, clamped, two dashes without one (a call of the design of session 8a)', () => {
        expect([formatSpeed(0, 3), formatSpeed(59.6, 3), formatSpeed(1234, 3), formatSpeed(177, 4), formatSpeed(null, 3), formatSpeed(null, 4)])
            .toEqual(['  0', ' 60', '999', ' 177', ' --', '  --']);
    });
});
