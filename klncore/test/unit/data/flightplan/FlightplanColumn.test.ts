import {describe, expect, it} from 'vitest';
import {Facility, ICAO, LatLonInterface, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {FakeNav, fakeNav} from '../../../../testing/nav/fakeNav';
import {intersection, vor} from '../../../../testing/navdata/builders';
import {courseDeg, distanceNm, LatLon, norm360, pointBefore, pointFrom} from '../../../../testing/flight/geo';
import {Flightplan, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {flightplanColumn, FlightplanColumnValue} from '../../../../src/data/flightplan/FlightplanColumn';
import {KLNMagvar} from '../../../../src/data/navdata/KLNMagvar';

const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});

// An invented route: B is 40 NM east of A, C 25 NM north of B, D 15 NM west of C, E 10 NM north of D
const A = intersection('AAAAA', 47.0, 8.0);
const bPos = pointFrom(A, 90, 40);
const B = vor('BBB', bPos.lat, bPos.lon);
const cPos = pointFrom(B, 0, 25);
const C = vor('CCC', cPos.lat, cPos.lon);
const dPos = pointFrom(C, 270, 15);
const D = vor('DDD', dPos.lat, dPos.lon);
const ePos = pointFrom(D, 0, 10);
const E = intersection('EEEEE', ePos.lat, ePos.lon);
const fPos = pointFrom(E, 90, 20);
const F = intersection('FFFFF', fPos.lat, fPos.lon);

/** The aircraft on the leg A to B, 7 NM before B */
const ON_AB: LatLon = pointBefore(A, B, 7);

/** FPL 0 loaded with the legs and activated with the aircraft at `at`, ticked once */
function engine(wpts: Facility[], at: LatLon = ON_AB, groundspeed = 120): FakeNav {
    const nav = fakeNav({lat: at.lat, lon: at.lon, groundspeed, trackTrue: 90});
    nav.state.activeWaypoint.fpl0.loadLegs(wpts.map(user));
    nav.state.activeWaypoint.activateFpl0();
    nav.tick();
    return nav;
}

/**
 * An invented variation that grows with the latitude, east positive: the variation model gives 0 in the tests, so a leg's
 * DTK could not tell which waypoint's variation it took
 */
const varAt = (p: LatLonInterface): number => (p.lat - 46) * 10;

/** The unit's variation with the invented model at a waypoint; the present variation stays 0 (its tick is not run) */
class InventedMagvar extends KLNMagvar {
    public override getMagvarForCoordinates(coords: LatLonInterface): number {
        return varAt(coords);
    }
}

/** The column of fpl; the groundspeed is the GPS's unless given (the display tick may read another than the engine's) */
function column(nav: FakeNav, fpl: Flightplan, lastLeg: number, out: FlightplanColumnValue[] = [], groundspeed = nav.gps.groundspeed): FlightplanColumnValue[] {
    flightplanColumn(fpl, {
        nav: nav.state,
        modeController: nav.modeController,
        magvar: new InventedMagvar(() => nav.gps.coords, {userMagvar: 0, obsWaypoint: () => null}),
        groundspeed,
    }, lastLeg, out);
    return out;
}

/** The magnetic course from a to b at the invented variation at a */
function dtkMag(a: LatLon, b: LatLon): number {
    return norm360(courseDeg(a, b) - varAt(a));
}

function expectBearing(actual: number | null, expected: number): void {
    expect(actual).not.toBeNull();
    expect(Math.abs(((actual! - expected) % 360 + 540) % 360 - 180)).toBeLessThan(0.1);
}

