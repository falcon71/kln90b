import {Facility} from "@microsoft/msfs-sdk";
import {Flightplan, KLNFixType, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/** The label of a use, as the program shows it on the use page (the KLN 89 trainer, 2026-12-10) */
export type WaypointUseLabel = 'IAF' | 'FAF' | 'MAP' | 'MAHP' | 'SID' | 'STAR' | 'En Route';

/** One way FPL 0 uses a waypoint: the label and the index in FPL 0 of the copy that a Direct To with it flies */
export interface WaypointUse {
    readonly label: WaypointUseLabel;
    readonly fplIdx: number;
}

/** The fix types of an approach in the program's order of their labels, with the labels */
const FIX_TYPE_LABELS: readonly [KLNFixType, WaypointUseLabel][] = [
    [KLNFixType.IAF, 'IAF'],
    [KLNFixType.FAF, 'FAF'],
    [KLNFixType.MAP, 'MAP'],
    [KLNFixType.MAHP, 'MAHP'],
];

/**
 * The ways FPL 0's approach uses a waypoint, for the page that asks how an approach fix is used at a Direct To
 * (ApproachWaypointUsePage; KLN 89 3-33 note; the KLN 89 trainer, 2026-12-10, report-session-19a-approaches.md,
 * section 1; design of session 19a, section 9.2).
 *
 * - None while no approach leg with a fix type has the waypoint: a fix the approach does not use, or no approach at all
 *   (the trainer: `MK` with its approach deleted). *A call of the design:* none also when FPL 0 holds the waypoint en
 *   route only, which the trainer did not try.
 * - Else one use per fix type in the order IAF, FAF, MAP, MAHP, each the first copy of its type, and then `En Route` for
 *   the first en route copy of FPL 0, if there is one (the trainer: `4 En Route` after `5:UG` was appended). *A call of
 *   the design:* an approach copy without a fix type (an intermediate fix without a suffix) is no use of its own.
 * @param fpl0 FPL 0
 * @param facility the waypoint the pilot entered
 */
export function approachWaypointUses(fpl0: Flightplan, facility: Facility): WaypointUse[] {
    const legs = fpl0.getLegs();
    const isFix = (i: number) => sameWaypoint(legs[i].wpt.icaoStruct, facility.icaoStruct);
    const uses: WaypointUse[] = [];
    for (const [fixType, label] of FIX_TYPE_LABELS) {
        for (let i = 0; i < legs.length; i++) {
            if (legs[i].type === KLNLegType.APP && legs[i].fixType === fixType && isFix(i)) {
                uses.push({label, fplIdx: i});
                break;
            }
        }
    }
    if (uses.length === 0) {
        return uses;
    }
    //A call of the design (session 20, section 9.1): a SID's and a STAR's copy are uses of their own, the first copy of
    //each, after the approach's uses and before En Route (the program's order of its labels); the trigger stays the
    //approach's use
    for (const [legType, label] of [[KLNLegType.SID, 'SID'], [KLNLegType.STAR, 'STAR']] as const) {
        for (let i = 0; i < legs.length; i++) {
            if (legs[i].type === legType && isFix(i)) {
                uses.push({label, fplIdx: i});
                break;
            }
        }
    }
    for (let i = 0; i < legs.length; i++) {
        if (legs[i].type === KLNLegType.USER && isFix(i)) {
            uses.push({label: 'En Route', fplIdx: i});
            break;
        }
    }
    return uses;
}
