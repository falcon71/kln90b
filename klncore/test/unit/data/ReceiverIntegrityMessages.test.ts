import {describe, expect, it} from 'vitest';
import {BadGeometryMessage, RaimNotAvailableMessage} from '../../../src/data/ReceiverIntegrityMessages';
import {NavMode, NavState} from '../../../src/data/NavState';
import {GPS} from '../../../src/gps/Gps';

// The alert limit follows the flight phase (halForMode: 2 NM en route, 1 NM armed, 0.3 NM in the approach) and HPL =
// max slope x 5 m x 5.3 (GpsSolution.ts). KLN 90B B-1 and B-3, KLN 89 B-2 and B-5. #453

interface World {
    navmode: NavMode;
    time: number;
    gpsValid: boolean;
    receiverFailed: boolean;
    measurements: number;
    maxSlope: number;
}

function world(): World {
    // Eight satellites, a perfect geometry: RAIM is available in every flight phase
    return {navmode: NavMode.ENR_LEG, time: Date.UTC(2026, 5, 1, 12), gpsValid: true, receiverFailed: false, measurements: 8, maxSlope: 0};
}

function gpsOf(w: World): GPS {
    return {
        isValid: () => w.gpsValid,
        get timeZulu() {
            return {getTimestamp: () => w.time};
        },
        get solution() {
            return {valid: w.gpsValid, measurements: w.measurements, maxSlope: w.maxSlope};
        },
        failures: {
            get receiverFailed() {
                return w.receiverFailed;
            },
        },
    } as unknown as GPS;
}

function messages(w: World) {
    const navState = {get navmode() {
        return w.navmode;
    }} as unknown as NavState;
    const gps = gpsOf(w);
    return {
        raim: new RaimNotAvailableMessage(['RAIM'], gps, navState),
        geometry: new BadGeometryMessage(['GEOMETRY'], gps, navState),
    };
}

/** One tick per second of GPS time, and the answers after the last */
function run(w: World, m: ReturnType<typeof messages>, seconds: number): { raim: boolean, geometry: boolean } {
    for (let i = 0; i < seconds; i++) {
        w.time += 1000;
        m.raim.tick();
        m.geometry.tick();
    }
    return {raim: m.raim.isConditionValid(), geometry: m.geometry.isConditionValid()};
}

describe('RaimNotAvailableMessage and BadGeometryMessage (#453)', () => {
    it('takes the message text first, as the unit gives it', () => {
        const m = messages(world());
        expect(m.raim.message).toEqual(['RAIM']);
        expect(m.geometry.message).toEqual(['GEOMETRY']);
    });

    it('computes the RAIM condition in tick and only answers in isConditionValid', () => {
        const w = world();
        w.measurements = 4;
        const m = messages(w);
        for (let i = 0; i < 12; i++) {
            w.time += 1000;
            expect(m.raim.isConditionValid()).toBe(false); // Never ticked: asking changes nothing
        }
        for (let i = 0; i < 12; i++) {
            w.time += 1000;
            m.raim.tick();
        }
        expect(m.raim.isConditionValid()).toBe(true);
        // Another time and a repeated question change nothing until the next tick
        w.measurements = 8;
        w.time += 5000;
        expect(m.raim.isConditionValid()).toBe(true);
        expect(m.raim.isConditionValid()).toBe(true);
        m.raim.tick();
        expect(m.raim.isConditionValid()).toBe(false);
    });

    it('raises none with a healthy solution in every flight phase', () => {
        for (const mode of [NavMode.ENR_LEG, NavMode.ARM_LEG, NavMode.APR_LEG, NavMode.ENR_OBS, NavMode.ARM_OBS]) {
            const w = world();
            w.navmode = mode;
            expect(run(w, messages(w), 12)).toEqual({raim: false, geometry: false});
        }
    });

    it('raises the RAIM message alone for four measurements, in every phase but the approach', () => {
        for (const mode of [NavMode.ENR_LEG, NavMode.ARM_LEG, NavMode.ENR_OBS, NavMode.ARM_OBS]) {
            const w = world();
            w.navmode = mode;
            w.measurements = 4;
            expect(run(w, messages(w), 12)).toEqual({raim: true, geometry: false});
        }
        const w = world();
        w.navmode = NavMode.APR_LEG;
        w.measurements = 4;
        expect(run(w, messages(w), 12)).toEqual({raim: false, geometry: false}); // The approach message of the unit says it
    });

    // HPL 100 x 5 m x 5.3 = 1.43 NM: within the 2 NM of en route, beyond the 1 NM of the armed approach
    it('takes the alert limit from the flight phase', () => {
        const slope = (mode: NavMode) => {
            const w = world();
            w.navmode = mode;
            w.maxSlope = 100;
            return run(w, messages(w), 12);
        };
        expect(slope(NavMode.ENR_LEG)).toEqual({raim: false, geometry: false});
        expect(slope(NavMode.ARM_LEG)).toEqual({raim: true, geometry: true});
        expect(slope(NavMode.APR_LEG)).toEqual({raim: false, geometry: false});
    });

    it('waits more than 10 s of GPS time', () => {
        const w = world();
        w.maxSlope = 200; // 2.9 NM
        const m = messages(w);
        expect(run(w, m, 11)).toEqual({raim: false, geometry: false});
        expect(run(w, m, 1)).toEqual({raim: true, geometry: true});
    });

    it('raises none without a position or during a receiver failure', () => {
        const lost = world();
        lost.gpsValid = false;
        lost.measurements = 3;
        expect(run(lost, messages(lost), 12)).toEqual({raim: false, geometry: false});
        const failed = world();
        failed.receiverFailed = true;
        failed.measurements = 3;
        expect(run(failed, messages(failed), 12)).toEqual({raim: false, geometry: false});
    });

    it('starts the count again after the power-off', () => {
        const w = world();
        w.measurements = 4;
        const m = messages(w);
        expect(run(w, m, 12).raim).toBe(true);
        m.raim.onPowerOff();
        m.geometry.onPowerOff();
        expect(m.raim.isConditionValid()).toBe(false);
        expect(run(w, m, 5).raim).toBe(false);
    });
});
