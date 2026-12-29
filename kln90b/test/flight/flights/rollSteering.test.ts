import {describe, expect, it} from 'vitest';
import {establishOnCourse} from '@klncore/testing/nav/onCourse';
import {Facility} from '@microsoft/msfs-sdk';
import {DEFAULT_LVARS} from '../../../src/LVars';
import {Flight} from '../../harness/flight/Flight';
import {ManualPilot} from '@klncore/testing/flight/pilots';
import {World} from '@klncore/testing/flight/World';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {standardRoute} from '../../harness/fixtures';
import {savedFlightplan} from '../../harness/storage';
import {angleBetween, angleDiff, courseDeg, crossTrackNm, distanceNm, EARTH_RADIUS_NM, finalCourseDeg, LatLon, norm360, pointBefore, pointFrom} from '@klncore/testing/flight/geo';

/**
 * How an autopilot flies the roll steering (#702): the scenarios of 2026-10-19 with the bounds of the 10 Hz design
 * (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, section 10), and the KLN 89 trainer's own flights of
 * 2026-12-29 (docs/kln89-trainer-data/2026-12-29/report-roll-steering.md, sections 2.3 and 9). The harness aircraft rolls at 5 degrees a
 * second and banks at most 25 degrees (its defaults), so it follows the limited command at once.
 */
interface Metrics {
    /** The sign of the first L:KLN90B_RollCommand of at least 2° after the start event: 1 left, -1 right (the LVar's sign), 0 none */
    firstBankSign: 1 | -1 | 0;
    /**
     * Sign changes between successive commands of at least 2° given while the track is more than 90° off the course: the target's, in an
     * anticipated turn the one of its path beside the aircraft
     */
    reversals: number;
    /** The largest cross track on the far side after the first crossing of the target leg; 0 without a crossing */
    overshootNm: number;
    /** Seconds from the start event to the first |XTK| below 0.1 NM; null when that never happens within the scenario */
    captureS: number | null;
    /** Seconds from the start event until |XTK| stays below 0.1 NM; null when it does not */
    joinedS: number | null;
    /** The largest cross track in the last minute */
    endXtkNm: number;
    /** The largest |command| */
    peakDeg: number;
    /** The largest change of the command in 0.1 s, the run before the start event included */
    maxStepDeg: number;
    /** The largest distance from the path of the turn, null where the scenario flies none */
    fromTurnNm: number | null;
}

/** The leg a scenario is measured against: the great circle through `through` on the true course `courseTrue` there */
interface Target {
    through: LatLon;
    courseTrue: number;
}

interface Scenario {
    /** Boots the unit and flies up to the start event (the placement, the DTK switch of a turn, the Direct To) */
    start: () => Promise<{ flight: Flight; target: Target; turn?: TurnPath }>;
    /** Seconds flown after the start event */
    durationS: number;
}

interface Sample {
    t: number;
    /** L:KLN90B_RollCommand, positive left */
    roll: number;
    xtkNm: number;
    /** How far the track is off the course, 0 to 180 */
    offCourseDeg: number;
    trackTrue: number;
    fromTurnNm: number | null;
}

const roll = (flight: Flight) => flight.sim.get(DEFAULT_LVARS.ROLL_COMMAND, 'degrees');

/** The path of an anticipated turn between two straight legs: the inbound leg, a circle that touches both, the outbound leg */
interface TurnPath {
    wpt: LatLon;
    inbound: number;
    /** Positive right */
    turnDeg: number;
    leadNm: number;
    radiusNm: number;
}

/** The path worked out by hand from the lead: at 120 kt a circle of 3° a second, at 240 kt one of 25° of bank, or tighter for a given lead */
function turnPath(wpt: LatLon, inbound: number, turnDeg: number, groundspeedKt: number, cappedLeadNm = Infinity): TurnPath {
    const mps = groundspeedKt * 1852 / 3600;
    const standardRate = mps / (3 * Math.PI / 180);
    const bank25 = mps ** 2 / (9.80665 * Math.tan(25 * Math.PI / 180));
    const tanHalf = Math.tan(Math.abs(turnDeg) / 2 * Math.PI / 180);
    const leadNm = Math.min(Math.max(standardRate, bank25) / 1852 * tanHalf, cappedLeadNm);
    return {wpt, inbound, turnDeg, leadNm, radiusNm: leadNm / tanHalf};
}

/**
 * The path of the turn beside `p`: the leg or the circle, whichever the direction from the circle's center points to. The distance from it, and
 * its course there
 */
function besideTurn(p: LatLon, turn: TurnPath): { distanceNm: number; course: number } {
    const side = Math.sign(turn.turnDeg);
    const start = pointFrom(turn.wpt, turn.inbound + 180, turn.leadNm);
    const center = pointFrom(start, turn.inbound + 90 * side, turn.radiusNm);
    const intoTurn = norm360(side * angleDiff(courseDeg(center, p), turn.inbound - 90 * side));
    const size = Math.abs(turn.turnDeg);
    if (intoTurn <= size) {
        return {distanceNm: Math.abs(distanceNm(center, p) - turn.radiusNm), course: turn.inbound + side * intoTurn};
    }
    const course = intoTurn < size / 2 + 180 ? turn.inbound + turn.turnDeg : turn.inbound;
    return {distanceNm: Math.abs(crossTrackNm(p, turn.wpt, course)), course};
}

