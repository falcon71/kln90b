import {describe, expect, it} from 'vitest';
import {Facility, GeoCircle, GeoPoint, ICAO, LegTurnDirection, NavMath, UnitType, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {TurnPlan} from '../../../../src/data/flightplan/ActiveWaypoint';
import {ArcData} from '../../../../src/data/flightplan/ArcData';
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {TO} from '../../../../src/data/NavState';
import {FakeNav, fakeNav, FakeNavOptions} from '../../../../testing/nav/fakeNav';
import {vor} from '../../../../testing/navdata/builders';
import {courseDeg, distanceNm, finalCourseDeg, LatLon, pointFrom} from '../../../../testing/navdata/geometry';
import {coreSimEnv} from '../../../../testing/sim/install';

const STATION = vor('STN', 47.0, 8.0);
const RADIUS_NM = 12;

/**
 * A right arc of 12 NM around STN, clockwise from PPP on the start radial to QQQ on the end radial. SidStar reverses the
 * circle of every arc that is not a left arc
 */
function rightArc(startRadial: number, endRadial: number) {
    const p = pointFrom(STATION, startRadial, RADIUS_NM);
    const q = pointFrom(STATION, endRadial, RADIUS_NM);
    const P = vor('PPP', p.lat, p.lon);
    const Q = vor('QQQ', q.lat, q.lon);
    const arcData = {
        beginRadial: startRadial, beginPoint: p, entryPoint: p, entryFacility: P, endRadial, endFacility: Q, endPoint: q,
        turnDirection: LegTurnDirection.Right, vor: STATION, entryTerminal: true, movable: true,
        circle: GeoCircle.createFromPoint(STATION, UnitType.NMILE.convertTo(RADIUS_NM, UnitType.GA_RADIAN)).reverse(),
    } as unknown as ArcData;
    return {p, q, P, Q, arcData};
}

/** The engine with the legs in FPL 0, the one closest to the aircraft active, on course before (#614), nothing calculated yet */
function navWithLegs(legs: KLNFlightplanLeg[], aircraft: FakeNavOptions): FakeNav {
    coreSimEnv().magvar = () => 0;
    const nav = fakeNav(aircraft);
    const fpl0 = (nav.state.activeWaypoint as unknown as { fpl0: Flightplan }).fpl0;
    for (const leg of legs) {
        fpl0.insertLeg(fpl0.getLegs().length, leg);
    }
    nav.state.activeWaypoint.activateFpl0();
    nav.state.onCourse = true;
    return nav;
}

/**
 * Turn anticipation off, a right arc from the 270 radial to the 130 radial, 220 degrees, then a leg of 30 NM east from its
 * end fix QQQ to RRR. The aircraft on the arc, `ahead` degrees before QQQ, flying clockwise along it at 120 kt; the arc
 * leg active, nothing calculated yet
 * @param copies how many copies of QQQ end the plan in place of RRR
 */
function longArc(ahead: number, copies = 0) {
    const {q, P, Q, arcData} = rightArc(270, 130);
    const r = pointFrom(q, 90, 30);
    const R = vor('RRR', r.lat, r.lon);
    const after = copies === 0 ? [R] : new Array<Facility>(copies).fill(Q);
    const radial = (130 - ahead + 360) % 360;
    const pos = pointFrom(STATION, radial, RADIUS_NM);
    const nav = navWithLegs([{wpt: P, type: KLNLegType.USER, arcData}, ...[Q, ...after].map(wpt => ({wpt, type: KLNLegType.USER}))],
        {lat: pos.lat, lon: pos.lon, groundspeed: 120, trackTrue: (radial + 90) % 360, turnAnticipation: false});
    expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q); // Precondition: the arc to its end fix is active
    return {nav, Q, R};
}

// KLN 90B 4-9, KLN 89 A-1: a waypoint is sequenced once the aircraft is past it (FROM). On a DME arc the DTK is the tangent
// of the arc and the line to the end fix makes half the arc still to fly with it, so with more than 180 degrees ahead
// the TO/FROM comparison at 90 degrees reads FROM. That is a limit of the real unit: the KLN 89 trainer cannot fly such
// an arc and dropped its end fix within seconds with 205 degrees ahead, and it kept one with up to 155 degrees ahead
// (docs/kln89-trainer-record.md, 2026-12-15). The same with turn anticipation on: the tests of #591 below
describe('the engine on a DME arc of more than 180 degrees, turn anticipation off', () => {
    it('sequences the end fix at once with more than 180 degrees of the arc ahead, as the real unit cannot fly such an arc (#590)', () => {
        for (const ahead of [181, 200]) {
            const {nav, R} = longArc(ahead);
            nav.tick();
            expect(nav.state.activeWaypoint.getActiveWpt(), `${ahead} degrees ahead`).toBe(R);
        }
    });

    it.each([170, 179])('keeps the end fix active, TO, with %d degrees of the arc ahead', ahead => {
        const {nav, Q} = longArc(ahead);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        expect(nav.state.toFrom).toBe(TO);
    });
});

// The KLN 89 trainer showed TO with the desired track of an arc and the bearing 165 degrees apart
// (docs/kln89-trainer-record.md, 2026-12-15), so a unit whose output has a band between TO and FROM needs to know that the
// DTK is the tangent of an arc
describe('the engine tells the TO/FROM output whether the DTK is the tangent of a DME arc', () => {
    /**
     * A leg of 10 NM east to PPP, then a right arc from the 270 to the 130 radial, whose tangent at PPP is 000: a left turn
     * of 90 degrees. The aircraft on the leg, the distance before PPP, at 120 kt, turn anticipation on
     */
    function beforeArc(nm: number): FakeNav {
        const {p, P, Q, arcData} = rightArc(270, 130);
        const s = pointFrom(p, 270, 10);
        const pos = pointFrom(p, 270, nm);
        const nav = navWithLegs([{wpt: vor('SSS', s.lat, s.lon), type: KLNLegType.USER}, {wpt: P, type: KLNLegType.USER, arcData}, {wpt: Q, type: KLNLegType.USER}],
            {lat: pos.lat, lon: pos.lon, groundspeed: 120, trackTrue: 90, turnAnticipation: true});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(P);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(P);
        return nav;
    }

    it('it is along the arc, 170 degrees before its end', () => {
        const {nav} = longArc(170);
        nav.tick();
        expect(nav.outputs.lastArgs('setToFrom')).toEqual([true, true]);
    });

    it('it is not on the leg after the arc, from the calculation that sequences the end fix', () => {
        const {nav, R} = longArc(200);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(R);
        expect(nav.outputs.lastArgs('setToFrom')).toEqual([true, false]);
        nav.tick();
        expect(nav.outputs.lastArgs('setToFrom')).toEqual([true, false]);
    });

    it('it is not on the leg to the arc, and it is from the start of the turn onto the arc', () => {
        expect(beforeArc(5).outputs.lastArgs('setToFrom')).toEqual([true, false]);

        // The turn of 90 degrees starts 1.33 NM before the arc (#605)
        const nav = beforeArc(0.6);
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(true);
        expect(nav.outputs.lastArgs('setToFrom')![1]).toBe(true);
    });

    it('it is not in OBS mode on the end fix of the arc', () => {
        const {nav, Q} = longArc(170);
        nav.tick();
        expect(nav.outputs.lastArgs('setToFrom')![1]).toBe(true);
        nav.modeController.switchToEnrObsMode();
        nav.tick();
        expect(nav.modeController.isObsModeActive()).toBe(true);
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        expect(nav.outputs.lastArgs('setToFrom')![1]).toBe(false);
    });

    it('it is not in the self test', () => {
        const {nav} = longArc(170);
        nav.tick();
        nav.state.isSelfTestActive = true;
        nav.tick();
        expect(nav.outputs.lastArgs('setToFrom')).toEqual([false, false]);
    });

    it('it is not while the navigation is flagged', () => {
        const {nav} = longArc(170);
        nav.tick();
        nav.gps.isValid = () => false;
        nav.tick();
        expect(nav.outputs.lastArgs('setToFrom')).toEqual([null, false]);
    });

    it('it is not when the sequencing of the end fix leaves no course: two copies of it end the plan', () => {
        const {nav} = longArc(200, 2);
        nav.tick();
        expect(nav.state.desiredTrack).toBeNull();
        expect(nav.outputs.lastArgs('setToFrom')).toEqual([null, false]);
    });
});

