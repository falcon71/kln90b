import {Facility, IcaoValue} from "@microsoft/msfs-sdk";
import {Flightplan, KLNFlightplanLeg, KLNLegType, legsFit} from "./Flightplan";
import {ActiveWaypoint} from "./ActiveWaypoint";
import {sameWaypoint} from "../navdata/WaypointIdentity";

/**
 * #148: the index of the first leg of `legs` that must stay: legs before it may be deleted to make room. During a
 * Direct To every leg before the target may go, otherwise every leg before the from leg (KLN 90B C-1, KLN 89 C-1, which names the FPL FULL message for a first waypoint that is part of the active leg; the KLN 89 trainer, 2026-12-07). With nothing active
 * every leg may go. When the active leg is not in `legs` (it goes with a procedure that is replaced) none may go.
 */
function firstLegThatMustStay(legs: KLNFlightplanLeg[], aw: ActiveWaypoint): number {
    if (aw.getActiveFplIdx() === -1) {
        return legs.length;
    }
    const at = legs.indexOf(aw.getActiveLeg()!);
    if (at === -1) {
        return 0;
    }
    return aw.isDctNavigation() ? at : at - 1;
}

/**
 * #148: the legs that go from the front of FPL 0 so that `legs` take `enRoute` more en-route and `procedure` more
 * procedure legs (#221), as the number of legs per step: one step per waypoint, and an airport takes the SID legs that
 * follow it. KLN 90B 4-4 and KLN 89 4-5: a full FPL 0 gives up its first waypoint. [] when they fit; null when room cannot be made: a leg to delete is part of the active leg (KLN 90B C-1, KLN 89 C-1), or `keep`
 * (the airport of the procedure being loaded) would go. Changes nothing.
 */
export function roomSteps(legs: KLNFlightplanLeg[], activeWaypoint: ActiveWaypoint, enRoute: number, procedure: number, keep: Facility | null = null): number[] | null {
    const mustStay = firstLegThatMustStay(legs, activeWaypoint);
    const steps: number[] = [];
    let start = 0;
    while (!legsFit(0, legs.slice(start), enRoute, procedure, activeWaypoint.fpl0.sizes)) {
        if (start >= legs.length) {
            return null;
        }
        const first = legs[start];
        if (keep !== null && sameWaypoint(first.wpt.icaoStruct, keep.icaoStruct)) {
            return null;
        }
        let size = 1;
        if (first.type === KLNLegType.USER) {
            while (start + size < legs.length && legs[start + size].type === KLNLegType.SID
            && legs[start + size].parentFacility !== undefined
            && sameWaypoint(legs[start + size].parentFacility!.icaoStruct, first.wpt.icaoStruct)) {
                size++;
            }
        }
        if (start + size > mustStay) {
            return null;
        }
        steps.push(size);
        start += size;
    }
    return steps;
}

/**
 * #349, #377 KLN 90B 6-7: whether a waypoint may be added on the leg to the plan index `toIdx`: not between two approach
 * waypoints, and not between the start of a DME arc and its end fix (#511). The leg into the IAF and the leg from the
 * approach to the airport may take one
 */
export function mayAddWaypointBefore(legs: KLNFlightplanLeg[], toIdx: number): boolean {
    return !(legs[toIdx - 1]?.type === KLNLegType.APP && legs[toIdx]?.type === KLNLegType.APP) && !isArcEnd(legs, toIdx);
}

/**
 * #511: whether the leg at `idx` is the end fix of a DME arc. A procedure load puts the end fix right after the arc's start,
 * which holds the arc data (SidStar), and the two stay together: nothing is added between them (the KLN 89 trainer,
 * 2026-12-15, docs/kln89-trainer-record.md)
 */
export function isArcEnd(legs: KLNFlightplanLeg[], idx: number): boolean {
    return idx > 0 && legs[idx - 1]?.arcData !== undefined;
}

/**
 * #603, the KLN 89 trainer, 2026-12-15: whether the leg at `idx` is the start or the end fix of a DME arc, which the pilot cannot
 * delete from FPL 0 and whose row has a blank after its number. The fix between two arcs is both
 */
export function isArcFix(legs: KLNFlightplanLeg[], idx: number): boolean {
    return legs[idx]?.arcData !== undefined || isArcEnd(legs, idx);
}

/**
 * #664, #739: the leg of `legs` that goes next to make room in FPL 0: the first en route one. The legs of a SID, a STAR or an
 * approach in front of it stay, also when its airport goes (the KLN 89 trainer, 2027-01-01; KLN 89 4-6 speaks of the beginning of
 * FPL 0 only). Null when there is none, or while it is in use: the active waypoint or, on a leg, the one the leg comes from
 * (KLN 90B C-1, KLN 89 C-1). In a Direct To and in OBS mode only the target is in use. Changes nothing.
 * @param legs FPL 0, or what a load leaves of it
 * @param keep a leg that stays and is passed over, null for none
 */
