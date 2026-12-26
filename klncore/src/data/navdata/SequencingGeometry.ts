import {FlightPathUtils, GeoCircle, GeoPoint, LatLonInterface, NavMath, UnitType} from "@microsoft/msfs-sdk";
import {Degrees, Knots, NauticalMiles, Seconds} from "../Units";
import {bankeAngleForStandardTurn} from "../../services/KLNNavmath";

/**
 * Pure geometry for waypoint sequencing and turn anticipation. No state, no sensors: every function takes the
 * positions it needs. Distances are NM, angles degrees true, speeds knots.
 */

/**
 * The turn lead never exceeds this much flying time before the waypoint (KLN 89 trainer, 2026-10-20: the lead stops
 * growing at about 60 s of ground speed)
 */
export const LEAD_CAP_TIME: Seconds = 60;

/**
 * #591: an aircraft crosses the bisector of a turn forward only by more than this angle to the line (the program of the
 * KLN 89 trainer, 2026-12-15)
 */
const MIN_FORWARD_CROSSING_ANGLE: Degrees = 5;

const SECONDS_PER_HOUR = 3600;
const DEG2RAD = Math.PI / 180;

const PROJECTED_CACHE = new GeoPoint(0, 0);
const WPT_PROJECTED_CACHE = new GeoPoint(0, 0);
const BISECTOR_CACHE = new GeoCircle(new Float64Array(3), 0);
const GREAT_CIRCLE_CACHE = new GeoCircle(new Float64Array(3), 0);
const FROM_GEOPOINT_CACHE = new GeoPoint(0, 0);
const ARC_FROM_CACHE = new GeoPoint(0, 0);
const ARC_TO_CACHE = new GeoPoint(0, 0);
const CLOSEST_CACHE = new Float64Array(3);

/**
 * #433: the DTK of a path at the point closest to pos, or null with pos on the center of a DME arc (or its antipode),
 * where every point of the circle is equally close. The SDK then returns NaN or, rounded, a point off the circle.
 * @param path a great circle or the circle of a DME arc
 * @param pos
 */
export function dtkAtClosest(path: GeoCircle, pos: LatLonInterface): Degrees | null {
    const closest = path.closest(pos, CLOSEST_CACHE);
    return path.includes(closest) ? path.bearingAt(closest) : null;
}

export interface TurnLead {
    /** How far before the waypoint the turn starts, measured along the inbound leg */
    lead: NauticalMiles;
    /** The radius of the circle that is tangent to both legs at the lead distance */
    radius: NauticalMiles;
}

/** #615: the smallest bank a turn is planned with (the program of the KLN 89 trainer, 2026-12-26) */
const MIN_PLANNED_BANK: Degrees = 3;

/**
 * #615: the bank a turn between straight legs is planned with: standard rate, at most 25°, and at most the size of the turn, so
 * that a small turn is flown on a wide circle (KLN 90B 4-8, KLN 89 4-9; checked in the KLN 89 trainer, 2026-12-26,
 * docs/kln89-trainer-record.md)
 * @param groundspeed
 * @param turnAngle the size of the turn, 0 to 180
 */
export function plannedBank(groundspeed: Knots, turnAngle: Degrees): Degrees {
    return Math.max(Math.min(bankeAngleForStandardTurn(groundspeed), turnAngle), MIN_PLANNED_BANK);
}

/**
 * The lead distance of a turn and the radius of the turn flown with it. The lead is r·tan(θ/2) for the radius r
 * at plannedBank, capped at LEAD_CAP_TIME of ground speed and at half of the shorter of the two legs. A capped
 * turn is flown on a tighter circle that is still tangent to both legs (checked in the KLN 89 trainer, 2026-10-20, and for the
 * outbound leg 2026-12-26, #612). So the circles of two turns never overlap on the leg between them; the roll-in in front of the second one still
 * reaches into the first.
 * @param groundspeed
 * @param turnAngle the size of the turn, 0 to 180
 * @param inboundLeg length of the leg that is flown into the waypoint
 * @param outboundLeg length of the leg that is flown after it
 */
