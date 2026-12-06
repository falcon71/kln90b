import {NauticalMiles} from "@klncore/data/Units";
import {GeoPoint, UnitType} from "@microsoft/msfs-sdk";
import {NavState} from "@klncore/data/NavState";
import {KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";

export function calcDistToDestination(navState: NavState, futureLegs: KLNFlightplanLeg[]): NauticalMiles | null {
    const fplIdx = navState.activeWaypoint.getActiveFplIdx();
    if (fplIdx === -1) {
        return navState.distToActive;
    }
    let dist = navState.distToActive!;
    for (let i = 1; i < futureLegs.length; i++) {
        const prev = futureLegs[i - 1];
        const next = futureLegs[i];
        dist += UnitType.GA_RADIAN.convertTo(new GeoPoint(prev.wpt.lat, prev.wpt.lon).distance(next.wpt), UnitType.NMILE);
    }
    return dist;
}