/**
 * Flies a scenario and measures it at every run of the limiter, ten times a second. The cross track is measured with flight/geo.ts, positive
 * right of the target leg; the track is compared with the target course at `through`, which differs from the local course by less than a
 * degree within the scenarios' distances.
 */
async function flyScenario(s: Scenario): Promise<{ metrics: Metrics; samples: Sample[]; courseTrue: number }> {
    const {flight, target, turn} = await s.start();
    const samples: Sample[] = [];
    const record = (t: number) => {
        const beside = turn === undefined ? null : besideTurn(flight.aircraft, turn);
        samples.push({
            t, roll: roll(flight), xtkNm: crossTrackNm(flight.aircraft, target.through, target.courseTrue), trackTrue: flight.aircraft.trackTrue,
            offCourseDeg: angleBetween(flight.aircraft.trackTrue, beside?.course ?? target.courseTrue), fromTurnNm: beside?.distanceNm ?? null,
        });
    };
    record(0);
    for (let run = 1; run <= s.durationS * 10; run++) {
        await flight.fly(0.1);
        record(run / 10);
    }
    return {metrics: metricsOf(samples), samples, courseTrue: target.courseTrue};
}

function metricsOf(samples: Sample[]): Metrics {
    const commands = samples.filter(s => Math.abs(s.roll) >= 2);
    const first = commands[0];
    const firstBankSign = first === undefined ? 0 : first.roll > 0 ? 1 : -1;

    const turningAway = commands.filter(s => s.offCourseDeg > 90);
    let reversals = 0;
    for (let i = 1; i < turningAway.length; i++) {
        if (Math.sign(turningAway[i].roll) !== Math.sign(turningAway[i - 1].roll)) reversals++;
    }

    // The side the aircraft starts on is that of the first sample at least 0.01 NM off the leg, so that a start exactly
    // on the leg takes the side it first moves to
    const startIdx = samples.findIndex(s => Math.abs(s.xtkNm) >= 0.01);
    let overshootNm = 0;
    if (startIdx >= 0) {
        const side = Math.sign(samples[startIdx].xtkNm);
        const crossIdx = samples.findIndex((s, i) => i > startIdx && Math.sign(s.xtkNm) === -side);
        if (crossIdx >= 0) overshootNm = Math.max(...samples.slice(crossIdx).map(s => -side * s.xtkNm));
    }

    let joinedIdx = samples.length;
    while (joinedIdx > 0 && Math.abs(samples[joinedIdx - 1].xtkNm) < 0.1) joinedIdx--;
    let maxStepDeg = 0;
    for (let i = 1; i < samples.length; i++) {
        maxStepDeg = Math.max(maxStepDeg, Math.abs(samples[i].roll - samples[i - 1].roll));
    }
    return {
        firstBankSign, reversals, overshootNm, maxStepDeg,
        captureS: samples.find(s => Math.abs(s.xtkNm) < 0.1)?.t ?? null,
        joinedS: samples[joinedIdx]?.t ?? null,
        endXtkNm: Math.max(...samples.slice(-600).map(s => Math.abs(s.xtkNm))),
        peakDeg: Math.max(...samples.map(s => Math.abs(s.roll))),
        fromTurnNm: samples[0].fromTurnNm === null ? null : Math.max(...samples.map(s => s.fromTurnNm!)),
    };
}

/** Seconds the aircraft flies wings level before it reaches the point it is placed at */
const RUN_UP_S = 2;

/**
 * Puts the aircraft at a point with a track. Flight.jump moves along the track only, so the aircraft is set directly,
 * as in duplicateWaypoint.test.ts (#373). The unit takes the GPS track from two successive positions once a second
 * (Gps.ts), so the first calculation after a displacement sees a track from the old position to the new one. The aircraft is
 * therefore set RUN_UP_S seconds before the point on the same track and flown there wings level by a ManualPilot, with the heading
 * input off, so that no command is left over from the artifact (2-69). At the point, which is the start event, the input is on again
 * and the coupled autopilot takes over: the command starts from 0.
 */
async function place(flight: Flight, p: LatLon, trackTrue: number): Promise<void> {
    const autopilot = flight.pilot;
    flight.pilot = new ManualPilot();
    const runUp = pointFrom(p, trackTrue + 180, flight.aircraft.groundspeedKt * RUN_UP_S / 3600);
    Object.assign(flight.aircraft, {lat: runUp.lat, lon: runUp.lon, trackTrue: norm360(trackTrue), bankDeg: 0});
    flight.aircraft.writeTo(flight.sim, 0);
    flight.sim.set(DEFAULT_LVARS.HEADING_INPUT, 'bool', false);
    await flight.fly(RUN_UP_S);
    flight.sim.set(DEFAULT_LVARS.HEADING_INPUT, 'bool', true);
    flight.pilot = autopilot;
}

/**
 * The standard world (KAAA - ABC - KBBB), the aircraft booted on the first leg `beforeAbcNm` before ABC and flown until
 * ABC is active
 */
async function bootOnFirstLeg(beforeAbcNm: number, groundspeedKt: number, extra: Facility[] = []) {
    const {kaaa, abc, kbbb} = standardRoute();
    const world = new World({magvar: 0}).add(kaaa, abc, kbbb, ...extra);
    const base = pointBefore(kaaa, abc, beforeAbcNm);
    const course = courseDeg(base, abc);
    const flight = await Flight.start({
        world, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
        aircraft: {lat: base.lat, lon: base.lon, altitudeFt: 3000, groundspeedKt, trackTrue: course},
    });
    await flight.flyUntilActive('ABC', {timeout: 30});
    return {flight, kaaa, abc, kbbb, base, course};
}

