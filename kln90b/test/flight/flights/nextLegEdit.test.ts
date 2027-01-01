import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {Flight} from '../../harness/flight/Flight';
import {World} from '@klncore/testing/flight/World';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {savedFlightplan} from '../../harness/storage';
import {angleBetween, courseDeg, crossTrackNm, distanceNm, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {turnStackLength} from '../../harness/readers';
import {deleteLeg, insertLeg} from '../../harness/flightplan';
import {Pilot} from '@klncore/testing/flight/pilots';
import {TurnPlan} from '@klncore/data/flightplan/ActiveWaypoint';

const DEG = Math.PI / 180;

const GS = 120;
/** The standard-rate bank atan(GS / 362.1) limited to 25°, the bank the turn and the roll-in are calculated for */
const bankDeg = (gs: number) => Math.min(Math.atan(gs / 362.1) / DEG, 25);
/** The roll-in the sim adds to the lead: the bank reached at 5°/s, flown at the ground speed. 0.122 NM at 120 kt */
const rollInNm = (gs: number) => bankDeg(gs) / 5 * gs / 3600;
/**
 * The uncapped lead r·tan(θ/2), with r = V² / (11.26 · tan(bank)) ft (V in knots, the pilot's formula): r is 0.635 NM at
 * 120 kt. None of the turns here reaches the caps of 60 s of ground speed or half the shorter leg
 */
const leadNm = (gs: number, turnDeg: number) => gs ** 2 / (11.26 * Math.tan(bankDeg(gs) * DEG)) / 6076.12 * Math.tan(turnDeg / 2 * DEG);
/** The turn point: the along-track distance before the waypoint at which the turn of the turn plan starts */
const turnPoint = (turnDeg: number) => leadNm(GS, turnDeg) + rollInNm(GS);
/**
 * How long before the turn point the alert of the turn plan starts: 15 s and a third of the turn's bank, 21.1 s at 120 kt (4-8;
 * checked in the KLN 89 trainer, 2026-12-26, #613)
 */
const ALERT_S = 15 + bankDeg(GS) / 3;
/** Where it starts on course, at the along-track closure, which on course is the ground speed (#438) */
const alertPoint = (turnDeg: number) => turnPoint(turnDeg) + GS * ALERT_S / 3600;
/** One calculation tick (1 s) of flight */
const TICK_NM = GS / 3600;
/** The along-track distance measured at the GPS position the last calculation used: the planar measure's tolerance */
const GPS_TOLERANCE_NM = 0.005;

const TP_90 = turnPoint(90);
const TP_30 = turnPoint(30);

const ABC_POS: LatLon = {lat: 47.5, lon: 8.9};

/** The distance before ABC along the inbound course 090, measured in the plane (negative past ABC) */
const alongBefore = (pos: LatLon) => -distanceNm(ABC_POS, pos) * Math.cos((courseDeg(ABC_POS, pos) - 90) * DEG);
/** alongBefore at the GPS position the unit's last calculation used */
const gpsAlongBefore = (flight: Flight) => alongBefore(flight.unit.props.sensors.in.gps.coords);

/**
 * The world of bisectorSequencing.test.ts: KAAA 28 NM west of ABC, so the leg arrives at ABC on 090, and KBBB 15 NM from
 * ABC on `kbbbCourse` (000 by default, a 90° left turn), KCCC 15 NM from KBBB on 090, so that ABC to KCCC is about 045.
 * Two spare waypoints for the edits: SPR 15 NM from ABC on 120 (a 30° right turn instead, whose turn point is closer to
 * ABC) and SPB 15 NM from ABC on 210 (a 120° right turn instead, whose lead is longer), and the `extra` ones. FPL 0 is
 * KAAA ABC KBBB, with KCCC at its end when `withKccc`, KFRT 20 NM west of KAAA in front when `withFront`, and `tail` more
 * waypoints after KCCC, 10 NM apart on 090 (#440). The aircraft starts at `start` (12 NM before ABC on the inbound course
 * by default) on `trackTrue`, flown by `pilot` (the coupled autopilot if not given)
 */
async function boot(o: { withKccc?: boolean; kbbbCourse?: number; start?: LatLon; trackTrue?: number; pilot?: Pilot; withFront?: boolean; tail?: number; extra?: Facility[] } = {}) {
    const abc = vor('ABC', ABC_POS.lat, ABC_POS.lon);
    const a0 = pointFrom(ABC_POS, 270, 28);
    const kaaa = airport('KAAA', a0.lat, a0.lon);
    const b0 = pointFrom(ABC_POS, o.kbbbCourse ?? 0, 15);
    const kbbb = airport('KBBB', b0.lat, b0.lon);
    const c0 = pointFrom(b0, 90, 15);
    const kccc = airport('KCCC', c0.lat, c0.lon);
    const r0 = pointFrom(ABC_POS, 120, 15);
    const spr = airport('SPR', r0.lat, r0.lon);
    const s0 = pointFrom(ABC_POS, 210, 15);
    const spb = airport('SPB', s0.lat, s0.lon);
    const f0 = pointFrom(a0, 270, 20);
    const kfrt = airport('KFRT', f0.lat, f0.lon);
    const tail = Array.from({length: o.tail ?? 0}, (_, i) => {
        const t0 = pointFrom(c0, 90, 10 * (i + 1));
        return intersection(`TL${String(i + 1).padStart(2, '0')}`, t0.lat, t0.lon);
    });
    const world = new World({magvar: 0}).add(kfrt, kaaa, abc, kbbb, kccc, spr, spb, ...tail, ...(o.extra ?? []));
    const plan: Facility[] = [
        ...(o.withFront ? [kfrt] : []),
        ...(o.withKccc === false ? [kaaa, abc, kbbb] : [kaaa, abc, kbbb, kccc, ...tail]),
    ];
    const start = o.start ?? pointFrom(ABC_POS, 270, 12);
    const flight = await Flight.start({
        world, storage: savedFlightplan(0, plan), pilot: o.pilot,
        aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: o.trackTrue ?? 90},
    });
    await flight.flyUntil(() => flight.nav.activeIdent !== null, {timeout: 30, description: 'a waypoint active'});
    expect(flight.nav.activeIdent).toBe('ABC');
    return {flight, aw: flight.unit.props.memory.navPage.activeWaypoint, kccc, spr, spb};
}

