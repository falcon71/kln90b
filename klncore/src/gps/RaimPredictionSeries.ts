import {GPSPredictionContext} from '@microsoft/msfs-sdk';
import {CalcTickable} from '../TickController';
import {predictRaim} from './GpsSolution';

/** The times of the series relative to the ETA, in minutes: 15 minutes before to 15 minutes after, in steps of 5 */
export const RAIM_SERIES_OFFSETS_MIN: readonly number[] = [-15, -10, -5, 0, 5, 10, 15];

const MS_PER_MIN = 60000;

/**
 * The RAIM prediction at a destination for ETA -15 to +15 minutes in steps of 5 (KLN 90B 6-19, 6-20; KLN 89 5-27, 5-28,
 * figures 5-29, 5-30). One prediction is a run of the SDK's prediction context, which is costly, so a tick computes at
 * most one sample and the series fills over seven ticks. It computes nothing before the context's awaitInit has resolved.
 */
export class RaimPredictionSeries implements CalcTickable {
    private initialized = false;
    private active = false;
    private lat = 0;
    private lon = 0;
    private etaMs = 0;
    private altitudeAided = false;
    private halNm = 0;
    private next = 0;
    private readonly samples: (boolean | null)[] = RAIM_SERIES_OFFSETS_MIN.map(() => null);

    constructor(private readonly prediction: GPSPredictionContext) {
        prediction.awaitInit().then(() => {
            this.initialized = true;
        });
    }

    /** Starts a new series and drops a running one */
    public start(lat: number, lon: number, etaMs: number, altitudeAided: boolean, halNm: number): void {
        this.clear();
        this.lat = lat;
        this.lon = lon;
        this.etaMs = etaMs;
        this.altitudeAided = altitudeAided;
        this.halNm = halNm;
        this.active = true;
    }

    public cancel(): void {
        this.clear();
        this.active = false;
    }

    public tick(): void {
        if (!this.active || !this.initialized || this.next >= this.samples.length) {
            return;
        }
        this.samples[this.next] = predictRaim(this.prediction, this.lat, this.lon, this.sampleTime(this.next), this.altitudeAided, this.halNm);
        this.next++;
    }

    /** Seven answers, null for a sample not yet computed. This is the live array, which a restart clears: read it each time, do not keep it as a snapshot */
    public results(): readonly (boolean | null)[] {
        return this.samples;
    }

    public isRunning(): boolean {
        return this.active && this.next < this.samples.length;
    }

    public isDone(): boolean {
        return this.active && this.next >= this.samples.length;
    }

    /** The time of sample i as a Javascript timestamp */
    public sampleTime(i: number): number {
        return this.etaMs + RAIM_SERIES_OFFSETS_MIN[i] * MS_PER_MIN;
    }

    private clear(): void {
        this.next = 0;
        for (let i = 0; i < this.samples.length; i++) {
            this.samples[i] = null;
        }
    }
}
