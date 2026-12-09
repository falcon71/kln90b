import {describe, expect, it} from 'vitest';
import {Aircraft} from '../../../../testing/flight/Aircraft';
import {coupledAutopilot} from '../../../../testing/flight/pilots';
import {FakeSim} from '../../../../testing/sim/FakeSim';
import {distanceNm} from '../../../../testing/flight/geo';

/** The roll-command LVar the autopilot reads; any name does */
const ROLL_COMMAND = 'L:TEST_RollCommand';

function fly(aircraft: Aircraft, seconds: number, bank: number): void {
    for (let i = 0; i < seconds * 16; i++) aircraft.step(1 / 16, bank);
}

describe('Aircraft', () => {
    it('flies 120 NM in one hour at 120 kt', () => {
        const a = new Aircraft({lat: 0, lon: 0, altitudeFt: 3000, groundspeedKt: 120, trackTrue: 0});
        fly(a, 3600, 0);
        expect(distanceNm({lat: 0, lon: 0}, a)).toBeCloseTo(120, 1);
        expect(a.lon).toBeCloseTo(0, 6);
    });

    it('rolls at most at the roll rate and up to the limit', () => {
        const a = new Aircraft({lat: 0, lon: 0, altitudeFt: 3000, groundspeedKt: 120, trackTrue: 0});
        fly(a, 1, 40);
        expect(a.bankDeg).toBeCloseTo(5, 6);
        fly(a, 10, 40);
        expect(a.bankDeg).toBe(25);
    });

    it('turns at the standard rate with standard-rate bank', () => {
        const a = new Aircraft({lat: 0, lon: 0, altitudeFt: 3000, groundspeedKt: 120, trackTrue: 0});
        a.bankDeg = 18.34;
        fly(a, 10, 18.34);
        // g·tan(18.34°)/v at 120 kt = 3.0°/s
        expect(a.trackTrue / 10).toBeCloseTo(3.0, 1);
    });

    it('holds its altitude without a vertical speed', () => {
        const a = new Aircraft({lat: 0, lon: 0, altitudeFt: 3000, groundspeedKt: 120, trackTrue: 0});
        fly(a, 60, 0);
        expect(a.altitudeFt).toBe(3000);
    });

    it('climbs and descends at its vertical speed', () => {
        const a = new Aircraft({lat: 0, lon: 0, altitudeFt: 3000, groundspeedKt: 120, trackTrue: 0});
        a.verticalSpeedFpm = 1000;
        fly(a, 90, 0);
        expect(a.altitudeFt).toBeCloseTo(4500, 6);
        a.verticalSpeedFpm = -800;
        a.step(15, 0);
        expect(a.altitudeFt).toBeCloseTo(4300, 6);
        const sim = new FakeSim();
        a.writeTo(sim, 0);
        expect(sim.get('PLANE ALTITUDE', 'feet')).toBeCloseTo(4300, 6);
        expect(sim.get('PRESSURE ALTITUDE', 'feet')).toBeCloseTo(4300, 6);
    });

    // #402: SimulatedMeasurement reads the ground velocity north (Z) and east (X)
    it('writes the ground velocity north and east', () => {
        const a = new Aircraft({lat: 0, lon: 0, altitudeFt: 3000, groundspeedKt: 120, trackTrue: 60});
        const sim = new FakeSim();
        a.writeTo(sim, 0);
        // 120 kt = 61.7333 m/s; north = v cos 60°, east = v sin 60°
        expect(sim.get('VELOCITY WORLD Z', 'meters per second')).toBeCloseTo(30.8667, 3);
        expect(sim.get('VELOCITY WORLD X', 'meters per second')).toBeCloseTo(53.4626, 3);
    });
});

describe('coupledAutopilot', () => {
    it('banks right for a negative (right) roll command', () => {
        const sim = new FakeSim();
        sim.set(ROLL_COMMAND, 'degrees', -10);
        const a = new Aircraft({lat: 0, lon: 0, altitudeFt: 0, groundspeedKt: 0, trackTrue: 0});
        expect(coupledAutopilot(ROLL_COMMAND).commandedBank({sim, aircraft: a})).toBe(10);
    });
});