export function turnLead(groundspeed: Knots, turnAngle: Degrees, inboundLeg: NauticalMiles, outboundLeg: NauticalMiles): TurnLead {
    const r = UnitType.METER.convertTo(NavMath.turnRadius(groundspeed, plannedBank(groundspeed, turnAngle)), UnitType.NMILE);
    const tanHalf = Math.tan(turnAngle / 2 * DEG2RAD);
    const uncapped = r * tanHalf;
    const lead = Math.min(uncapped, groundspeed * LEAD_CAP_TIME / SECONDS_PER_HOUR, Math.min(inboundLeg, outboundLeg) / 2);
    return {lead: lead, radius: lead < uncapped ? lead / tanHalf : r};
}

/**
 * #404: the length of a leg, for the cap of the lead at half of it (#612: the leg after the waypoint too), or of a DME arc (#605): the distance between its
 * ends, or for a DME arc the length along the arc in its own direction, an end off the circle counting at its radial
 * @param from the start of the leg; for a Direct To where it was activated
 * @param path the path of the leg: its great circle, or the circle of the DME arc
 * @param to the waypoint at its end
 */
export function legLength(from: LatLonInterface, path: GeoCircle, to: LatLonInterface): NauticalMiles {
    if (path.isGreatCircle()) {
        return UnitType.GA_RADIAN.convertTo(GeoPoint.distance(from, to), UnitType.NMILE);
    }
    path.closest(from, ARC_FROM_CACHE);
    path.closest(to, ARC_TO_CACHE);
    return UnitType.GA_RADIAN.convertTo(path.distanceAlong(ARC_FROM_CACHE, ARC_TO_CACHE, Math.PI), UnitType.NMILE);
}

/** #605: the inside offset of a turn at a DME arc: this part of the arc's length, at most MAX_ARC_TURN_OFFSET (arcTurn) */
const ARC_TURN_OFFSET_PER_LENGTH = 0.2;
const MAX_ARC_TURN_OFFSET: NauticalMiles = 2.0;

/** A smaller change of the course is no turn (the KLN 89 trainer, 2026-12-26, has none below about half a degree) */
export const MIN_TURN_ANGLE: Degrees = 0.5;

/**
 * #605: how far off the arc's circle the waypoint may lie. The published distance of an arc is rounded to a tenth of a mile, and
 * nearly every fix of an arc lies within that (AIRAC 2607). The circle is built from the point of the arc next to the waypoint,
 * so farther off it would miss the straight leg, which leads to the waypoint itself (the design's call)
 */
const MAX_ARC_TURN_FIX_OFF: NauticalMiles = 0.1;

/** #605: the turn between a DME arc and a straight leg, on a circle that touches both */
export interface ArcTurn {
    /**
     * Where the arc's tangent at the point of contact meets the straight leg. The bisector of the turn, at which the
     * waypoint is sequenced, goes through it and not through the waypoint
     */
    corner: GeoPoint;
    /** The course at the start of the turn: the straight leg's, or the arc's tangent at the point of contact */
    inboundDtk: Degrees;
    /** The course at the end of the turn */
    nextDtk: Degrees;
    startOfTurn: GeoPoint;
    endOfTurn: GeoPoint;
    radius: NauticalMiles;
    /**
     * The larger of the turn at the waypoint and the one of the circle, which decides whether the turn is anticipated. In the
     * direction of the arc the circle's is the larger one, and it can exceed 180, where there is no circle
     */
    turnAngle: Degrees;
}

/**
 * #605: the turn onto or off a DME arc (KLN 90B 4-8, 6-18; KLN 89 4-9, 5-25). The unit builds it with the path: it depends on
 * the arc and the size of the turn alone, not on the ground speed or the length of the straight leg (checked in the KLN 89
 * trainer, 2026-12-26, docs/kln89-trainer-record.md: flown at 52 to 239 kt with turns of 30 to 170 degrees, and read in its
 * program). The point ARC_TURN_OFFSET_PER_LENGTH of the arc's length from the fix on the bisector, on the inside of the turn,
 * moved radially onto the arc, is where the circle touches the arc. The trainer also shortens the turn where the circle turns by more
 * than 170 degrees, which only an aircraft slower than about 90 kt could fly; that is not copied (the design's call)
 * @param arc the circle of the arc, in the direction it is flown
 * @param arcLength the length of this arc
 * @param fix the waypoint at the start or the end of the arc, which can lie slightly off its circle (#603)
 * @param straightCourse the course of the straight leg at the waypoint
 * @param side onto the arc at its start, or off it at its end
 * @return null when there is next to no turn, or the waypoint lies too far off the circle
 */