/**
 * Off the first leg of the standard world: `offsetNm` to the side of the leg (positive right) abeam the point
 * `beforeAbcNm` before ABC, on a track `trackOffsetDeg` from the leg's course there (positive right, 180 flies the leg
 * backward). The start event is the placement, the target the leg KAAA - ABC.
 */
function offLeg(o: { beforeAbcNm: number; offsetNm: number; trackOffsetDeg: number; groundspeedKt: number; durationS: number }): Scenario {
    return {
        durationS: o.durationS,
        start: async () => {
            const {flight, kaaa, abc, base, course} = await bootOnFirstLeg(o.beforeAbcNm, o.groundspeedKt);
            await place(flight, pointFrom(base, course + (o.offsetNm >= 0 ? 90 : -90), Math.abs(o.offsetNm)), course + o.trackOffsetDeg);
            return {flight, target: {through: abc, courseTrue: finalCourseDeg(kaaa, abc)}};
        },
    };
}

/**
 * KAAA - ABC - KBBB with legs of 30 NM, arriving at ABC on 050 and turning `turnDeg` there (positive right)
 */
function turnWorld(turnDeg: number) {
    const inbound = 50;
    const abc = vor('ABC', 47.5, 8.9);
    const a = pointFrom(abc, inbound + 180, 30);
    const b = pointFrom(abc, inbound + turnDeg, 30);
    return {kaaa: airport('KAAA', a.lat, a.lon), abc, kbbb: airport('KBBB', b.lat, b.lon)};
}

/** Restarts the loops of the unit with a timer of the fast loop that fires every `ms` instead of every 100 ms, as Coherent GT's does (#643) */
function lateFastTimer(flight: Flight, ms: number): void {
    const loops = flight.unit.core['tickManager']!;
    const setIntervalOnTime = window.setInterval;
    let slowed = 0;
    loops.setEnabled(false);
    window.setInterval = ((handler: () => void, delay: number) => {
        if (delay === 100) slowed++;
        return setIntervalOnTime(handler, delay === 100 ? ms : delay);
    }) as typeof window.setInterval;
    try {
        loops.setEnabled(true);
    } finally {
        window.setInterval = setIntervalOnTime;
    }
    expect(slowed).toBe(1);
}

/**
 * An anticipated turn at ABC: the aircraft starts `startBeforeNm` before ABC, 0.02 NM left of the first leg (as in
 * turnDirection.test.ts: exactly on the leg the side of the cross track is rounding noise), and flies the leg with the
 * coupled autopilot until the DTK switches to the next leg. That switch is the start event, the target the leg
 * ABC - KBBB. `turnDeg` null is the standard world's 34.4° left turn. `cappedLeadNm` is the lead where 60 s of ground speed cap it (#404).
 * `fastTimerMs` makes the timer of the fast loop fire that late (lateFastTimer).
 */
function anticipatedTurn(o: {
    turnDeg: number | null; groundspeedKt: number; startBeforeNm: number; durationS: number; cappedLeadNm?: number; fastTimerMs?: number
}): Scenario {
    return {
        durationS: o.durationS,
        start: async () => {
            const {kaaa, abc, kbbb} = o.turnDeg === null ? standardRoute() : turnWorld(o.turnDeg);
            const world = new World({magvar: 0}).add(kaaa, abc, kbbb);
            const onLeg = pointBefore(kaaa, abc, o.startBeforeNm);
            const track = courseDeg(onLeg, abc);
            const start = pointFrom(onLeg, track - 90, 0.02);
            const flight = await Flight.start({
                world, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
                aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: o.groundspeedKt, trackTrue: track},
            });
            if (o.fastTimerMs !== undefined) {
                lateFastTimer(flight, o.fastTimerMs);
            }
            await flight.flyUntilActive('ABC', {timeout: 30});
            const next = courseDeg(abc, kbbb);
            await flight.flyUntil(() => flight.nav.activeIdent !== 'ABC' || angleBetween(flight.nav.dtkTrue, next) < 1,
                {timeout: 5 * 60, description: 'start of the turn at ABC'});
            // Precondition: the turn is anticipated, the DTK switched while ABC is still active
            expect(flight.nav.activeIdent).toBe('ABC');
            const inbound = finalCourseDeg(kaaa, abc);
            return {flight, target: {through: abc, courseTrue: next}, turn: turnPath(abc, inbound, angleDiff(next, inbound), o.groundspeedKt, o.cappedLeadNm)};
        },
    };
}

/**
 * The commands of at least 2° against the direction `turnSign` (1 left, -1 right, the LVar's sign) from the start event
 * until the track is first within 10° of the target course
 */
function wrongWayCommands(samples: Sample[], courseTrue: number, turnSign: 1 | -1): number[] {
    const endIdx = samples.findIndex(s => angleBetween(s.trackTrue, courseTrue) < 10);
    return samples.slice(0, endIdx < 0 ? samples.length : endIdx).filter(s => Math.abs(s.roll) >= 2 && Math.sign(s.roll) === -turnSign).map(s => s.roll);
}

