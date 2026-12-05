import {describe, expect, it, vi} from 'vitest';
import {bootReceiver, BootedReceiver} from '../../../testing/gps/receiverBoot';
import {ExactMeasurement, GpsMeasurement, MeasurementInputs, SimulatedMeasurement} from '../../../src/gps/GpsMeasurement';
import {GpsErrorModel, SIGMA_FAST_M, SIGMA_SLOW_M} from '../../../src/gps/GpsErrorModel';
import {ALTITUDE_WEIGHT, computeGeometry, createSolutionMatrices, MAX_ROWS} from '../../../src/gps/GpsSolution';
import {GPSSatelliteState} from '@microsoft/msfs-sdk';
import {receiverRows} from '../../../src/gps/ReceiverStatus';
import {coreSimEnv} from '../../../testing/sim/install';
import {mulberry32} from '../../../testing/sim/random';

/**
 * The GPS altitude (KLN 89 3-63): the measurement's altitude in feet, held without a fix. The KLN 90B passes no option
 * and must not notice: no new draw, no new SimVar read.
 */

const BERLIN = {lat: 52, lon: 13};
const DEG = Math.PI / 180;
const FT_PER_M = 1 / 0.3048;
const sky = (zenithDeg: number, azimuthDeg: number): Float64Array => new Float64Array([zenithDeg * DEG, azimuthDeg * DEG]);
const FIVE_SATELLITES = [sky(20, 10), sky(50, 100), sky(70, 200), sky(40, 300), sky(60, 50)];

async function bootFlying(options: { gpsAltitude?: boolean; measurement?: GpsMeasurement; seed?: number; indicatedAltitude?: () => number | null }): Promise<BootedReceiver> {
    const r = await bootReceiver({position: BERLIN, almanac: true, ...options});
    coreSimEnv().sim.set('PLANE ALTITUDE', 'feet', 3456);
    r.powerOn();
    for (let s = 0; !r.gps.isValid(); s++) {
        if (s > 400) throw new Error('no fix within 400 s');
        r.tick();
    }
    return r;
}

describe('the vertical coefficients of computeGeometry', () => {
    it('are the up row of the same matrix the north and east coefficients come from', () => {
        const coefficients = new Float64Array(2 * MAX_ROWS);
        const matrices = createSolutionMatrices();
        const vertical = new Float64Array(MAX_ROWS);
        const geometry = computeGeometry(FIVE_SATELLITES, false, coefficients, matrices, vertical);
        expect(geometry.valid).toBe(true);

        for (let i = 0; i < 5; i++) {
            expect(vertical[i]).toBe(matrices.h[2 * MAX_ROWS + i]);
        }
        // Independent of the matrix: a range error that is the up part of every line of sight moves the fit up by
        // exactly that much, so the coefficients weighted by the lines of sight's up part sum to 1
        let sum = 0;
        for (let i = 0; i < 5; i++) {
            sum += vertical[i] * Math.cos(FIVE_SATELLITES[i][0]);
        }
        expect(sum).toBeCloseTo(1, 9);
    });

    it('leave the north and east coefficients as they are, and are written only when asked for', () => {
        const plain = new Float64Array(2 * MAX_ROWS);
        const withVertical = new Float64Array(2 * MAX_ROWS);
        const vertical = new Float64Array(MAX_ROWS).fill(-77);
        computeGeometry(FIVE_SATELLITES, true, plain);
        computeGeometry(FIVE_SATELLITES, true, withVertical, undefined, vertical);

        expect(Array.from(withVertical)).toEqual(Array.from(plain));
        // Five satellites and the altitude row
        expect(vertical[5]).not.toBe(-77);
        expect(vertical[6]).toBe(-77);
    });

    it('leave the array alone when the solution is not valid', () => {
        const vertical = new Float64Array(MAX_ROWS).fill(-77);
        const geometry = computeGeometry(FIVE_SATELLITES.slice(0, 3), false, new Float64Array(2 * MAX_ROWS), undefined, vertical);
        expect(geometry.valid).toBe(false);
        expect(vertical.every(v => v === -77)).toBe(true);
    });
});