// #603: the published start fix of an arc stays in the plan, and it can lie slightly off the arc's circle. The course at the
// start of the arc is that of the point of the circle next to the fix: the circle has no course at the fix itself
describe('the engine on the leg to the start fix of a DME arc that lies 0.2 NM outside the circle (#603)', () => {
    it('starts the turn onto the arc, with the course of the arc next to the fix', () => {
        const {p, Q, arcData} = rightArc(270, 130);
        const off = pointFrom(STATION, 270, RADIUS_NM + 0.2);
        const P = vor('PPP', off.lat, off.lon);
        arcData.entryFacility = P;
        const s = pointFrom(p, 270, 10);
        const pos = pointFrom(off, 270, 0.5); //The lead of a turn of 90 degrees at 120 kt is 0.64 NM
        const nav = navWithLegs([{wpt: vor('SSS', s.lat, s.lon), type: KLNLegType.USER}, {wpt: P, type: KLNLegType.USER, arcData}, {wpt: Q, type: KLNLegType.USER}],
            {lat: pos.lat, lon: pos.lon, groundspeed: 120, trackTrue: 90, turnAnticipation: true});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(P);

        nav.tick();

        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(P);
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(true);
        expect(Math.cos(nav.state.desiredTrack! * Math.PI / 180)).toBeGreaterThan(0.999); //North, the tangent of the right arc on the 270 radial
        // #605: too far off the arc for the circle of a turn at an arc, which would miss the leg to the fix
        expect(nav.state.activeWaypoint.turnStack[0].fixedDtk).toBeNull();
    });
});

// KLN 90B 6-16 to 6-18, KLN 89 5-22 to 5-25: the aircraft joins the arc at its entry, here 60 degrees past the published
// beginning, so the turn is the one onto the arc's course at the entry
describe('the engine on the leg to an entry well past the published beginning of a DME arc (#603)', () => {
    /**
     * A right arc from the 270 to the 130 radial, entered on the 330 radial, where its course is 060 (000 at its beginning).
     * A leg of 10 NM east to the entry, so a left turn of 30 degrees. The aircraft on that leg, the distance before the entry
     */
    function beforeEntry(nm: number): FakeNav {
        const {Q, arcData} = rightArc(270, 130);
        const e = pointFrom(STATION, 330, RADIUS_NM);
        const E = vor('EEE', e.lat, e.lon);
        arcData.entryFacility = E;
        arcData.entryPoint = e;
        const s = pointFrom(e, 270, 10);
        const pos = pointFrom(e, 270, nm);
        const nav = navWithLegs([{wpt: vor('SSS', s.lat, s.lon), type: KLNLegType.USER}, {wpt: E, type: KLNLegType.USER, arcData}, {wpt: Q, type: KLNLegType.USER}],
            {lat: pos.lat, lon: pos.lon, groundspeed: 120, trackTrue: 90, turnAnticipation: true});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(E);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(E);
        return nav;
    }

    it('turns by 30 degrees onto the arc at the entry, whose course there is 060', () => {
        const nav = beforeEntry(0.15);
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(true);
        // The turn ends 2.13 degrees around the arc from the entry (#605): atan(2 sin 15 / (12 + 2 cos 15))
        expect(Math.abs(nav.state.desiredTrack! - 62.13)).toBeLessThan(0.3);
        const turn = nav.state.activeWaypoint.turnStack[0].turnBisector!;
        expect(Math.abs(turn.inboundDtk - 90)).toBeLessThan(0.5);
        expect(Math.abs(turn.nextDtk - 62.13)).toBeLessThan(0.3);
    });

    it('starts the turn where that of 30 degrees starts, not the one onto the course at the beginning', () => {
        // About 0.5 NM before the entry for 30 degrees, 1.33 NM for the 90 degrees onto 000 (#605)
        const nav = beforeEntry(0.6);
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(false);
        expect(Math.abs(nav.state.desiredTrack! - 90)).toBeLessThan(0.5);
    });
});