/**
 * S9: a Direct To a waypoint 10 NM away, 120° right of the track. The aircraft is put back on the first leg of the
 * standard world, established, and enters the Direct To with the front panel. The start event is the Direct To becoming
 * active, the target its leg from where the unit started it.
 */
function directTo120Right(durationS: number): Scenario {
    return {
        durationS,
        start: async () => {
            const {kaaa, abc} = standardRoute();
            const p = pointBefore(kaaa, abc, 40);
            const course = courseDeg(p, abc);
            const w = pointFrom(p, course + 120, 10);
            const dto = vor('DTO', w.lat, w.lon);
            const {flight} = await bootOnFirstLeg(40, 120, [dto]);
            await place(flight, p, course);
            await flight.panel.directTo('DTO', {waitMs: 0});
            await flight.flyUntilActive('DTO', {timeout: 5});
            const origin = flight.unit.props.memory.navPage.activeWaypoint.getFromWpt()!;
            return {flight, target: {through: dto, courseTrue: finalCourseDeg(origin, dto)}};
        },
    };
}

/**
 * #404: the lead of the 150° turns at 120 kt (S10, S11), capped at 60 s of ground speed (120 kt × 60 s = 2.0 NM; the
 * uncapped 0.64 NM × tan(75°) = 2.4 NM is longer), and the radius of the circle tangent to both legs at that lead
 * (checked in the KLN 89 trainer, 2026-10-20)
 */
const CAPPED_150_LEAD_NM = 120 * 60 / 3600;
const CAPPED_150_RADIUS_NM = CAPPED_150_LEAD_NM / Math.tan(75 * Math.PI / 180);

/**
 * S10: turn anticipation starting on a 45° intercept more than one turn radius inside the turn, where the unit steers on the next leg
 * (TurnStackEntry.steerOnPathForDtk). A 150° right turn at ABC at 120 kt. Its lead, R tan(75°) = 2.4 NM with the standard-rate radius
 * R = 0.64 NM (3°/s at 120 kt), is capped at 60 s of ground speed, 2.0 NM (#404), so the turn starts about 2.1 NM from ABC on the
 * tighter circle tangent to both legs at the lead, of radius 2.0 NM / tan(75°) = 0.54 NM (checked in the KLN 89 trainer,
 * 2026-10-20). The aircraft is put on a 005 track (the inbound 050 less 45°, closing from the right, the inside of the
 * turn) aimed at the point 2.0 NM right of the leg and 1.5 NM before ABC, 2.5 NM from it, and placed 0.6 NM before that
 * point: about 2.0 NM before ABC along the leg and 2.5 NM right of it. That is inside its turn point, and the unit
 * was on course before and stays so (#614: less than 5 NM off, 45° to the leg), so it has a lead and
 * the turn starts at once (checked in the KLN 89 trainer, 2026-10-20, #157), with the aircraft about
 * 2.5 NM inside the inbound leg, outside the turn circle on its far side by more than its radius. Placed 2 NM before the
 * aim point, as before #157, the aircraft would be about 3.4 NM right of the leg, inside this turn past the bisector
 * there, so ABC would be sequenced without a turn. The start event is the DTK switch, the target the leg ABC - KBBB.
 */
function turnStartOnInterceptInside(durationS: number): Scenario {
    return {
        durationS,
        start: async () => {
            const {kaaa, abc, kbbb} = turnWorld(150);
            const world = new World({magvar: 0}).add(kaaa, abc, kbbb);
            const inbound = finalCourseDeg(kaaa, abc);
            const boot = pointBefore(kaaa, abc, 10);
            const flight = await Flight.start({
                world, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
                aircraft: {lat: boot.lat, lon: boot.lon, altitudeFt: 3000, groundspeedKt: 120, trackTrue: courseDeg(boot, abc)},
            });
            await flight.flyUntilActive('ABC', {timeout: 30});
            establishOnCourse(flight.unit.props.memory.navPage); // The jump below keeps it: less than 5 NM off, 45° to the leg (#614)
            const aim = pointFrom(pointBefore(kaaa, abc, 1.5), inbound + 90, 2.0);
            const track = inbound - 45;
            await place(flight, pointFrom(aim, track + 180, 0.6), track);
            const next = courseDeg(abc, kbbb);
            await flight.flyUntil(() => angleBetween(flight.nav.dtkTrue, next) < 1,
                {timeout: 120, description: 'start of the turn at ABC'});
            // #375: a turn is sequenced where the aircraft passes its bisector (checked in the KLN 89 trainer, 2026-10-20,
            // docs/kln89-trainer-record.md), a state armed by the turn start. 2.5 NM inside the turn the aircraft is past the
            // bisector when the turn starts, so ABC is sequenced in that calculation; the turn stays on the stack and is
            // flown, and the roll steering checks below are unchanged
            expect(flight.nav.activeIdent).toBe('KBBB');
            expect(flight.unit.props.memory.navPage.activeWaypoint.turnStack.length).toBeGreaterThan(0);
            // Preconditions: still on the 45° intercept, and farther from the turn circle than its radius. The circle is
            // derived here from the lead capped at 60 s of ground speed, 120 kt × 60 s = 2.0 NM (#404): tangent to the
            // inbound leg 2.0 NM before ABC, of radius 2.0 NM / tan(75°), its center that radius to the right
            expect(angleBetween(flight.aircraft.trackTrue, track)).toBeLessThan(2);
            const r = CAPPED_150_RADIUS_NM;
            const center = pointFrom(pointBefore(kaaa, abc, CAPPED_150_LEAD_NM), inbound + 90, r);
            expect(Math.abs(distanceNm(flight.aircraft, center) - r)).toBeGreaterThan(r);
            const nav = flight.unit.props.memory.navPage;
            const turn = nav.activeWaypoint.turnStack[0];
            expect(turn.steerOnPathForDtk).toBe(true);
            expect(nav.steeringPath).toBe(turn.pathForDtk);
            return {flight, target: {through: abc, courseTrue: next}};
        },
    };
}

