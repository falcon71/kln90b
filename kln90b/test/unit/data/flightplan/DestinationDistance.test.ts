import {describe, expect, it} from 'vitest';
import {EventBus, Facility, GeoPoint} from '@microsoft/msfs-sdk';
import {ActiveWaypoint} from '../../../../src/data/flightplan/ActiveWaypoint';
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {KLN90B_FLIGHTPLAN_SIZES} from '../../../../src/data/flightplan/KLN90BFlightplanSizes';
import {calcDistToDestination} from '../../../../src/data/flightplan/DestinationDistance';
import {NavState} from '../../../../src/data/NavState';
import {coreSettingsOf, KLN90BUserSettings} from '../../../../src/settings/KLN90BUserSettings';
import {Sensors} from '../../../../src/Sensors';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {pointFrom} from '../../../harness/flight/geo';

const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});

/**
 * FPL 0 with a real ActiveWaypoint over it. activateFpl0 and the direct-to methods read only gps.coords of the
 * sensors, so nothing is booted.
 */
function build(legs: KLNFlightplanLeg[], position: { lat: number; lon: number }) {
    const bus = new EventBus();
    const sensors = {in: {gps: {coords: new GeoPoint(position.lat, position.lon)}}} as unknown as Sensors;
    const fpl0 = new Flightplan(0, legs, bus, KLN90B_FLIGHTPLAN_SIZES);
    const aw = new ActiveWaypoint(bus, coreSettingsOf(new KLN90BUserSettings(bus)), sensors, fpl0, null);
    return {aw};
}

/** The part of NavState that calcDistToDestination reads */
const navState = (aw: ActiveWaypoint, distToActive: number | null) => ({activeWaypoint: aw, distToActive}) as unknown as NavState;

// An invented route: B is 40 NM east of A, C 25 NM north of B, D 15 NM west of C, E 10 NM north of D
const A = airport('KAAA', 47.0, 8.0);
const bPos = pointFrom(A, 90, 40);
const B = vor('ABC', bPos.lat, bPos.lon);
const cPos = pointFrom(B, 0, 25);
const C = vor('DEF', cPos.lat, cPos.lon);
const dPos = pointFrom(C, 270, 15);
const D = vor('GHI', dPos.lat, dPos.lon);
const ePos = pointFrom(D, 0, 10);
const E = intersection('EEEEE', ePos.lat, ePos.lon);

describe('calcDistToDestination', () => {
    // 4-11 (D/T 1 shows the cumulative distance from the present position along the route) and 6-20 (the destination
    // is the last waypoint, or the MAP of a loaded approach)
    it('adds the legs from the active waypoint to the last waypoint to the distance to the active waypoint', () => {
        const {aw} = build([A, B, C, D].map(user), pointFrom(B, 270, 7));
        aw.activateFpl0(); // The aircraft is on the leg A to B, 7 NM before B
        expect(aw.getActiveFplIdx()).toBe(1);

        // 7 NM to B, then B to C (25 NM) and C to D (15 NM)
        expect(calcDistToDestination(navState(aw, 7), aw.getFutureLegs())).toBeCloseTo(47, 2);
    });

    it('is the distance to the active waypoint on the last leg', () => {
        const {aw} = build([A, B, C].map(user), pointFrom(C, 180, 12));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(2);

        expect(calcDistToDestination(navState(aw, 12), aw.getFutureLegs())).toBeCloseTo(12, 6);
    });

    // 4-11: a Direct To to a waypoint of the plan resumes the plan after it, so the distance runs on to the last waypoint
    it('counts the legs behind a direct-to waypoint of the plan', () => {
        const {aw} = build([A, B, C, D].map(user), pointFrom(A, 0, 3));
        aw.directToFlightplanIndex(A, 2); // Direct to C
        expect(aw.getActiveFplIdx()).toBe(2);

        expect(calcDistToDestination(navState(aw, 30), aw.getFutureLegs())).toBeCloseTo(45, 2); // 30 + 15 (C to D)
    });

    // 4-11: for a Direct To to a waypoint that is not in the plan the distance to the destination is the distance to it
    it('is the distance to the active waypoint for a direct-to outside the plan', () => {
        const {aw} = build([A, B, C].map(user), pointFrom(A, 0, 3));
        aw.directTo(A, E); // E is not in the plan
        expect(aw.getActiveFplIdx()).toBe(-1);

        expect(calcDistToDestination(navState(aw, 55), aw.getFutureLegs())).toBe(55);
    });

    // 6-20: with an approach loaded the destination is the MAP, so the missed approach legs behind it do not count
    it('stops at the MAP and does not count the missed approach behind it', () => {
        const map: KLNFlightplanLeg = {wpt: C, type: KLNLegType.APP, fixType: KLNFixType.MAP};
        const missed: KLNFlightplanLeg = {wpt: D, type: KLNLegType.APP, fixType: KLNFixType.MAHP};
        const {aw} = build([user(A), user(B), map, missed], pointFrom(B, 270, 7));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1);

        // 7 + 25 (B to the MAP), not + 15 more to the MAHP
        expect(calcDistToDestination(navState(aw, 7), aw.getFutureLegs())).toBeCloseTo(32, 2);
    });
});
