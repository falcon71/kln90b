import {GeoPoint, LatLonInterface, MapProjection, UnitType} from "@microsoft/msfs-sdk";
import {NAV4_RANGES_NM} from "./MapRanges";
import type {Nav4Orientation} from "../settings/KLN89BUserSettings";

/** The size of NAV 4's map in pixels (the KLN 89 trainer, 2026-12-08; design of session 12, section 8.1) */
export const NAV4_WIDTH = 112;
export const NAV4_HEIGHT = 40;

/**
 * The aircraft's pixel [column, row]: north up in the middle of the map's rows, DTK up and TK up lower, so that more of
 * the map lies ahead (the trainer)
 */
export function aircraftPixel(orientation: Nav4Orientation): [number, number] {
    return orientation === 'N' ? [56, 20] : [56, 29];
}

/** The pixels of the range R, from the aircraft to the top edge: the same horizontally and vertically */
export function pixelsPerRange(orientation: Nav4Orientation): 20 | 29 {
    return orientation === 'N' ? 20 : 29;
}

/**
 * Sets the SDK projection so that a point at the range due north lies `pixelsPerRange` rows above the aircraft pixel, and
 * due east as many columns to the right (the map rotated by `rotationTrue` for DTK up and TK up). The SDK measures the
 * range from the top to the bottom edge of the map by default, NAV4_HEIGHT pixels, and the target's offset is relative to
 * the map's middle: whole pixels, as the KLN 90B's drawing has them.
 * @param projection A projection of NAV4_WIDTH by NAV4_HEIGHT pixels
 * @param center The aircraft
 * @param rangeNm The range R in NM
 * @param orientation
 * @param rotationTrue The true desired track or true track that points up in DTK up and TK up; ignored north up
 */
export function nav4Projection(projection: MapProjection, center: LatLonInterface, rangeNm: number, orientation: Nav4Orientation, rotationTrue: number): void {
    const [column, row] = aircraftPixel(orientation);
    const offset = new Float64Array(2);
    offset[0] = column - NAV4_WIDTH / 2;
    offset[1] = row - NAV4_HEIGHT / 2;
    projection.set({
        target: new GeoPoint(center.lat, center.lon),
        targetProjectedOffset: offset,
        range: UnitType.NMILE.convertTo(rangeNm, UnitType.GA_RADIAN) * NAV4_HEIGHT / pixelsPerRange(orientation),
        rotation: orientation === 'N' ? 0 : -rotationTrue * (Math.PI / 180),
    });
}

/** How far a waypoint may lie from the aircraft in units of the range R: horizontally and vertically */
interface Box {
    h: number;
    v: number;
}

/** The box a range is chosen by (the trainer: 2.15 horizontally; the vertical is a call of the design) */
const CHOOSE_BOX: Box = {h: 2.15, v: 0.9};
/** The box a range is kept by, a little wider (the trainer: held at 2.6 horizontally; the value and the vertical are calls) */
const KEEP_BOX: Box = {h: 2.6, v: 1};
/** The range AUTO starts with, before anything is active (a call of the design) */
const FIRST_RANGE = 10;

function fits(range: number, box: Box, points: readonly [number, number][]): boolean {
    for (const point of points) {
        if (Math.abs(point[0]) > box.h * range || Math.abs(point[1]) > box.v * range) {
            return false;
        }
    }
    return true;
}

/**
 * The range AUTO uses: the smallest of the list at which every point lies in the choose-box, but the current range while
 * it still fits the keep-box and no smaller range was chosen, so that a range is left upward only past the keep-box and
 * downward as soon as a smaller one fits
 * @param points The offsets in NM of the active and the next waypoint, right and up in the current orientation
 * @param current The range AUTO used before, null for none
 * @returns The range in NM; with no point the current one, else 10; at most 500
 */
export function chooseAutoRange(points: readonly [number, number][], current: number | null): number {
    if (points.length === 0) {
        return current ?? FIRST_RANGE;
    }
    let chosen = NAV4_RANGES_NM[NAV4_RANGES_NM.length - 1];
    for (const range of NAV4_RANGES_NM) {
        if (fits(range, CHOOSE_BOX, points)) {
            chosen = range;
            break;
        }
    }
    if (current !== null && chosen >= current && fits(current, KEEP_BOX, points)) {
        return current;
    }
    return chosen;
}
