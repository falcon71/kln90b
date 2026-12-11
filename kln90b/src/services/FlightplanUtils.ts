import {Flightplan} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {NavGps} from "@klncore/data/navdata/NavSensors";

export {calcDistToDestination} from "@klncore/data/flightplan/DestinationDistance";

export type ArcEntryMoveResult = 'moved' | 'noIntercept' | 'gone';

/**
 * 6-17: MOVE ? moves the entry waypoint of a DME arc to the intercept of the present track with the arc. Super NAV 5 and
 * the FPL 0 page ask it the same way. 6-18: a track that does not meet the arc gives NO INTRCEPT and changes nothing;
 * the callers post that text.
 * @param idx the index of the leg in `fpl`; the leg has `arcData`
 * @return 'moved', 'noIntercept' when the track does not meet the arc, or 'gone' when the leg at `idx` is missing or has no `arcData`
 */
export function moveArcEntry(fpl: Flightplan, idx: number, activeWpt: ActiveWaypoint, gps: NavGps): ArcEntryMoveResult {
    const leg = fpl.getLegs()[idx];
    //FPL 0 can be replaced while MOVE ? is pending (an EFB route load), and the leg at idx is read live here
    if (leg === undefined || leg.arcData === undefined) {
        return 'gone';
    }
    const newData = SidStar.recalculateArcEntryData(leg, gps);
    if (newData === null) {
        //6-18 and C-2 put NO INTRCEPT in the scratch pad, which the callers post. Super NAV 5 hides the status line, so the
        //message also reaches the MSG page and flashes the MSG light until the status line has shown it (StatusLine.showMessage, #237)
        return 'noIntercept';
    }
    fpl.setArcEntry(idx, newData);
    activeWpt.onArcEntryMoved(idx);
    return 'moved';
}