/** Flies until the turn at ABC has started (it is on the turn stack), then `seconds` more */
async function flyIntoTurn(flight: Flight, seconds: number): Promise<void> {
    await flight.flyUntil(() => turnStackLength(flight.unit) > 0 || flight.nav.activeIdent !== 'ABC', {timeout: 600, description: 'the turn start at ABC'});
    expect(flight.nav.activeIdent).toBe('ABC');
    await flight.fly(seconds);
}

/**
 * Flies until the next turn at ABC starts and expects it at the turn point `tp`: within the tick ahead, measured at the
 * aircraft's position, with the tolerance of offCourseSequencing.test.ts
 */
async function expectTurnStartAt(flight: Flight, tp: number): Promise<void> {
    await flight.flyUntil(() => turnStackLength(flight.unit) > 0 || flight.nav.activeIdent !== 'ABC', {timeout: 120, description: 'the new turn start at ABC'});
    expect(flight.nav.activeIdent).toBe('ABC');
    const startAlong = alongBefore(flight.aircraft);
    expect(startAlong).toBeGreaterThanOrEqual(tp);
    expect(startAlong).toBeLessThanOrEqual(tp + TICK_NM + 0.02);
}

// #408: when the leg after the active waypoint changes while the active leg stays the same, the unit computes the turn
// again for the new geometry (checked in the KLN 89 trainer, 2026-10-27, docs/kln89-trainer-record.md and
// docs/kln89-trainer-data/2026-10-27/report.md, sections 4 to 8). The rule is the maintainer's rule (c) of the design,
// docs/superpowers/specs/2026-10-27-sequencing-406-407-408-design.md, section 2.3: a started turn of the waypoint's own
// is dropped, a plan to turn at the lead is decided again, a plan to turn at the abeam line is kept, and an edit further
// down the plan changes nothing
describe('an edit of the leg after the active waypoint (#408)', () => {
    it('derives the turn points of the turns at 120 kt', () => {
        // r 0.635 NM and the roll-in 0.122 NM, so that a wrong derivation above cannot move both sides
        expect(leadNm(GS, 90)).toBeCloseTo(0.635, 3);
        expect(rollInNm(GS)).toBeCloseTo(0.122, 3);
        expect(TP_90).toBeCloseTo(0.757, 3);
        expect(TP_30).toBeCloseTo(0.292, 3);
        expect(turnPoint(120)).toBeCloseTo(1.222, 3);
        // 21.1 s more, 0.704 NM (#613)
        expect(ALERT_S).toBeCloseTo(21.11, 2);
        expect(alertPoint(30)).toBeCloseTo(0.996, 3);
    });

    it('starts the turn at the new lead when the next leg is changed before the turn (KLN 89 trainer, 2026-10-27, a3, a4)', async () => {
        const {flight, aw, spr} = await boot();
        await flight.flyUntil(() => alongBefore(flight.aircraft) <= 1.3, {timeout: 600, description: '1.3 NM before ABC'});
        // Preconditions: the alert of the 90° turn is on (it starts 1.46 NM before ABC), no turn has started
        expect(flight.nav.waypointAlert).toBe(true);
        expect(aw.turnPlan).toBe(TurnPlan.AT_LEAD);
        expect(turnStackLength(flight.unit)).toBe(0);

        insertLeg(flight.unit, 2, spr);
        await flight.fly(1);
        // The new turn point is about 1.0 NM away, 30 s at 120 kt: more than the 21 s of the alert, which pauses (a3, a4).
        // The plan is decided again at once, the turn plan on course; its alert is a condition of each calculation (#438)
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(flight.nav.waypointAlert).toBe(false);
        expect(turnStackLength(flight.unit)).toBe(0);

        // It comes back 21 s before the new turn point, within the calculation tick after it, measured at the GPS position
        await flight.flyUntil(() => flight.nav.waypointAlert || turnStackLength(flight.unit) > 0, {timeout: 60, description: 'the alert at ABC again'});
        expect(turnStackLength(flight.unit)).toBe(0);
        const alertAlong = gpsAlongBefore(flight);
        expect(alertAlong).toBeGreaterThanOrEqual(alertPoint(30) - TICK_NM - GPS_TOLERANCE_NM);
        expect(alertAlong).toBeLessThanOrEqual(alertPoint(30) + GPS_TOLERANCE_NM);

        // The old lead does nothing: the turn starts at the 30° turn point, not at the 90° one
        await expectTurnStartAt(flight, TP_30);
        expect(angleBetween(flight.nav.dtkTrue, 120)).toBeLessThan(1);
    });

    it('drops a started turn and starts the new one when the next leg is changed in the turn (KLN 89 trainer, 2026-10-27, a2, a5)', async () => {
        const {flight, aw, spr} = await boot();
        await flyIntoTurn(flight, 2);
        // Preconditions: 2 s into the 90° turn, still outside SPR's turn point
        expect(aw.ownTurnStarted).toBe(true);
        expect(alongBefore(flight.aircraft)).toBeGreaterThan(TP_30 + 2 * TICK_NM);
        expect(angleBetween(flight.nav.dtkTrue, 0)).toBeLessThan(1);

        insertLeg(flight.unit, 2, spr);
        await flight.fly(1);
        // The DTK goes back to the inbound course (a2: in the first display frame after the edit)
        expect(angleBetween(flight.nav.dtkTrue, 90)).toBeLessThan(1);
        expect(aw.ownTurnStarted).toBe(false);
        expect(turnStackLength(flight.unit)).toBe(0);

        await expectTurnStartAt(flight, TP_30);

        // ABC is sequenced at the bisector of the new turn, the line through ABC on 015/195 halfway between 090 and 120
        // (a2: at the new turn's bisector, not the old one's). The middle of a 30° turn lies 0.02 NM from ABC, so the
        // bearing from ABC says little there; the calculation that sequences is the first past that line, so its GPS
        // position is at most a tick of flight past it, the aircraft crossing it at about a right angle
        await flight.flyUntil(() => flight.nav.activeIdent !== 'ABC', {timeout: 60, description: 'ABC sequenced'});
        expect(flight.nav.activeIdent).toBe('SPR');
        const past = crossTrackNm(flight.unit.props.sensors.in.gps.coords, ABC_POS, 15);
        expect(past).toBeGreaterThanOrEqual(-GPS_TOLERANCE_NM);
        expect(past).toBeLessThanOrEqual(TICK_NM + GPS_TOLERANCE_NM);
    });

    it('deletes the next waypoint in the turn: the leg after it becomes the next leg (KLN 89 trainer, 2026-10-27, a5)', async () => {
        const {flight, aw, kccc} = await boot();
        const nextCourse = courseDeg(ABC_POS, kccc);
        const turn = angleBetween(nextCourse, 90);
        expect(Math.abs(turn - 45)).toBeLessThan(2); // Precondition: about a 45° left turn to KCCC
        await flyIntoTurn(flight, 2);
        expect(aw.ownTurnStarted).toBe(true);
        expect(alongBefore(flight.aircraft)).toBeGreaterThan(turnPoint(turn) + 2 * TICK_NM);

        deleteLeg(flight.unit, 2);
        await flight.fly(1);
        expect(angleBetween(flight.nav.dtkTrue, 90)).toBeLessThan(1);
        expect(turnStackLength(flight.unit)).toBe(0);

        await expectTurnStartAt(flight, turnPoint(turn));
        expect(angleBetween(flight.nav.dtkTrue, nextCourse)).toBeLessThan(1);
        await flight.flyUntil(() => flight.nav.activeIdent !== 'ABC', {timeout: 60, description: 'ABC sequenced'});
        expect(flight.nav.activeIdent).toBe('KCCC');
    });

    it('cancels the turn when the active waypoint becomes the last one (KLN 89 trainer, 2026-10-27, a9)', async () => {
        const {flight, aw} = await boot({withKccc: false});
        await flyIntoTurn(flight, 2);
        expect(aw.ownTurnStarted).toBe(true);

        deleteLeg(flight.unit, 2);
        await flight.fly(1);
        expect(turnStackLength(flight.unit)).toBe(0);
        expect(angleBetween(flight.nav.dtkTrue, 90)).toBeLessThan(1);
        // ABC is about 0.69 NM away, 21 s: the alert of a waypoint without a turn starts 15 s before it (#372)
        expect(flight.nav.waypointAlert).toBe(false);

        // The alert of a waypoint without a turn, 15 s of ground speed before ABC: 0.5 NM, measured at the GPS position
        await flight.flyUntil(() => flight.nav.waypointAlert || flight.nav.activeIdent !== 'ABC', {timeout: 60, description: 'the alert at ABC'});
        expect(flight.nav.activeIdent).toBe('ABC');
        const alertDist = distanceNm(flight.unit.props.sensors.in.gps.coords, ABC_POS);
        expect(alertDist).toBeGreaterThanOrEqual(15 * TICK_NM - TICK_NM - GPS_TOLERANCE_NM);
        expect(alertDist).toBeLessThanOrEqual(15 * TICK_NM + GPS_TOLERANCE_NM);
        expect(turnStackLength(flight.unit)).toBe(0);

        // No sequencing: past ABC it stays the active waypoint, and the alert ends there (a9: ending abeam of it)
        await flight.flyUntil(() => alongBefore(flight.aircraft) < -0.5, {timeout: 60, description: 'past ABC'});
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(flight.nav.toFrom).toBe('FROM');
        expect(flight.nav.waypointAlert).toBe(false);
    });

    // The design, Review Focus 5: the following leg is the same instance, so no turn state changes
    it('keeps the turn when a leg further down is changed (KLN 89 trainer, 2026-10-27, a7)', async () => {
        const {flight, aw} = await boot();
        await flyIntoTurn(flight, 0);
        // On the turn circle, past the roll-in, and 2 s into it: the circle lasts about 30 s, so nothing of it ends in
        // the calculations below
        await flight.flyUntil(() => turnStackLength(flight.unit) === 1, {timeout: 10, description: 'the roll-in ended'});
        await flight.fly(2);
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(aw.ownTurnStarted).toBe(true);
        const entries = [...aw.turnStack];

        deleteLeg(flight.unit, 3);
        await flight.fly(1);
        expect(turnStackLength(flight.unit)).toBe(entries.length);
        entries.forEach((entry, i) => expect(aw.turnStack[i]).toBe(entry));
        expect(aw.ownTurnStarted).toBe(true);
        expect(angleBetween(flight.nav.dtkTrue, 0)).toBeLessThan(1);
        expect(flight.nav.activeIdent).toBe('ABC');
    });

    // The ruling on the brief: the original next leg and the inserted one both turn right (KBBB on 150, a 60° turn, SPB
    // on 210, a 120° turn), and the aircraft passes ABC north of the inbound leg, outside both turns, as in a8 (132° right,
    // then 150° right). It converges at 80° to the leg from 12 NM north of it, never on course: the abeam plan from
    // the first calculation (#614). At 0.8 NM before ABC it turns onto the inbound course
    // about 1.5 NM north of the leg, and SPB is inserted there: inside SPB's turn point (1.22 NM). The edit
    // decides the plan again with the on-course state carried over, which is off above 1.0 NM, so no turn starts (a8: 1.7 NM off, al 0.70)
    it('keeps the abeam plan when the next leg is changed (KLN 89 trainer, 2026-10-27, a8, a16)', async () => {
        const {flight, aw, spb, spr} = await bootAbeamPass();

        await flight.flyUntil(() => alongBefore(flight.aircraft) <= ABEAM_TURN_AT - 0.02, {timeout: 600, description: '0.8 NM before ABC'});
        const xtkNorth = -crossTrackNm(flight.aircraft, ABC_POS, 90);
        expect(xtkNorth, 'north of the leg, below 1.7 NM at the edit').toBeLessThan(1.7);
        expect(xtkNorth, 'above the 1.0 NM of the turn plan (#439), with a margin').toBeGreaterThan(1.2);
        expect(alongBefore(flight.aircraft)).toBeLessThan(turnPoint(120));
        expect(turnStackLength(flight.unit)).toBe(0);

        insertLeg(flight.unit, 2, spb);
        await flight.fly(1);
        expect(aw.turnPlan).toBe(TurnPlan.AT_ABEAM);

        // No turn on the stack until the abeam line; it starts within one calculation of it. The aircraft stays above the
        // 1.0 NM below which a check turns the abeam plan into the turn plan (#439), so the abeam plan is the edit's
        let nearest = xtkNorth;
        await flight.flyUntil(() => {
            nearest = Math.min(nearest, -crossTrackNm(flight.aircraft, ABC_POS, 90));
            return turnStackLength(flight.unit) > 0 || flight.nav.activeIdent !== 'ABC';
        }, {timeout: 120, description: 'the turn start at ABC'});
        expect(nearest, 'precondition: above 1.0 NM up to the abeam line, with a margin').toBeGreaterThan(1.1);
        expect(flight.nav.activeIdent).toBe('ABC');
        const abeamAlong = alongBefore(flight.aircraft);
        expect(abeamAlong).toBeGreaterThanOrEqual(-0.07);
        expect(abeamAlong).toBeLessThanOrEqual(0.02);
        expect(angleBetween(flight.nav.dtkTrue, 210)).toBeLessThan(1);

        // Sequenced at the bisector of the 090 to 210 turn, the line on 060/240, here on its outside ray 060 (a8: at the
        // bisector of the new turn)
        await flight.flyUntil(() => flight.nav.activeIdent !== 'ABC', {timeout: 120, description: 'ABC sequenced'});
        expect(flight.nav.activeIdent).toBe('SPB');
        expect(angleBetween(courseDeg(ABC_POS, flight.aircraft), 60)).toBeLessThan(3);

        // The abeam turn at ABC runs out on the leg to SPB (#406), a leftover of the previous waypoint and not
        // SPB's own turn: an edit of the leg after SPB keeps it, and the alert with it (the design, section 2.3; the
        // design's call, not flown in the trainer). This pilot flies on along 090, away from the abeam line of ABC on
        // that leg, so the run-out lasts until the aircraft is 4.0 NM from ABC, more than a minute
        expect(turnStackLength(flight.unit)).toBe(1);
        const runOut = aw.turnStack[0];
        expect(runOut.abeamTurnSign).not.toBeNull();
        insertLeg(flight.unit, 3, spr);
        await flight.fly(1);
        expect(flight.nav.activeIdent).toBe('SPB');
        expect(turnStackLength(flight.unit)).toBe(1);
        expect(aw.turnStack[0]).toBe(runOut);
        expect(flight.nav.waypointAlert).toBe(true);
    });

    // The design, section 2.3: an abeam turn that had already started is the waypoint's own turn and is dropped with it.
    // It starts again in the same calculation onto the new next leg, because the plan is still the abeam plan and the
    // aircraft is past the abeam line. The KLN 89 trainer did so (2026-11-29, abeam check, 2 runs): an insert after the
    // active waypoint past its abeam line kept the waypoint, the DTK turned to the new next leg at once, and the waypoint
    // was sequenced at the new turn's bisector. The edit keeps ABC because the leg KAAA - ABC and the new leg ABC - SPB
    // are both as far as ABC, a tie that the earlier leg, the active one, wins (#551, #553). The pass of the test above without the early edit: SPB is inserted 2 s past
    // the abeam line, before the aircraft (about 1.15 NM north of the leg, on 090) reaches the bisector of the 60° turn,
    // the ray 030 about 0.7 NM past the abeam line
    it('starts an abeam turn that had started again onto the new next leg (KLN 89 trainer, 2026-11-29, abeam check)', async () => {
        const {flight, aw, spb} = await bootAbeamPass();
        await flight.flyUntil(() => turnStackLength(flight.unit) > 0 || flight.nav.activeIdent !== 'ABC', {timeout: 600, description: 'the abeam turn at ABC'});
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(Math.abs(alongBefore(flight.aircraft))).toBeLessThan(0.07); // Precondition: at the abeam line
        await flight.fly(2);
        // Preconditions: the abeam turn onto the leg to KBBB, on the inbound side of the 030/210 bisector
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(turnStackLength(flight.unit)).toBe(1);
        const oldAbeam = aw.turnStack[0];
        expect(oldAbeam.abeamTurnSign).not.toBeNull();
        expect(angleBetween(flight.nav.dtkTrue, 150)).toBeLessThan(1);
        expect(crossTrackNm(flight.aircraft, ABC_POS, 30)).toBeLessThan(-0.2);

        insertLeg(flight.unit, 2, spb);
        await flight.fly(1);
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(aw.turnPlan).toBe(TurnPlan.AT_ABEAM);
        expect(turnStackLength(flight.unit)).toBe(1);
        expect(aw.turnStack[0]).not.toBe(oldAbeam);
        expect(aw.turnStack[0].abeamTurnSign).toBe(-1); // FLY R: the turn of no size goes right, onto 210
        expect(angleBetween(flight.nav.dtkTrue, 210)).toBeLessThan(1);
        // XTK of the abeam turn: the distance to ABC, with the sign of the right turn
        expect(Math.abs(flight.nav.xtkNm! + distanceNm(flight.aircraft, ABC_POS))).toBeLessThan(0.05);

        // Sequenced on the outside ray 060 of the 090 to 210 bisector, and the run-out is the one onto the leg to SPB:
        // its DTK is 210
        await flight.flyUntil(() => flight.nav.activeIdent !== 'ABC', {timeout: 120, description: 'ABC sequenced'});
        expect(flight.nav.activeIdent).toBe('SPB');
        expect(angleBetween(courseDeg(ABC_POS, flight.aircraft), 60)).toBeLessThan(3);
        expect(turnStackLength(flight.unit)).toBe(1);
        expect(aw.turnStack[0].abeamTurnSign).not.toBeNull();
        expect(angleBetween(flight.nav.dtkTrue, 210)).toBeLessThan(1);
    });

    // #553: past the bisector, on the outside of the turn, the leg KAAA - ABC and the leg ABC - KBBB are both as far as
    // ABC until the aircraft crosses the line on 060 through ABC, where ABC - KBBB starts. That tie lies at the active
    // leg's from waypoint, and an edit there keeps the active leg and the run-out of the abeam turn: the KLN 89 showed
    // FAH active in every frame through the edit, the DTK unchanged, and line 2 going on with the run-out instead of
    // jumping to the plain cross track (KLN 89 trainer, 2026-11-30, the edit after the bisector at OSH, 3 runs at 5.75,
    // 10.75 and 40.5 s after the sequencing). Here 2 s after the sequencing
    it('keeps the next leg and the run-out at an edit past the bisector (KLN 89 trainer, 2026-11-30, the edit after the bisector)', async () => {
        const {flight, aw, kccc} = await bootAbeamPass();
        await flight.flyUntil(() => flight.nav.activeIdent !== 'ABC', {timeout: 600, description: 'ABC sequenced'});
        await flight.fly(2);
        expect(flight.nav.activeIdent).toBe('KBBB');
        const bearing = courseDeg(ABC_POS, flight.aircraft);
        expect(bearing, 'precondition: past the bisector ray 030').toBeGreaterThan(30);
        expect(bearing, 'precondition: before the line 060, where both legs are nearest at ABC').toBeLessThan(58);
        const entries = [...aw.turnStack];
        expect(entries.length, 'precondition: the run-out of the abeam turn').toBe(1);
        expect(entries[0].abeamTurnSign).not.toBeNull();
        const xtkBefore = flight.nav.xtkNm!;

        insertLeg(flight.unit, 3, kccc);
        // The getter runs the edit check: the next leg stays active, with its turn
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('KBBB');
        expect(aw.turnStack).toEqual(entries);
        await flight.fly(1);

        expect(flight.nav.activeIdent).toBe('KBBB');
        expect(angleBetween(flight.nav.dtkTrue, 150)).toBeLessThan(1);
        expect(aw.turnStack[0]).toBe(entries[0]);
        // No jump of the cross track: one second of flight moves it by a few hundredths of a mile
        expect(Math.abs(flight.nav.xtkNm! - xtkBefore)).toBeLessThan(0.1);
    });

    // The design, Review Focus 4: a Direct To to a waypoint of FPL 0 takes the same rule as the FPL 0 leg
    it('applies the same rule to a Direct To to an FPL 0 waypoint (the design\'s call, not flown in the trainer)', async () => {
        const {flight, aw, spr} = await boot();
        await flight.flyUntil(() => alongBefore(flight.aircraft) <= 3, {timeout: 600, description: '3 NM before ABC'});
        await flight.panel.directTo('ABC');
        expect(aw.isDctNavigation()).toBe(true); // Preconditions: a Direct To, and ABC is the plan's ABC
        expect(aw.getActiveFplIdx()).toBe(1);
        // From the inbound course, so the Direct To course is the inbound course too
        expect(angleBetween(flight.nav.dtkTrue, 90)).toBeLessThan(1);

        await flyIntoTurn(flight, 2);
        expect(aw.ownTurnStarted).toBe(true);
        expect(angleBetween(flight.nav.dtkTrue, 0)).toBeLessThan(1);

        insertLeg(flight.unit, 2, spr);
        await flight.fly(1);
        expect(angleBetween(flight.nav.dtkTrue, 90)).toBeLessThan(1);
        expect(aw.ownTurnStarted).toBe(false);
        expect(turnStackLength(flight.unit)).toBe(0);
        expect(aw.isDctNavigation()).toBe(true);

        await expectTurnStartAt(flight, TP_30);
    });
});

