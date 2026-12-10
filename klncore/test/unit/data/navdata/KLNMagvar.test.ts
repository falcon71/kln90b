import {afterEach, describe, expect, it} from 'vitest';
import {KLNMagvar, MagvarState} from '../../../../src/data/navdata/KLNMagvar';
import {airport, intersection, ndb, vor} from '../../../../testing/navdata/builders';
import {coreSimEnv} from '../../../../testing/sim/install';
import {KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';

// getReferenceMagvar (#280): the variation that turns a true radial from a reference into the magnetic one, east
// positive. The sim stores a VOR's variation with west positive (builders.ts, Nav2Page), so a VOR stored as -10 is 10 E.
// The model of the world here is 15 E north of 47.4 N and 4 E south of it.
describe('KLNMagvar.getReferenceMagvar (characterization)', () => {
    afterEach(() => {
        coreSimEnv().magvar = () => 0;
    });

    const north = 47.5;
    const south = 46.0;
    const useModel = () => {
        coreSimEnv().magvar = (lat: number) => lat > 47.4 ? 15 : 4;
    };

    it('characterization: uses the own variation of a database VOR, negated (#280)', () => {
        useModel();

        expect(KLNMagvar.getReferenceMagvar(vor('ABC', south, 10.5, {magneticVariation: -10}))).toBe(10);
    });

    it('characterization: uses the own variation of a user VOR, not the model at its position (#280)', () => {
        useModel();

        expect(KLNMagvar.getReferenceMagvar(vor('USV', north, 10.5, {region: 'XX', magneticVariation: -7}))).toBe(7);
    });

    it.each([
        ['an NDB in the north', ndb('XYN', north, 10.5), 15],
        ['an NDB in the south', ndb('XYS', south, 10.5), 4],
        ['an airport in the north', airport('KNNN', north, 10.5), 15],
        ['an intersection in the south', intersection('XYZAB', south, 10.5), 4],
    ])('characterization: takes the model at the position of %s (#280)', (_name, facility, expected) => {
        useModel();

        expect(KLNMagvar.getReferenceMagvar(facility)).toBe(expected);
    });
});

// The validity, the current variation and the choice of the OBS variation (KLN 90B 5-37, 5-44; KLN 89 4-38 item 6).
// The model of the world here is 12 E everywhere it is valid.
describe('KLNMagvar over a state of its own', () => {
    afterEach(() => {
        coreSimEnv().magvar = () => 0;
    });

    const build = (aircraftLat: number, obsLat: number | null = null) => {
        coreSimEnv().magvar = () => 12;
        const state: MagvarState = {
            userMagvar: 5,
            obsWaypoint: () => obsLat === null ? null : {lat: obsLat, lon: 10},
        };
        const magvar = new KLNMagvar(() => ({lat: aircraftLat, lon: 10}), state);
        magvar.tick();
        return {state, magvar};
    };

    it('is invalid at lat 75 and valid at 47', () => {
        expect(build(75).magvar.isMagvarValid()).toBe(false);
        expect(build(47).magvar.isMagvarValid()).toBe(true);
    });

    it('is invalid in OBS mode with the OBS waypoint at lat 75 and the aircraft at 47', () => {
        expect(build(47, 75).magvar.isMagvarValid()).toBe(false);
        expect(build(47, 50).magvar.isMagvarValid()).toBe(true);
    });

    it('gives the model inside the coverage and the pilot variation outside', () => {
        expect(build(47).magvar.getCurrentMagvar()).toBe(12);
        expect(build(75).magvar.getCurrentMagvar()).toBe(5);
    });

    it('resets the pilot variation to 0 in a tick inside the coverage, not outside', () => {
        expect(build(47).state.userMagvar).toBe(0);
        expect(build(75).state.userMagvar).toBe(5);
    });

    it('takes the published variation of a VOR for the OBS, west positive in the sim', () => {
        const {magvar} = build(47);

        expect(magvar.getMagvarForObs(vor('ABC', 46, 10.5, {magneticVariation: 3}))).toBe(-3);
        expect(magvar.referenceMagvar(vor('ABC', 46, 10.5, {magneticVariation: 3}))).toBe(-3);
    });

    it('takes the model at the airport for the OBS of any other waypoint', () => {
        const {magvar} = build(47);
        coreSimEnv().magvar = (lat: number) => lat > 47.4 ? 15 : 4;

        expect(magvar.getMagvarForObs(airport('KNNN', 47.5, 10.5))).toBe(15);
        expect(magvar.referenceMagvar(airport('KSSS', 46, 10.5))).toBe(4);
    });

    it('takes the current variation for the OBS when the variation is invalid, also for a VOR', () => {
        const {magvar} = build(75);

        expect(magvar.getMagvarForObs(vor('ABC', 46, 10.5, {magneticVariation: 3}))).toBe(5);
        expect(magvar.getMagvarForObs(airport('KNNN', 47.5, 10.5))).toBe(5);
    });

    it('takes the current variation for the OBS without a waypoint', () => {
        expect(build(47).magvar.getMagvarForObs(null)).toBe(12);
    });

    // Design section 8 of session 19a: the hook of the navigation, which only a unit's subclass makes differ
    it('call: gives the current variation as the navigation\'s, inside the coverage and outside', () => {
        expect(build(47).magvar.getNavigationMagvar()).toBe(12);
        expect(build(75).magvar.getNavigationMagvar()).toBe(5);
    });

    // Design section 8 of session 19a: the variation of a plan row's DTK, the model at the waypoint before
    it('call: gives a leg the variation at the waypoint before, by getMagvarForCoordinates', () => {
        const {magvar} = build(47);
        coreSimEnv().magvar = (lat: number) => lat > 47.4 ? 15 : 4;
        const north: KLNFlightplanLeg = {wpt: airport('KNNN', 47.5, 10.5), type: KLNLegType.USER};
        const south: KLNFlightplanLeg = {wpt: airport('KSSS', 46, 10.5), type: KLNLegType.USER};

        expect(magvar.getMagvarForLeg(north, south)).toBe(4);
        expect(magvar.getMagvarForLeg(south, north)).toBe(15);

        class Overriding extends KLNMagvar {
            public override getMagvarForCoordinates(): number {
                return 99;
            }
        }
        expect(new Overriding(() => ({lat: 47, lon: 10}), {userMagvar: 0, obsWaypoint: () => null}).getMagvarForLeg(north, south)).toBe(99);
    });

    it('asks the overridable referenceMagvar for the OBS while the variation is valid, and bypasses it when invalid', () => {
        class Overriding extends KLNMagvar {
            public override referenceMagvar(): number {
                return 99;
            }
        }
        const make = (lat: number) => {
            coreSimEnv().magvar = () => 12;
            const m = new Overriding(() => ({lat, lon: 10}), {userMagvar: 5, obsWaypoint: () => null});
            m.tick();
            return m;
        };

        expect(make(47).getMagvarForObs(airport('KNNN', 47.5, 10.5))).toBe(99);
        expect(make(75).getMagvarForObs(airport('KNNN', 47.5, 10.5))).toBe(5);
    });
});
