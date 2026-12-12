import {ICAO, UserFacility, UserFacilityType} from "@microsoft/msfs-sdk";
import {KLNFacilityRepository} from "@klncore/data/navdata/KLNFacilityRepository";
import {buildIcaoStruct, USER_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";
import type {PageProps} from "../pages/Page";
import {ScratchpadMessage, showScratchpad} from "../controls/StatusColumn";

/**
 * The creation and the move of a user waypoint that the USR pages and the Save page of NAV 2 share (design of session 8b,
 * section 8.2), and the default ident of the Save page.
 */

/** The scratchpad message of a creation in a full user data base (appendix C) */
export const USR_DB_FULL: ScratchpadMessage = ['USR DB', 'Full'];
/** The message of the error KLNFacilityRepository.add throws when it holds its limit of user waypoints */
const REPOSITORY_FULL = 'Repository is full';
/** The highest number of the Save page's default idents, USR01 to USR99 */
const HIGHEST_USR_NUMBER = 99;

/** The ICAO of the user waypoint of the ident: type U, region USER_WAYPOINT, which names only user waypoints */
function userWaypointIcao(ident: string) {
    return buildIcaoStruct('U', USER_WAYPOINT, ident.trim());
}

/**
 * The user waypoint of the ident the repository holds, or null. Another type's waypoint of the ident does not count, nor
 * a temporary waypoint (its region differs)
 * @param repository the unit's repository
 * @param ident the ident, blank padded or not
 */
export function storedUserWaypoint(repository: KLNFacilityRepository, ident: string): UserFacility | null {
    return (repository.get(userWaypointIcao(ident)) as UserFacility | undefined) ?? null;
}

/**
 * The Save page's default ident: the lowest of `USR01` to `USR99` no user waypoint has (the KLN 89 trainer, 2026-12-06:
 * USR02 with USR01 and USR03 stored, USR01 again after it was deleted). Only user waypoints count
 * @param repository the unit's repository
 * @returns the ident, or null when all of them are taken (the field then starts blank; a call of the design, section 8.2)
 */
export function lowestFreeUsrIdent(repository: KLNFacilityRepository): string | null {
    for (let number = 1; number <= HIGHEST_USR_NUMBER; number++) {
        const ident = `USR${String(number).padStart(2, '0')}`;
        if (storedUserWaypoint(repository, ident) === null) {
            return ident;
        }
    }
    return null;
}

/**
 * Creates the user waypoint of the ident at the position and adds it to the repository, which publishes it: the
 * persistor saves it and the scan list takes it. In a full data base nothing is created and the scratchpad shows
 * `USR DB` / `Full` (appendix C; spec of session 6, section 10). A waypoint of the ident that is stored already, by
 * another instrument while a creation ran say, is never replaced: it is returned as it is, for the page to show (a call;
 * the repository's add would replace it without a word)
 * @param props the bus for the scratchpad and the repository
 * @param ident the ident, blank padded or not
 * @param lat the latitude in degrees, north positive
 * @param lon the longitude in degrees, east positive
 * @returns the waypoint, or null when the data base is full
 */
export function storeUserWaypoint(props: Pick<PageProps, 'bus' | 'facilityRepository'>, ident: string, lat: number, lon: number): UserFacility | null {
    const stored = storedUserWaypoint(props.facilityRepository, ident);
    if (stored !== null) {
        return stored;
    }
    const icaoStruct = userWaypointIcao(ident);
    const facility: UserFacility = {
        icao: ICAO.valueToStringV2(icaoStruct), icaoStruct, name: '', lat, lon, region: USER_WAYPOINT, city: '',
        isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
    };
    try {
        props.facilityRepository.add(facility);
    } catch (e) {
        if (e instanceof Error && e.message === REPOSITORY_FULL) {
            showScratchpad(props.bus, USR_DB_FULL);
            return null;
        }
        throw e;
    }
    return facility;
}

/**
 * Moves a stored user waypoint to the position in the repository, which publishes the change: the persistor saves it.
 * The position edit of USR 1 and the overwrite of the Save page
 * @param props the repository
 * @param facility the stored waypoint
 * @param lat the latitude in degrees, north positive
 * @param lon the longitude in degrees, east positive
 */
export function moveUserWaypoint(props: Pick<PageProps, 'facilityRepository'>, facility: UserFacility, lat: number, lon: number): void {
    props.facilityRepository.update(facility, waypoint => {
        waypoint.lat = lat;
        waypoint.lon = lon;
    });
}
