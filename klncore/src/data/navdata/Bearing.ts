import {GeoPoint, LatLonInterface} from "@microsoft/msfs-sdk";
import {Degrees} from "../Units";

const FROM_CACHE = new GeoPoint(0, 0);

/**
 * The initial bearing from one point to another, degrees true. Null where the SDK has none and gives NaN: for two points
 * at the same position (within about 1e-14 rad) and for antipodal points there is no unique great circle between them.
 * A NaN would show as a blank instead of the dashes of a missing value (#426)
 */
export function bearingBetween(from: LatLonInterface, to: LatLonInterface): Degrees | null {
    const bearing = FROM_CACHE.set(from).bearingTo(to);
    return isNaN(bearing) ? null : bearing;
}

/**
 * Rounds a bearing to the given decimals and wraps it into [0, 360): north is 000, never 360 (checked in the KLN 89
 * trainer, 2026-10-07 and 2026-10-08, #263). Round first and format after, so the format never rounds up to 360.
 * @param value a bearing in [0, 360)
 * @param decimals 0 for whole degrees, 1 for tenths
 */
export function roundBearing(value: Degrees, decimals: number = 0): Degrees {
    const factor = Math.pow(10, decimals);
    const rounded = Math.round(value * factor) / factor;
    return rounded >= 360 ? rounded - 360 : rounded;
}