/**
 * S11: an anticipated 150° right turn at ABC at 120 kt, started with the aircraft inside the turn. The aircraft is put
 * parallel to the inbound leg 0.5 NM to its right (the inside of the turn), 0.1 NM before the start of the turn plus 6 s
 * of flight, and flown with the coupled autopilot until the DTK switches. The law closes on the leg meanwhile, so at the
 * switch the aircraft is about 0.4 NM inside: inside the turn circle (of radius 0.54 NM, capped as for S10) near its
 * start, less than one radius from it (no fallback). The start event is the DTK switch, the target the leg ABC - KBBB. `xtkInsideNm` is the cross track to the
 * inbound leg at the switch (positive right, the inside).
 */
function turnStartInside(durationS: number, report: { xtkInsideNm?: number; fallback?: boolean }): Scenario {
    return {
        durationS,
        start: async () => {
            const {kaaa, abc, kbbb} = turnWorld(150);
            const world = new World({magvar: 0}).add(kaaa, abc, kbbb);
            const inbound = finalCourseDeg(kaaa, abc);
            const boot = pointBefore(kaaa, abc, 10);
            const flight = await Flight.start({
                world, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
                aircraft: {lat: boot.lat, lon: boot.lon, altitudeFt: 3000, groundspeedKt: 120, trackTrue: courseDeg(boot, abc)},
            });
            await flight.flyUntilActive('ABC', {timeout: 30});
            // The turn starts at the lead capped at 60 s of ground speed, 2.0 NM before ABC (as for S10), plus the roll-in
            const aim = pointFrom(pointBefore(kaaa, abc, CAPPED_150_LEAD_NM + 0.22), inbound + 90, 0.5);
            await place(flight, pointFrom(aim, inbound + 180, 120 * 6 / 3600), inbound);
            const next = courseDeg(abc, kbbb);
            await flight.flyUntil(() => flight.nav.activeIdent !== 'ABC' || angleBetween(flight.nav.dtkTrue, next) < 1,
                {timeout: 60, description: 'start of the turn at ABC'});
            expect(flight.nav.activeIdent).toBe('ABC');
            report.xtkInsideNm = crossTrackNm(flight.aircraft, abc, inbound);
            report.fallback = flight.unit.props.memory.navPage.activeWaypoint.turnStack[0].steerOnPathForDtk;
            return {flight, target: {through: abc, courseTrue: next}, turn: turnPath(abc, inbound, 150, 120, CAPPED_150_LEAD_NM)};
        },
    };
}

/** An asymptotic join crosses its leg by numerical noise */
const OVERSHOOT_TOLERANCE_NM = 0.001;
/** The largest command: 25 degrees and what the limiter runs past it (0.28, flown in the KLN 89 trainer, 2026-12-29) */
const PEAK_DEG = 25.3;
/** The limiter moves the command by at most 0.2 degrees a run; it keeps some of its speed where a new wanted bank lies near */
const MAX_STEP_DEG = 0.21;
/** How far from the path of a turn the aircraft may get, by the design (section 10) */
const FROM_TURN_NM: Record<number, number> = {120: 0.1, 240: 0.15};

function log(id: string, m: Metrics): string {
    const text = `${id} measured ${JSON.stringify(m, (_, v) => typeof v === 'number' ? Math.round(v * 10000) / 10000 : v)}`;
    console.log(text);
    return text;
}

/** What holds for the command in every scenario: no jump, the peak, and one direction while the track is more than 90 degrees off */
function expectSmoothCommand(m: Metrics, all: string): void {
    expect(m.maxStepDeg, all).toBeLessThanOrEqual(MAX_STEP_DEG);
    expect(m.peakDeg, all).toBeLessThanOrEqual(PEAK_DEG);
    expect(m.reversals, all).toBe(0);
}

