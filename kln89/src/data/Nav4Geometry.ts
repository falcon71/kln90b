import {GeoPoint, LatLonInterface, MapProjection, UnitType} from "@microsoft/msfs-sdk";
import {NAV4_RANGES_NM} from "./MapRanges";
import {AutoRangeMap} from "@klncore/map/AutoRange";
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

/** The map in an orientation as AUTO measures in it (`chooseAutoRange`): from the aircraft to the top and to the side edges */
export function nav4AutoRangeMap(orientation: Nav4Orientation): AutoRangeMap {
    return orientation === 'N' ? AUTO_MAP_NORTH_UP : AUTO_MAP_LOW;
}

const AUTO_MAP_NORTH_UP: AutoRangeMap = {
    ranges: NAV4_RANGES_NM, pixelsToTop: pixelsPerRange('N'), pixelsToSide: aircraftPixel('N')[0], isAircraftLow: false,
};
const AUTO_MAP_LOW: AutoRangeMap = {
    ranges: NAV4_RANGES_NM, pixelsToTop: pixelsPerRange('TK'), pixelsToSide: aircraftPixel('TK')[0], isAircraftLow: true,
};
