import {GeoPoint, LatLonInterface, MapProjection, UnitType} from "@microsoft/msfs-sdk";
import {NAV4_RANGES_NM} from "./MapRanges";
import {AutoRangeMap} from "@klncore/map/AutoRange";
import type {Nav4Orientation} from "../settings/KLN89BUserSettings";

/** The size of NAV 4's map in pixels (the KLN 89 trainer, 2026-12-08; design of session 12, section 8.1) */
export const NAV4_WIDTH = 112;
export const NAV4_HEIGHT = 40;

/**
 * Whether the aircraft stands low on the map, so that more of the map lies ahead: DTK up, TK up and HDG up, but not in OBS
 * mode, where it stands in the middle in every orientation (the KLN 89 trainer, 2027-01-01, #738; figures 6-20 and 6-22 of
 * the KLN 90B's guide show the same)
 */
export function isAircraftLow(orientation: Nav4Orientation, isObsMode: boolean): boolean {
    return orientation !== 'N' && !isObsMode;
}

/** The aircraft's pixel [column, row]: in the middle of the map's rows, or low (the trainer) */
export function aircraftPixel(isLow: boolean): [number, number] {
    return isLow ? [56, 29] : [56, 20];
}

/** The pixels of the range R, from the aircraft to the top edge: the same horizontally and vertically */
export function pixelsPerRange(isLow: boolean): 20 | 29 {
    return isLow ? 29 : 20;
}

/**
 * Sets the SDK projection so that a point at the range due north lies `pixelsPerRange` rows above the aircraft pixel, and
 * due east as many columns to the right (the map turned by `upTrue`). The SDK measures the
 * range from the top to the bottom edge of the map by default, NAV4_HEIGHT pixels, and the target's offset is relative to
 * the map's middle: whole pixels, as the KLN 90B's drawing has them.
 * @param projection A projection of NAV4_WIDTH by NAV4_HEIGHT pixels
 * @param center The aircraft
 * @param rangeNm The range R in NM
 * @param isLow Whether the aircraft stands low on the map
 * @param upTrue The true direction that points up, 0 north up
 */
export function nav4Projection(projection: MapProjection, center: LatLonInterface, rangeNm: number, isLow: boolean, upTrue: number): void {
    const [column, row] = aircraftPixel(isLow);
    const offset = new Float64Array(2);
    offset[0] = column - NAV4_WIDTH / 2;
    offset[1] = row - NAV4_HEIGHT / 2;
    projection.set({
        target: new GeoPoint(center.lat, center.lon),
        targetProjectedOffset: offset,
        range: UnitType.NMILE.convertTo(rangeNm, UnitType.GA_RADIAN) * NAV4_HEIGHT / pixelsPerRange(isLow),
        rotation: -upTrue * (Math.PI / 180),
    });
}

/** The map as AUTO measures in it (`chooseAutoRange`): from the aircraft to the top and to the side edges */
export function nav4AutoRangeMap(isLow: boolean): AutoRangeMap {
    return isLow ? AUTO_MAP_LOW : AUTO_MAP_MIDDLE;
}

const AUTO_MAP_MIDDLE: AutoRangeMap = {
    ranges: NAV4_RANGES_NM, pixelsToTop: pixelsPerRange(false), pixelsToSide: aircraftPixel(false)[0], isAircraftLow: false,
};
const AUTO_MAP_LOW: AutoRangeMap = {
    ranges: NAV4_RANGES_NM, pixelsToTop: pixelsPerRange(true), pixelsToSide: aircraftPixel(true)[0], isAircraftLow: true,
};
