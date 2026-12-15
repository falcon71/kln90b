import {describe, expect, it} from 'vitest';
import {Facility, GeoCircle, ICAO, LegTurnDirection, UnitType, UserFacilityUtils} from '@microsoft/msfs-sdk';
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

/** The engine with the legs in FPL 0, the one closest to the aircraft active, nothing calculated yet */
function navWithLegs(legs: KLNFlightplanLeg[], aircraft: FakeNavOptions): FakeNav {
    coreSimEnv().magvar = () => 0;
    const nav = fakeNav(aircraft);
    const fpl0 = (nav.state.activeWaypoint as unknown as { fpl0: Flightplan }).fpl0;
    for (const leg of legs) {
        fpl0.insertLeg(fpl0.getLegs().length, leg);
    }
    nav.state.activeWaypoint.activateFpl0();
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

        // The lead of a turn of 90 degrees at 120 kt is 0.64 NM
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

    it('turns by 30 degrees onto the course of the arc at the entry, 060', () => {
        const nav = beforeEntry(0.15);
        expect(nav.state.activeWaypoint.ownTurnStarted).toBe(true);
        expect(Math.abs(nav.state.desiredTrack! - 60)).toBeLessThan(1);
        const turn = nav.state.activeWaypoint.turnStack[0].turnBisector!;
        expect(Math.abs(turn.inboundDtk - 90)).toBeLessThan(0.5);
        expect(Math.abs(turn.nextDtk - 60)).toBeLessThan(0.5);
    });

    it('starts the turn at its short lead, not at that of the turn onto the course at the beginning', () => {
        // At 120 kt the radius is 0.64 NM: the lead is 0.17 NM for 30 degrees and 0.64 NM for the 90 degrees onto 000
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
        /** The fix type of QQQ */
        fixType?: KLNFixType;
        /** The length of the arc in degrees, from another start to QQQ */
        length?: number;
    }

    const GS = 120;
    const START_RADIAL = 250;
    const END_RADIAL = 130;
    const Q_POS = pointFrom(STATION, END_RADIAL, RADIUS_NM);
    /** The mean of the arc's course at QQQ, 220, and the inbound leg's, 310: the direction across the bisector */
    const ACROSS = 265;

    /** The distance past the bisector through QQQ, worked out here; negative before it */
    function pastBisector(pos: LatLon, across: number): number {
        return distanceNm(Q_POS, pos) * Math.cos((courseDeg(Q_POS, pos) - across) * Math.PI / 180);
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
        const legs: KLNFlightplanLeg[] = [{wpt: P, type: KLNLegType.USER, arcData}, {wpt: Q, type: KLNLegType.USER, fixType: o.fixType}, {wpt: R, type: KLNLegType.USER}];
        if (o.length !== undefined) {
            const beginRadial = (END_RADIAL - o.length + 360) % 360;
            const start = pointFrom(STATION, beginRadial, RADIUS_NM);
            const S = vor('PPP', start.lat, start.lon);
            legs[0] = {wpt: S, type: KLNLegType.USER, arcData: Object.assign(arcData, {beginRadial, beginPoint: start, entryPoint: start, entryFacility: S})};
        }

        const radial = END_RADIAL - ahead;
        const pos = pointFrom(STATION, radial, RADIUS_NM + (o.outside ?? 0));
        const nav = navWithLegs(legs, {lat: pos.lat, lon: pos.lon, groundspeed: GS, trackTrue: o.track ?? (radial + 90 + 360) % 360, turnAnticipation: true});
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q); // Precondition: the arc to its end fix is active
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
     * Flies toward QQQ second by second on `course`, from `lead` before it in a standard-rate right turn onto the inbound
     * leg, and on along that leg, one calculation a second, until the active waypoint is no longer QQQ
     * @returns the last calculation with QQQ active and the first without it, and all those with QQQ active
     */
    function flyPastQ(nav: FakeNav, course: (pos: LatLon) => number, lead: number): { before: Sample, after: Sample, flown: Sample[] } {
        const flown: Sample[] = [];
        let turning = false;
        for (let t = 0; t < 1800; t++) {
            const at = {lat: nav.gps.coords.lat, lon: nav.gps.coords.lon};
            turning ||= distanceNm(at, Q_POS) <= lead;
            nav.gps.trackTrue = turning ? Math.min(nav.gps.trackTrue + 3, 310) : course(at);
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

    // Beyond the gate of the turn plan, 2.8 NM at 120 kt, and within the 4 NM of the leg: the turn would start abeam QQQ
    it.each([
        [110, 3.5], [130, 3.5], [175, 3.5], [110, -3.5], [130, -3.5], [175, -3.5],
    ])('keeps the end fix active on the abeam plan with %d degrees ahead, %d NM outside the arc', (ahead, outside) => {
        const {nav, Q} = onArc(ahead, {outside});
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
            [165, 185, {outside: 3.5}], [165, 185, {outside: -3.5}], // the abeam plan
            [165, 185, {track: ACROSS}],
            [300, 301, {}], // the end fix only 59 degrees behind
            [240, 260, {}], [240, 260, {outside: 3.5}], [240, 260, {track: ACROSS}], // the arc is abandoned only on it (#590)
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
            const {before, after, flown} = flyPastQ(nav, pos => courseDeg(STATION, pos) + 90, 0.64);

            // 185 degrees of a 12 NM arc are 38.7 NM, 1162 s at 120 kt
            expect(flown.length).toBeGreaterThan(1130);
            const turnStart = flown.find(s => s.ownTurn)!;
            // The lead of 0.64 NM and the roll-in
            expect(distanceNm(turnStart.pos, Q_POS)).toBeGreaterThan(0.6);
            expect(distanceNm(turnStart.pos, Q_POS)).toBeLessThan(1.0);
            // 20 s before the turn point, 0.67 NM
            const alertStart = flown.find(s => s.alert)!;
            expect(distanceNm(alertStart.pos, Q_POS)).toBeGreaterThan(distanceNm(turnStart.pos, Q_POS) + 0.5);
            expect(distanceNm(alertStart.pos, Q_POS)).toBeLessThan(1.8);
            for (const s of flown.slice(0, flown.indexOf(turnStart))) {
                expect(Math.abs(s.dtk - (courseDeg(STATION, s.pos) + 90) % 360) % 360).toBeLessThan(0.5);
            }

            expect(after.ident).toBe('RRR');
            expect(distanceNm(after.pos, Q_POS)).toBeLessThan(1.5);
            expect(before.ownTurn).toBe(true);
            expect(pastBisector(before.pos, ACROSS)).toBeLessThan(0);
            expect(pastBisector(after.pos, ACROSS)).toBeGreaterThanOrEqual(0);
        });
    });

    // Off the circle the bearing to the end fix and the tangent are 90 degrees apart slightly before 180 degrees ahead, because
    // the earth is round: inside this arc from 179.92 degrees on, so TO/FROM reads FROM there already
    describe('on the abeam plan slightly less than 180 degrees before the end fix, where TO/FROM reads FROM', () => {
        it.each([['before the start of an arc of 165 degrees', 165], ['on an arc of 240 degrees', 240]])('starts no turn %s', (_where, length) => {
            const {nav, Q} = onArc(179.95, {length, outside: -3.5});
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
                const {nav} = atArc(ahead, {length: 165, outside: -3.9, track: (END_RADIAL - ahead + 90 - 45 + 360) % 360});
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
            const {nav} = atArc((5 + i / 20) * step, {outside: 3.5});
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
        const {nav, Q} = onArc(0.5, {outside: 3.5});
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
        // At 120 kt and 3 degrees a second the turn radius is 0.64 NM, which is the lead of a turn of 90 degrees
        const {before, after} = flyPastQ(nav, pos => courseDeg(STATION, pos) + 90, 0.64);
        expect(after.ident).toBe('RRR');
        expect(distanceNm(after.pos, Q_POS)).toBeLessThan(1.5);
        expect(before.ownTurn).toBe(true);
        expect(pastBisector(before.pos, ACROSS)).toBeLessThan(0);
        expect(pastBisector(after.pos, ACROSS)).toBeGreaterThanOrEqual(0);
    });

    it('keeps the end fix past the bisector on a track back across it, and sequences it off the leg', () => {
        const {nav, Q, R} = atArc(20, {track: 85});
        const past = pointFrom(Q_POS, ACROSS, 1);
        nav.move(past.lat, past.lon);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(Q);

        // 5.5 NM inside the arc, 10 degrees past its end and about 1 NM from the next leg
        const off = pointFrom(STATION, END_RADIAL + 10, RADIUS_NM - 5.5);
        nav.move(off.lat, off.lon);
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