export function arcTurn(arc: GeoCircle, arcLength: NauticalMiles, fix: LatLonInterface, straightCourse: Degrees, side: 'onto' | 'off'): ArcTurn | null {
    const fixOnArc = arc.closest(fix, new GeoPoint(0, 0));
    if (UnitType.GA_RADIAN.convertTo(fixOnArc.distance(fix), UnitType.NMILE) > MAX_ARC_TURN_FIX_OFF) {
        return null;
    }
    const arcCourse = arc.bearingAt(fixOnArc);
    const turn = side === 'onto' ? NavMath.diffAngle(straightCourse, arcCourse) : NavMath.diffAngle(arcCourse, straightCourse);
    const half = Math.abs(turn) / 2 * DEG2RAD;
    if (2 * half < MIN_TURN_ANGLE * DEG2RAD) {
        return null;
    }
    const r = UnitType.GA_RADIAN.convertTo(FlightPathUtils.getTurnRadiusFromCircle(arc), UnitType.NMILE);
    const offset = Math.min(ARC_TURN_OFFSET_PER_LENGTH * arcLength, MAX_ARC_TURN_OFFSET);
    //A turn in the direction of the arc has its inside toward the VOR, a turn against it away from the VOR
    const inward = (turn > 0) === (FlightPathUtils.getTurnDirectionFromCircle(arc) === 'right') ? 1 : -1;
    //The angle at the VOR between the waypoint and the point of contact
    const alpha = Math.atan2(offset * Math.sin(half), r - inward * offset * Math.cos(half));

    const contact = arc.offsetDistanceAlong(fixOnArc, UnitType.NMILE.convertTo(r * alpha, UnitType.GA_RADIAN) * (side === 'onto' ? 1 : -1), new GeoPoint(0, 0), Math.PI);
    const contactCourse = arc.bearingAt(contact);
    const [inboundDtk, nextDtk] = side === 'onto' ? [straightCourse, contactCourse] : [contactCourse, straightCourse];
    const rebuilt = 2 * half + inward * alpha;
    //From the corner to either end of the turn
    const lead = r * Math.sin(alpha) - inward * r * (1 - Math.cos(alpha)) / Math.tan(rebuilt);
    const leadRad = UnitType.NMILE.convertTo(lead, UnitType.GA_RADIAN);
    const corner = contact.copy().offset(side === 'onto' ? NavMath.reciprocateHeading(contactCourse) : contactCourse, leadRad);
    const straightEnd = corner.copy().offset(side === 'onto' ? NavMath.reciprocateHeading(straightCourse) : straightCourse, leadRad);
    return {
        corner, inboundDtk, nextDtk,
        startOfTurn: side === 'onto' ? straightEnd : contact,
        endOfTurn: side === 'onto' ? contact : straightEnd,
        radius: lead / Math.tan(rebuilt / 2),
        turnAngle: Math.max(2 * half, rebuilt) / DEG2RAD,
    };
}

/**
 * The distance along the path from the position to the waypoint: positive before the waypoint, negative past it.
 * Both are projected onto the path first.
 * @param path the leg, directed from its start towards the waypoint
 * @param wpt
 * @param pos
 */
export function alongTrackDistance(path: GeoCircle, wpt: LatLonInterface, pos: LatLonInterface): NauticalMiles {
    path.closest(pos, PROJECTED_CACHE);
    path.closest(wpt, WPT_PROJECTED_CACHE);
    const along = path.distanceAlong(PROJECTED_CACHE, WPT_PROJECTED_CACHE, Math.PI);
    const circumference = path.arcLength(2 * Math.PI);
    //Further than half the circle means the waypoint lies behind us
    const signed = along > circumference / 2 ? along - circumference : along;
    return UnitType.GA_RADIAN.convertTo(signed, UnitType.NMILE);
}

/** The mean of the inbound and the next course: the direction across the bisector of the turn, not normalized */
function meanCourse(inboundDtk: Degrees, nextDtk: Degrees): Degrees {
    return inboundDtk + NavMath.diffAngle(inboundDtk, nextDtk) / 2;
}

