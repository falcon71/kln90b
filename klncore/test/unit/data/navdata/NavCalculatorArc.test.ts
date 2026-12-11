import {describe, expect, it} from 'vitest';
import {GeoCircle, LegTurnDirection, UnitType} from '@microsoft/msfs-sdk';
import {ArcData} from '../../../../src/data/flightplan/ArcData';
import {Flightplan, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {FROM} from '../../../../src/data/NavState';
import {fakeNav} from '../../../../testing/nav/fakeNav';
import {vor} from '../../../../testing/navdata/builders';
import {pointFrom} from '../../../../testing/navdata/geometry';
import {coreSimEnv} from '../../../../testing/sim/install';

const STATION = vor('STN', 47.0, 8.0);
const RADIUS_NM = 12;

// KLN 90B 4-9, KLN 89 A-1: a waypoint is sequenced once the aircraft is past it (FROM). On a DME arc the DTK is the tangent
// of the arc and the line to the end fix makes half the arc still to fly with it, so with more than 180 degrees ahead
// the TO/FROM comparison at 90 degrees reads FROM while the aircraft still flies toward the end fix
describe('the engine on a DME arc of more than 180 degrees', () => {
    it.fails('keeps the arc end fix active while more than 180 degrees of the arc lie ahead (#590)', () => {
        coreSimEnv().magvar = () => 0;
        // A right arc around STN from the 270 radial to the 130 radial, 220 degrees clockwise; SidStar reverses the circle
        // of every arc that is not a left arc
        const p = pointFrom(STATION, 270, RADIUS_NM);
        const q = pointFrom(STATION, 130, RADIUS_NM);
        const P = vor('PPP', p.lat, p.lon);
        const Q = vor('QQQ', q.lat, q.lon);
        const arcData = {
            beginRadial: 270, beginPoint: p, entryFacility: P, endRadial: 130, endFacility: Q, endPoint: q,
            turnDirection: LegTurnDirection.Right, vor: STATION, entryTerminal: true,
            circle: GeoCircle.createFromPoint(STATION, UnitType.NMILE.convertTo(RADIUS_NM, UnitType.GA_RADIAN)).reverse(),
        } as unknown as ArcData;
        const r = pointFrom(q, 90, 30);
        const R = vor('RRR', r.lat, r.lon);
        const legs: KLNFlightplanLeg[] = [{wpt: P, type: KLNLegType.USER, arcData}, {wpt: Q, type: KLNLegType.USER}, {wpt: R, type: KLNLegType.USER}];

        // On the arc at the 290 radial, 20 degrees after its entry, flying clockwise along it at 120 kt
        const pos = pointFrom(STATION, 290, RADIUS_NM);
        const nav = fakeNav({lat: pos.lat, lon: pos.lon, groundspeed: 120, trackTrue: 20, turnAnticipation: false});
        const fpl0 = (nav.state.activeWaypoint as unknown as { fpl0: Flightplan }).fpl0;
        for (const leg of legs) {
            fpl0.insertLeg(fpl0.getLegs().length, leg);
        }
        nav.state.activeWaypoint.activateFpl0();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q); // Precondition: the arc to its end fix is active

        nav.tick();

        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        expect(nav.state.toFrom).not.toBe(FROM);
    });
});

// KLN 90B 4-9, KLN 89 5-25: with turn anticipation on, the arc's end fix is sequenced at the bisector of the turn onto the
// next leg. The bisector is a straight line through the end fix; on the arc's circle it meets the arc again 180 degrees
// less the turn before the end fix, so an aircraft with more of the arc ahead lies past it although it is far from the fix
describe('the engine on a DME arc with turn anticipation, a turn of 90 degrees at its end fix', () => {
    /**
     * A right arc of 12 NM around STN from the 270 radial clockwise to the 130 radial, then a leg inbound on the 130
     * radial, a right turn of 90 degrees at the end fix QQQ. The aircraft on the arc `ahead` degrees before QQQ, flying
     * clockwise along it at 120 kt, turn anticipation on; the arc leg active and one calculation run
     */
    function onArc(ahead: number) {
        coreSimEnv().magvar = () => 0;
        const p = pointFrom(STATION, 270, RADIUS_NM);
        const q = pointFrom(STATION, 130, RADIUS_NM);
        const P = vor('PPP', p.lat, p.lon);
        const Q = vor('QQQ', q.lat, q.lon);
        const arcData = {
            beginRadial: 270, beginPoint: p, entryFacility: P, endRadial: 130, endFacility: Q, endPoint: q,
            turnDirection: LegTurnDirection.Right, vor: STATION, entryTerminal: true,
            circle: GeoCircle.createFromPoint(STATION, UnitType.NMILE.convertTo(RADIUS_NM, UnitType.GA_RADIAN)).reverse(),
        } as unknown as ArcData;
        const r = pointFrom(STATION, 130, RADIUS_NM / 2);
        const R = vor('RRR', r.lat, r.lon);
        const legs: KLNFlightplanLeg[] = [{wpt: P, type: KLNLegType.USER, arcData}, {wpt: Q, type: KLNLegType.USER}, {wpt: R, type: KLNLegType.USER}];

        const radial = 130 - ahead;
        const pos = pointFrom(STATION, radial, RADIUS_NM);
        const nav = fakeNav({lat: pos.lat, lon: pos.lon, groundspeed: 120, trackTrue: (radial + 90 + 360) % 360, turnAnticipation: true});
        const fpl0 = (nav.state.activeWaypoint as unknown as { fpl0: Flightplan }).fpl0;
        for (const leg of legs) {
            fpl0.insertLeg(fpl0.getLegs().length, leg);
        }
        nav.state.activeWaypoint.activateFpl0();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q); // Precondition: the arc to its end fix is active
        nav.tick();
        return {nav, Q};
    }

    // The control: 80 degrees ahead, inside the 90 at which the bisector meets the arc
    it('keeps the end fix active with 80 degrees of the arc ahead', () => {
        const {nav, Q} = onArc(80);
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
    });

    it.fails('keeps the end fix active with 110 degrees of the arc ahead (#591)', () => {
        const {nav, Q} = onArc(110);
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
    });
});