describe('the roll steering joins a leg without overshoot (#702)', () => {
    /** `firstBank`: toward the leg, 1 left, -1 right */
    const JOINS: { title: string; firstBank: 1 | -1; scenario: Scenario }[] = [
        {title: 'S1 parallel 5 NM left of the leg at 120 kt', firstBank: -1, scenario: offLeg({beforeAbcNm: 35, offsetNm: -5, trackOffsetDeg: 0, groundspeedKt: 120, durationS: 600})},
        {title: 'S2 parallel 5 NM right of the leg at 120 kt', firstBank: 1, scenario: offLeg({beforeAbcNm: 35, offsetNm: 5, trackOffsetDeg: 0, groundspeedKt: 120, durationS: 600})},
        {title: 'S3 parallel 2 NM right of the leg at 240 kt', firstBank: 1, scenario: offLeg({beforeAbcNm: 40, offsetNm: 2, trackOffsetDeg: 0, groundspeedKt: 240, durationS: 400})},
        {title: 'S4 parallel 0.5 NM right of the leg at 120 kt', firstBank: 1, scenario: offLeg({beforeAbcNm: 35, offsetNm: 0.5, trackOffsetDeg: 0, groundspeedKt: 120, durationS: 400})},
        // Steeper than the 45 degrees of the law, which first takes the rest out of the intercept: a left bank
        {title: 'S5 converging at 60° from 1.6 NM left at 120 kt', firstBank: 1, scenario: offLeg({beforeAbcNm: 35, offsetNm: -1.6, trackOffsetDeg: 60, groundspeedKt: 120, durationS: 400})},
    ];
    for (const {title, firstBank, scenario} of JOINS) {
        it(title, async () => {
            const {metrics: m} = await flyScenario(scenario);
            const all = log(title.split(' ')[0], m);
            expectSmoothCommand(m, all);
            expect(m.firstBankSign, all).toBe(firstBank);
            expect(m.overshootNm, all).toBeLessThanOrEqual(OVERSHOOT_TOLERANCE_NM);
            expect(m.captureS, all).not.toBeNull();
            expect(m.endXtkNm, all).toBeLessThan(0.01);
        });
    }
});

describe('the roll steering turns one way onto a course behind (#702)', () => {
    const BEHIND: { title: string; firstBank: 1 | -1 | null; scenario: Scenario }[] = [
        // Beside the leg or on it, the shorter way to the course counts and not the side the leg is on. Opposite the course that is rounding noise
        {title: 'S6 the active leg behind, 0.3 NM right of it at 120 kt', firstBank: null, scenario: offLeg({beforeAbcNm: 30, offsetNm: 0.3, trackOffsetDeg: 180, groundspeedKt: 120, durationS: 500})},
        {title: 'S7 the active leg behind, on it at 120 kt', firstBank: null, scenario: offLeg({beforeAbcNm: 30, offsetNm: 0, trackOffsetDeg: 180, groundspeedKt: 120, durationS: 500})},
        {title: 'S9 a Direct To 10 NM away, 120° right of the track at 120 kt', firstBank: -1, scenario: directTo120Right(300)},
    ];
    for (const {title, firstBank, scenario} of BEHIND) {
        it(title, async () => {
            const {metrics: m} = await flyScenario(scenario);
            const all = log(title.split(' ')[0], m);
            expectSmoothCommand(m, all);
            if (firstBank !== null) expect(m.firstBankSign, all).toBe(firstBank);
            expect(m.peakDeg, all).toBeGreaterThan(24.9);
            expect(m.endXtkNm, all).toBeLessThan(0.05);
        });
    }
});

