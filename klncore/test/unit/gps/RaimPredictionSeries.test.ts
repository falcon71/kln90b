import {describe, expect, it} from 'vitest';
import {GPSPredictionContext} from '@microsoft/msfs-sdk';
import {RAIM_SERIES_OFFSETS_MIN, RaimPredictionSeries} from '../../../src/gps/RaimPredictionSeries';
import {RAIM_ENROUTE_NOT_APPROACH, stubSatellites} from '../../../testing/gps/predictionStub';

const MIN = 60000;
const ETA = 1_000_000_000_000;

interface CountingContext {
    readonly context: GPSPredictionContext;
    readonly positions: [number, number, number, number][];
    predictions: number;
    release(): void;
}

/** A context over the fixed sky of the stubs whose awaitInit resolves at release(), or at once */
function countingContext(held: boolean): CountingContext {
    const satellites = stubSatellites(RAIM_ENROUTE_NOT_APPROACH);
    let release = () => {};
    const init = held ? new Promise<void>(resolve => { release = resolve; }) : Promise.resolve();
    const stub: CountingContext = {
        positions: [],
        predictions: 0,
        release: () => release(),
        context: {
            awaitInit: () => init,
            getSatellites: () => satellites,
            setPosition(lat: number, lon: number, altitude: number, time: number) {
                stub.positions.push([lat, lon, altitude, time]);
                return this;
            },
            predict() {
                stub.predictions++;
                return this;
            },
        } as unknown as GPSPredictionContext,
    };
    return stub;
}

async function ready(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
}

describe('RaimPredictionSeries', () => {
    it('computes one sample per tick, in time order', async () => {
        const stub = countingContext(false);
        const series = new RaimPredictionSeries(stub.context);
        await ready();
        series.start(50, 8, ETA, false, 2);
        for (let i = 0; i < 7; i++) {
            series.tick();
            expect(series.results().filter(r => r !== null)).toHaveLength(i + 1);
            expect(series.results()[i]).not.toBeNull();
            expect(stub.predictions).toBe(i + 1);
        }
        expect(stub.positions[0]).toEqual([50, 8, 0, ETA - 15 * MIN]);
        expect(stub.positions[6]).toEqual([50, 8, 0, ETA + 15 * MIN]);
        expect(RAIM_SERIES_OFFSETS_MIN).toEqual([-15, -10, -5, 0, 5, 10, 15]);
        expect(series.sampleTime(3)).toBe(ETA);
        expect(series.sampleTime(6)).toBe(ETA + 15 * MIN);
    });

    it('is done after seven ticks and computes nothing more', async () => {
        const stub = countingContext(false);
        const series = new RaimPredictionSeries(stub.context);
        await ready();
        series.start(50, 8, ETA, false, 2);
        for (let i = 0; i < 6; i++) {
            series.tick();
        }
        expect(series.isDone()).toBe(false);
        expect(series.isRunning()).toBe(true);
        series.tick();
        expect(series.isDone()).toBe(true);
        expect(series.isRunning()).toBe(false);
        series.tick();
        expect(stub.predictions).toBe(7);
    });

    it('waits for awaitInit before the first sample', async () => {
        const stub = countingContext(true);
        const series = new RaimPredictionSeries(stub.context);
        await ready();
        series.start(50, 8, ETA, false, 2);
        series.tick();
        series.tick();
        expect(stub.predictions).toBe(0);
        expect(series.results().every(r => r === null)).toBe(true);
        stub.release();
        await ready();
        series.tick();
        expect(stub.predictions).toBe(1);
        expect(series.results()[0]).not.toBeNull();
    });

    it('drops a running series on start', async () => {
        const stub = countingContext(false);
        const series = new RaimPredictionSeries(stub.context);
        await ready();
        series.start(50, 8, ETA, false, 2);
        series.tick();
        series.tick();
        series.start(51, 9, ETA + MIN, false, 2);
        expect(series.results().every(r => r === null)).toBe(true);
        series.tick();
        expect(stub.positions[2]).toEqual([51, 9, 0, ETA + MIN - 15 * MIN]);
        expect(series.results().filter(r => r !== null)).toHaveLength(1);
    });

    it('is empty before start and after cancel', async () => {
        const stub = countingContext(false);
        const series = new RaimPredictionSeries(stub.context);
        await ready();
        expect(series.results()).toHaveLength(7);
        expect(series.isRunning()).toBe(false);
        expect(series.isDone()).toBe(false);
        series.tick();
        expect(stub.predictions).toBe(0);
        series.start(50, 8, ETA, false, 2);
        series.tick();
        series.cancel();
        expect(series.results().every(r => r === null)).toBe(true);
        expect(series.isRunning()).toBe(false);
        series.tick();
        expect(stub.predictions).toBe(1);
    });

    it('gives the answers of predictRaim for the limit', async () => {
        const stub = countingContext(false);
        const series = new RaimPredictionSeries(stub.context);
        await ready();
        series.start(50, 8, ETA, false, 2);
        for (let i = 0; i < 7; i++) series.tick();
        expect(series.results()).toEqual([true, true, true, true, true, true, true]);
        series.start(50, 8, ETA, false, 0.3);
        for (let i = 0; i < 7; i++) series.tick();
        expect(series.results()).toEqual([false, false, false, false, false, false, false]);
    });

    it('passes altitudeAided to every sample', async () => {
        const stub = countingContext(false);
        const series = new RaimPredictionSeries(stub.context);
        await ready();
        series.start(50, 8, ETA, true, 0.3);
        for (let i = 0; i < 7; i++) series.tick();
        expect(series.results()).toEqual([true, true, true, true, true, true, true]);
        series.start(50, 8, ETA, false, 0.3);
        for (let i = 0; i < 7; i++) series.tick();
        expect(series.results()).toEqual([false, false, false, false, false, false, false]);
    });
});
