import {describe, expect, it} from 'vitest';
import {
    efficiency, enduranceSeconds, extraFuel, formatEfficiency, formatEndurance, formatFuel, fuelRequired, landingFuel,
    rangeDistance,
} from '../../../src/data/FuelPlanning';

const HOUR = 3600;

// Source: the design of session 16, section 11 (4-41 to 4-44); the figures are the task's worked values, the formats of the computed values are calls (the trainer showed dashes only)
describe('the fuel arithmetic (design 11; 4-41 to 4-44)', () => {
    it('fuel required is the flow over the ETE: 30 per hour for 3 hours is 90', () => {
        expect(fuelRequired(30, 3 * HOUR)).toBe(90);
    });

    it('fuel required is null without a flow, with a flow of 0 (a call) or without an ETE', () => {
        expect(fuelRequired(null, HOUR)).toBeNull();
        expect(fuelRequired(0, HOUR)).toBeNull();
        expect(fuelRequired(30, null)).toBeNull();
    });

    it('landing fuel is the fuel on board less the fuel required: 126 less 90 is 36', () => {
        expect(landingFuel(126, 90)).toBe(36);
        expect(landingFuel(null, 90)).toBeNull();
        expect(landingFuel(126, null)).toBeNull();
    });

    it('extra fuel is the landing fuel less the reserve: 36 less 30 is 6', () => {
        expect(extraFuel(36, 30)).toBe(6);
        expect(extraFuel(null, 30)).toBeNull();
    });

    it('endurance of 126 on board, 30 reserve and 29 per hour is 3:18', () => {
        const seconds = enduranceSeconds(126, 30, 29);
        expect(formatEndurance(seconds)).toBe(' 3:18');
    });

    it('endurance is never negative: the reserve above the fuel on board gives 0 (a call)', () => {
        expect(enduranceSeconds(10, 30, 29)).toBe(0);
        expect(formatEndurance(0)).toBe(' 0:00');
    });

    it('endurance is null without a fuel on board or a flow', () => {
        expect(enduranceSeconds(null, 0, 29)).toBeNull();
        expect(enduranceSeconds(100, 0, null)).toBeNull();
        expect(enduranceSeconds(100, 0, 0)).toBeNull();
    });

    it('range is the endurance at the groundspeed: 3.3 hours at 27.3 knots is about 90', () => {
        expect(rangeDistance(11880, 27.3)).toBeCloseTo(90.09, 2);
        expect(rangeDistance(null, 27.3)).toBeNull();
        expect(rangeDistance(11880, null)).toBeNull();
    });

    it('efficiency is the groundspeed over the flow: 180 knots at 29 per hour shows 6.2', () => {
        expect(formatEfficiency(efficiency(180, 29))).toBe(' 6.2');
        expect(efficiency(180, null)).toBeNull();
        expect(efficiency(180, 0)).toBeNull();
    });

    it('formatEndurance truncates the minutes and dashes none and 100 hours (a call)', () => {
        expect(formatEndurance(HOUR + 59 * 60 + 59)).toBe(' 1:59');
        expect(formatEndurance(99 * HOUR + 3540)).toBe('99:59');
        expect(formatEndurance(100 * HOUR)).toBe('--:--');
        expect(formatEndurance(null)).toBe('--:--');
    });

    it('formatEfficiency: one decimal below 100, whole from 100, dashes for none or too wide (a call)', () => {
        expect(formatEfficiency(99.94)).toBe('99.9');
        expect(formatEfficiency(99.96)).toBe(' 100');
        expect(formatEfficiency(123.4)).toBe(' 123');
        expect(formatEfficiency(12345)).toBe('----');
        expect(formatEfficiency(null)).toBe('----');
        expect(formatEfficiency(-1)).toBe('----');
    });

    it('formatFuel rounds and right-aligns in the cells', () => {
        expect(formatFuel(7.6, 5)).toBe('    8');
        expect(formatFuel(0, 4)).toBe('   0');
    });

    it('formatFuel keeps a minus sign inside the cells (a call)', () => {
        expect(formatFuel(-12, 5)).toBe('  -12');
    });

    it('formatFuel dashes a value that does not fit, and none (a call)', () => {
        expect(formatFuel(123456, 5)).toBe('-----');
        expect(formatFuel(-12345, 5)).toBe('-----');
        expect(formatFuel(null, 5)).toBe('-----');
        expect(formatFuel(NaN, 4)).toBe('----');
    });
});