describe('the roll steering flies an anticipated turn (#702)', () => {
    const TURNS: { title: string; turn: 1 | -1; groundspeedKt: number; scenario: Scenario }[] = [
        {title: 'S8a the 34° left turn of the standard route at 120 kt', turn: 1, groundspeedKt: 120, scenario: anticipatedTurn({turnDeg: null, groundspeedKt: 120, startBeforeNm: 3, durationS: 240})},
        {title: 'S8b the 34° left turn of the standard route at 240 kt', turn: 1, groundspeedKt: 240, scenario: anticipatedTurn({turnDeg: null, groundspeedKt: 240, startBeforeNm: 5, durationS: 300})},
        {title: 'S8c a 90° right turn at 120 kt', turn: -1, groundspeedKt: 120, scenario: anticipatedTurn({turnDeg: 90, groundspeedKt: 120, startBeforeNm: 4, durationS: 240})},
        {title: 'S8d a 90° right turn at 240 kt', turn: -1, groundspeedKt: 240, scenario: anticipatedTurn({turnDeg: 90, groundspeedKt: 240, startBeforeNm: 7, durationS: 300})},
        {title: 'S8e a 150° left turn at 120 kt', turn: 1, groundspeedKt: 120, scenario: anticipatedTurn({turnDeg: -150, groundspeedKt: 120, startBeforeNm: 6, durationS: 240, cappedLeadNm: 2})},
    ];
    for (const {title, turn, groundspeedKt, scenario} of TURNS) {
        it(title, async () => {
            const {metrics: m, samples, courseTrue} = await flyScenario(scenario);
            const all = log(title.split(' ')[0], m);
            expectSmoothCommand(m, all);
            expect(m.firstBankSign, all).toBe(turn);
            expect(wrongWayCommands(samples, courseTrue, turn), all).toEqual([]);
            expect(m.fromTurnNm, all).toBeLessThanOrEqual(FROM_TURN_NM[groundspeedKt]);
            expect(m.endXtkNm, all).toBeLessThan(0.05);
        });
    }

    // At 30 fps the sim fires the 100 ms timer every 133 ms (read in the sim, 2026-12-30). With one run a fire the limiter took a third longer to
    // every bank, and this turn went 0.196 NM wide (#643)
    it('S8g the 90° right turn at 240 kt with the fast timer of a sim at 30 fps', async () => {
        const {metrics: m} = await flyScenario(anticipatedTurn({turnDeg: 90, groundspeedKt: 240, startBeforeNm: 7, durationS: 300, fastTimerMs: 133}));
        const all = log('S8g', m);
        expect(m.firstBankSign, all).toBe(-1);
        expect(m.fromTurnNm, all).toBeLessThanOrEqual(FROM_TURN_NM[240]);
        expect(m.endXtkNm, all).toBeLessThan(0.05);
    });

    // The lead of this turn is capped at 60 s of ground speed (#404), 4.0 NM, and its circle of 4.0 / tan 75 = 1.07 NM needs 38 degrees of bank.
    // With 25 degrees, a circle of 1.80 NM, an aircraft that turns from the start of the turn on goes (1.80 - 1.07) x (1 - cos 150) = 1.36 NM past
    // the next leg. That is the path the bound is measured from here
    it('S8f a 150° left turn at 240 kt, which is too tight for 25 degrees of bank', async () => {
        const {metrics: m, samples, courseTrue} = await flyScenario(anticipatedTurn({turnDeg: -150, groundspeedKt: 240, startBeforeNm: 12, durationS: 400, cappedLeadNm: 4}));
        const all = log('S8f', m);
        expectSmoothCommand(m, all);
        expect(m.firstBankSign, all).toBe(1);
        expect(wrongWayCommands(samples, courseTrue, 1), all).toEqual([]);
        expect(m.overshootNm, all).toBeLessThanOrEqual(1.36 + FROM_TURN_NM[240]);
        expect(m.endXtkNm, all).toBeLessThan(0.05);
    });

    // A deliberate decision of the maintainer (2026-12-30): the trainer's program is followed to the letter, and this must not be "fixed". The unit steers on
    // the next leg, which lies 165 degrees off the track, while the on-course state still belongs to the inbound leg. The 25 degrees the shorter way,
    // to the left, count off course only (7.2), so the law banks gently to the right, the long way round. When the roll-in ends, and the state with it, the
    // track has passed the opposite of the course, and the 25 degrees go on to the right. That the shorter way counts at once was tried and rejected:
    // it came within 0.1 NM of the leg after 44 s
    it('S10 a 150° right turn starting on a 45° intercept more than one turn radius inside it turns the long way round, as the program does (the maintainer, 2026-12-30)', async () => {
        const {metrics: m, samples} = await flyScenario(turnStartOnInterceptInside(360));
        const all = log('S10', m);
        expectSmoothCommand(m, all);
        expect(m.firstBankSign, all).toBe(-1);
        const opposite = samples.findIndex(s => angleDiff(s.trackTrue, courseDeg(turnWorld(150).abc, turnWorld(150).kbbb)) < 0);
        expect(samples[opposite].offCourseDeg, all).toBeGreaterThan(170); // Through the opposite of the course, not through the course
        expect(Math.max(...samples.slice(0, opposite).map(s => Math.abs(s.roll))), all).toBeLessThan(15); // Gently
        expect(m.joinedS, all).toBeGreaterThan(200);
        expect(m.joinedS, all).toBeLessThan(270);
        expect(m.overshootNm, all).toBeLessThanOrEqual(OVERSHOOT_TOLERANCE_NM);
        expect(m.endXtkNm, all).toBeLessThan(0.05);
    });

    // The aircraft is near the center of the circle, so it cannot join the path of the turn before the next leg: a turn with 25 degrees of bank from
    // the switch on goes about 0.3 NM past that leg. At the switch the command still leads to the inbound leg
    it('S11 a 150° right turn starting about 0.4 NM inside the turn at 120 kt', async () => {
        const report: { xtkInsideNm?: number; fallback?: boolean } = {};
        const {metrics: m, samples, courseTrue} = await flyScenario(turnStartInside(300, report));
        const all = `${log('S11', m)}, inside ${report.xtkInsideNm}`;
        // Preconditions: inside the turn at the DTK switch, and steering on its path (no fallback)
        expect(report.xtkInsideNm!, all).toBeGreaterThan(0.3);
        expect(report.xtkInsideNm!, all).toBeLessThan(0.5);
        expect(report.fallback, all).toBe(false);
        expectSmoothCommand(m, all);
        // Flown: 0.57 NM. The law of 2026-10-19 had 0.27: it banked with 25 degrees at once. Here the aircraft turns with 15 to 19 degrees at first, because
        // near the center of the circle its track is more than 60 degrees off the circle's course, and off course a turn has no bank of its own (7.2)
        expect(m.overshootNm, all).toBeLessThan(0.6);
        expect(wrongWayCommands(samples.filter(s => s.t > 3), courseTrue, -1), all).toEqual([]);
        expect(m.endXtkNm, all).toBeLessThan(0.05);
    });
});

