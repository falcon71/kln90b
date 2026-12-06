import {Facility, ICAO, IcaoValue} from "@microsoft/msfs-sdk";

export const TEMPORARY_WAYPOINT = 'XY';
export const USER_WAYPOINT = 'XX';

/** Whether the ICAO is that of a user or a temporary waypoint, which the unit's repository holds and the sim's database does not */
export function isUserWaypointIcao(icao: IcaoValue): boolean {
    return icao.region === USER_WAYPOINT || icao.region === TEMPORARY_WAYPOINT;
}

export function isUserWaypoint(fac: Facility): boolean {
    return isUserWaypointIcao(fac.icaoStruct);
}

/**
 * @deprecated use buildIcaoStruct
 * @param type
 * @param region
 * @param ident
 */
export function buildIcao(type: 'A' | 'W' | 'V' | 'N' | 'U', region: string, ident: string): string {
    return buildIcaoWithAirport(type, region, '    ', ident);
}

/**
 * @deprecated use buildIcaoStructWithAirport
 * @param type
 * @param region
 * @param airport
 * @param ident
 */
export function buildIcaoWithAirport(type: 'A' | 'W' | 'V' | 'N' | 'U', region: string, airport: string, ident: string): string {
    return type + region + airport + ident.padEnd(5, " ");
}

export function buildIcaoStruct(type: 'A' | 'W' | 'V' | 'N' | 'U', region: string, ident: string): IcaoValue {
    return buildIcaoStructWithAirport(type, region, '', ident);
}

export function buildIcaoStructIdentOnly(ident: string): IcaoValue {
    return buildIcaoStructWithAirport('', '', '', ident);
}

export function buildIcaoStructWithAirport(type: 'A' | 'W' | 'V' | 'N' | 'U' | '', region: string, airport: string, ident: string): IcaoValue {
    return ICAO.value(type, region, airport, ident);
}

/**
 * A terminal intersection (KLN 90B 6-5): a fix tied to one airport, which the sim keeps in the airport field of its ICAO
 */
export function isTerminalIntersection(icao: IcaoValue): boolean {
    return icao.type === 'W' && icao.airport.trim() !== '';
}

const DIGIT = /[0-9]/;

/**
 * A terminal intersection with a coded ident, one with a digit in it (CF12, MA12, D104U). The KLN 89 trainer finds none
 * of them by its ident, but finds the named terminal fixes (PEENA) and the en-route D104G (checks of 2026-11-26 and
 * 2026-11-28, #542). KLN 90B 3-50 has the INT pages hold the named intersections, and KLN 90B 6-5 describes terminal waypoints as
 * points without a normal name
 */
export function isCodedTerminalIntersection(icao: IcaoValue): boolean {
    return isTerminalIntersection(icao) && DIGIT.test(icao.ident);
}
