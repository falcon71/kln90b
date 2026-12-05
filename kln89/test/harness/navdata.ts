import {Facility, ICAO, VorType} from '@microsoft/msfs-sdk';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';

/** Degrees and minutes as decimal degrees: dm(43, 7.01) is N 43 07.01' (negate for south and west) */
function dm(degrees: number, minutes: number): number {
    return degrees + minutes / 60;
}

/**
 * The test database of the waypoint pages: the names the tests of the KLN 89's waypoint pages use. HOME (pages.ts) is
 * N 47 E 8. Add to it rather than building facilities in a test.
 *
 * - The VORs of the database in their scan order: BAE, BAL, BZ, KLO, TRA, ZUE. KLO is the nearest VOR to HOME.
 * - A localizer ILS and a TACAN TAC lie nearer to HOME than KLO, but no VOR page and no nearest VOR may find them
 *   (DatabaseVor.isInDatabase, the filter of NearestVor).
 * - The NDB BZ twice: the one in region LS is the nearer to HOME, the one in ED the farther.
 * - The intersection BADAN lies near KLO, with TRA the second nearest VOR; ADAME lies near TRA. 02OBK is the first
 *   entry of the intersection list.
 * - The variation of a VOR is given as the sim stores it, west positive (VorOptions.magneticVariation).
 * - The NDB KLO, far from HOME in region LW (the KLN 89's own abbreviation MCD), shares its ident with the VOR.
 * - duplicateWaypoints() adds the five DUP of the Duplicate Waypoint page's scrolling; they are kept apart, because a
 *   VOR and an intersection more would change the scans and the matches the tests of the waypoint pages rely on.
 */
export function testDatabase(): Facility[] {
    return [
        vor('BAE', dm(43, 7.01), -dm(88, 17.06), {frequencyMHz: 116.40, magneticVariation: -2, name: 'BADGER'}),
        vor('BAL', 47.6, 7.15, {frequencyMHz: 113.20, region: 'LF', name: 'BALE'}),
        vor('BZ', 46.46, 11.33, {frequencyMHz: 112.50, region: 'LI', name: 'BOLZANO'}),
        vor('KLO', dm(47, 27.42), dm(8, 32.73), {frequencyMHz: 114.85, magneticVariation: -3, region: 'LS', name: 'KLOTEN'}),
        vor('TRA', dm(47, 41.37), dm(8, 26.22), {frequencyMHz: 114.30, magneticVariation: 2, region: 'LS', name: 'TRASADINGEN'}),
        vor('ZUE', 47.59, 8.82, {frequencyMHz: 110.05, region: 'LS', name: 'ZURICH EAST'}),
        vor('ILS', 47.02, 8.01, {frequencyMHz: 109.90, region: 'LS', type: VorType.ILS}),
        vor('TAC', 47.01, 8.02, {frequencyMHz: 108.00, region: 'LS', type: VorType.TACAN}),

        ndb('AIG', 45.15, -89.11, {frequencyKHz: 347, name: 'ANTIGO'}),
        ndb('BZ', 46.9, 7.6, {frequencyKHz: 330, region: 'LS'}),
        ndb('BZ', 48.6, 10.2, {frequencyKHz: 392, region: 'ED'}),
        ndb('9A', 40.1, -100.2, {frequencyKHz: 278}),
        ndb('KLO', 41.95, 21.6, {frequencyKHz: 375, region: 'LW'}),

        intersection('02OBK', 41.9, -87.9),
        intersection('ADAME', 47.72, 8.40, {region: 'LS'}),
        intersection('BADAN', 47.50, 8.45, {region: 'LS'}),
        intersection('BURNT', 43.5, -88.0),
        intersection('BV1', 44.0, -88.5),
        intersection('CANNE', 43.55, 7.0, {region: 'LF'}),

        airport('KAIG', 45.15, -89.11, {name: 'LANGLADE CO', city: 'ANTIGO'}),
    ];
}

/**
 * Five waypoints DUP, one of each type, north of HOME and nearest to it first: the user waypoint (whose facility names
 * the region LS, so that only its type blanks its area), the VOR (LS), the NDB (LF), the intersection and the airport
 * (both ED). Add them to testDatabase()
 */
export function duplicateWaypoints(): Facility[] {
    return [
        userWaypoint(intersection('DUP', 50.0, 8.0, {region: 'LS'})),
        vor('DUP', 50.5, 8.0, {frequencyMHz: 111.00, region: 'LS'}),
        ndb('DUP', 51.0, 8.0, {frequencyKHz: 300, region: 'LF'}),
        intersection('DUP', 51.5, 8.0, {region: 'ED'}),
        airport('DUP', 52.0, 8.0, {region: 'ED'}),
    ];
}

/** The facility as a user waypoint (region XX of its ICAO); its own region field stays */
function userWaypoint<T extends Facility>(facility: T): T {
    const icaoStruct = ICAO.value(facility.icaoStruct.type, 'XX', '', facility.icaoStruct.ident);
    return {...facility, icaoStruct, icao: ICAO.valueToStringV1(icaoStruct)};
}