describe('flightplanColumn', () => {
    // KLN 90B 4-11, KLN 89 4-13: the distance to go to the active waypoint, then cumulative along the plan
    it('gives the distance to go beside the active waypoint and cumulative distances after it', () => {
        const nav = engine([A, B, C, D]);
        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(1);
        const out = column(nav, nav.state.activeWaypoint.fpl0, 3);

        expect(out[1].dis).toBeCloseTo(7, 2);
        expect(out[2].dis).toBeCloseTo(7 + 25, 2);
        expect(out[3].dis).toBeCloseTo(7 + 25 + distanceNm(C, D), 2);
    });

    it('gives null before the active leg, the from waypoint included', () => {
        const nav = engine([A, B, C, D], pointFrom(C, 180, 5));
        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(2);
        const out = column(nav, nav.state.activeWaypoint.fpl0, 3);

        expect(out[0]).toEqual({dis: null, ete: null, dtkMag: null});
        expect(out[1]).toEqual({dis: null, ete: null, dtkMag: null});
        expect(out[2].dis).toBeCloseTo(5, 2);
    });

    // KLN 90B 4-11, figure 4-44: a Direct To to a waypoint outside FPL 0 leaves the plan without an active leg, while the
    // navigation is not flagged; whether a page blanks or dashes the rows is its own rule
    it('gives null in every row during a Direct To off the plan', () => {
        const nav = engine([A, B, C, D]);
        const here = nav.gps.coords;
        const from = UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), here.lat, here.lon, true);
        nav.state.activeWaypoint.directTo(from, F);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(-1);
        expect(nav.state.distToActive).not.toBeNull(); // precondition: navigating to F
        const out = column(nav, nav.state.activeWaypoint.fpl0, 3);

        for (let i = 0; i <= 3; i++) {
            expect(out[i]).toEqual({dis: null, ete: null, dtkMag: null});
        }
    });

    // KLN 90B 4-16, figure 4-56: FPL 0 loaded, before the engine has activated a leg
    it('gives null in every row with no active leg', () => {
        const nav = fakeNav({lat: ON_AB.lat, lon: ON_AB.lon, groundspeed: 120, trackTrue: 90});
        nav.state.activeWaypoint.fpl0.loadLegs([A, B, C, D].map(user));
        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(-1);
        const out = column(nav, nav.state.activeWaypoint.fpl0, 3);

        for (let i = 0; i <= 3; i++) {
            expect(out[i]).toEqual({dis: null, ete: null, dtkMag: null});
        }
    });

    // KLN 90B 4-16, figure 4-56
    it('gives null at and after the active leg while the navigation is flagged', () => {
        const nav = engine([A, B, C, D]);
        nav.gps.isValid = () => false;
        nav.tick();
        expect(nav.state.distToActive).toBeNull();
        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(1);
        const out = column(nav, nav.state.activeWaypoint.fpl0, 3);

        for (let i = 0; i <= 3; i++) {
            expect(out[i]).toEqual({dis: null, ete: null, dtkMag: null});
        }
    });

    it('gives the ETE only above 2 kt', () => {
        const slow = engine([A, B, C, D], ON_AB, 2);
        const slowOut = column(slow, slow.state.activeWaypoint.fpl0, 3);
        expect(slowOut[1].ete).toBeNull();
        expect(slowOut[2].ete).toBeNull();
        expect(slowOut[3].ete).toBeNull();
        expect(slowOut[2].dis).toBeCloseTo(32, 2);

        const nav = engine([A, B, C, D], ON_AB, 3);
        const out = column(nav, nav.state.activeWaypoint.fpl0, 3);
        expect(out[1].ete).toBeCloseTo(7 / 3 * 3600, -1);
        expect(out[2].ete).toBeCloseTo(32 / 3 * 3600, -1);
        expect(out[3].ete).toBeCloseTo((32 + distanceNm(C, D)) / 3 * 3600, -1);
    });

    // KLN 90B 4-12 (D/T 3), #297: the active leg's DTK beside the active waypoint; the fake's present variation is 0
    it('gives the active leg\'s DTK beside the active waypoint and each later leg\'s own DTK', () => {
        const nav = engine([A, B, C, D]);
        const out = column(nav, nav.state.activeWaypoint.fpl0, 3);

        expectBearing(out[1].dtkMag, courseDeg(ON_AB, B));
        expectBearing(out[2].dtkMag, dtkMag(B, C));
        expectBearing(out[3].dtkMag, dtkMag(C, D));
        // The variation of the waypoint before, not of the leg's own waypoint, differs by over 4 degrees here
        expect(Math.abs(varAt(C) - varAt(B))).toBeGreaterThan(4);
    });

    // KLN 89 4-4: no active leg in a numbered plan, even with the same legs as FPL 0
    it('gives a numbered plan cumulative distances from its waypoint 1 and no ETE', () => {
        const nav = engine([A, B, C, D]);
        const fpl3 = new Flightplan(3, [A, B, C, D].map(user), nav.bus, nav.state.activeWaypoint.fpl0.sizes);
        const out = column(nav, fpl3, 3);

        expect(out[0]).toEqual({dis: null, ete: null, dtkMag: null});
        expect(out[1].dis).toBeCloseTo(40, 2);
        expect(out[2].dis).toBeCloseTo(65, 2);
        expect(out[3].dis).toBeCloseTo(65 + distanceNm(C, D), 2);
        expect(out.map(r => r.ete)).toEqual([null, null, null, null]);
        expectBearing(out[1].dtkMag, dtkMag(A, B));
        expectBearing(out[3].dtkMag, dtkMag(C, D));
    });

    // A leg to the same point: the DTK of the row before (the KLN 89 trainer shows the same DTK), and the distance and the
    // ETE of any later leg, 0 NM added. The column's groundspeed (60 kt) differs from the engine's (120 kt), so an ETE
    // copied from the active row (7 NM at 120 kt) would show
    it('gives a leg to the same point the DTK of the row before and its own distance and ETE', () => {
        const nav = engine([A, B, B, C]);
        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(1);
        const out = column(nav, nav.state.activeWaypoint.fpl0, 3, [], 60);

        // The active row has the engine's ETE (at 120 kt), not one at the column's groundspeed
        expect(out[1].ete).toBe(nav.state.eteToActive);
        expect(out[1].ete).toBeCloseTo(7 / 120 * 3600, 0);
        expect(out[2].dis).toBeCloseTo(7, 2);
        expect(out[2].ete).toBeCloseTo(7 / 60 * 3600, 0);
        expectBearing(out[2].dtkMag, courseDeg(ON_AB, B));
        expect(out[2]).not.toBe(out[1]);
        expect(out[3].dis).toBeCloseTo(32, 2);
        expect(out[3].ete).toBeCloseTo(32 / 60 * 3600, 0);
        expectBearing(out[3].dtkMag, dtkMag(B, C));
    });

    it('gives the distance 0 and no DTK beside a repeated waypoint 1 of a numbered plan', () => {
        const nav = engine([A, B, C, D]);
        const fpl3 = new Flightplan(3, [A, A, B].map(user), nav.bus, nav.state.activeWaypoint.fpl0.sizes);
        const out = column(nav, fpl3, 2);

        expect(out[1]).toEqual({dis: 0, ete: null, dtkMag: null});
        expect(out[2].dis).toBeCloseTo(40, 2);
        expectBearing(out[2].dtkMag, dtkMag(A, B));
    });

    it('computes nothing past lastLeg and reuses the objects of out', () => {
        const nav = engine([A, B, C, D, E, F]);
        const fpl0 = nav.state.activeWaypoint.fpl0;
        // out grows to the plan's length at the first call, whatever lastLeg is
        expect(column(nav, fpl0, 2).length).toBe(6);
        const out = column(nav, fpl0, 5);
        expect(out.length).toBe(6);
        const row5 = out[5];
        expect(row5.dis).toBeCloseTo(32 + distanceNm(C, D) + 10 + distanceNm(E, F), 2);

        column(nav, fpl0, 5, out);
        expect(out.length).toBe(6);
        expect(out[5]).toBe(row5);

        out[3].dis = -1;
        out[3].ete = -2;
        out[3].dtkMag = -3;
        column(nav, fpl0, 2, out);
        expect(out[3]).toEqual({dis: -1, ete: -2, dtkMag: -3});
        expect(out[2].dis).toBeCloseTo(32, 2);
    });

    // Design section 8 of session 19a: a row's variation comes from the overridable getMagvarForLeg, which gets the
    // row's leg and the leg before; one leg's own variation changes that row alone
    it('call: asks the variation of each row by its leg and the leg before', () => {
        const nav = engine([A, B, C, D]);
        const asked: [KLNFlightplanLeg, KLNFlightplanLeg][] = [];
        class LegMagvar extends InventedMagvar {
            public override getMagvarForLeg(leg: KLNFlightplanLeg, prev: KLNFlightplanLeg): number {
                asked.push([leg, prev]);
                return leg.wpt === C ? 30 : super.getMagvarForLeg(leg, prev);
            }
        }
        const magvar = new LegMagvar(() => nav.gps.coords, {userMagvar: 0, obsWaypoint: () => null});
        const fpl3 = new Flightplan(3, [A, B, C, D].map(user), nav.bus, nav.state.activeWaypoint.fpl0.sizes);
        const out: FlightplanColumnValue[] = [];
        flightplanColumn(fpl3, {nav: nav.state, modeController: nav.modeController, magvar, groundspeed: 120}, 3, out);

        expectBearing(out[1].dtkMag, dtkMag(A, B));
        expectBearing(out[2].dtkMag, norm360(courseDeg(B, C) - 30));
        expectBearing(out[3].dtkMag, dtkMag(C, D));
        const legs = fpl3.getLegs();
        expect(asked).toEqual([[legs[1], legs[0]], [legs[2], legs[1]], [legs[3], legs[2]]]);
        expect(asked[1][0]).toBe(legs[2]);
        expect(asked[1][1]).toBe(legs[1]);

        const fpl0Out: FlightplanColumnValue[] = [];
        flightplanColumn(nav.state.activeWaypoint.fpl0, {nav: nav.state, modeController: nav.modeController, magvar, groundspeed: 120}, 3, fpl0Out);
        expectBearing(fpl0Out[1].dtkMag, courseDeg(ON_AB, B));
        expectBearing(fpl0Out[2].dtkMag, norm360(courseDeg(B, C) - 30));
        expectBearing(fpl0Out[3].dtkMag, dtkMag(C, D));
    });

    // The KLN 89's sizes, a plan of 20 waypoints; the fake's FPL 0 has them
    it('handles FPL 0 of 20 legs at the KLN 89\'s sizes', () => {
        const wpts: Facility[] = [];
        for (let i = 0; i < 20; i++) {
            const p = pointFrom(A, 90, 10 * i);
            wpts.push(intersection(`W${String(i).padStart(4, '0')}`, p.lat, p.lon));
        }
        const at = pointFrom(A, 90, 5);
        const nav = engine(wpts, at);
        const fpl0 = nav.state.activeWaypoint.fpl0;
        expect(fpl0.getLegs().length).toBe(20);
        expect(fpl0.sizes.enRouteLegs).toBe(20);
        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(1);

        const out = column(nav, fpl0, 19);
        expect(out.length).toBe(20);
        expect(out[1].dis).toBeCloseTo(5, 2);
        let expected = 5;
        for (let i = 2; i < 20; i++) {
            expected += distanceNm(wpts[i - 1], wpts[i]);
        }
        expect(out[19].dis).toBeCloseTo(expected, 1);
        expect(out[19].ete).toBeCloseTo(expected / 120 * 3600, -1);
    });
});
