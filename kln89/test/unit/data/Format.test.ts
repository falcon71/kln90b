import {describe, expect, it} from 'vitest';
import {formatBearing3, formatDistance4, formatLatitude, formatLongitude} from '../../../src/data/Format';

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
