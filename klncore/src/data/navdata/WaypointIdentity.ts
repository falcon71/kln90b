import {ICAO, IcaoType, IcaoValue} from "@microsoft/msfs-sdk";
import {isUserWaypointIcao} from "./IcaoBuilder";

/**
 * The identity of a waypoint, for every comparison of ICAOs in the units (#564).
 *
 * The SDK compares airports without their region, because one database airport arrives with an empty region (an
 * ident search, the EFB's route) and with its own (`K1`, `K7`) from a load or a nearest search (sim, 2026-12-13,
 * #430). The unit's user airport is also an airport, with the user region (`XX`, or `XY` for a temporary one), which
 * the sim never returns. The SDK's rule makes it the same waypoint as a database airport of its ident, so a waypoint
 * entry could never offer the duplicate page (KLN 90B 3-15, KLN 89 3-15..3-16) and the APT page could not scan from
 * one to the other. Here the user region counts and every other region of an airport still does not. Every other
 * type keeps the SDK's rule, which compares the region.
 */

/** The user region of an ICAO: its region if it is a user or temporary waypoint, otherwise none */
function userRegion(icao: IcaoValue): string {
    return isUserWaypointIcao(icao) ? icao.region : '';
}

function isUserAirport(icao: IcaoValue): boolean {
    return icao.type === IcaoType.Airport && isUserWaypointIcao(icao);
}

/** Whether both ICAOs name one waypoint. Use this instead of `ICAO.valueEquals`. */
export function sameWaypoint(a: IcaoValue, b: IcaoValue): boolean {
    return ICAO.valueEquals(a, b) && userRegion(a) === userRegion(b);
}

/**
 * A key for maps and sets: equal for the ICAOs of one waypoint. Use this instead of `ICAO.getUid`. It reads the
 * SDK's uid and never writes `__cachedUid`, which the SDK reads.
 */
export function waypointKey(icao: IcaoValue): string {
    const uid = ICAO.getUid(icao);
    return isUserAirport(icao) ? uid + '\n' + icao.region : uid;
}

/**
 * The order of two ICAOs of one ident: 0 for one waypoint, the database airport before the user airport, and
 * otherwise by the ICAO's string (the scan list's order before #564).
 */
export function compareWaypointsOfOneIdent(a: IcaoValue, b: IcaoValue): number {
    if (sameWaypoint(a, b)) {
        return 0;
    }
    if (a.type === IcaoType.Airport && b.type === IcaoType.Airport) {
        const aUser = isUserWaypointIcao(a);
        const bUser = isUserWaypointIcao(b);
        if (aUser !== bUser) {
            return aUser ? 1 : -1;
        }
    }
    return ICAO.valueToStringV2(a).localeCompare(ICAO.valueToStringV2(b));
}
