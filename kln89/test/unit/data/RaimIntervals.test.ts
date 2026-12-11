import {describe, expect, it} from 'vitest';
import {raimIntervals, RaimSamples} from '../../../src/data/RaimIntervals';

const MINUTE_MS = 60000;
/** 14:15 UTC on a day, the ETA of figure 5-29 */
const ETA = Date.UTC(2026, 11, 11, 14, 15);

/** A time of that day, written here and not computed by the series */
function at(hours: number, minutes: number): number {
    return Date.UTC(2026, 11, 11, hours, minutes);
}

/** Seven samples at ETA -15 to +15 minutes in steps of 5, with the given answers */
function samples(answers: (boolean | null)[]): RaimSamples {
    return {
        results: () => answers,
        sampleTime: i => ETA + (i * 5 - 15) * MINUTE_MS,
    };
}

const T = true;
const F = false;

describe('raimIntervals, the samples of a RAIM prediction merged into intervals (KLN 89 5-28, figures 5-29 and 5-30)', () => {
    it('[t,t,t,t,f,f,f] at ETA 14:15 gives Available 14:00-14:20 and Not Available 14:20-14:30 (figure 5-29)', () => {
        expect(raimIntervals(samples([T, T, T, T, F, F, F]))).toEqual([
            {available: true, fromMs: at(14, 0), toMs: at(14, 20)},
            {available: false, fromMs: at(14, 20), toMs: at(14, 30)},
        ]);
    });

    it('all available gives one interval over the whole half hour', () => {
        expect(raimIntervals(samples([T, T, T, T, T, T, T]))).toEqual([
            {available: true, fromMs: at(14, 0), toMs: at(14, 30)},
        ]);
    });

    it('none available gives one interval Not Available', () => {
        expect(raimIntervals(samples([F, F, F, F, F, F, F]))).toEqual([
            {available: false, fromMs: at(14, 0), toMs: at(14, 30)},
        ]);
    });

    it('[t,f,t,f,t,f,t] gives seven intervals, each to the next sample, the last one a single sample', () => {
        expect(raimIntervals(samples([T, F, T, F, T, F, T]))).toEqual([
            {available: true, fromMs: at(14, 0), toMs: at(14, 5)},
            {available: false, fromMs: at(14, 5), toMs: at(14, 10)},
            {available: true, fromMs: at(14, 10), toMs: at(14, 15)},
            {available: false, fromMs: at(14, 15), toMs: at(14, 20)},
            {available: true, fromMs: at(14, 20), toMs: at(14, 25)},
            {available: false, fromMs: at(14, 25), toMs: at(14, 30)},
            {available: true, fromMs: at(14, 30), toMs: at(14, 30)},
        ]);
    });

    it('[f,f,t,t,t,f,f] gives three intervals', () => {
        expect(raimIntervals(samples([F, F, T, T, T, F, F]))).toEqual([
            {available: false, fromMs: at(14, 0), toMs: at(14, 10)},
            {available: true, fromMs: at(14, 10), toMs: at(14, 25)},
            {available: false, fromMs: at(14, 25), toMs: at(14, 30)},
        ]);
    });

    it('a series not done yet gives no interval', () => {
        expect(raimIntervals(samples([T, T, T, null, null, null, null]))).toEqual([]);
        expect(raimIntervals(samples([null, null, null, null, null, null, null]))).toEqual([]);
    });
});
