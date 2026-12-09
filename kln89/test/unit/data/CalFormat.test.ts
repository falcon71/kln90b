import {describe, expect, it} from 'vitest';
import {formatAltitude5, formatDistance4Whole, formatFuel, formatHhMm, formatTripEte} from '../../../src/data/CalFormat';

describe('CalFormat', () => {
    it('formats a trip ETE as h:mm to the nearest minute', () => {
        expect(formatTripEte(400.7 * 60)).toBe('6:41');
        expect(formatTripEte(134.7 * 60)).toBe('2:15');
        expect(formatTripEte(0)).toBe('0:00');
        expect(formatTripEte(599.4 * 60)).toBe('9:59');
        expect(formatTripEte(599.6 * 60)).toBe('-:--');
        expect(formatTripEte(null)).toBe('-:--');
        expect(formatTripEte(599.5 * 60)).toBe('-:--');
        expect(formatTripEte(-30)).toBe('0:00');
    });

    it('formats fuel in four cells', () => {
        expect(formatFuel(7005.9)).toBe('7006');
        expect(formatFuel(140)).toBe(' 140');
        expect(formatFuel(9999.4)).toBe('9999');
        expect(formatFuel(10000)).toBe('----');
        expect(formatFuel(null)).toBe('----');
    });

    it('formats a whole distance in four cells', () => {
        expect(formatDistance4Whole(52.4)).toBe('  52');
        expect(formatDistance4Whole(9999.4)).toBe('9999');
        expect(formatDistance4Whole(10000)).toBe('----');
        expect(formatDistance4Whole(null)).toBe('----');
        expect(formatDistance4Whole(52.6)).toBe('  53');
        expect(formatDistance4Whole(9999.6)).toBe('----');
    });

    it('formats an altitude in five cells', () => {
        expect(formatAltitude5(-100)).toBe('-0100');
        expect(formatAltitude5(5000)).toBe('05000');
        expect(formatAltitude5(-11300)).toBe('-1130');
        expect(formatAltitude5(99900)).toBe('99900');
        expect(formatAltitude5(5049.6)).toBe('05050');
        expect(formatAltitude5(-100.4)).toBe('-0100');
        expect(formatAltitude5(null)).toBe('-----');
    });

    it('formats hours and minutes right aligned', () => {
        expect(formatHhMm(75, 5)).toBe(' 1:15');
        expect(formatHhMm(null, 5)).toBe(' -:--');
    });
});