// KLN 90B 4-8, KLN 89 5-25: with turn anticipation on, the arc's end fix is sequenced at the bisector of the turn onto the
// next leg. The bisector is a straight line through the end fix; on the arc's circle it meets the arc again 180 degrees
// less the turn before the end fix, so an aircraft with more of the arc ahead lies past it although it is far from the
// fix. Such an aircraft flies back toward the line, so on an arc the bisector counts only while the aircraft crosses it
// forward by more than 5 degrees (the program of the KLN 89 trainer, docs/kln89-trainer-record.md, 2026-12-15)
describe('the engine on a DME arc with turn anticipation, a turn of 90 degrees at its end fix (#591)', () => {
    /** The next leg: inbound on the 130 radial, a right turn onto 310, or outbound on it, a left turn onto 130 */
    type NextLeg = 'inbound' | 'outbound';
    interface ArcOptions {
        next?: NextLeg;
        track?: number;
        outside?: number;
        /** Whether the unit was on course before; it was unless given (#614) */
        onCourse?: boolean;
        /** Turn anticipation, on unless given */
        anticipation?: boolean;
        /** The fix type of QQQ */
        fixType?: KLNFixType;
        /** QQQ is flown over */
        flyOver?: boolean;
        /** The length of the arc in degrees, from another start to QQQ */
        length?: number;
    }

    const GS = 120;
    const START_RADIAL = 250;
    const END_RADIAL = 130;
    const Q_POS = pointFrom(STATION, END_RADIAL, RADIUS_NM);
    /** The mean of the arc's course at QQQ, 220, and the inbound leg's, 310: the direction across the bisector */
    const ACROSS = 265;

    // #605: the circle of the inbound turn, by hand. It touches the arc a = 7.609 degrees before QQQ, atan(2 sin 45 / (12 - 2 cos
    // 45)), 12 sin(a / 2) · 2 = 1.592 NM from it. The arc's tangent there meets the inbound leg's line 0.107 NM outside QQQ,
    // 12 sin(a) tan(a) - 12 (1 - cos(a)); the radius is 1.403 NM
    const TURN_START_NM = 1.592;
    const CORNER = pointFrom(STATION, END_RADIAL, RADIUS_NM + 0.107);
    /** The mean of the tangent there, 212.39, and 310 */
    const ACROSS_CIRCLE = 261.2;
    /** Degrees a second on that circle at GS */
    const CIRCLE_RATE = GS / 3600 / 1.403 * 180 / Math.PI;

    /** The distance past the bisector through a point, QQQ by default, worked out here; negative before it */
    function pastBisector(pos: LatLon, across: number, through: LatLon = Q_POS): number {
        return distanceNm(through, pos) * Math.cos((courseDeg(through, pos) - across) * Math.PI / 180);
    }

    /**
     * A right arc of 12 NM around STN clockwise to the 130 radial, from the 250 radial (240 degrees) or `length` degrees
     * long, then a leg on the 130 radial. The aircraft `ahead` degrees before its end fix QQQ, on the arc or `outside` NM
     * outside it (negative: inside), at 120 kt, on the arc's tangent clockwise or on the given track, turn anticipation on; the arc leg active, nothing
     * calculated yet
     */
    function atArc(ahead: number, o: ArcOptions = {}) {
        const {P, Q, arcData} = rightArc(START_RADIAL, END_RADIAL);
        const r = pointFrom(STATION, END_RADIAL, o.next === 'outbound' ? RADIUS_NM * 2 : RADIUS_NM / 2);
        const R = vor('RRR', r.lat, r.lon);
        const legs: KLNFlightplanLeg[] = [{wpt: P, type: KLNLegType.USER, arcData}, {wpt: Q, type: KLNLegType.USER, fixType: o.fixType, flyOver: o.flyOver}, {wpt: R, type: KLNLegType.USER}];
        if (o.length !== undefined) {
            const beginRadial = (END_RADIAL - o.length + 360) % 360;
            const start = pointFrom(STATION, beginRadial, RADIUS_NM);
            const S = vor('PPP', start.lat, start.lon);
            legs[0] = {wpt: S, type: KLNLegType.USER, arcData: Object.assign(arcData, {beginRadial, beginPoint: start, entryPoint: start, entryFacility: S})};
        }

        const radial = END_RADIAL - ahead;
        const pos = pointFrom(STATION, radial, RADIUS_NM + (o.outside ?? 0));
        const nav = navWithLegs(legs, {lat: pos.lat, lon: pos.lon, groundspeed: GS, trackTrue: o.track ?? (radial + 90 + 360) % 360, turnAnticipation: o.anticipation ?? true});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q); // Precondition: the arc to its end fix is active
        nav.state.onCourse = o.onCourse ?? true;
        return {nav, Q, R};
    }

    /** As atArc, and one calculation run */
    function onArc(ahead: number, o: ArcOptions = {}) {
        const w = atArc(ahead, o);
        w.nav.tick();
        return w;
    }

    /** A Direct To from the aircraft's present position, as a unit's Direct To page makes it */
    function directTo(nav: FakeNav, to: Facility): void {
        const here = nav.gps.coords;
        nav.state.activeWaypoint.directTo(UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), here.lat, here.lon, true), to);
    }

    interface Sample {
        ident: string;
        pos: LatLon;
        ownTurn: boolean;
        alert: boolean;
        dtk: number;
    }

    /**
     * Flies toward QQQ second by second on `course`, from `lead` before it in a right turn of `rate` degrees a second, by
     * default the standard rate, onto the inbound leg, and on along that leg, one calculation a second, until the active waypoint is no longer QQQ
     * @returns the last calculation with QQQ active and the first without it, and all those with QQQ active
     */
    function flyPastQ(nav: FakeNav, course: (pos: LatLon) => number, lead: number, rate = 3): { before: Sample, after: Sample, flown: Sample[] } {
        const flown: Sample[] = [];
        let turning = false;
        for (let t = 0; t < 1800; t++) {
            const at = {lat: nav.gps.coords.lat, lon: nav.gps.coords.lon};
            turning ||= distanceNm(at, Q_POS) <= lead;
            nav.gps.trackTrue = turning ? Math.min(nav.gps.trackTrue + rate, 310) : course(at);
            const pos = pointFrom(at, nav.gps.trackTrue, GS / 3600);
            nav.move(pos.lat, pos.lon);
            nav.tick();
            const activeWaypoint = nav.state.activeWaypoint;
            const sample = {ident: activeWaypoint.getActiveWpt()!.icaoStruct.ident, pos, ownTurn: activeWaypoint.ownTurnStarted, alert: nav.state.waypointAlert, dtk: nav.state.desiredTrack!};
            if (sample.ident !== 'QQQ') {
                return {before: flown[flown.length - 1], after: sample, flown};
            }
            flown.push(sample);
        }
        throw new Error('flyPastQ: QQQ is never sequenced');
    }

    // 80 degrees is the control: inside the 90 at which the bisector of the inbound turn meets the arc again
    it.each<[number, NextLeg]>([
        [80, 'inbound'], [110, 'inbound'], [130, 'inbound'], [175, 'inbound'], [110, 'outbound'], [175, 'outbound'],
    ])('keeps the end fix active with %d degrees of the arc ahead and the next leg %s', (ahead, next) => {
        const {nav, Q} = onArc(ahead, {next});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
    });

    // Not on course before (#614), and within the 4 NM of the leg: the turn would start abeam QQQ
    it.each([
        [110, 3.5], [130, 3.5], [175, 3.5], [110, -3.5], [130, -3.5], [175, -3.5],
    ])('keeps the end fix active on the abeam plan with %d degrees ahead, %d NM outside the arc', (ahead, outside) => {
        const {nav, Q} = onArc(ahead, {outside, onCourse: false});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        expect(nav.state.activeWaypoint.turnPlan).toBe(TurnPlan.AT_ABEAM);
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
    });

    // The unit cannot fly an arc of more than 180 degrees and drops its end fix within seconds (the KLN 89 trainer,
    // 2026-12-15, 205 degrees ahead): no turn of QQQ is started far from it
    it.each<[number, NextLeg, number]>([
        [181, 'inbound', 0], [200, 'inbound', 0], [220, 'inbound', 0], [200, 'outbound', 0], [200, 'inbound', 3.5], [200, 'inbound', -3.5],
    ])('abandons the arc with %d degrees ahead, the next leg %s, %d NM outside the arc', (ahead, next, outside) => {
        const {nav, R} = onArc(ahead, {next, outside});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(R);
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
        expect(nav.state.waypointAlert).toBe(false);
    });

    // An arc that becomes active before its start, by an activation or behind a large turn at its start fix: more than half of
    // the circle can lie ahead although the end fix has not been reached. Neither its turn nor its sequencing is due there
    describe('before the start of the arc, more than 180 degrees before its end fix', () => {
        it.each<[number, number, ArcOptions]>([
            [165, 185, {}], [165, 200, {}], [165, 185, {next: 'outbound'}], [165, 185, {outside: 2}], [178, 181, {}],
            [165, 185, {outside: 3.5, onCourse: false}], [165, 185, {outside: -3.5, onCourse: false}], // the abeam plan
            [165, 185, {track: ACROSS}],
            [300, 301, {}], // the end fix only 59 degrees behind
            [240, 260, {}], [240, 260, {outside: 3.5, onCourse: false}], [240, 260, {track: ACROSS}], // the arc is abandoned only on it (#590)
        ])('starts no turn and keeps the end fix, on an arc of %d degrees %d degrees before its end, %o', (length, ahead, o) => {
            const {nav, Q} = onArc(ahead, {...o, length});
            expect(nav.state.activeWaypoint.turnStack).toEqual([]);
            expect(nav.state.activeWaypoint.ownTurnStarted).toBe(false);
            expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
            expect(nav.state.waypointAlert).toBe(false);
            const tangent = (END_RADIAL - ahead + 90 + 360) % 360;
            expect(Math.abs(nav.state.desiredTrack! - tangent)).toBeLessThan(0.5);
            expect(Math.abs(nav.state.xtkToActive! - -(o.outside ?? 0))).toBeLessThan(0.01);
        });

        it('flies the arc from 20 degrees before its start and anticipates the turn at its end fix', () => {
            const {nav} = atArc(185, {length: 165});
            const {before, after, flown} = flyPastQ(nav, pos => courseDeg(STATION, pos) + 90, TURN_START_NM, CIRCLE_RATE);

            // 185 degrees of a 12 NM arc are 38.7 NM, 1162 s at 120 kt
            expect(flown.length).toBeGreaterThan(1130);
            const turnStart = flown.find(s => s.ownTurn)!;
            // Within the distance of one calculation, 0.033 NM, before the start of the circle, with no roll-in (#605)
            expect(distanceNm(turnStart.pos, Q_POS)).toBeGreaterThan(TURN_START_NM - 0.005);
            expect(distanceNm(turnStart.pos, Q_POS)).toBeLessThan(TURN_START_NM + 0.04);
            // 17.8 s before the start of the turn, 0.59 NM (#613)
            const alertStart = flown.find(s => s.alert)!;
            expect(distanceNm(alertStart.pos, Q_POS)).toBeGreaterThan(distanceNm(turnStart.pos, Q_POS) + 0.5);
            expect(distanceNm(alertStart.pos, Q_POS)).toBeLessThan(2.35);
            for (const s of flown.slice(0, flown.indexOf(turnStart))) {
                expect(Math.abs(s.dtk - (courseDeg(STATION, s.pos) + 90) % 360) % 360).toBeLessThan(0.5);
            }

            expect(after.ident).toBe('RRR');
            expect(distanceNm(after.pos, Q_POS)).toBeLessThan(1.5);
            expect(before.ownTurn).toBe(true);
            expect(pastBisector(before.pos, ACROSS_CIRCLE, CORNER)).toBeLessThan(0.002);
            expect(pastBisector(after.pos, ACROSS_CIRCLE, CORNER)).toBeGreaterThan(-0.002);
        });
    });

    // Off the circle the bearing to the end fix and the tangent are 90 degrees apart slightly before 180 degrees ahead, because
    // the earth is round: inside this arc from 179.92 degrees on, so TO/FROM reads FROM there already
    describe('on the abeam plan slightly less than 180 degrees before the end fix, where TO/FROM reads FROM', () => {
        it.each([['before the start of an arc of 165 degrees', 165], ['on an arc of 240 degrees', 240]])('starts no turn %s', (_where, length) => {
            const {nav, Q} = onArc(179.95, {length, outside: -3.5, onCourse: false});
            expect(nav.state.toFrom).toBe(false); // Precondition: FROM
            expect(nav.state.activeWaypoint.turnPlan).toBe(TurnPlan.AT_ABEAM);
            expect(nav.state.activeWaypoint.ownTurnStarted).toBe(false);
            expect(nav.state.activeWaypoint.turnStack).toEqual([]);
            expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
            expect(nav.state.waypointAlert).toBe(false);
            expect(Math.abs(nav.state.desiredTrack! - (END_RADIAL - 179.95 + 90))).toBeLessThan(0.5);
            expect(Math.abs(nav.state.xtkToActive! - 3.5)).toBeLessThan(0.01);
        });

        it('starts no turn on flights that close on the arc at 45 degrees from 184 degrees before the end fix', () => {
            const turned: number[] = [];
            for (let i = 0; i < 20; i++) {
                const ahead = 184 - i * 0.01;
                const {nav} = atArc(ahead, {length: 165, outside: -3.9, onCourse: false, track: (END_RADIAL - ahead + 90 - 45 + 360) % 360});
                for (let t = 0; t < 60; t++) {
                    const pos = pointFrom(nav.gps.coords, nav.gps.trackTrue, GS / 3600);
                    nav.move(pos.lat, pos.lon);
                    nav.tick();
                }
                if (nav.state.activeWaypoint.ownTurnStarted) {
                    turned.push(ahead);
                }
            }
            expect(turned).toEqual([]);
        });
    });

    // TO/FROM decides at the end fix too, where it can turn to FROM a fraction of a second before the end radial
    it('starts the abeam turn at the end fix in the calculation in which TO/FROM turns to FROM', () => {
        for (let i = 0; i < 20; i++) {
            const step = GS / 3600 / (RADIUS_NM + 3.5) * 180 / Math.PI; // The degrees of one second, 3.5 NM outside the arc
            const {nav} = atArc((5 + i / 20) * step, {outside: 3.5, onCourse: false});
            for (let t = 0; t < 10; t++) {
                const radial = END_RADIAL - (5 + i / 20 - t) * step;
                const pos = pointFrom(STATION, radial, RADIUS_NM + 3.5);
                nav.move(pos.lat, pos.lon);
                nav.gps.trackTrue = radial + 90;
                nav.tick();
                const tangent = courseDeg(pointFrom(STATION, radial, RADIUS_NM), STATION) - 90;
                const from = Math.cos((courseDeg(pos, Q_POS) - tangent) * Math.PI / 180) < 0;
                expect(nav.state.activeWaypoint.ownTurnStarted, `flight ${i}, second ${t}`).toBe(from);
                if (from) {
                    break;
                }
                expect(t).toBeLessThan(9);
            }
        }
    });

    // The KLN 89 trainer, 2026-12-26, on an arc of 10 NM: 1.5 NM inside it changed 9.9 degrees before the end radial, on it 0.07 NM before the
    // end fix, 1.5 NM outside 0.8 degrees before, and with 150 to 116 degrees ahead not at all. Here by hand: the line through the corner of
    // the turn, 12.107 NM from the VOR, across 261.2 (above). At 10.5 NM it crosses 8.22 degrees before the end radial, at 12 NM
    // 0.44 and at 13.5 NM not before it
    it.each([[-1.5, 8.22], [0, 0.44], [1.5, 0]])('without turn anticipation sequences the end fix at the bisector too, %d NM outside the arc (#616)', (outside, degrees) => {
        const {nav} = atArc(20, {outside, anticipation: false});
        const step = GS / 3600 / (RADIUS_NM + outside) * 180 / Math.PI;
        let ahead = 20;
        while (nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident === 'QQQ') {
            ahead -= step;
            expect(ahead).toBeGreaterThan(-1);
            const pos = pointFrom(STATION, END_RADIAL - ahead, RADIUS_NM + outside);
            nav.move(pos.lat, pos.lon);
            nav.gps.trackTrue = END_RADIAL - ahead + 90;
            nav.tick();
        }
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
        expect(ahead).toBeLessThan(degrees + 0.03);
        expect(ahead).toBeGreaterThan(degrees - step - 0.03);
    });

    it.each([[110, 0], [130, -1.5], [150, 0], [175, 0]])('without turn anticipation keeps the end fix with %d degrees ahead, %d NM outside the arc (#616)', (ahead, outside) => {
        const {nav, Q} = onArc(ahead, {outside, anticipation: false});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
    });

    // KLN 90B 4-9, KLN 89 4-10: 36 s at a fly-over and without turn anticipation, counted along the arc (#622). The KLN 89 trainer's
    // alert came 1.22 NM before the end fix on the arc at 119 kt, 36.9 s (2026-12-26)
    it.each<[string, ArcOptions]>([['a fly-over', {flyOver: true}], ['no turn anticipation', {anticipation: false}]])('alerts 36 s before the end fix along the arc: %s', (_name, o) => {
        const alertAt = (seconds: number) => onArc(seconds * GS / 3600 / RADIUS_NM * 180 / Math.PI, o).nav.state.waypointAlert;
        expect(alertAt(35.5)).toBe(true);
        expect(alertAt(36.5)).toBe(false);
        expect(alertAt(300)).toBe(false);
    });

    it('gives no alert at a flown-over end fix with more than half of the circle ahead, nor past it at the MAP', () => {
        expect(onArc(181, {flyOver: true, fixType: KLNFixType.MAP}).nav.state.waypointAlert).toBe(false);
        expect(onArc(-1, {flyOver: true, fixType: KLNFixType.MAP}).nav.state.waypointAlert).toBe(false);
    });

    // The line goes through the corner of the turn whatever the ground speed, onto an arc and off it. By hand: off the arc the corner is
    // 0.107 NM outside QQQ (above), so on the arc the line is 0.07 to 0.10 NM before QQQ at any speed
    it.each([[120, 0.09], [300, 0.09]])('without turn anticipation takes the line through the corner at %d kt (#616)', (gs, nm) => {
        for (const [before, ident] of [[nm + 0.03, 'QQQ'], [nm - 0.03, 'RRR']] as const) {
            const {nav} = atArc(before / RADIUS_NM * 180 / Math.PI, {anticipation: false});
            nav.gps.groundspeed = gs;
            nav.tick();
            expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident, `${before} NM`).toBe(ident);
        }
    });

    it('keeps the bisector rule before the start of an arc with less than 180 degrees ahead', () => {
        const along = onArc(170, {length: 165});
        expect(along.nav.state.activeWaypoint.getActiveWpt()).toBe(along.Q);
        const across = onArc(170, {length: 165, track: ACROSS});
        expect(across.nav.state.activeWaypoint.getActiveWpt()).toBe(across.R);
    });

    // The other end of the unused part of the circle: past the end fix its turn and the bisector keep what they do
    it('starts the turn just past the end fix of an arc of 165 degrees, and sequences it at the bisector', () => {
        const {nav, Q, R} = atArc(-5, {length: 165, track: 85});
        nav.tick();
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(true);
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        nav.gps.trackTrue = ACROSS;
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(R);
    });

    it('does not abandon the arc at a MAP', () => {
        const {nav, Q} = onArc(200, {fixType: KLNFixType.MAP});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
    });

    it('starts the abeam turn past the end radial outside the arc', () => {
        const {nav, Q} = onArc(0.5, {outside: 3.5, onCourse: false});
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);

        const past = pointFrom(STATION, END_RADIAL + 0.5, RADIUS_NM + 3.5);
        nav.move(past.lat, past.lon);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        expect(nav.state.activeWaypoint.turnStack).toHaveLength(1);
        expect(nav.state.activeWaypoint.turnStack[0].abeamTurnSign).not.toBeNull();
    });

    it('sequences the end fix 110 degrees before it on a track that crosses the bisector forward, as the trainer\'s program', () => {
        const {nav, R} = onArc(110, {track: ACROSS});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(R);
    });

    it('sequences the end fix at the bisector, flown along the arc and through the turn onto the next leg', () => {
        const {nav} = atArc(20);
        const {before, after} = flyPastQ(nav, pos => courseDeg(STATION, pos) + 90, TURN_START_NM, CIRCLE_RATE);
        expect(after.ident).toBe('RRR');
        expect(distanceNm(after.pos, Q_POS)).toBeLessThan(1.5);
        expect(before.ownTurn).toBe(true);
        // #605: the bisector through the corner of the circle, not through the end fix
        expect(pastBisector(before.pos, ACROSS_CIRCLE, CORNER)).toBeLessThan(0.002);
        expect(pastBisector(after.pos, ACROSS_CIRCLE, CORNER)).toBeGreaterThan(-0.002);
    });

    it('keeps the end fix past the bisector on a track back across it, and sequences it once it is too far from the turn', () => {
        const {nav, Q, R} = atArc(20, {track: 85});
        const past = pointFrom(Q_POS, ACROSS, 1);
        nav.move(past.lat, past.lon);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);

        // 7 NM inside the arc, 10 degrees past its end. Past the end fix its turn has started, and the calculation after the one
        // that shows more than 4.0 NM of cross track ends it (#614)
        const off = pointFrom(STATION, END_RADIAL + 10, RADIUS_NM - 7);
        nav.move(off.lat, off.lon);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(R);
    });

    it('does not take a missing track for one across the bisector', () => {
        const {nav, Q} = atArc(20, {track: ACROSS});
        nav.gps.getTrackTrueRespectingGroundspeed = () => null;
        const past = pointFrom(Q_POS, ACROSS, 1);
        nav.move(past.lat, past.lon);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);
    });

    describe('a Direct To to the end fix from 110 degrees before it, a straight leg', () => {
        it('keeps the end fix active until the turn at it', () => {
            const {nav, Q} = atArc(110);
            directTo(nav, Q);
            // A right turn from about 165 onto 310; its lead at 120 kt is the radius 0.64 NM times tan(145 / 2), 2.0 NM
            const inbound = finalCourseDeg(nav.gps.coords, Q_POS);
            const across = (inbound + 310) / 2;
            const {before, after} = flyPastQ(nav, pos => courseDeg(pos, Q_POS), 2.0);
            expect(after.ident).toBe('RRR');
            expect(distanceNm(after.pos, Q_POS)).toBeLessThan(2.1);
            expect(before.ownTurn).toBe(true);
            expect(pastBisector(before.pos, across)).toBeLessThan(0);
            expect(pastBisector(after.pos, across)).toBeGreaterThanOrEqual(0);
        });

        it('sequences it past the bisector whatever the track', () => {
            const {nav, Q, R} = atArc(110);
            directTo(nav, Q);
            const past = pointFrom(Q_POS, 237, 1);
            nav.move(past.lat, past.lon);
            nav.gps.trackTrue = 57;
            nav.tick();
            expect(nav.state.activeWaypoint.getActiveWpt()).toBe(R);
        });
    });
});

