import {courseDeg, distanceNm, EARTH_RADIUS_NM, finalCourseDeg, LatLon, pointBefore, pointFrom} from '@klncore/testing/navdata/geometry';

export {courseDeg, distanceNm, EARTH_RADIUS_NM, finalCourseDeg, pointBefore, pointFrom};
export type {LatLon};

const RAD = Math.PI / 180;

export function norm360(deg: number): number {
    return ((deg % 360) + 360) % 360;
}

/** a - b, signed, in (-180, 180] */
export function angleDiff(a: number, b: number): number {
    const d = ((a - b) % 360 + 540) % 360 - 180;
    return d === -180 ? 180 : d;
}

/** |a - b| in degrees, 0 to 180; a null course (no DTK) counts as 180, the farthest it can be */
export function angleBetween(a: number | null, b: number): number {
    return a === null ? 180 : Math.abs(angleDiff(a, b));
}

/**
 * The signed cross-track distance in NM of `position` from the great circle that passes through `through` on the true
 * course `courseTrue` there, positive right of the course. Textbook spherical cross-track: asin(sin(d13) sin(b13 - c)),
 * with d13 the angular distance and b13 the initial course from `through` to `position`. The whole great circle counts,
 * not only the part ahead of `through`, so a position behind it is measured the same way.
 */
export function crossTrackNm(position: LatLon, through: LatLon, courseTrue: number): number {
    const d13 = distanceNm(through, position) / EARTH_RADIUS_NM;
    const b13 = courseDeg(through, position);
    return EARTH_RADIUS_NM * Math.asin(Math.sin(d13) * Math.sin((b13 - courseTrue) * RAD));
}
