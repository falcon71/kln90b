import {GeoPointInterface, LatLonInterface, UnitType} from "@microsoft/msfs-sdk";
import {Degrees, NauticalMiles} from "../data/Units";

/**
 * The range that the map scale AUTO uses (KLN 90B 3-36, KLN 89 3-42: the smallest one that displays the active waypoint and
 * the one after it). The rule is that of the KLN 89 trainer's program, read and compared with the range it showed at some
 * hundred places around the waypoint in every orientation (2027-01-01, #662, docs/kln89-trainer-record.md). The KLN 90B's
 * guide says the same about AUTO and nothing beyond it, so both units use it
 */

/** The map whose range is chosen */
export interface AutoRangeMap {
    /** The ranges of the map scale, ascending */
    readonly ranges: readonly NauticalMiles[];
    /** The pixels from the aircraft to the top edge, which are the range */
    readonly pixelsToTop: number;
    /** The pixels from the aircraft to either side edge */
    readonly pixelsToSide: number;
    /** Whether the aircraft stands in the lower part of the map, so that little of it lies behind */
    readonly isAircraftLow: boolean;
}

/** What the unit does while the range is chosen */
export interface AutoRangeMode {
    /** An OBS mode */
    readonly obs: boolean;
    /** Approach arm or approach active */
    readonly approach: boolean;
}

/** An offset behind an aircraft that stands low on the map counts this many times */
const BEHIND_FACTOR = 4;
/** The margin to the side edges, where a label needs its room */
const SIDE_MARGIN = 1.15;
/** An OBS mode takes a larger range */
const OBS_FACTOR = 1.3;
/** A larger range is taken once this much more than the present one is needed */
const LARGER_FROM = 1.1;
/** A smaller range is taken once this part of the next smaller one is enough */
const SMALLER_FROM = 0.87;
/** The largest range that is chosen in the approach modes; a larger one from before can be held a while longer */
const APPROACH_MAX: NauticalMiles = 30;

/**
 * The range that shows the points, in whole pixels of the map at the present range as the program computes it, so that the
 * steps fall where they do in the trainer. A point farther away than the largest range reaches is not counted
 * @returns null without a point that counts
 */
function neededRange(points: readonly (readonly [number, number])[], range: NauticalMiles, map: AutoRangeMap, obs: boolean): NauticalMiles | null {
    const pixelsPerNm = map.pixelsToTop / range;
    const sideFactor = map.pixelsToTop / map.pixelsToSide;
    const reach = map.ranges[map.ranges.length - 1] * pixelsPerNm;
    const verticalReach = Math.round(reach);
    const sideReach = Math.round(reach / sideFactor);

    let side = -1;
    let vertical = -1;
    for (const point of points) {
        const pointSide = Math.round(Math.abs(point[0]) * pixelsPerNm);
        const pointVertical = Math.round(Math.abs(point[1]) * pixelsPerNm) * (map.isAircraftLow && point[1] < 0 ? BEHIND_FACTOR : 1);
        if (pointSide <= sideReach && pointVertical <= verticalReach) {
            side = Math.max(side, pointSide);
            vertical = Math.max(vertical, pointVertical);
        }
    }
    if (side < 0) {
        return null;
    }
    return Math.max(Math.round(side * sideFactor * SIDE_MARGIN), vertical) / pixelsPerNm * (obs ? OBS_FACTOR : 1);
}

/** The index of the range after one drawing of the map. `isAnew`: a smaller range that fits is taken without SMALLER_FROM */
function nextIndex(points: readonly (readonly [number, number])[], current: number, isAnew: boolean, map: AutoRangeMap, mode: AutoRangeMode): number {
    const ranges = map.ranges;
    const last = ranges.length - 1;
    const needed = neededRange(points, ranges[current], map, mode.obs);
    if (needed === null) {
        return last;
    }
    let chosen = 0;
    while (chosen < last && ranges[chosen] <= needed) {
        chosen++;
    }
    if (mode.approach && ranges[chosen] > APPROACH_MAX) {
        while (chosen > 0 && ranges[chosen] > APPROACH_MAX) {
            chosen--;
        }
        return chosen;
    }
    if (chosen > current) {
        return needed > LARGER_FROM * ranges[current] ? chosen : current;
    }
    if (chosen < current) {
        return isAnew || needed < SMALLER_FROM * ranges[current - 1] ? chosen : current;
    }
    return current;
}

/** The offset of a waypoint from the aircraft in NM, right and up on a map with the true direction `up` at its top */
export function offsetFromAircraft(aircraft: GeoPointInterface, wpt: LatLonInterface, up: Degrees): [NauticalMiles, NauticalMiles] {
    const bearing = aircraft.bearingTo(wpt);
    if (Number.isNaN(bearing)) {
        return [0, 0]; //Exactly on the waypoint
    }
    const nm = UnitType.GA_RADIAN.convertTo(aircraft.distance(wpt), UnitType.NMILE);
    const angle = (bearing - up) * Math.PI / 180;
    return [nm * Math.sin(angle), nm * Math.cos(angle)];
}

/**
 * The range AUTO uses. The trainer comes to it over some drawings of the map, a second each, because it measures in pixels
 * of the range that shows; here it is settled at once (a call). Without a range before it starts from the smallest one, in
 * which a pixel is the least distance, so that no coarse first step is kept (a call; the trainer starts from the largest).
 *
 * A larger range comes only once LARGER_FROM of the present one is needed, so a waypoint can stand up to a tenth of the range beyond
 * the top or the bottom edge until then, as in the trainer
 * @param points The offsets in NM of the active waypoint and the one after it, right and up in the map's orientation
 * @param current The range AUTO used before, null for none
 * @param isAnew Whether the map shows anew: its page was left and comes back, AUTO was chosen or the orientation was changed. The range
 *               is then not held against a smaller one that fits (the trainer, 2027-01-01)
 */
export function chooseAutoRange(points: readonly (readonly [number, number])[], current: NauticalMiles | null, map: AutoRangeMap, mode: AutoRangeMode, isAnew: boolean = false): NauticalMiles {
    let index = current === null ? 0 : Math.max(map.ranges.indexOf(current), 0);
    //Bounded, should two ranges ever lead to each other
    for (let i = 0; i < map.ranges.length; i++) {
        const next = nextIndex(points, index, isAnew && i === 0, map, mode);
        if (next === index) {
            break;
        }
        index = next;
    }
    return map.ranges[index];
}