// KLN 90B 4-8, 6-18, KLN 89 4-9, 5-25; the KLN 89 trainer, 2026-12-26 (docs/kln89-trainer-record.md). A turn between a DME arc
// and a straight leg is flown on a circle that depends on the arc and the size of the turn alone: it touches the arc at the
// point 0.2 times its length, at most 2.0 NM, from the fix on the turn's bisector, moved radially onto the arc. The numbers
// here are worked out by hand for the 12 NM arc, 60 degrees long, so that the 2.0 NM count
describe('the engine in the turns onto and off a DME arc (#605)', () => {
    const at = (radial: number, nm = RADIUS_NM) => pointFrom(STATION, radial, nm);
    const P_POS = at(270);
    const Q_POS = at(330);

    /** Onto the arc, a left turn of 90 degrees against its direction: it touches the arc 6.018 degrees behind PPP, radius 1.405 NM */
    const ONTO = {startNm: 1.332, radiusNm: 1.405, dtk: 6.02, endRadial: 276.02};
    /** Off the arc, a right turn of 90 degrees in its direction: it touches the arc 7.609 degrees before QQQ, 1.594 NM along it */
    const OFF = {startNm: 1.594, radiusNm: 1.403, corner: at(330, RADIUS_NM + 0.107), across: 101.2};

    /** A leg of 15 NM east to PPP on the 270 radial, the arc clockwise to QQQ on the 330 radial, and 10 NM inbound to RRR */
    function route(o: { nextCourse?: number, secondArc?: boolean, inboundCourse?: number, endRadial?: number, startOff?: number } = {}) {
        const {P, Q, arcData} = rightArc(270, o.endRadial ?? 330);
        if (o.startOff !== undefined) {
            Object.assign(P, at(270, RADIUS_NM + o.startOff));
        }
        const s = pointFrom(P, (o.inboundCourse ?? 90) + 180, 15);
        const r = pointFrom(Q, o.nextCourse ?? 150, 10);
        const S = vor('SSS', s.lat, s.lon);
        const legs: KLNFlightplanLeg[] = [S, P, Q, vor('RRR', r.lat, r.lon)].map(wpt => ({wpt, type: KLNLegType.USER}));
        legs[1].arcData = arcData;
        if (o.secondArc) {
            // A second right arc of 12 NM from QQQ, which starts on 150: its VOR lies at 240 from QQQ
            const station = pointFrom(Q_POS, 240, RADIUS_NM);
            const end = pointFrom(station, 120, RADIUS_NM);
            legs[3] = {wpt: vor('RRR', end.lat, end.lon), type: KLNLegType.USER};
            legs[2].arcData = {
                ...arcData, beginRadial: 60, beginPoint: Q_POS, entryPoint: Q_POS, entryFacility: Q, endRadial: 120, endFacility: legs[3].wpt, endPoint: end,
                vor: vor('ST2', station.lat, station.lon), circle: GeoCircle.createFromPoint(station, UnitType.NMILE.convertTo(RADIUS_NM, UnitType.GA_RADIAN)).reverse(),
            };
        }
        return legs;
    }

    /** The aircraft on course `nm` before PPP on the leg to it, or before QQQ along the arc */
    function place(where: 'onto' | 'off', nm: number): { pos: LatLon, track: number } {
        if (where === 'onto') {
            return {pos: pointFrom(P_POS, 270, nm), track: 90};
        }
        const radial = 330 - nm / RADIUS_NM * 180 / Math.PI;
        return {pos: at(radial), track: radial + 90 - 360};
    }

    function start(where: 'onto' | 'off', nm: number, gs: number, legs = route()): FakeNav {
        const {pos, track} = place(where, nm);
        const nav = navWithLegs(legs, {lat: pos.lat, lon: pos.lon, groundspeed: gs, trackTrue: track, turnAnticipation: true});
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe(where === 'onto' ? 'PPP' : 'QQQ');
        return nav;
    }

    /** Flies along the leg one calculation a second from `from` NM before the waypoint: how far before it the turn has started */
    function turnStart(where: 'onto' | 'off', gs: number, from: number, legs = route()): { nm: number, nav: FakeNav } {
        const nav = start(where, from, gs, legs);
        for (let nm = from; nm > 0; nm -= gs / 3600) {
            const {pos, track} = place(where, nm);
            nav.move(pos.lat, pos.lon);
            nav.gps.trackTrue = track;
            nav.tick();
            if (nav.state.activeWaypoint.ownTurnStarted) {
                return {nm, nav};
            }
        }
        throw new Error('no turn');
    }

    it.each<['onto' | 'off', number, number]>([
        ['onto', 60, ONTO.startNm], ['onto', 120, ONTO.startNm], ['onto', 210, ONTO.startNm],
        ['off', 60, OFF.startNm], ['off', 120, OFF.startNm], ['off', 210, OFF.startNm],
    ])('starts the turn %s the arc at %d kt at the start of its circle, %d NM before the fix, with no roll-in', (where, gs, startNm) => {
        const {nm, nav} = turnStart(where, gs, 3);
        // In the last calculation before it, so at most the distance of one calculation early
        expect(nm).toBeGreaterThan(startNm - 0.005);
        expect(nm).toBeLessThan(startNm + gs / 3600 + 0.005);
        const circle = nav.state.activeWaypoint.turnStack[0].path;
        const radius = UnitType.GA_RADIAN.convertTo(Math.min(circle.radius, Math.PI - circle.radius), UnitType.NMILE);
        expect(radius).toBeCloseTo(where === 'onto' ? ONTO.radiusNm : OFF.radiusNm, 2);
    });

    // The KLN 89 trainer, 2026-12-26 (report-arc-turns.md, section 1.2): a normal turn at 52 kt, no lead at 45 kt
    it.each<['onto' | 'off', number, boolean]>([['onto', 45, false], ['onto', 52, true], ['off', 45, false], ['off', 52, true]])('%s the arc at %d kt, inside the start of the circle: a turn %s (#611)', (where, gs, started) => {
        const nav = start(where, 0.8, gs);
        nav.tick();
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(started);
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe(where === 'onto' ? 'PPP' : 'QQQ');
    });

    // At 25 degrees of bank the radius at 240 kt is 1.805 NM, the lead of 90 degrees; the roll-in 5 s, 0.333 NM. The circle
    // would need 32 degrees (the maintainer, 2026-12-26: a fast aircraft keeps the turn of straight legs)
    it.each(['onto', 'off'] as const)('gives an aircraft too fast for the circle the turn of straight legs %s the arc', where => {
        const {nm, nav} = turnStart(where, 240, 4);
        expect(nm).toBeGreaterThan(2.13);
        expect(nm).toBeLessThan(2.14 + 240 / 3600 + 0.02);
        const bisector = nav.state.activeWaypoint.turnStack[0].turnBisector!;
        expect(distanceNm(bisector.wpt, where === 'onto' ? P_POS : Q_POS)).toBeLessThan(0.001);
    });

    it('shows the arc\'s course at the end of the turn through the whole turn onto it, and the XTK to the circle', () => {
        const {nav} = turnStart('onto', 120, 2);
        const rate = 120 / 3600 / ONTO.radiusNm * 180 / Math.PI;
        // 0.2 degrees more than on a flat earth: the meridians converge over the 12 NM to the VOR
        const shown = nav.state.desiredTrack!;
        expect(Math.abs(shown - ONTO.dtk)).toBeLessThan(0.3);
        let turned = 0;
        let calculations = 0;
        while (nav.state.activeWaypoint.turnStack.length > 0) {
            expect(nav.state.desiredTrack, `calculation ${calculations}`).toBe(shown);
            expect(Math.abs(nav.state.xtkToActive!), `calculation ${calculations}`).toBeLessThan(0.05);
            const alongLeg = Math.max(-nav.gps.coords.lon + pointFrom(P_POS, 270, ONTO.startNm).lon, 0);
            turned = alongLeg > 0 ? 0 : Math.min(turned + rate, 90 - ONTO.dtk);
            nav.gps.trackTrue = (90 - turned + 360) % 360;
            const pos = pointFrom(nav.gps.coords, nav.gps.trackTrue + rate / 2 * Math.sign(turned), 120 / 3600);
            nav.move(pos.lat, pos.lon);
            nav.tick();
            expect(++calculations).toBeLessThan(80);
        }
        // An arc of 84 degrees at 1.405 NM takes 62 s; the turn ends on the DME arc at its point of contact, and the DTK runs on
        expect(calculations).toBeGreaterThan(55);
        expect(Math.abs(courseDeg(STATION, nav.gps.coords) - ONTO.endRadial)).toBeLessThan(0.5);
        expect(Math.abs(nav.state.desiredTrack! - (courseDeg(STATION, nav.gps.coords) + 90 - 360))).toBeLessThan(0.3);
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('QQQ');
    });

    // #613; the KLN 89 trainer, 2026-12-26 (report-arc-turns.md, section 2): 15 s and a third of the bank the circle of 1.40 NM needs,
    // which is 2.1 degrees at 60 kt, 8.4 at 119 and 22.5 at 200 kt. The turns of straight legs would have 18.1, 21.0 and 23.3 s
    it.each<['onto' | 'off', number, number]>([['onto', 60, 15.7], ['onto', 119, 17.8], ['onto', 200, 22.5], ['off', 60, 15.7], ['off', 119, 17.8], ['off', 200, 22.5]])('starts the alert before the turn %s the arc at %d kt %d s ahead', (where, gs, seconds) => {
        const alertAt = (s: number) => {
            const nav = start(where, (where === 'onto' ? ONTO : OFF).startNm + s * gs / 3600, gs);
            nav.tick();
            return nav.state.waypointAlert;
        };
        expect(alertAt(seconds - 0.4)).toBe(true);
        expect(alertAt(seconds + 0.4)).toBe(false);
    });

    it('shows the next leg\'s course from the start of the turn off the arc', () => {
        const {nav} = turnStart('off', 120, 2);
        expect(Math.abs(nav.state.desiredTrack! - 150)).toBeLessThan(0.3);
    });

    // The bisector goes through the corner of the circle, 0.107 NM outside QQQ. Both positions here are 0.06 to 0.09 NM before
    // the bisector through QQQ itself, so a rule through the fix keeps it active at both
    it.each([['before', -0.015, 'QQQ'], ['past', 0.015, 'RRR']])('%s the bisector through the corner of the circle: %s NM, %s active', (_side, nm, ident) => {
        const {nav} = turnStart('off', 120, 2);
        const pos = pointFrom(OFF.corner, OFF.across, nm);
        nav.move(pos.lat, pos.lon);
        nav.gps.trackTrue = OFF.across;
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe(ident);
    });

    it('keeps the circle and the bisector of a started turn when the aircraft gets too fast for it', () => {
        const {nav} = turnStart('off', 200, 2);
        const circle = nav.state.activeWaypoint.turnStack[0];
        nav.gps.groundspeed = 260;
        const {pos, track} = place('off', 1.5);
        nav.move(pos.lat, pos.lon);
        nav.gps.trackTrue = track;
        nav.tick();
        expect(nav.state.activeWaypoint.turnStack[0]).toBe(circle);
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('QQQ');

        const past = pointFrom(OFF.corner, OFF.across, 0.015);
        nav.move(past.lat, past.lon);
        nav.gps.trackTrue = OFF.across;
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('RRR');
        expect(nav.state.activeWaypoint.turnStack).toContain(circle);
    });

    it('starts the turn at once after a Direct To from inside its start, with finite values', () => {
        const nav = start('onto', 0.8, 120);
        const here = nav.gps.coords;
        nav.state.activeWaypoint.directToFlightplanIndex(UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), here.lat, here.lon, true), 1);
        nav.tick();
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(true);
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('PPP');
        for (const value of [nav.state.desiredTrack, nav.state.xtkToActive, nav.state.distToActive, nav.state.bearingToActive]) {
            expect(Number.isFinite(value)).toBe(true);
        }
        expect(Math.abs(nav.state.desiredTrack! - ONTO.dtk)).toBeLessThan(0.3);
    });

    // 168 degrees at QQQ. In the direction of the arc the turn on the circle is 9.6 degrees larger, 177.6, and is not
    // anticipated; against it 9.3 degrees smaller. At 60 kt both circles could be flown (radius 0.126 and 0.287 NM)
    it.each([['in the direction of the arc', 60 + 168, false], ['against it', 60 - 168 + 360, true]])('a turn of 168 degrees %s: anticipated %s', (_dir, nextCourse, anticipated) => {
        const nav = start('off', 1.5, 60, route({nextCourse: nextCourse as number}));
        nav.tick();
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(anticipated);
        const arcCourse = 330 - 1.5 / RADIUS_NM * 180 / Math.PI + 90 - 360;
        expect(Math.abs(nav.state.desiredTrack! - (anticipated ? nextCourse as number : arcCourse))).toBeLessThan(0.3);
    });

    // In the direction of the arc the turn on its circle is about 9.5 degrees larger here: 176.5 for 167, and 182.5 for 173, where
    // there is no circle at all. No ground speed makes it an anticipated turn; against the direction of the arc it is one
    it.each([[60, 173], [150, 173], [300, 173], [150, 167], [300, 167]])('at %d kt a turn of %d degrees off the arc in its direction is flown over', (gs, turn) => {
        const nav = start('off', 0.5, gs, route({nextCourse: 60 + turn}));
        nav.tick();
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(false);
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('QQQ');
    });

    it.each([60, 150])('at %d kt a turn of 178 degrees against the direction of the arc is flown over, although its circle turns by less than 175', gs => {
        const nav = start('off', 0.5, gs, route({nextCourse: 60 - 178 + 360}));
        nav.tick();
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(false);
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
    });

    // 25 degrees of bank at a radius of 1.40 NM are 213 kt
    it.each([[208, true], [218, false]])('at %d kt the turn of 90 degrees off the arc has its own circle: %s', (gs, own) => {
        const {nav} = turnStart('off', gs, 4);
        const toCorner = distanceNm(nav.state.activeWaypoint.turnStack[0].turnBisector!.wpt, OFF.corner);
        expect(toCorner < 0.005).toBe(own);
    });

    // An arc of 20 degrees is 4.19 NM long, so its circles are built with 0.2 times that, 0.838 NM, and not 2 NM: onto the arc
    // against its direction atan(0.838 sin 45 / (12 + 0.838 cos 45)) = 2.695 degrees behind PPP, 12 sin a + 0.013 + 0.027 = 0.591 NM
    it('starts the turn onto a short arc later', () => {
        const {nm, nav} = turnStart('onto', 60, 3, route({endRadial: 290}));
        expect(nm).toBeGreaterThan(0.58);
        expect(nm).toBeLessThan(0.62);
        expect(Math.abs(nav.state.desiredTrack! - 2.7)).toBeLessThan(0.3);
    });

    // The same arc of 20 degrees at its end, in its direction: atan(0.838 sin 45 / (12 - 0.838 cos 45)) = 2.973 degrees before QQQ,
    // 0.623 NM along the arc
    it.each([[0.60, true], [0.70, false]])('off a short arc, %d NM before its end: the turn has started %s', (nm, started) => {
        const legs = route({endRadial: 290, nextCourse: 110});
        const radial = 290 - nm / RADIUS_NM * 180 / Math.PI;
        const nav = navWithLegs(legs, {...at(radial), groundspeed: 60, trackTrue: radial + 90 - 360, turnAnticipation: true});
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('QQQ');
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(started);
    });

    // On the inside of the turn the aircraft crosses the bisector before the turn has started (#443), here 2.7 NM from the corner.
    // Both positions are past the bisector through QQQ itself, by 0.08 to 0.12 NM
    it('sequences at the bisector through the corner before the turn has started too', () => {
        const nav = start('off', 3.5, 120);
        const inside = (acrossBy: number) => {
            const onLine = pointFrom(OFF.corner, OFF.across + 90, 2.7);
            return pointFrom(onLine, OFF.across, acrossBy);
        };
        for (const [by, ident] of [[-0.02, 'QQQ'], [0.02, 'RRR']] as const) {
            const pos = inside(by);
            nav.move(pos.lat, pos.lon);
            nav.gps.trackTrue = OFF.across;
            expect(nav.state.activeWaypoint.ownTurnStarted).toBe(false);
            nav.tick();
            expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident, `${by} NM`).toBe(ident);
        }
    });

    // The published distance of an arc is rounded to a tenth of a mile, so its fixes lie up to about that far off the circle
    it.each([[0.05, true], [-0.05, true], [0.25, false], [-0.25, false]])('a start fix %d NM off the circle, a turn of 30 degrees: own circle %s, and no jump of the XTK', (startOff, own) => {
        const legs = route({startOff, inboundCourse: 30});
        const P = legs[1].wpt;
        const nav = navWithLegs(legs, {...pointFrom(P, 210, 3), groundspeed: 120, trackTrue: 30, turnAnticipation: true});
        let calculations = 0;
        for (let nm = 3; nm > 0 && !nav.state.activeWaypoint.ownTurnStarted; nm -= 120 / 3600) {
            const pos = pointFrom(P, 210, nm);
            nav.move(pos.lat, pos.lon);
            nav.tick();
        }
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(true);
        expect(nav.state.activeWaypoint.turnStack[0].fixedDtk !== null).toBe(own);
        // On along the leg until the circle itself is in use, where the cross track is still that to the leg
        while (nav.state.activeWaypoint.turnStack.length === 2) {
            const pos = pointFrom(nav.gps.coords, 30, 120 / 3600);
            nav.move(pos.lat, pos.lon);
            nav.tick();
            expect(++calculations).toBeLessThan(10);
        }
        expect(Math.abs(nav.state.xtkToActive!)).toBeLessThan(0.06);
    });

    // The lead at 120 kt is 0.635 NM and the roll-in 0.122 NM (the design's call: the trainer's rule was only read)
    it('turns from one arc onto the next as between straight legs', () => {
        const {nm, nav} = turnStart('off', 120, 3, route({secondArc: true}));
        expect(nm).toBeGreaterThan(0.75);
        expect(nm).toBeLessThan(0.80);
        expect(nav.state.activeWaypoint.turnStack[0].fixedDtk).toBeNull();
    });

    it('turns between straight legs on the lead of the ground speed, with the roll-in, next to an arc too', () => {
        // The Direct To to the end fix is a straight leg, here from the south-west on the course 060
        const legs = route();
        const nav = start('off', 1, 120, legs);
        for (let nm = 3; nm > 0; nm -= 120 / 3600) {
            const pos = pointFrom(Q_POS, 240, nm);
            nav.move(pos.lat, pos.lon);
            nav.gps.trackTrue = 60;
            if (nm === 3) {
                nav.state.activeWaypoint.directToFlightplanIndex(UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), pos.lat, pos.lon, true), 2);
            }
            nav.tick();
            if (nav.state.activeWaypoint.ownTurnStarted) {
                expect(nm).toBeGreaterThan(0.75);
                expect(nm).toBeLessThan(0.80);
                return;
            }
        }
        throw new Error('no turn');
    });
});