/**
 * The signed distance of the position from the bisector of the turn at the waypoint: the great circle through the
 * waypoint, perpendicular to the mean of the inbound and next course. Negative on the inbound side, positive past it.
 * @param wpt
 * @param inboundDtk
 * @param nextDtk
 * @param pos
 */
export function bisectorSide(wpt: LatLonInterface, inboundDtk: Degrees, nextDtk: Degrees, pos: LatLonInterface): NauticalMiles {
    BISECTOR_CACHE.setAsGreatCircle(wpt, NavMath.normalizeHeading(meanCourse(inboundDtk, nextDtk) + 90));
    //GeoCircle.distance is positive away from the circle's center, which is on the left of a great circle's direction
    //of travel. The inbound side is on the right of the line (bearing mean + 90), so the sign flips
    return -UnitType.GA_RADIAN.convertTo(BISECTOR_CACHE.distance(pos), UnitType.NMILE);
}

/**
 * #591: whether the track crosses the bisector of the turn (bisectorSide) from the inbound side to the next leg's, by more
 * than MIN_FORWARD_CROSSING_ANGLE. On the far part of a DME arc the aircraft is past the line, but moves back toward it
 * @param inboundDtk
 * @param nextDtk
 * @param track
 */
export function crossesBisectorForward(inboundDtk: Degrees, nextDtk: Degrees, track: Degrees): boolean {
    return Math.cos((track - meanCourse(inboundDtk, nextDtk)) * DEG2RAD) > Math.sin(MIN_FORWARD_CROSSING_ANGLE * DEG2RAD);
}

/**
 * #591: whether the position lies between the ends of a DME arc leg with more than half of the circle still to fly to its
 * end, where the end lies behind the aircraft (FROM) although it has not been reached. Not past the end or before the
 * start, and never on an arc of 180 degrees or less. The position is projected onto the circle first
 * @param arc the circle of the arc, in the direction it is flown
 * @param from the start of the leg
 * @param to the waypoint at its end
 * @param pos
 */
export function moreThanHalfCircleAhead(arc: GeoCircle, from: LatLonInterface, to: LatLonInterface, pos: LatLonInterface): boolean {
    arc.closest(pos, PROJECTED_CACHE);
    arc.closest(to, WPT_PROJECTED_CACHE);
    //The equality tolerance makes a position at the end 0 and not the whole circle
    return arc.angleAlong(PROJECTED_CACHE, WPT_PROJECTED_CACHE, Math.PI, GeoCircle.ANGULAR_TOLERANCE) > Math.PI
        && isPointOnArcBetween(arc, from, to, PROJECTED_CACHE);
}

/**
 * #591: whether the position lies before the start of a DME arc leg and not past its end: on the part of the circle that the
 * arc leaves out, nearer to the start than to the end along it. The position and the ends are projected onto the circle first
 * @param arc the circle of the arc, in the direction it is flown
 * @param from the start of the leg
 * @param to the waypoint at its end
 * @param pos
 */
export function isBeforeStartOfArc(arc: GeoCircle, from: LatLonInterface, to: LatLonInterface, pos: LatLonInterface): boolean {
    arc.closest(pos, PROJECTED_CACHE);
    arc.closest(from, ARC_FROM_CACHE);
    arc.closest(to, ARC_TO_CACHE);
    //The equality tolerance makes a position at the start 0 and not the whole circle. On the arc the start lies further ahead
    //than the whole part left out
    const toStart = arc.angleAlong(PROJECTED_CACHE, ARC_FROM_CACHE, Math.PI, GeoCircle.ANGULAR_TOLERANCE);
    return toStart > 0 && toStart < arc.angleAlong(ARC_TO_CACHE, ARC_FROM_CACHE, Math.PI) / 2;
}

/**
 * The distance from the position to the leg from to: the perpendicular distance while the foot of the perpendicular
 * lies between the ends, otherwise the distance to from. The measure of the off-leg sequencing
 * (NavCalculator.tickOffLeg), which compares the active and the next leg: there it gives the same sequencing point as
 * segmentDistanceToNearerEnd, since past the abeam line both legs tie at the waypoint and that check sequences on a
 * tie. The leg search measures to the nearer end instead (#554).
 * @param from
 * @param to
 * @param arc the circle of a DME arc leg, or undefined for a great circle leg
 * @param pos
 */
