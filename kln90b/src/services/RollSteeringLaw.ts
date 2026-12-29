import {MathUtils, NavMath, UnitType} from "@microsoft/msfs-sdk";
import {Degrees, Knots, NauticalMiles, Seconds} from "@klncore/data/Units";
import {SteeringTurn} from "@klncore/data/NavState";
import {HOURS_TO_SECONDS, MAX_BANK_ANGLE} from "@klncore/services/KLNNavmath";

/**
 * The roll steering law (#702): from the cross track and its speed to the bank an autopilot shall fly.
 *
 * It is the law of the KLN 89 trainer's program, read there and flown at 119 and 239 kt (2026-12-29,
 * docs/kln89-trainer-data/2026-12-29/report-roll-steering.md). No output of the KLN 89 uses it. That it is the KLN 90B's is an inference: the
 * KA 90 installation manual (006-00691-0003, page 3-73) describes the roll steering of the KLN 90 in the same terms, the cross track, the difference
 * of desired and actual track with the help of the heading, a bank for the ground speed and turns with up to 25 degrees. Whether the numbers
 * were the same is not known. The manual has the bank of a turn commanded at the turn anticipation point; the program is earlier.
 *
 * It is a critically damped loop with a period of 200 s: a = -2 w vx - w² x, bank = atan(a / g). On the course it adds the bank of
 * a turn or a DME arc. See docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 7.2 and 7.5.
 *
 * Right is positive here, for the cross track and the bank. All courses are true; the heading may have any north.
 */

/** The natural frequency of the loop, radians a second */
const OMEGA = 2 * Math.PI / 200;
/** 32 ft/s² */
const G = 9.7536;
/** Off course the cross track counts at most so much that the aircraft flies this angle to the course (flown in the trainer) */
const MAX_INTERCEPT_ANGLE: Degrees = 45;
const SIN_MAX_INTERCEPT = Math.SQRT1_2;
/** Roll steering needs more ground speed than this (KLN 90B installation manual 2-70 names no speed; read in the trainer's program) */
export const MIN_STEERING_GROUNDSPEED: Knots = 30;
/**
 * The bank of a turn starts and ends early by one second for each of these degrees: half the time the limiter's roll takes (RollCommandLimiter)
 */
const BANK_PER_SECOND_OF_LEAD: Degrees = 3;
/** m/s: exactly opposite the course the turn is a left one, which rounding must not decide */
const OPPOSITE_TOLERANCE = 1e-6;

/** What the calculation before knew of the movement, for the bridge of the last second */
export interface SteeringMemory {
    groundspeed: Knots;
    /** True */
    track: Degrees;
    heading: Degrees;
}

export interface SteeringArc {
    readonly radius: NauticalMiles;
    readonly direction: 'left' | 'right';
}

export interface SteeringInput {
    /** From the path, positive right of it */
    crossTrack: NauticalMiles;
    /** The course of the path at the aircraft */
    course: Degrees;
    groundspeed: Knots;
    track: Degrees;
    heading: Degrees;
    /** Null without a calculation before */
    previous: SteeringMemory | null;
    /** NavState.onCourse */
    onCourse: boolean;
    turn: SteeringTurn | null;
    /** The DME arc that is flown, in a turn onto an arc the one after it */
    arc: SteeringArc | null;
}

/** The bank to fly, positive right, at most MAX_BANK_ANGLE */
export function wantedBank(input: SteeringInput): Degrees {
    if (input.groundspeed <= MIN_STEERING_GROUNDSPEED) {
        return 0;
    }
    const speed = UnitType.KNOT.convertTo(input.groundspeed, UnitType.MPS);
    const crossTrackSpeed = bridgedCrossTrackSpeed(input, speed);
    if (isCourseBehind(input)) {
        //The shorter way to the course, whatever the side of the path. Exactly opposite: left
        return crossTrackSpeed < -OPPOSITE_TOLERANCE ? MAX_BANK_ANGLE : -MAX_BANK_ANGLE;
    }

    let crossTrack = UnitType.NMILE.convertTo(input.crossTrack, UnitType.METER);
    if (!input.onCourse) {
        const most = SIN_MAX_INTERCEPT * speed * 2 / OMEGA;
        crossTrack = MathUtils.clamp(crossTrack, -most, most);
    }
    let acceleration = -2 * OMEGA * crossTrackSpeed - OMEGA ** 2 * crossTrack;
    if (input.onCourse) {
        acceleration += curveAcceleration(input, speed);
    }
    return MathUtils.clamp(bankOf(acceleration), -MAX_BANK_ANGLE, MAX_BANK_ANGLE);
}