// KLN 90B 6-16 to 6-18, KLN 89 5-22 to 5-25. Right after a sharp turn onto a long arc has passed its middle, the arc is active and
// the aircraft still flies nearly the course of the leg before it. That course can cross the bisector of the end fix forward
// (#591), a line on whose far side a long arc begins. The KLN 89 trainer flies the arc: it does not look at the next waypoint
// before the turn has ended (flown 2026-12-26 with arcs of these lengths and turns, 10 and 12 NM, docs/kln89-trainer-data/2026-12-26/report-on-course.md)
describe('the engine after a sharp turn onto a long DME arc (#621)', () => {
    /**
     * A leg of 6 NM to PPP, a right arc of 12 NM and `length` degrees to QQQ and a leg to RRR, with a right turn of `turn` degrees at both
     * ends. The aircraft at 120 kt flies the unit's own path, turning with at most 3 degrees a second, from the leg to 60 s
     * after the arc became active
     * @returns the active waypoint then
     */
    function afterTurnOntoArc(length: number, turn: number, turnAnticipation = true): string {
        const end = (270 + length) % 360;
        const {p, P, Q, arcData} = rightArc(270, end);
        const inbound = 360 - turn;
        const s = pointFrom(p, inbound + 180, 6);
        const r = pointFrom(Q, (end + 90 + turn) % 360, 15);
        const legs = [vor('SSS', s.lat, s.lon), P, Q, vor('RRR', r.lat, r.lon)].map(wpt => ({wpt, type: KLNLegType.USER} as KLNFlightplanLeg));
        legs[1].arcData = arcData;
        const from = pointFrom(p, inbound + 180, 5);
        const nav = navWithLegs(legs, {lat: from.lat, lon: from.lon, groundspeed: 120, trackTrue: inbound, turnAnticipation});
        const active = () => nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident;
        expect(active()).toBe('PPP');
        let onArc = 0;
        for (let t = 0; t < 600 && onArc < 60; t++) {
            nav.tick();
            if (active() !== 'PPP') {
                onArc++;
            }
            const path = nav.state.steeringPath!;
            const wanted = NavMath.diffAngle(nav.gps.trackTrue, path.bearingAt(path.closest(nav.gps.coords, new GeoPoint(0, 0))));
            nav.gps.trackTrue = (nav.gps.trackTrue + Math.max(-3, Math.min(3, wanted)) + 360) % 360;
            const next = pointFrom(nav.gps.coords, nav.gps.trackTrue, 120 / 3600);
            nav.move(next.lat, next.lon);
        }
        expect(onArc).toBe(60);
        return active();
    }

    // 90 degrees is a control: there the aircraft never crosses the line forward
    it.each([[170, 90], [170, 120], [170, 130], [160, 140]])('keeps an arc of %d degrees active after a turn of %d degrees', (length, turn) => {
        expect(afterTurnOntoArc(length, turn)).toBe('QQQ');
    });

    // By the same rule an arc of more than 180 degrees, which the unit cannot fly (#590), is abandoned only once the turn onto it has ended
    it('abandons an arc of 200 degrees after the turn onto it, not in it', () => {
        const {p, P, Q, arcData} = rightArc(270, 110);
        const s = pointFrom(p, 270, 6);
        const r = pointFrom(Q, 290, 6);
        const legs = [vor('SSS', s.lat, s.lon), P, Q, vor('RRR', r.lat, r.lon)].map(wpt => ({wpt, type: KLNLegType.USER} as KLNFlightplanLeg));
        legs[1].arcData = arcData;
        const from = pointFrom(p, 270, 3);
        const nav = navWithLegs(legs, {lat: from.lat, lon: from.lon, groundspeed: 120, trackTrue: 90, turnAnticipation: true});
        let inTurn = 0;
        for (let t = 0; t < 400 && nav.state.activeWaypoint.getActiveWpt() !== legs[3].wpt; t++) {
            nav.tick();
            if (nav.state.activeWaypoint.getActiveWpt() === Q) {
                expect(nav.state.activeWaypoint.turnStack.length).toBeGreaterThan(0);
                inTurn++;
            }
            const path = nav.state.steeringPath!;
            const wanted = NavMath.diffAngle(nav.gps.trackTrue, path.bearingAt(path.closest(nav.gps.coords, new GeoPoint(0, 0))));
            nav.gps.trackTrue = (nav.gps.trackTrue + Math.max(-3, Math.min(3, wanted)) + 360) % 360;
            const next = pointFrom(nav.gps.coords, nav.gps.trackTrue, 120 / 3600);
            nav.move(next.lat, next.lon);
        }
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(legs[3].wpt);
        expect(inTurn).toBeGreaterThan(20);
    });

    // A limit of the real unit: without turn anticipation no turn holds the bisector back, and one second after such an arc became active
    // the KLN 89 trainer dropped it, exactly on course, with turns of 90 and of 120 degrees. It flew an arc of 120 degrees
    // (2026-12-26, report-on-course.md, section 2). The unit goes on to the waypoints after it
    it.each([[170, 90, false], [170, 120, false], [120, 90, true]])('without turn anticipation an arc of %d degrees after a turn of %d degrees is flown: %s (characterization of the KLN 89 trainer, #616)', (length, turn, flown) => {
        expect(afterTurnOntoArc(length, turn, false) === 'QQQ').toBe(flown);
    });
});