export function segmentDistance(from: LatLonInterface, to: LatLonInterface, arc: GeoCircle | undefined, pos: LatLonInterface): NauticalMiles {
    return legDistance(from, to, arc, pos, false);
}

/**
 * The distance from the position to the leg from to, as segmentDistance, but to the nearer end where the foot of the
 * perpendicular lies outside the leg. The leg search of ActiveWaypoint (findClosestLegIdx, #554) and its edit check
 * (isClosestLeg, #551) measure so: past the last waypoint the KLN 89 activated the last leg, where the distance to its
 * from waypoint would have picked another (checked in the KLN 89 trainer, 2026-11-30, 7 runs). On the abeam plan, past
 * the active waypoint's abeam line on the outside of the turn, the inbound leg and the next leg are then both as far as
 * the waypoint, a tie, and an edit of FPL 0 kept the active waypoint (checked in the KLN 89 trainer, 2026-11-29, 6
 * runs); measured to the from end, the inbound leg would be far away
 * @param from
 * @param to
 * @param arc the circle of a DME arc leg, or undefined for a great circle leg
 * @param pos
 */
export function segmentDistanceToNearerEnd(from: LatLonInterface, to: LatLonInterface, arc: GeoCircle | undefined, pos: LatLonInterface): NauticalMiles {
    return legDistance(from, to, arc, pos, true);
}

function legDistance(from: LatLonInterface, to: LatLonInterface, arc: GeoCircle | undefined, pos: LatLonInterface, toNearerEnd: boolean): NauticalMiles {
    FROM_GEOPOINT_CACHE.set(from);
    let circle: GeoCircle;
    if (arc === undefined) {
        GREAT_CIRCLE_CACHE.setAsGreatCircle(from, to);
        circle = GREAT_CIRCLE_CACHE;
    } else {
        circle = arc;
    }
    circle.closest(pos, PROJECTED_CACHE);

    const between = arc === undefined
        ? isPointOnCircleBetween(FROM_GEOPOINT_CACHE, to, PROJECTED_CACHE)
        : isPointOnArcBetween(circle, from, to, PROJECTED_CACHE);
    //The closest point is not between from and to, so the distance between the position and from (or the nearer end) is
    //used instead
    let distance: number;
    if (between) {
        distance = PROJECTED_CACHE.distance(pos);
    } else if (toNearerEnd) {
        distance = Math.min(FROM_GEOPOINT_CACHE.distance(pos), PROJECTED_CACHE.set(to).distance(pos));
    } else {
        distance = FROM_GEOPOINT_CACHE.distance(pos);
    }
    return UnitType.GA_RADIAN.convertTo(distance, UnitType.NMILE);
}

/**
 * Checks if the point is located between from and to. All points must be located on the same great circle
 * @param from
 * @param to
 * @param pointToCheck
 */
function isPointOnCircleBetween(from: GeoPoint, to: LatLonInterface, pointToCheck: GeoPoint): boolean {
    const distFromTo = from.distance(to);
    const distPointFrom = pointToCheck.distance(from);
    const distPointTo = pointToCheck.distance(to);
    //If the distance between A & C and B & C is the same as A & B, then C lies between A & B, otherwise it is outside
    return distPointFrom + distPointTo <= distFromTo + GeoCircle.ANGULAR_TOLERANCE;
}

/**
 * #121: checks if a point of a DME arc lies between from and to, by the angle along the arc's circle in its own
 * direction. The chord test of isPointOnCircleBetween needs a great circle; the ends need not lie exactly on the
 * arc's circle, so they are projected onto it first
 */
function isPointOnArcBetween(circle: GeoCircle, from: LatLonInterface, to: LatLonInterface, pointToCheck: GeoPoint): boolean {
    circle.closest(from, ARC_FROM_CACHE);
    circle.closest(to, ARC_TO_CACHE);
    return circle.angleAlong(ARC_FROM_CACHE, pointToCheck, Math.PI) <= circle.angleAlong(ARC_FROM_CACHE, ARC_TO_CACHE, Math.PI) + GeoCircle.ANGULAR_TOLERANCE;
}
