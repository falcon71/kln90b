import {Facility, ICAO, UserFacilityUtils} from "@microsoft/msfs-sdk";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";

/**
 * The ident of the temporary waypoint a Direct To of the pilot flies from (the KLN 90B's DirectToPage uses the same). The
 * engine flies Direct Tos of its own, for OBS mode's course and for OBS back to Leg on the TO side
 * (`ModeController.setObsTrue`, `switchToEnrLegMode`), from a waypoint whose ident is empty; the ident tells the two apart
 */
const PILOT_FROM_IDENT = "d";

/**
 * The waypoint at the present position that a Direct To of the pilot flies from
 * @param coords the present position
 */
export function pilotDirectToFrom(coords: { lat: number, lon: number }): Facility {
    return UserFacilityUtils.createFromLatLon(ICAO.value("U", "XX", "", PILOT_FROM_IDENT), coords.lat, coords.lon, true);
}

/**
 * Whether the active waypoint is the target of a Direct To the pilot flew (the Direct To page), not of one the engine
 * made for OBS mode (KLN 89 4-35 to 4-37; the KLN 89 trainer, 2026-11-25, #495: NAV 1 shows the Direct To symbol only
 * before the pilot's)
 */
export function isPilotDirectTo(active: ActiveWaypoint): boolean {
    return active.isDctNavigation() && active.getFromWpt()?.icaoStruct.ident === PILOT_FROM_IDENT;
}