// The bank of a turn is judged anew in every calculation (7.2)
describe('the waypoint after a turn is deleted while the bank of the turn is on (#702)', () => {
    it.each([['before the DTK switch', false], ['on the circle', true]])('%s: the bank goes with the next calculation, and the command within its limits', async (_name, onCircle) => {
        const {kaaa, abc, kbbb} = turnWorld(90);
        const start = pointBefore(kaaa, abc, 3);
        const flight = await Flight.start({
            world: new World({magvar: 0}).add(kaaa, abc, kbbb), storage: savedFlightplan(0, [kaaa, abc, kbbb]),
            aircraft: {...start, altitudeFt: 3000, groundspeedKt: 120, trackTrue: courseDeg(start, abc)},
        });
        await flight.flyUntilActive('ABC', {timeout: 30});
        const nav = flight.unit.props.memory.navPage;
        await flight.flyUntil(() => nav.wantedRollBank! > 15 && (!onCircle || nav.activeWaypoint.turnStack.length === 1), {timeout: 120, description: 'the bank of the turn'});
        if (onCircle) await flight.fly(3);
        expect(nav.activeWaypoint.ownTurnStarted).toBe(onCircle); // Precondition
        flight.unit.props.memory.fplPage.flightplans[0].deleteLeg(2);

        const commands = [roll(flight)];
        for (let run = 0; run < 200; run++) {
            await flight.fly(0.1);
            commands.push(roll(flight));
        }
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(nav.steeringTurn).toBeNull();
        // On the inbound leg again: on it nothing is wanted, after 3 s of the circle a bank to the left
        expect(nav.wantedRollBank!).toBeLessThan(1);
        const steps = commands.slice(1).map((command, i) => Math.abs(command - commands[i]));
        expect(Math.max(...steps)).toBeLessThanOrEqual(MAX_STEP_DEG);
        expect(Math.abs(commands[200] + nav.wantedRollBank!)).toBeLessThan(1);
    });
});

// The flights of the KLN 89 trainer (docs/kln89-trainer-data/2026-12-29/report-roll-steering.md): how far they agree with ours within what one second of a
// calculation makes of it, since the trainer was in another part of it
describe('the flights of the KLN 89 trainer (#702)', () => {
    // Sections 2.3 and 9: 2 NM right, 45 degrees in. After 60 s 0.62 to 0.65 NM at 119 kt and 0.30 to 0.33 NM at 239 kt; at 119 kt the first command
    // leads away from the leg, 4.2 degrees, because on course the law wants more than 45 degrees there, and then at most 4.0 toward the course
    it.each([
        {kt: 119, xtk: [0.62, 0.65], right: 4.0, left: 4.2}, {kt: 239, xtk: [0.30, 0.33], right: 12.6, left: null},
    ])('the intercept from 2 NM at $kt kt', async ({kt, xtk, right, left}) => {
        const intercept = offLeg({beforeAbcNm: 35, offsetNm: 2, trackOffsetDeg: -45, groundspeedKt: kt, durationS: 300});
        const {metrics: m, samples} = await flyScenario({
            ...intercept, start: async () => {
                const started = await intercept.start();
                started.flight.unit.props.memory.navPage.onCourse = true; // As in the trainer, which came from the leg. Our jump to the start ended it
                return started;
            },
        });
        const all = log(`T1 ${kt}`, m);
        const at60 = samples.find(s => s.t >= 60)!.xtkNm;
        expect(at60, all).toBeGreaterThan(xtk[0] - kt / 3600);
        expect(at60, all).toBeLessThan(xtk[1] + kt / 3600);
        expect(Math.abs(Math.max(...samples.map(s => -s.roll)) - right), all).toBeLessThan(0.5);
        if (left !== null) expect(Math.abs(Math.max(...samples.map(s => s.roll)) - left), all).toBeLessThan(0.5);
        expect(m.overshootNm, all).toBeLessThanOrEqual(OVERSHOOT_TOLERANCE_NM);
    });

    // Section 2.3: the turn's bank is wanted 5.9 s before the lead at 119 kt and 8.8 s at 239 kt (18.2 and 25 degrees, a third of it in seconds, and up to
    // a calculation); 9.1 and 15.2 degrees are reached at the lead, where the trainer switches the DTK. Ours switches it earlier, by the roll-in
    it.each([
        {kt: 119, before: [5, 7], atLead: 9.1, peak: 19.3}, {kt: 239, before: [7.3, 9.4], atLead: 15.2, peak: 25.1},
    ])('a 90° right turn at $kt kt: the bank begins before the lead', async ({kt, before, atLead, peak}) => {
        const {kaaa, abc, kbbb} = turnWorld(90);
        const inbound = finalCourseDeg(kaaa, abc);
        const start = pointBefore(kaaa, abc, kt / 20);
        const flight = await Flight.start({
            world: new World({magvar: 0}).add(kaaa, abc, kbbb), storage: savedFlightplan(0, [kaaa, abc, kbbb]),
            aircraft: {...start, altitudeFt: 3000, groundspeedKt: kt, trackTrue: courseDeg(start, abc)},
        });
        await flight.flyUntilActive('ABC', {timeout: 30});
        const {leadNm} = turnPath(abc, inbound, 90, kt);
        /** Seconds to the lead, along the leg */
        const toLead = () => (crossTrackNm(flight.aircraft, abc, inbound + 90) - leadNm) / kt * 3600;
        let last = roll(flight);
        let began: number | null = null;
        let bankAtLead: number | null = null;
        let largest = 0;
        for (let run = 0; run < 3000; run++) {
            await flight.fly(0.1);
            const now = roll(flight);
            // The first run of the limiter toward a turn moves the command by 0.015 degrees
            if (began === null && last - now > 0.012) began = toLead();
            if (bankAtLead === null && toLead() <= 0) bankAtLead = -now;
            largest = Math.max(largest, -now);
            last = now;
        }
        const all = `began ${began} s before the lead, ${bankAtLead} there, at most ${largest}`;
        expect(began, all).toBeGreaterThan(before[0]);
        expect(began, all).toBeLessThan(before[1]);
        expect(Math.abs(bankAtLead! - atLead), all).toBeLessThan(2);
        expect(Math.abs(largest - peak), all).toBeLessThan(1);
    });
});
