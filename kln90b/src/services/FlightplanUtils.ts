import {EventBus, Facility, ICAO} from "@microsoft/msfs-sdk";
import {Flightplan, KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {Sensors} from "../Sensors";
import {StatusLineMessageEvents} from "../controls/StatusLine";

export {calcDistToDestination} from "@klncore/data/flightplan/DestinationDistance";

/**
 * #480: the index in `legs` of the airport that a procedure of `type` is loaded at, -1 when the airport is not there. A
 * SID follows the first time the airport is in the plan (6-22), a STAR or an approach goes in front of the last, also on
 * a round trip and whichever leg is active (checked in the KLN 89 trainer, 2026-11-25)
 */
export function procedureAirportIndex(legs: KLNFlightplanLeg[], airport: Facility, type: KLNLegType): number {
    const isAirport = (leg: KLNFlightplanLeg) => ICAO.valueEquals(leg.wpt.icaoStruct, airport.icaoStruct);
    if (type === KLNLegType.SID) {
        return legs.findIndex(isAirport);
    }
    for (let i = legs.length - 1; i >= 0; i--) {
        if (isAirport(legs[i])) {
            return i;
        }
    }
    return -1;
}

/**
 * 6-17: MOVE ? moves the entry waypoint of a DME arc to the intercept of the present track with the arc. Super NAV 5 and
 * the FPL 0 page ask it the same way. 6-18: a track that does not meet the arc gives NO INTRCEPT and changes nothing.
 * @param idx the index of the leg in `fpl`; the leg has `arcData`
 * @return true when the entry was moved
 */
export function moveArcEntry(bus: EventBus, fpl: Flightplan, idx: number, activeWpt: ActiveWaypoint, sensors: Sensors): boolean {
    const leg = fpl.getLegs()[idx];
    //FPL 0 can be replaced while MOVE ? is pending (an EFB route load), and the leg at idx is read live here
    if (leg === undefined || leg.arcData === undefined) {
        return false;
    }
    const newData = SidStar.recalculateArcEntryData(leg, sensors.in.gps);
    if (newData === null) {
        //6-18 and C-2 put NO INTRCEPT in the scratch pad. Super NAV 5 hides the status line, so the message also reaches the
        //MSG page and flashes the MSG light until the status line has shown it (StatusLine.showMessage, #237)
        bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO INTRCEPT");
        return false;
    }
    fpl.setArcEntry(idx, newData);
    activeWpt.onArcEntryMoved(idx);
    return true;
}