/**
 * The track at which the law asks for no bank, apart from the one of a turn or an arc, at most 45 degrees off the course; off course with the course
 * behind the course itself. The program has no such value (the design's call, 7.5). The ground speed must be above MIN_STEERING_GROUNDSPEED
 */
export function courseToSteer(input: SteeringInput): Degrees {
    if (isCourseBehind(input)) {
        return NavMath.normalizeHeading(input.course);
    }
    const speed = UnitType.KNOT.convertTo(input.groundspeed, UnitType.MPS);
    const sine = OMEGA * UnitType.NMILE.convertTo(input.crossTrack, UnitType.METER) / (2 * speed);
    const intercept = Math.abs(sine) >= SIN_MAX_INTERCEPT ? Math.sign(sine) * MAX_INTERCEPT_ANGLE : UnitType.RADIAN.convertTo(Math.asin(sine), UnitType.DEGREE);
    return NavMath.normalizeHeading(input.course - intercept);
}

/**
 * Off course only, a deliberate decision of the maintainer (2026-12-30) to follow the trainer's program to the letter: do not extend it to on course.
 * It shows where the next leg is steered on (NavState.steeringPath) and lies behind while the state, which belongs to the path of the cross track, says on
 * course. The unit then banks gently at first (6 to 13 degrees for about 23 s in S10 of rollSteering.test.ts, which holds it), and with up to 25 degrees
 * once the state is off course. It can go the long way round (S10); at higher speeds and in most turns of no size it still goes the short way
 */
function isCourseBehind(input: SteeringInput): boolean {
    return !input.onCourse && Math.abs(NavMath.diffAngle(input.course, input.track)) > 90;
}

/**
 * How fast the cross track grows, m/s: not from the present track, but from the one of the calculation before and what the heading has turned
 * since. It is worked out anew in every calculation, so nothing adds up, and a drift angle and the kind of north cancel. It is probably meant for a
 * receiver whose velocity lags (read and flown in the trainer; the report, section 9)
 * @param input
 * @param speed the ground speed, m/s
 */
function bridgedCrossTrackSpeed(input: SteeringInput, speed: number): number {
    const {previous, course, track, heading} = input;
    if (previous === null) {
        return speed * sinDeg(track - course);
    }
    return UnitType.KNOT.convertTo(previous.groundspeed, UnitType.MPS) * sinDeg(previous.track - course) + speed * sinDeg(heading - previous.heading);
}

/** V² / R of the turn while its bank is on, otherwise of the DME arc, positive to the right */
function curveAcceleration({turn, arc, groundspeed}: SteeringInput, speed: number): number {
    const curve = turn !== null && isTurnBankOn(turn, groundspeed, speed) ? turn : arc;
    if (curve === null) {
        return 0;
    }
    return centripetal(curve.radius, speed) * (curve.direction === 'right' ? 1 : -1);
}

/** Judged anew in every calculation, so an edit of the flight plan that takes the turn away takes its bank too */
function isTurnBankOn(turn: SteeringTurn, groundspeed: Knots, speed: number): boolean {
    const lead: Seconds = Math.min(bankOf(centripetal(turn.radius, speed)), MAX_BANK_ANGLE) / BANK_PER_SECOND_OF_LEAD;
    const leadDistance: NauticalMiles = groundspeed / HOURS_TO_SECONDS * lead;
    return turn.toStart <= leadDistance && turn.toEnd > leadDistance;
}

function centripetal(radius: NauticalMiles, speed: number): number {
    return speed ** 2 / UnitType.NMILE.convertTo(radius, UnitType.METER);
}

function bankOf(acceleration: number): Degrees {
    return UnitType.RADIAN.convertTo(Math.atan(acceleration / G), UnitType.DEGREE);
}

function sinDeg(angle: Degrees): number {
    return Math.sin(UnitType.DEGREE.convertTo(angle, UnitType.RADIAN));
}
