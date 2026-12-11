import {afterEach, describe, expect, it} from 'vitest';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {KLN89BMagvar, KLN89BMagvarState} from '../../../src/data/navdata/KLN89BMagvar';

// The KLN 89's variation of ORS 02 (4-46, 4-47; design of session 13, sections 3b and 10). The model of the world here is
// 5 W everywhere (-5, east positive). The sim stores a VOR's variation west positive, so the VOR built with -2 is 2 E.

const INSIDE = 47;
const OUTSIDE = 75;
const VOR_2E = vor('ABC', 46, 10.5, {magneticVariation: -2});
const AIRPORT = airport('KNNN', 47.5, 10.5);

afterEach(() => {
    coreSimEnv().magvar = () => 0;
});

/** The variation at the aircraft's latitude, over a state of its own, after one tick */
function build(aircraftLat: number, state: Partial<KLN89BMagvarState> = {}): { state: KLN89BMagvarState, magvar: KLN89BMagvar } {
    coreSimEnv().magvar = () => -5;
    const full: KLN89BMagvarState = {userMagvar: 0, manual: false, setSincePowerOn: false, obsWaypoint: () => null, ...state};
    const magvar = new KLN89BMagvar(() => ({lat: aircraftLat, lon: 10}), full, () => null);
    magvar.tick();
    return {state: full, magvar};
}

describe('KLN89BMagvar in Auto', () => {
    it('gives the model inside the coverage', () => {
        expect(build(INSIDE).magvar.getCurrentMagvar()).toBe(-5);
    });

    it('gives true north outside the coverage, also with a manual value kept', () => {
        expect(build(OUTSIDE).magvar.getCurrentMagvar()).toBe(0);
        expect(build(OUTSIDE, {userMagvar: 20}).magvar.getCurrentMagvar()).toBe(0);
    });

    it('keeps the manual value through a tick inside the coverage, for the next switch to manual', () => {
        const {state, magvar} = build(INSIDE, {userMagvar: 20});
        expect(state.userMagvar).toBe(20);
        expect(magvar.isManual()).toBe(false);
        magvar.setManual(true);
        expect(magvar.getCurrentMagvar()).toBe(20);
    });

    it('keeps the core\'s rule for a reference: a VOR\'s published variation, the model for any other', () => {
        const {magvar} = build(INSIDE, {userMagvar: 20});
        expect(magvar.referenceMagvar(VOR_2E)).toBe(2);
        expect(magvar.referenceMagvar(AIRPORT)).toBe(-5);
        expect(magvar.getMagvarForObs(VOR_2E)).toBe(2);
        expect(magvar.getMagvarForObs(AIRPORT)).toBe(-5);
    });

    it('gives true north for the OBS outside the coverage, also for a VOR (#190)', () => {
        const {magvar} = build(OUTSIDE, {userMagvar: 20});
        expect(magvar.getMagvarForObs(VOR_2E)).toBe(0);
        expect(magvar.getMagvarForObs(AIRPORT)).toBe(0);
        expect(magvar.getMagvarForObs(null)).toBe(0);
    });

    it('gives the model at coordinates', () => {
        expect(build(INSIDE, {userMagvar: 20}).magvar.getMagvarForCoordinates({lat: 47, lon: 8})).toBe(-5);
    });
});

describe('KLN89BMagvar with a manual value (4-47, ORS 02)', () => {
    it('setManualMagvar sets the value and the manual mode', () => {
        const {state, magvar} = build(INSIDE);
        magvar.setManualMagvar(20);
        expect(state).toMatchObject({userMagvar: 20, manual: true});
        expect(magvar.isManual()).toBe(true);
        magvar.setManual(false);
        expect(state).toMatchObject({userMagvar: 20, manual: false});
        expect(magvar.getCurrentMagvar()).toBe(-5);
    });

    it('gives the manual value inside and outside the coverage', () => {
        expect(build(INSIDE, {userMagvar: 20, manual: true}).magvar.getCurrentMagvar()).toBe(20);
        expect(build(OUTSIDE, {userMagvar: 20, manual: true}).magvar.getCurrentMagvar()).toBe(20);
        expect(build(INSIDE, {userMagvar: -12, manual: true}).magvar.getCurrentMagvar()).toBe(-12);
    });

    it('keeps the manual value and the mode through ticks inside the coverage', () => {
        const {state, magvar} = build(INSIDE);
        magvar.setManualMagvar(20);
        magvar.tick();
        magvar.tick();
        expect(state).toMatchObject({userMagvar: 20, manual: true});
        expect(magvar.getCurrentMagvar()).toBe(20);
    });

    it('takes a VOR\'s published variation for a reference and the manual value for any other, inside and outside', () => {
        for (const lat of [INSIDE, OUTSIDE]) {
            const {magvar} = build(lat, {userMagvar: 20, manual: true});
            expect(magvar.referenceMagvar(VOR_2E), `referenceMagvar of the VOR at ${lat}`).toBe(2);
            expect(magvar.referenceMagvar(AIRPORT), `referenceMagvar of the airport at ${lat}`).toBe(20);
            expect(magvar.getMagvarForObs(VOR_2E), `getMagvarForObs of the VOR at ${lat}`).toBe(2);
            expect(magvar.getMagvarForObs(AIRPORT), `getMagvarForObs of the airport at ${lat}`).toBe(20);
            expect(magvar.getMagvarForObs(null), `getMagvarForObs without a waypoint at ${lat}`).toBe(20);
        }
    });

    it('gives the manual value at coordinates, for every row of FPL 0\'s DTK column', () => {
        expect(build(INSIDE, {userMagvar: 20, manual: true}).magvar.getMagvarForCoordinates({lat: 47, lon: 8})).toBe(20);
    });

    it('turns a true course into the magnetic one by the manual value', () => {
        expect(build(INSIDE, {userMagvar: 20, manual: true}).magvar.trueToMag(100)).toBe(80);
    });
});