// #440: an edit in front of the active waypoint moves the active leg to another index. When the FROM and the TO stay, the
// unit follows the active leg with its plan and its own started turn, and drops a turn circle left over from the waypoint
// just sequenced; the run-out of an abeam turn stays. Deleting the FROM activates the closest leg, and a waypoint inserted
// between the FROM and the TO becomes the active one (checked in the KLN 89 trainer, 2026-10-28,
// docs/kln89-trainer-record.md and docs/kln89-trainer-data/2026-10-28/, check-1 and check-2; the design,
// docs/superpowers/specs/2026-10-29-turn-plan-decision-design.md, section 3.3)
describe('an edit in front of the active waypoint (#440)', () => {
    /** KBBB 15 NM north of ABC, as boot places it by default */
    const KBBB_POS = pointFrom(ABC_POS, 0, 15);

    /**
     * Flies KAAA ABC KBBB KCCC until ABC is sequenced in its turn, and 1 s more: KBBB is active and the turn circle of ABC
     * is still on the stack. `extra` goes to boot
     */
    async function flyToSequencedInTurn(extra: Facility[] = []) {
        const booted = await boot({extra});
        const {flight, aw} = booted;
        await flight.flyUntil(() => flight.nav.activeIdent === 'KBBB', {timeout: 600, description: 'ABC sequenced'});
        await flight.fly(1);
        expect(flight.nav.activeIdent, 'precondition: KBBB is active').toBe('KBBB');
        expect(aw.getActiveFplIdx(), 'precondition: KBBB is leg 2').toBe(2);
        expect(turnStackLength(flight.unit), 'precondition: the turn of ABC is on the stack').toBeGreaterThan(0);
        expect(aw.turnStack.some(entry => entry.abeamTurnSign !== null), 'precondition: a turn circle, not a run-out').toBe(false);
        return {...booted, entries: [...aw.turnStack]};
    }

    /** Flies until the roll-in of the turn at ABC has ended, then 2 s more: the circle lasts about 30 s (a7 above) */
    async function flyOntoTurnCircle(flight: Flight): Promise<void> {
        await flyIntoTurn(flight, 0);
        await flight.flyUntil(() => turnStackLength(flight.unit) === 1, {timeout: 10, description: 'the roll-in ended'});
        await flight.fly(2);
        expect(flight.nav.activeIdent).toBe('ABC');
    }

    // The sibling that holds the preconditions: an edit behind the active waypoint changes nothing of the turn
    it('keeps the turn of the waypoint just sequenced when a leg behind the active one is deleted', async () => {
        const {flight, aw, entries} = await flyToSequencedInTurn();
        deleteLeg(flight.unit, 3);
        await flight.fly(1);
        expect(flight.nav.activeIdent).toBe('KBBB');
        expect(turnStackLength(flight.unit)).toBeGreaterThanOrEqual(entries.length);
        entries.forEach((entry, i) => expect(aw.turnStack[i]).toBe(entry));
    });

    // 3b, 3b': a delete 2 to 7 s after the sequencing stopped the alert of the turn at once, and line 2 was the cross
    // track to the leg, not the distance to the arc
    it("follows the active leg and drops the turn of the waypoint just sequenced when the first waypoint is deleted (KLN 89 trainer, 2026-10-28, 3b, 3b'; #440)", async () => {
        const {flight, aw} = await flyToSequencedInTurn();
        expect(flight.nav.waypointAlert, 'precondition: the alert of the turn at ABC is on').toBe(true);
        // Line 2 is the distance to the arc, which differs from the cross track to the leg (positive right of the course,
        // as crossTrackNm). The DTK cannot tell them apart: in the turn it is the next leg's already
        const legXtk = () => crossTrackNm(flight.unit.props.sensors.in.gps.coords, ABC_POS, 0);
        expect(Math.abs(flight.nav.xtkNm! - legXtk()), 'precondition: line 2 is not the cross track to the leg').toBeGreaterThan(0.05);

        deleteLeg(flight.unit, 0);
        await flight.fly(1);
        // The active leg is the same instance, now at index 1, from ABC
        expect(flight.nav.activeIdent).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
        expect(turnStackLength(flight.unit)).toBe(0);
        expect(angleBetween(flight.nav.dtkTrue, courseDeg(ABC_POS, KBBB_POS))).toBeLessThan(1);
        // Line 2 is the cross track to the leg, the aircraft still turning onto it
        expect(Math.abs(flight.nav.xtkNm! - legXtk())).toBeLessThan(0.01);
        // KBBB's own alert, 21 s before the turn point of its 90° turn onto KCCC (1.46 NM before KBBB), is far away
        expect(distanceNm(flight.aircraft, KBBB_POS)).toBeGreaterThan(10);
        expect(flight.nav.waypointAlert).toBe(false);
    });

    // 3c: the abeam plan was kept through a delete of a flown waypoint with 1.5 NM of cross track: the unit was off
    // course, and an edit does not change that (#614)
    it('keeps the abeam plan through a delete in front (KLN 89 trainer, 2026-10-28, 3c)', async () => {
        const {flight, aw} = await bootAbeamPass({withFront: true});
        expect(aw.getActiveFplIdx(), 'precondition: ABC is leg 2, behind KFRT and KAAA').toBe(2);
        await flight.flyUntil(() => alongBefore(flight.aircraft) <= ABEAM_TURN_AT - 0.02, {timeout: 600, description: '0.8 NM before ABC'});
        const xtkNorth = -crossTrackNm(flight.aircraft, ABC_POS, 90);
        expect(xtkNorth, 'close to the leg').toBeLessThan(2.5);
        expect(xtkNorth, 'above the 1.0 NM of the turn plan (#439), with a margin').toBeGreaterThan(1.2);
        expect(aw.turnPlan).toBe(TurnPlan.AT_ABEAM);
        expect(turnStackLength(flight.unit)).toBe(0);

        deleteLeg(flight.unit, 0);
        await flight.fly(1);
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.turnPlan).toBe(TurnPlan.AT_ABEAM);

        // No turn at the turn point of the 60° turn (0.49 NM before ABC): the zero-size turn comes at the abeam line
        await flight.flyUntil(() => turnStackLength(flight.unit) > 0 || flight.nav.activeIdent !== 'ABC', {timeout: 120, description: 'the turn start at ABC'});
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(aw.turnStack[0].abeamTurnSign).not.toBeNull();
        const abeamAlong = alongBefore(flight.aircraft);
        expect(abeamAlong).toBeGreaterThanOrEqual(-0.07);
        expect(abeamAlong).toBeLessThanOrEqual(0.02);
    });

    // 3a'': a delete about 4 s into a turn of the turn plan, 2.4 NM off the inbound leg at 239 kt: the turn went on, with
    // its alert and line 2 the distance to the arc (one pass, medium)
    it("keeps the waypoint's own started turn through a delete in front (KLN 89 trainer, 2026-10-28, 3a'')", async () => {
        const {flight, aw} = await boot({withFront: true});
        expect(aw.getActiveFplIdx(), 'precondition: ABC is leg 2, behind KFRT and KAAA').toBe(2);
        await flyOntoTurnCircle(flight);
        expect(aw.ownTurnStarted).toBe(true);
        const entries = [...aw.turnStack];
        const plan = aw.turnPlan;

        deleteLeg(flight.unit, 0);
        await flight.fly(1);
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.ownTurnStarted).toBe(true);
        expect(aw.turnPlan).toBe(plan);
        expect(turnStackLength(flight.unit)).toBe(entries.length);
        entries.forEach((entry, i) => expect(aw.turnStack[i]).toBe(entry));
        expect(angleBetween(flight.nav.dtkTrue, 0)).toBeLessThan(1);
        expect(flight.nav.waypointAlert).toBe(true);
    });

    // 3d: a delete 1.75 s after the sequencing of a zero-size abeam turn left its alert flashing (one pass, medium; it
    // ended later than without the edit, which the pass cannot explain and which is not modeled)
    it('keeps the run-out of a zero-size abeam turn through a delete in front (KLN 89 trainer, 2026-10-28, 3d)', async () => {
        const {flight, aw} = await bootAbeamPass();
        await flight.flyUntil(() => flight.nav.activeIdent !== 'ABC', {timeout: 600, description: 'ABC sequenced'});
        expect(flight.nav.activeIdent).toBe('KBBB');
        expect(aw.getActiveFplIdx(), 'precondition: KBBB is leg 2, from ABC').toBe(2);
        expect(turnStackLength(flight.unit)).toBe(1);
        const runOut = aw.turnStack[0];
        expect(runOut.abeamTurnSign).not.toBeNull();
        await flight.fly(1);
        expect(aw.turnStack[0], 'precondition: the run-out lasts').toBe(runOut);

        deleteLeg(flight.unit, 0);
        await flight.fly(1);
        expect(flight.nav.activeIdent).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(turnStackLength(flight.unit)).toBe(1);
        expect(aw.turnStack[0]).toBe(runOut);
        expect(flight.nav.waypointAlert).toBe(true);
    });

    // 3e: deleting the FROM activates the closest leg, before and during a turn, and the turn state goes. Here the FROM
    // ABC goes in its leftover turn: the closest leg is KAAA to KBBB, about 13 NM away, against KBBB to KCCC at about 15
    it('activates the closest leg when the FROM is deleted (KLN 89 trainer, 2026-10-28, 3e)', async () => {
        const {flight, aw} = await flyToSequencedInTurn();

        deleteLeg(flight.unit, 1);
        await flight.fly(1);
        expect(flight.nav.activeIdent).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('KAAA');
        expect(turnStackLength(flight.unit)).toBe(0);
        expect(angleBetween(flight.nav.dtkTrue, courseDeg(pointFrom(ABC_POS, 270, 28), KBBB_POS))).toBeLessThan(1);
    });

    // #551: every edit of FPL 0 activates the leg nearest the aircraft (KLN 89 trainer, 2026-11-29; in 3f the inserted
    // waypoint became active because its leg was the nearest). Here SPX, 20 NM from ABC on 120, goes in between ABC and
    // KBBB during ABC's leftover turn, 1 s after the sequencing. The aircraft is then just north-west of ABC: the leg KAAA
    // to ABC passes it closer than the leg ABC to SPX, whose nearest point is ABC, so ABC becomes active again, from KAAA.
    // The unit then turns onto ABC - SPX and sequences ABC by its own rules: the edit does not loop. Before #551 SPX
    // became active, by a 3f rule of its own (the design's call; 3f was not flown in a turn)
    it('activates the leg into ABC again when it is the nearest after an insert in the turn, and sequences onto the new leg (#551)', async () => {
        const x0 = pointFrom(ABC_POS, 120, 20);
        const spx = airport('SPX', x0.lat, x0.lon);
        const {flight, aw} = await flyToSequencedInTurn([spx]);
        expect(aw.turnPlan, "precondition: KBBB's plan is decided").not.toBeNull();
        const pos = flight.unit.props.sensors.in.gps.coords;
        expect(alongBefore(pos), 'precondition: before ABC on the leg KAAA to ABC').toBeGreaterThan(0.05);
        const toKaaaAbc = Math.abs(crossTrackNm(pos, ABC_POS, 90));
        expect(distanceNm(pos, ABC_POS) - toKaaaAbc, 'precondition: the leg KAAA to ABC is the closest leg').toBeGreaterThan(0.03);

        insertLeg(flight.unit, 2, spx);
        // Before the next calculation: the leg into ABC is active again, from KAAA, and the turn state is cleared, as at
        // any activation
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('KAAA');
        expect(aw.isDctNavigation()).toBe(false);
        expect(aw.turnPlan).toBeNull();
        expect(aw.ownTurnStarted).toBe(false);
        expect(turnStackLength(flight.unit)).toBe(0);

        // The unit turns onto ABC - SPX, sequences ABC within a minute, and then guides along 120 with SPX active
        await flight.flyUntil(() => flight.nav.activeIdent !== 'ABC', {timeout: 60, description: 'ABC sequenced again'});
        expect(flight.nav.activeIdent).toBe('SPX');
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
        // The alert goes with the end of the turn, which the edit left the aircraft beside
        await flight.flyUntil(() => turnStackLength(flight.unit) === 0, {timeout: 60, description: 'the end of the turn at ABC'});
        await flight.fly(1);
        expect(flight.nav.activeIdent).toBe('SPX');
        expect(angleBetween(flight.nav.dtkTrue, 120)).toBeLessThan(1);
        expect(flight.nav.waypointAlert).toBe(false);
    });

    // An insert into a full FPL 0 deletes an en-route waypoint first (#148, #740), and the active leg follows both edits by
    // the same rule. Not flown in the trainer: by analogy with the deletes in front, the design's call
    it("follows the active leg through an insert into a full FPL 0 during a turn (by analogy, the design's call)", async () => {
        const {flight, aw, spr, spb} = await boot({withFront: true, tail: 25});
        const fpl0 = flight.unit.props.memory.fplPage.flightplans[0];
        expect(fpl0.getLegs().length, 'precondition: FPL 0 holds 30 waypoints').toBe(30);
        expect(fpl0.fits(1, 0), 'precondition: FPL 0 is full').toBe(false);
        expect(aw.getActiveFplIdx()).toBe(2);

        // In ABC's own turn: KFRT, in front of the FROM KAAA, goes; the own turn stays
        await flyOntoTurnCircle(flight);
        const own = [...aw.turnStack];
        insertLeg(flight.unit, 30, spr);
        await flight.fly(1);
        expect(fpl0.getLegs()[0].wpt.icaoStruct.ident).toBe('KAAA');
        expect(fpl0.getLegs()[29].wpt.icaoStruct.ident).toBe('SPR');
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.ownTurnStarted).toBe(true);
        expect(turnStackLength(flight.unit)).toBe(own.length);
        own.forEach((entry, i) => expect(aw.turnStack[i]).toBe(entry));

        // In ABC's leftover turn, KBBB active: KAAA, in front of the FROM ABC, goes, and the leftover turn with the edit
        await flight.flyUntil(() => flight.nav.activeIdent === 'KBBB', {timeout: 120, description: 'ABC sequenced'});
        await flight.fly(1);
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(turnStackLength(flight.unit), 'precondition: the turn of ABC is on the stack').toBeGreaterThan(0);
        expect(fpl0.fits(1, 0), 'precondition: FPL 0 is full again').toBe(false);
        insertLeg(flight.unit, 30, spb);
        await flight.fly(1);
        expect(fpl0.getLegs()[0].wpt.icaoStruct.ident).toBe('ABC');
        expect(flight.nav.activeIdent).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
        expect(turnStackLength(flight.unit)).toBe(0);
        expect(angleBetween(flight.nav.dtkTrue, courseDeg(ABC_POS, KBBB_POS))).toBeLessThan(1);
        expect(flight.nav.waypointAlert).toBe(false);
    });

    // The design, Review Focus 5: a Direct To follows its target through an edit in front, as before #440, and keeps its
    // own origin and its turn; the FPL 0 rule above does not apply to it
    it('keeps the Direct To branch for a delete in front during a Direct To', async () => {
        const {flight, aw} = await boot();
        await flight.flyUntil(() => alongBefore(flight.aircraft) <= 3, {timeout: 600, description: '3 NM before ABC'});
        await flight.panel.directTo('ABC');
        expect(aw.isDctNavigation()).toBe(true); // Preconditions: a Direct To to the plan's ABC
        expect(aw.getActiveFplIdx()).toBe(1);
        const origin = aw.getFromWpt();
        expect(origin!.icaoStruct.ident).not.toBe('KAAA');
        await flyOntoTurnCircle(flight);
        expect(aw.ownTurnStarted).toBe(true);
        const entries = [...aw.turnStack];

        // KAAA, the plan leg before ABC, goes: ABC is leg 0
        deleteLeg(flight.unit, 0);
        await flight.fly(1);
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(aw.isDctNavigation()).toBe(true);
        expect(aw.getActiveFplIdx()).toBe(0);
        expect(aw.getFromWpt()).toBe(origin);
        expect(aw.ownTurnStarted).toBe(true);
        expect(turnStackLength(flight.unit)).toBe(entries.length);
        entries.forEach((entry, i) => expect(aw.turnStack[i]).toBe(entry));
    });
});

