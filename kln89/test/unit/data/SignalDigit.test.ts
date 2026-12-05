import {describe, expect, it} from 'vitest';
import {signalDigit} from '../../../src/data/SignalDigit';

describe('signalDigit', () => {
    it('reads 4 at the lock threshold of SNR 30, the install manual\'s marginal, and 3 just below it', () => {
        expect(signalDigit(30)).toBe(4);
        expect(signalDigit(29.99)).toBe(3);
    });

    it('steps one digit per 3 dB', () => {
        expect(signalDigit(32.99)).toBe(4);
        expect(signalDigit(33)).toBe(5);
        expect(signalDigit(35)).toBe(5);
        expect(signalDigit(36)).toBe(6);
        expect(signalDigit(39)).toBe(7);
        expect(signalDigit(42)).toBe(8);
        expect(signalDigit(44.99)).toBe(8);
        expect(signalDigit(45)).toBe(9);
    });

    it('stays within 0 and 9', () => {
        expect(signalDigit(18)).toBe(0);
        expect(signalDigit(17.99)).toBe(0);
        expect(signalDigit(0)).toBe(0);
        expect(signalDigit(-5)).toBe(0);
        expect(signalDigit(60)).toBe(9);
        expect(signalDigit(99)).toBe(9);
    });

    it('reads mostly 7 to 9 for the SNRs of a clear sky on a booted unit', () => {
        // The SNRs the signal model gave the eight satellites of poweredUnit() at HOME (2026-12-05); the two at 10 degrees
        // elevation are the weakest
        const clearSky = [38.9, 40.3, 51.2, 42.6, 50.1, 48.1, 49.1, 46.5];
        expect(clearSky.map(signalDigit)).toEqual([6, 7, 9, 8, 9, 9, 9, 9]);
    });
});
