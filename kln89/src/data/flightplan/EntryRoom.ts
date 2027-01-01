import {KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";

/**
 * The index of the waypoint a full FPL 0 gives up for a waypoint the pilot enters (KLN 89 4-5, C-1; #664): the first one
 * outside every procedure. A SID, a STAR or an approach in front of it stays whole, also when its airport is the one that
 * goes (the KLN 89 trainer, 2027-01-01). Not the core's `roomSteps`, which takes the legs from the front, as the KLN 90B
 * does.
 * @returns null while that waypoint is the active one or, on a leg, the one the leg comes from, and where every waypoint is
 * a procedure's: `Fpl Is Full`. In a Direct To and in OBS mode only the target stays. Changes nothing
 */
export function waypointToMakeRoom(legs: readonly KLNFlightplanLeg[], activeWaypoint: ActiveWaypoint): number | null {
    const idx = legs.findIndex(leg => leg.type === KLNLegType.USER);
    if (idx === -1) {
        return null;
    }
    const active = activeWaypoint.getActiveFplIdx(); //-1 with nothing active, which no index matches
    const inUse = idx === active || (idx === active - 1 && !activeWaypoint.isDctNavigation());
    return inUse ? null : idx;
}
