import {Flightplan} from "./Flightplan";
import {ActiveWaypoint} from "./ActiveWaypoint";
import {SidStar} from "../navdata/SidStar";
import {NavGps} from "../navdata/NavSensors";

export type ArcEntryMoveResult = 'moved' | 'noIntercept' | 'gone';

/** The ground speed in knots above which the entry of an arc can move (the KLN 89 trainer, 2026-12-15, #603) */
const MIN_GROUND_SPEED_FOR_MOVE = 30;

/**
 * #603: whether the aircraft is in motion, so that MOVE ? can be asked and carried out: above 30 kt, with a track. Checked in
 * the KLN 89 trainer, 2026-12-15 (docs/kln89-trainer-record.md): MOVE? at 31 kt, no intercept at 29 kt. At exactly 30 kt the
 * trainer keeps its state; one limit for both directions is a call
 */
export function canMoveArcEntry(gps: NavGps): boolean {
    return gps.groundspeed > MIN_GROUND_SPEED_FOR_MOVE && gps.getTrackTrueRespectingGroundspeed() !== null;
}

/**
 * KLN 90B 6-17, KLN 89 5-24: MOVE ? moves the entry waypoint of a DME arc to the intercept of the present track with the
 * arc. Super NAV 5 (KLN 90B) and the FPL 0 page ask it the same way; the KLN 89 asks from NAV 4 and FPL 0.
 * KLN 90B 6-18, KLN 89 5-25: a track that does not meet the arc gives NO INTRCEPT (`No Intcpt` on the KLN 89) and changes
 * nothing; the callers post that text.
 * The speed is tested again here: an aircraft that has slowed down since the question gets the same answer (#603).
 * @param idx the index of the leg in `fpl`; the leg has `arcData` that is movable
 * @return 'moved', 'noIntercept' when the track does not meet the arc or the aircraft is too slow (canMoveArcEntry), or 'gone'
 * when the leg at `idx` is missing or is not the movable entry of an arc
 */
export function moveArcEntry(fpl: Flightplan, idx: number, activeWpt: ActiveWaypoint, gps: NavGps): ArcEntryMoveResult {
    const leg = fpl.getLegs()[idx];
    //FPL 0 can be replaced while MOVE ? is pending (an EFB route load), and the leg at idx is read live here
    if (leg === undefined || leg.arcData?.movable !== true) {
        return 'gone';
    }
    if (!canMoveArcEntry(gps)) {
        return 'noIntercept';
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
