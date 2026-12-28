import {VorFacility} from '@microsoft/msfs-sdk';

// Spherical geometry written here and not taken from the SDK, so that a test of a bearing, a distance or a placed
// waypoint does not move with a bug of the code under test

const D = '\u00B0';
const RAD = Math.PI / 180;

/** A position in degrees, north and east positive */
export interface Position {
    lat: number;
    lon: number;
}

/** A reference of INT 2 or USR 2: its position and its variation, east positive */
export interface Reference extends Position {
    eastVariation: number;
}

/** The sim's earth, 6378100 m, in NM: the radius of the SDK's great circle radians (UnitType.GA_RADIAN) */
export const SIM_EARTH_NM = 6378100 / 1852;

/** The position of a facility, or of anything else with a latitude and a longitude */
export function positionOf(facility: { lat: number, lon: number }): Position {
    return {lat: facility.lat, lon: facility.lon};
}

/**
 * Great circle bearing and distance, by the haversine and the forward azimuth formulas. The earth is the sphere of
 * 3440.065 NM radius unless one is given
 */
export function fromTo(from: Position, to: Position, radiusNm = 3440.065): { bearing: number, nm: number } {
    const p1 = from.lat * RAD;
    const p2 = to.lat * RAD;
    const dl = (to.lon - from.lon) * RAD;
    const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    const nm = 2 * radiusNm * Math.asin(Math.sqrt(a));
    const y = Math.sin(dl) * Math.cos(p2);
    const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return {bearing: (Math.atan2(y, x) / RAD + 360) % 360, nm};
}

/** The great circle distance in NM on the sim's earth */
export function simNm(a: Position, b: Position): number {
    return fromTo(a, b, SIM_EARTH_NM).nm;
}

/**
 * The point at the true bearing and the distance from a position on the great circle, by the direct formula on the
 * sphere of the given radius (the sim's earth unless one is given)
 */
export function destination(from: Position, bearingTrue: number, nm: number, radiusNm = SIM_EARTH_NM): Position {
    const p1 = from.lat * RAD;
    const l1 = from.lon * RAD;
    const t = bearingTrue * RAD;
    const d = nm / radiusNm;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(t));
    const l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return {lat: p2 / RAD, lon: ((l2 / RAD + 540) % 360) - 180};
}

/**
 * Rows 2 to 4 of INT 2 and USR 2 for a waypoint seen from a reference: the reference's ident, the true radial minus
 * the east variation, and the distance in the unit given
 */
export function expectedRows(reference: Reference, name: string, to: Position, unit = 'nm', radiusNm?: number): string[] {
    const {bearing, nm} = fromTo(reference, to, radiusNm);
    const radial = (((bearing - reference.eastVariation) % 360) + 360) % 360;
    const distance = unit === 'km' ? nm * 1.852 : nm;
    return [
        ` Ref:    ${name.padEnd(5, ' ')}  `,
        ` Rad:   ${radial.toFixed(1).padStart(5, ' ')}${D}  `,
        ` Dis:  ${distance.toFixed(1).padStart(5, ' ')}${unit}  `,
    ];
}

/** A search for the nearest VOR whose answers a test gives by hand */
export interface HeldReferenceSearch {
    lat: number;
    lon: number;
    answer: (vor: VorFacility | null) => void;
}

/** Replaces the unit's search for the nearest VOR by one whose answers the test gives, in the order it chooses */
export function heldReferenceSearches(props: { nearestVor: { find(lat: number, lon: number): Promise<VorFacility | null> } }): HeldReferenceSearch[] {
    const calls: HeldReferenceSearch[] = [];
    props.nearestVor.find = (lat, lon) => new Promise(resolve => calls.push({lat, lon, answer: resolve}));
    return calls;
}
