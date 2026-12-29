import {describe, expect, it} from 'vitest';
import {RollCommandLimiter} from '../../../src/services/RollCommandLimiter';

// The limiter of the KLN 89 trainer's program (#702, read and flown 2026-12-29;
// docs/kln89-trainer-data/2026-12-29/report-roll-steering.md, section 2.2). The first runs are worked out by hand from the rule in 7.3 of
// docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md; the peaks and times are the report's
const limiter = () => new RollCommandLimiter({rollCommandBank: 0, rollCommandStep: 0});

/** The bank after each run toward `wanted` */
const run = (l: RollCommandLimiter, wanted: number, runs: number) => Array.from({length: runs}, () => l.advance(wanted));

describe('RollCommandLimiter (7.3)', () => {
    it.each([1, -1])('starts from 0 toward 25 degrees, side %d', side => {
        const banks = run(limiter(), 25 * side, 8);
        [0.015, 0.045, 0.09, 0.15, 0.225, 0.315, 0.415, 0.515].forEach((expected, i) => expect(banks[i] * side, `run ${i + 1}`).toBeCloseTo(expected, 6));
    });

    it.each([1, -1])('peaks at 25.20 and is within 0.1 degrees for good from run 155 on, side %d', side => {
        const banks = run(limiter(), 25 * side, 400).map(bank => bank * side);
        expect(Math.abs(Math.max(...banks) - 25.2)).toBeLessThan(0.01);
        const lastOutside = banks.reduce((last, bank, i) => Math.abs(bank - 25) > 0.1 ? i : last, -1);
        expect(lastOutside + 2).toBe(155);
    });

    it('peaks at 5.20 toward 5 degrees', () => {
        expect(Math.abs(Math.max(...run(limiter(), 5, 200)) - 5.2)).toBeLessThan(0.01);
    });

    it('moves by at most 0.2 degrees a run, and by 0.1 below 2 degrees of bank', () => {
        const banks = [0, ...run(limiter(), 25, 100)];
        const steps = banks.slice(1).map((bank, i) => bank - banks[i]);
        expect(Math.max(...steps)).toBeCloseTo(0.2, 9);
        expect(Math.max(...steps.filter((_, i) => banks[i] < 2))).toBeCloseTo(0.1, 9);
    });

    it('goes from 25 to -25 degrees through 0 in run 138', () => {
        const l = limiter();
        run(l, 25, 400);
        expect(run(l, -25, 200).findIndex(bank => bank <= 0) + 1).toBe(138);
    });

    it('starts again from 0 after a reset, its speed too', () => {
        const l = limiter();
        run(l, 25, 50);
        l.reset();
        expect(l.advance(-25)).toBeCloseTo(-0.015, 9);
    });
});
