/** One interval of a RAIM prediction: the same answer from its first sample to its end, as JavaScript timestamps */
export interface RaimInterval {
    available: boolean;
    fromMs: number;
    toMs: number;
}

/** The samples of a RAIM prediction, as the core's RaimPredictionSeries gives them */
export interface RaimSamples {
    /** The answers, null for a sample not computed yet */
    results(): readonly (boolean | null)[];

    /** The time of sample i as a JavaScript timestamp */
    sampleTime(i: number): number;
}

/**
 * The samples of a done RAIM prediction merged into intervals of the same answer (5-28; figures 5-29 and 5-30; design
 * of session 19b, section 8.4): an interval runs from its first sample's time to the first sample of the next interval,
 * the last one to its own last sample. Figure 5-29 at ETA 14:15: available 14:00-14:20, not available 14:20-14:30.
 * Empty while a sample is not computed yet
 */
export function raimIntervals(series: RaimSamples): RaimInterval[] {
    const results = series.results();
    if (results.length === 0 || results.some(result => result === null)) {
        return [];
    }
    const intervals: RaimInterval[] = [];
    for (let i = 0; i < results.length; i++) {
        const time = series.sampleTime(i);
        const last = intervals[intervals.length - 1];
        if (last !== undefined && last.available === results[i]) {
            last.toMs = time;
            continue;
        }
        if (last !== undefined) {
            last.toMs = time;
        }
        intervals.push({available: results[i] as boolean, fromMs: time, toMs: time});
    }
    return intervals;
}
