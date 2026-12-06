import {describe, expect, it} from 'vitest';
import {Facility, ICAO, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {FakeNav, fakeNav} from '../../../../testing/nav/fakeNav';
import {intersection} from '../../../../testing/navdata/builders';
import {courseDeg, distanceNm, finalCourseDeg, LatLon, pointBefore, pointFrom} from '../../../../testing/flight/geo';
import {FROM, TO} from '../../../../src/data/NavState';

const START: LatLon = {lat: 47, lon: 8};
const TARGET = intersection('TARGT', 47, 8.5);
const OTHER = intersection('OTHER', 47.5, 8);
const GS = 120;

/** The engine at START, flying toward TARGET at GS */
function engine(turnAnticipation: boolean): FakeNav {
    return fakeNav({lat: START.lat, lon: START.lon, groundspeed: GS, trackTrue: courseDeg(START, TARGET), turnAnticipation});
}

/** A Direct To from the aircraft's present position, as a unit's Direct To page makes it */
function directTo(nav: FakeNav, to: Facility): void {
    const here = nav.gps.coords;
    const from = UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), here.lat, here.lon, true);
    nav.state.activeWaypoint.directTo(from, to);
}

/** The point on the Direct To course `seconds` of GS before TARGET */
function secondsBefore(seconds: number): LatLon {
    return pointBefore(START, TARGET, GS * seconds / 3600);
}

// The core's engine without a unit: the calculation and the mode controller over a stub GPS and recorded outputs
describe('the navigation engine over fake sensors', () => {
    it('a Direct To sets the active waypoint and its leg', () => {
        const nav = engine(false);
        directTo(nav, TARGET);
        nav.tick();

        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(TARGET);
        expect(nav.state.distToActive).not.toBeNull();
        expect(Math.abs(nav.state.distToActive! - distanceNm(START, TARGET))).toBeLessThan(0.05);
        expect(Math.abs(nav.state.xtkToActive!)).toBeLessThan(0.01);
        expect(nav.state.toFrom).toBe(TO);
        expect(nav.outputs.last('setDistance')).toBe(nav.state.distToActive);
        expect(Math.abs(nav.state.desiredTrack! - courseDeg(START, TARGET))).toBeLessThan(0.1);
        expect(Math.abs(nav.outputs.last('setDesiredTrack')! - courseDeg(START, TARGET))).toBeLessThan(0.1);
    });

    it('a second Direct To replaces the active one', () => {
        const nav = engine(false);
        directTo(nav, TARGET);
        nav.tick();
        directTo(nav, OTHER);
        nav.tick();

        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(OTHER);
        expect(Math.abs(nav.state.distToActive! - distanceNm(START, OTHER))).toBeLessThan(0.05);
        expect(nav.state.toFrom).toBe(TO);
    });

    // KLN 90B 3-29, 4-9: 36 s before the waypoint without turn anticipation
    it('the alert starts 36 s out without turn anticipation', () => {
        const nav = engine(false);
        directTo(nav, TARGET);
        const early = secondsBefore(37);
        nav.move(early.lat, early.lon);
        nav.tick();
        expect(nav.state.waypointAlert).toBe(false);

        const late = secondsBefore(35);
        nav.move(late.lat, late.lon);
        nav.tick();
        expect(nav.state.waypointAlert).toBe(true);
    });

    // #372: a waypoint without a turn while turn anticipation is on, the KLN 89 trainer of 2026-10-14. A Direct To has no
    // next leg, so there is no turn
    it('the alert starts 15 s out with turn anticipation', () => {
        const nav = engine(true);
        directTo(nav, TARGET);
        const early = secondsBefore(16);
        nav.move(early.lat, early.lon);
        nav.tick();
        expect(nav.state.waypointAlert).toBe(false);

        const late = secondsBefore(14);
        nav.move(late.lat, late.lon);
        nav.tick();
        expect(nav.state.waypointAlert).toBe(true);
    });

    // characterization: past the waypoint the engine shows FROM, and with no leg after the Direct To's waypoint the
    // sequencing finds nothing to move to
    it('passing the waypoint keeps the Direct To', () => {
        const nav = engine(false);
        directTo(nav, TARGET);
        nav.tick();
        const past = pointFrom(TARGET, finalCourseDeg(START, TARGET), 1);
        nav.move(past.lat, past.lon);
        nav.tick();

        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(TARGET);
        expect(nav.state.activeWaypoint.isDctNavigation()).toBe(true);
        expect(nav.state.toFrom).toBe(FROM);
        expect(nav.state.waypointAlert).toBe(false);
        expect(Math.abs(nav.state.distToActive! - 1)).toBeLessThan(0.01);
    });
});