describe('the vertical error of the error model', () => {

    it('sums the row errors through the vertical coefficients and draws nothing more', () => {
        const coefficients = new Float64Array(2 * MAX_ROWS);
        const vertical = new Float64Array(MAX_ROWS);
        computeGeometry(FIVE_SATELLITES, true, coefficients, undefined, vertical);
        const prns = [1, 2, 3, 4, 5];

        // A common range error of all satellites moves only the clock, never the position, so the draws must differ from
        // row to row. The normals the model draws are recorded: per new satellite the slow one, the fast one and the rate
        // one, then the altitude row's rate
        let uniformsWith = 0;
        const sourceWith = mulberry32(21);
        const modelWith = new GpsErrorModel(() => {
            uniformsWith++;
            return sourceWith();
        });
        const normalsWith: number[] = [];
        const original = (modelWith as any).normal.bind(modelWith);
        (modelWith as any).normal = () => {
            const n = original();
            normalsWith.push(n);
            return n;
        };
        const out = new Float64Array(5);
        modelWith.update(1, prns, coefficients, 12, out, vertical);

        let uniformsWithout = 0;
        const counted = mulberry32(21);
        new GpsErrorModel(() => {
            uniformsWithout++;
            return counted();
        }).update(1, prns, coefficients, 12, new Float64Array(4), undefined);

        expect(normalsWith.length).toBe(3 * 5 + 1);
        expect(uniformsWith).toBeGreaterThan(0);
        expect(uniformsWith).toBe(uniformsWithout);
        let expected = 0;
        for (let i = 0; i < 5; i++) {
            expected += vertical[i] * (SIGMA_SLOW_M * normalsWith[3 * i] + SIGMA_FAST_M * normalsWith[3 * i + 1]);
        }
        expected += vertical[5] * 12 * ALTITUDE_WEIGHT;
        expect(out[4]).toBeCloseTo(expected, 9);
        expect(Math.abs(expected)).toBeGreaterThan(1);
    });

    it('writes nothing without the array, and the horizontal outputs do not move with it', () => {
        const coefficients = new Float64Array(2 * MAX_ROWS);
        const vertical = new Float64Array(MAX_ROWS);
        computeGeometry(FIVE_SATELLITES, false, coefficients, undefined, vertical);
        const a = new Float64Array(5).fill(-1);
        const b = new Float64Array(5).fill(-1);
        new GpsErrorModel(mulberry32(3)).update(1, [1, 2, 3, 4, 5], coefficients, null, a);
        new GpsErrorModel(mulberry32(3)).update(1, [1, 2, 3, 4, 5], coefficients, null, b, vertical);

        expect(a[4]).toBe(-1);
        expect(Array.from(b.slice(0, 4))).toEqual(Array.from(a.slice(0, 4)));
    });
});

describe('the GPS altitude of the receiver', () => {
    it('is the sim\'s altitude with the exact measurement', async () => {
        const r = await bootFlying({gpsAltitude: true});
        r.tick(3);

        expect(r.gps.gpsAltitudeFt).toBe(3456);
        coreSimEnv().sim.set('PLANE ALTITUDE', 'feet', 5000);
        r.tick();
        expect(r.gps.gpsAltitudeFt).toBe(5000);
    });

    it('is held without a fix', async () => {
        const r = await bootFlying({gpsAltitude: true});
        r.tick();
        expect(r.gps.gpsAltitudeFt).toBe(3456);
        coreSimEnv().sim.set('PLANE ALTITUDE', 'feet', 100);
        r.powerOff();
        expect(r.gps.isValid()).toBe(false);
        r.tick();
        expect(r.gps.gpsAltitudeFt).toBe(3456);
    });

    it('has a plausible vertical error with the simulated measurement', async () => {
        const r = await bootFlying({gpsAltitude: true, measurement: new SimulatedMeasurement(mulberry32(11)), seed: 5});
        expect(r.gps.solution.satellites).toBeGreaterThanOrEqual(7);
        const errors: number[] = [];
        for (let i = 0; i < 3000; i++) {
            r.tick();
            if (r.gps.isValid()) {
                errors.push((r.gps.gpsAltitudeFt - 3456) / FT_PER_M);
            }
        }
        expect(errors.length).toBeGreaterThan(2900);
        const mean = errors.reduce((a, b) => a + b, 0) / errors.length;
        const sd = Math.sqrt(errors.reduce((a, b) => a + (b - mean) * (b - mean), 0) / errors.length);
        // The slow errors of the satellites last 300 s, so 3000 ticks hold about ten independent values and the deviation
        // is near its long-run value of about 7.2 m (a window of 600 ticks read a low 3.4 m with these seeds)
        expect(sd).toBeGreaterThan(5);
        expect(sd).toBeLessThan(12);
        expect(new Set(errors.map(e => e.toFixed(3))).size).toBeGreaterThan(100);
    });

    it('without the option computeGeometry gets no vertical array, through a fix and a change of the satellites in use', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true, gpsAltitude: false});
        const vertical = (r.gps as unknown as { solutionVertical: Float64Array }).solutionVertical;
        expect(vertical.length).toBe(MAX_ROWS); // Precondition: this is the array the option would hand over
        vertical.fill(-77);
        coreSimEnv().sim.set('PLANE ALTITUDE', 'feet', 3456);
        r.powerOn();
        for (let s = 0; !r.gps.isValid(); s++) {
            if (s > 400) throw new Error('no fix within 400 s');
            r.tick();
        }
        r.tick(5);
        // A new geometry: one satellite less in the solution
        const before = r.gps.solution.satellites;
        const prn = receiverRows(r.gps).find(row => row.state === GPSSatelliteState.InUse || row.state === GPSSatelliteState.InUseDiffApplied)!.prn;
        r.gps.deselect(prn);
        r.tick();

        expect(r.gps.solution.satellites).toBe(before - 1); // Precondition: the geometry was computed again
        expect(Array.from(vertical)).toEqual(new Array(MAX_ROWS).fill(-77));
    });

    it('is exactly the truth when the row errors map to no position error', () => {
        const sim = new SimulatedMeasurement(mulberry32(1));
        coreSimEnv().sim.set('PLANE ALTITUDE', 'feet', 3456);
        coreSimEnv().sim.set('VELOCITY WORLD Z', 'meters per second', 0);
        coreSimEnv().sim.set('VELOCITY WORLD X', 'meters per second', 0);
        const geometry = computeGeometry(FIVE_SATELLITES, false, new Float64Array(2 * MAX_ROWS));
        const inputs: MeasurementInputs = {
            geometry, prns: [1, 2, 3, 4, 5], coefficients: new Float64Array(2 * MAX_ROWS), indicatedAltitudeFt: null,
            verticalCoefficients: new Float64Array(MAX_ROWS),
        };
        sim.update(1, 50, 8, inputs);
        expect(sim.altitudeFt).toBe(3456);
    });

    it('is not read by a strategy that is not asked for it', () => {
        const exact = new ExactMeasurement();
        const coefficients = new Float64Array(2 * MAX_ROWS);
        const inputs: MeasurementInputs = {
            geometry: computeGeometry(FIVE_SATELLITES, false, coefficients), prns: [1, 2, 3, 4, 5], coefficients, indicatedAltitudeFt: null,
        };
        const read = vi.spyOn(SimVar, 'GetSimVarValue');
        exact.update(1, 50, 8, inputs);
        const names = read.mock.calls.map(c => c[0]);
        read.mockRestore();
        expect(names).not.toContain('PLANE ALTITUDE');
    });
});