export function nextLegToMakeRoom(legs: readonly KLNFlightplanLeg[], activeWaypoint: ActiveWaypoint, keep: KLNFlightplanLeg | null = null): KLNFlightplanLeg | null {
    const first = legs.find(leg => leg.type === KLNLegType.USER && leg !== keep);
    if (first === undefined) {
        return null;
    }
    const activeIdx = activeWaypoint.getActiveFplIdx();
    if (activeIdx === -1) {
        return first;
    }
    const plan = activeWaypoint.fpl0.getLegs();
    const inUse = first === plan[activeIdx] || (!activeWaypoint.isDctNavigation() && first === plan[activeIdx - 1]);
    return inUse ? null : first;
}

/**
 * #664, #739: the legs that go so that `legs` take `enRoute` more en route and `procedure` more procedure legs (#221), in their order
 * (nextLegToMakeRoom). [] when they fit, null when room cannot be made. Changes nothing
 */
export function legsToMakeRoom(legs: readonly KLNFlightplanLeg[], activeWaypoint: ActiveWaypoint, enRoute: number, procedure: number, keep: KLNFlightplanLeg | null = null): KLNFlightplanLeg[] | null {
    const remaining = [...legs];
    const going: KLNFlightplanLeg[] = [];
    while (!legsFit(0, remaining, enRoute, procedure, activeWaypoint.fpl0.sizes)) {
        const next = nextLegToMakeRoom(remaining, activeWaypoint, keep);
        if (next === null) {
            return null;
        }
        remaining.splice(remaining.indexOf(next), 1);
        going.push(next);
    }
    return going;
}

/** Deletes the legs from the plan, one after the other; a leg that is not in it any more changes nothing */
export function deleteLegs(fpl: Flightplan, legs: readonly KLNFlightplanLeg[]): void {
    for (const leg of legs) {
        const idx = fpl.getLegs().indexOf(leg);
        if (idx !== -1) {
            fpl.deleteLeg(idx);
        }
    }
}

/** #148: deletes `count` legs from the front of the plan */
export function deleteFrontLegs(fpl: Flightplan, count: number): void {
    for (let i = 0; i < count; i++) {
        fpl.deleteLeg(0);
    }
}

/**
 * Inserts a new waypoint into the flightplan. If the fpl is 0 and the flightplan is full, then it deletes legs from the
 * front to make space, as `roomSteps` says (KLN 90B C-1 and 4-4, KLN 89 C-1 and 4-5), and the insert index follows the deleted legs (#148). Throws when the
 * first waypoint is part of the active leg; nothing is deleted then.
 * @param fpl
 * @param activeWaypoint
 * @param idx
 * @param leg
 */
export function insertLegIntoFpl(fpl: Flightplan, activeWaypoint: ActiveWaypoint, idx: number, leg: KLNFlightplanLeg): void {
    const enRoute = leg.type === KLNLegType.USER ? 1 : 0;
    if (fpl.idx !== 0 || fpl.fits(enRoute, 1 - enRoute)) { //#221
        fpl.insertLeg(idx, leg);
        return;
    }

    const steps = roomSteps(fpl.getLegs(), activeWaypoint, enRoute, 1 - enRoute);
    if (steps === null) {
        throw new Error("First waypoint is part of the active leg");
    }
    const count = steps.reduce((sum, size) => sum + size, 0);
    deleteFrontLegs(fpl, count);
    fpl.insertLeg(Math.max(0, idx - count), leg); //#148: the index follows the deleted legs; in front of the first is 0
}

/**
 * The `idx` of the first flight plan, in the order of `flightplans`, that holds the waypoint in one of its legs, or null
 * when none does. Deleting a waypoint is refused while a plan uses it (KLN 90B 5-22, 5-26).
 */
export function findUsageInFlightplans(icao: IcaoValue, flightplans: readonly Flightplan[]): number | null {
    for (const flightplan of flightplans) {
        if (flightplan.getLegs().some(leg => sameWaypoint(leg.wpt.icaoStruct, icao))) {
            return flightplan.idx;
        }
    }
    return null;
}

/**
 * #480: the index in `legs` of the airport that a procedure of `type` is loaded at, -1 when the airport is not there. A
 * SID follows the first time the airport is in the plan (KLN 90B 6-22), a STAR or an approach goes in front of the last, also on
 * a round trip and whichever leg is active (checked in the KLN 89 trainer, 2026-11-25, which holds for both units)
 */
export function procedureAirportIndex(legs: KLNFlightplanLeg[], airport: Facility, type: KLNLegType): number {
    const isAirport = (leg: KLNFlightplanLeg) => sameWaypoint(leg.wpt.icaoStruct, airport.icaoStruct);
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
