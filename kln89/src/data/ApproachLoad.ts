import {AirportFacility} from "@microsoft/msfs-sdk";
import {Flightplan, KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {deleteLegs, procedureAirportIndex} from "@klncore/data/flightplan/FlightplanEdit";
import {PageProps} from "../pages/Page";
import {adjacentDuplicate, isRedundant, postLoadMessages, publishProcedureLoaded, roomForLoad} from "./ProcedureLoad";

/**
 * What loading an approach into FPL 0 does, decided before anything changes (planApproachLoad). The indices count in
 * FPL 0 without the legs of its old approach and without `room`, which the load removes first
 */
export interface ApproachLoadPlan {
    /** The approach goes in front of this leg: the last occurrence of its airport, else the end */
    insertAt: number;
    /** The en route waypoint right before `insertAt` that is the approach's first waypoint, deleted by the load; null for none */
    adjacentDuplicate: number | null;
    /** The en route waypoints that go to make room, as many as the question names; empty for none */
    room: KLNFlightplanLeg[];
    /** Whether another en route waypoint is a waypoint of the approach: `Redundant WPTs In FPL` */
    redundant: boolean;
}

/**
 * Decides the load of an approach into FPL 0 (design of session 18, section 7), the KLN 89's own rules over the core's
 * pieces; it changes nothing.
 * - **Where** (7.1): in front of the last occurrence of the airport, whatever leg is active (#480); an airport not in
 *   FPL 0 is not added (#536), and the approach is appended. The old approach's legs do not count: the load replaces it.
 * - **The adjacent duplicate** (7.2): the en route waypoint right before that place that is the approach's first
 *   waypoint, the same ICAO, is deleted, also when it is active (the trainer, 2026-12-10, section 3a and follow-up A).
 *   It frees no room (the trainer, 2027-01-01, also with the Direct To on it).
 * - **Redundancy** (7.2, B-5): any other en route waypoint that is a waypoint of the approach, judged on what is left after
 *   both deletions (isRedundant).
 * - **Room** (7.3; #739), decided first: the approach's legs count toward the 35 of FPL 0 only (KLN89B_FLIGHTPLAN_SIZES). The
 *   first en route waypoints go (roomForLoad), never one in use, and the airport of the approach as any other: without another
 *   copy of it the approach goes to the end (the trainer, 2027-01-01).
 * @param fpl0 FPL 0
 * @param active the engine's active waypoint
 * @param airport the airport of the approach
 * @param legs the approach's legs as the core's SidStar converted them
 * @returns the plan, or null when room cannot be made: `Fpl Is Full`, and nothing loads (section 2, run 2)
 */
export function planApproachLoad(fpl0: Flightplan, active: ActiveWaypoint, airport: AirportFacility, legs: KLNFlightplanLeg[]): ApproachLoadPlan | null {
    const kept = fpl0.getLegs().filter(leg => leg.type !== KLNLegType.APP);
    const room = roomForLoad(kept, active, legs.length, () => false);
    if (room === null) {
        return null;
    }
    const airportAt = procedureAirportIndex(room.remaining, airport, KLNLegType.APP);
    const insertAt = airportAt === -1 ? room.remaining.length : airportAt;
    const duplicate = adjacentDuplicate(room.remaining, insertAt, legs);
    return {insertAt, adjacentDuplicate: duplicate, room: room.going, redundant: isRedundant(room.remaining, duplicate, legs)};
}

/**
 * Loads an approach into FPL 0 as planApproachLoad decided, in one batch, so that the plan publishes once: the old
 * approach's legs out, the waypoints of the room and the adjacent duplicate deleted, the approach inserted. After it the engine
 * follows the edit by the core's rules (ActiveWaypoint): a Direct To to the deleted duplicate moves to the approach's
 * copy (#544), and a plan leg to it gives way to the nearest leg, the one to the approach's copy while the aircraft is on
 * the old leg (#551), which is what the trainer showed (follow-up A). Then the one-time messages (postLoadMessages:
 * `XXXXX Deleted` / `From FPL 0` for the duplicate and `Redundant WPTs In FPL`; no message names the waypoints the room
 * took, the trainer, run 3). Shows no page: the caller shows FPL 0. The batch is finished also when an edit throws, so
 * that FPL 0 goes on publishing its changes to the store and the flight planner's mirror. Last it publishes
 * `procedureLoaded` (publishProcedureLoaded), by which CourseMessage judges a pilot's Direct To the load moved as a Direct
 * To (design of session 19a, section 8): the move publishes no change of the active waypoint
 * @param props the services
 * @param legs the approach's legs, as planned
 * @param plan the plan of planApproachLoad, made just before
 */
export function loadApproach(props: PageProps, legs: KLNFlightplanLeg[], plan: ApproachLoadPlan): void {
    const fpl0 = props.memory.flightplans[0];
    let deleted: string | null = null;
    fpl0.startBatchInsert();
    try {
        fpl0.removeProcedure(KLNLegType.APP);
        deleteLegs(fpl0, plan.room);
        let at = plan.insertAt;
        if (plan.adjacentDuplicate !== null) {
            deleted = fpl0.getLegs()[plan.adjacentDuplicate].wpt.icaoStruct.ident;
            fpl0.deleteLeg(plan.adjacentDuplicate);
            at--;
        }
        legs.forEach((leg, i) => fpl0.insertLeg(at + i, leg));
    } finally {
        fpl0.finishBatchInsert();
    }

    postLoadMessages(props, deleted, plan.redundant);
    publishProcedureLoaded(props);
}
