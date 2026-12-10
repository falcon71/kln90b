import {EventBus} from "@microsoft/msfs-sdk";
import {Flightplan} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {Sensors} from "../Sensors";
import {StatusLineMessageEvents} from "../controls/StatusLine";

export {calcDistToDestination} from "@klncore/data/flightplan/DestinationDistance";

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