/** Where the abeam pass turns from its converging course onto the inbound course, before ABC */
const ABEAM_TURN_AT = 0.8;

/**
 * The abeam pass of the ruling on the brief: FPL 0 is KAAA ABC KBBB with KBBB on 150 from ABC (a 60° right turn). The
 * aircraft converges on 170, 80° to the leg, on the line that is 3.6 NM north of it 1.16 NM before ABC, from 12 NM north
 * of the leg, never on course, and turns onto the inbound course 090 at
 * ABEAM_TURN_AT, rolling out about 1.15 NM north of the leg: above the 1.0 NM below which the unit gets on course and the turn its
 * lead (#614). It returns once the abeam plan is decided, in the first calculation. `withFront` is boot's
 */
async function bootAbeamPass(o: { withFront?: boolean } = {}) {
    const course = 170;
    const startNorth = 12;
    const startAlong = 1.156 + (startNorth - 3.6) * Math.tan(10 * DEG);
    const start = pointFrom(pointFrom(ABC_POS, 270, startAlong), 0, startNorth);
    const booted = await boot({withKccc: false, kbbbCourse: 150, start, trackTrue: course, pilot: trackPilot(ABEAM_TURN_AT, course, 90), withFront: o.withFront});
    expect(booted.aw.turnPlan).toBe(TurnPlan.AT_ABEAM);
    return booted;
}

/**
 * Flies the true course `first` until the aircraft is `turnAtAlongNm` before ABC, then `second`, banking at most 25°
 * (the trackPilot of offCourseSequencing.test.ts)
 */
function trackPilot(turnAtAlongNm: number, first: number, second: number): Pilot {
    return {
        commandedBank: ({aircraft}) => bankToward(aircraft.trackTrue, alongBefore(aircraft) > turnAtAlongNm ? first : second),
    };
}

/** The bank of trackPilot toward the true course `target`: 3° per degree of track error, at most 25° */
function bankToward(trackTrue: number, target: number): number {
    const diff = ((target - trackTrue + 540) % 360) - 180;
    return Math.max(-25, Math.min(25, 3 * diff));
}