describe('the KLN 90B does not notice the option', () => {
    /**
     * Draws from power-on to 300 ticks after the fix: Math.random (the search's acquisition times) and the measurement's
     * own source, counted through a wrapper; and the reads of PLANE ALTITUDE in the last 300 ticks. One boot per test
     */
    async function run(gpsAltitude: boolean, indicatedAltitude: (() => number | null) | undefined): Promise<{ draws: number; altitudeReads: number }> {
        const own = mulberry32(11);
        let ownDraws = 0;
        const measurement = new SimulatedMeasurement(() => {
            ownDraws++;
            return own();
        });
        const r = await bootReceiver({position: BERLIN, almanac: true, gpsAltitude, measurement, seed: 5, indicatedAltitude});
        coreSimEnv().sim.set('PLANE ALTITUDE', 'feet', 3456);
        const random = vi.spyOn(Math, 'random'); // The boot's seeded spy: mockClear keeps its sequence
        random.mockClear();
        r.powerOn();
        for (let s = 0; !r.gps.isValid(); s++) {
            if (s > 400) throw new Error('no fix within 400 s');
            r.tick();
        }
        const read = vi.spyOn(SimVar, 'GetSimVarValue');
        r.tick(300);
        const altitudeReads = read.mock.calls.filter(c => c[0] === 'PLANE ALTITUDE').length;
        read.mockRestore();
        return {draws: random.mock.calls.length + ownDraws, altitudeReads};
    }

    it('draws the same sequence of random numbers as before the option existed, off and on', async () => {
        expect((await run(false, undefined)).draws).toBe(EXPECTED_DRAWS);
    });

    it('draws no more with the option on', async () => {
        expect((await run(true, undefined)).draws).toBe(EXPECTED_DRAWS);
    });

    it('with the option off and no altitude input, PLANE ALTITUDE is not read in the ticks', async () => {
        expect((await run(false, undefined)).altitudeReads).toBe(0);
    });

    it('with an altitude input, the option adds no read of PLANE ALTITUDE', async () => {
        expect((await run(false, () => 3400)).altitudeReads).toBe(300);
    });

    it('with an altitude input and the option on, PLANE ALTITUDE is still read once per tick', async () => {
        expect((await run(true, () => 3400)).altitudeReads).toBe(300);
    });
});

/** Measured on the receiver before the option existed: from power-on to 300 ticks after the fix, seed 5, the simulated measurement seeded 11 */
const EXPECTED_DRAWS = 7231;
