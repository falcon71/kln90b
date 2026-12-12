import {Facility} from "@microsoft/msfs-sdk";
import {KLNFixType, KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {PlannerContent, PlannerPlans} from "@klncore/services/WTFlightplanSync";

/**
 * Real unit: the flight plan output of the RS-232 port sends a window of FPL 0 of at most this many waypoints
 * (KLN 89 installation manual A-11 to A-13)
 */
export const MAX_SENT = 25;

/**
 * Real unit: the rules of the window (installation manual A-13, paraphrased): nothing is sent before the last DME arc
 * that lies behind the active leg, nothing after a fence (approach MAP) or a DME arc's entry that lies ahead, and a plan
 * longer than the limit loses its front waypoints, but never the active leg's first waypoint.
 * @param activeIdx the active index in `legs`, -1 without an active waypoint
 * @return the first and the last index sent
 */
export function legWindow(legs: readonly KLNFlightplanLeg[], activeIdx: number): { first: number, last: number } {
    let start = 0;
    for (let i = 0; i < activeIdx && i < legs.length; i++) {
        if (legs[i].arcData) {
            start = i + 1;
        }
    }
    let end = legs.length - 1;
    for (let i = start; i < legs.length; i++) {
        if ((legs[i].fixType === KLNFixType.MAP || legs[i].arcData) && i >= activeIdx) {
            end = i;
            break;
        }
    }
    const count = end - start + 1;
    const a = activeIdx - start;
    let skip = count - MAX_SENT;
    if (skip > 0) {
        skip = a >= 1 ? Math.min(skip, a - 1) : a === 0 ? 0 : skip;
    }
    const first = start + Math.max(skip, 0);
    return {first, last: Math.min(end, first + MAX_SENT - 1)};
}

/**
 * What the KLN 89's SDK planner "kln89" holds: the window of FPL 0 that its RS-232 flight plan output sends, and the
 * from point and the target of a Direct To in plan 1.
 * Real unit: KLN 89 installation manual A-11 to A-13
 */
export function kln89PlannerContent(activeWaypoint: ActiveWaypoint, isObsMode: () => boolean): PlannerContent {
    return (activeIdx): PlannerPlans => {
        //Design call (5.2): the OBS course is not a flight plan, so nothing is sent
        if (isObsMode()) {
            return {plan0: [], plan0Lateral: -1, plan0DirectTo: -1, directTo: null};
        }
        const legs = activeWaypoint.fpl0.getLegs();
        const isDct = activeWaypoint.isDctNavigation();

        if (!isDct) {
            return windowPlans(legs, activeIdx, false);
        }

        const from = activeWaypoint.getFromWpt()!;
        if (activeIdx < 0 || activeIdx >= legs.length) {
            //Design call (5.2): a Direct To off the plan leaves plan 0 empty and plan 1 holds the target alone
            return {plan0: [], plan0Lateral: -1, plan0DirectTo: -1, directTo: {from, legs: [activeWaypoint.getActiveWpt()!]}};
        }

        //Design call (5.2): plan 1 holds the target and the legs after it up to the next fence or arc entry, within the
        //planner's limit of 25 waypoints less the from point
        const target: Facility[] = [];
        for (let i = activeIdx; i < legs.length && target.length < MAX_SENT - 1; i++) {
            target.push(legs[i].wpt);
            if (legs[i].fixType === KLNFixType.MAP || legs[i].arcData) {
                break;
            }
        }
        return {...windowPlans(legs, activeIdx, true), directTo: {from, legs: target}};
    };
}

function windowPlans(legs: readonly KLNFlightplanLeg[], activeIdx: number, isDct: boolean): PlannerPlans {
    const {first, last} = legWindow(legs, activeIdx);
    const plan0: Facility[] = [];
    for (let i = first; i <= last; i++) {
        plan0.push(legs[i].wpt);
    }
    const lateral = activeIdx >= first && activeIdx <= last ? activeIdx - first : -1;
    return {plan0, plan0Lateral: lateral, plan0DirectTo: isDct ? lateral : -1, directTo: null};
}
