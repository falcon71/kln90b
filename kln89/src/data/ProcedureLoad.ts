import {AirportFacility, ICAO} from "@microsoft/msfs-sdk";
import {Flightplan, KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {deleteFrontLegs, procedureAirportIndex, roomSteps} from "@klncore/data/flightplan/FlightplanEdit";
import {OneTimeMessage} from "@klncore/data/MessageHandler";
import {SidStar} from "@klncore/data/navdata/SidStar";
import type {PageProps} from "../pages/Page";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/** The event of a load of a procedure (loadApproach, loadSidStar) */
export interface ProcedureLoadEvents {
    /** An approach, a SID or a STAR was loaded into FPL 0 */
    procedureLoaded: boolean;
}

/**
 * The scratchpad of a load that cannot make room (C; the trainer, 2026-12-10, report of session 18, section 2, run 2).
 * ` Full ` with its blanks is the program's text verbatim (0x5D693 of Kln89.exe; report of session 18, section 6), not a
 * padding of this code
 */
export const FPL_FULL: [string, string] = ['Fpl Is', ' Full '];

/** B-5: the program's text (the trainer, 2026-12-10, report of session 18, section 3b) */
const REDUNDANT_MESSAGE = ['Redundant WPTs In FPL', 'Edit Enroute WPTs', 'As Necessary'];

/**
 * The adjacent duplicate of a load (design of session 18, section 7.2; design of session 20, section 7.2): the en route
 * leg right in front of the place the procedure goes, when it is the procedure's first waypoint, the same ICAO. The load
 * deletes it, also when it is active (the trainer, 2026-12-10, section 3a and follow-up A; 2026-12-11, F3 and G3)
 * @param kept FPL 0's legs without the procedure the load replaces
 * @param insertAt the index in `kept` the procedure goes in front of
 * @param legs the procedure's legs
 * @returns the index in `kept`, or null for none
 */
export function adjacentDuplicate(kept: KLNFlightplanLeg[], insertAt: number, legs: KLNFlightplanLeg[]): number | null {
    const before = kept[insertAt - 1];
    return before !== undefined && before.type === KLNLegType.USER && legs.length > 0
    && sameWaypoint(before.wpt.icaoStruct, legs[0].wpt.icaoStruct) ? insertAt - 1 : null;
}

/**
 * The one-time messages after a load: `XXXXX Deleted` / `From FPL 0` for the adjacent duplicate, the ident left-aligned
 * in five cells (the program's `%-5.5s`; the trainer's `*UG    Deleted`, 2026-12-10, and `*TRUDO Deleted`, 2026-12-11,
 * F3), and `Redundant WPTs In FPL` (B-5). No message names the waypoints the room took (the trainer, 2026-12-10, run 3)
 * @param deletedIdent the ident of the adjacent duplicate the load deleted, null for none
 * @param redundant whether another en route waypoint is a waypoint of the procedure
 */
export function postLoadMessages(props: PageProps, deletedIdent: string | null, redundant: boolean): void {
    if (deletedIdent !== null) {
        props.messageHandler.addMessage(new OneTimeMessage([`${deletedIdent.substring(0, 5).padEnd(5, ' ')} Deleted`, 'From FPL 0']));
    }
    if (redundant) {
        props.messageHandler.addMessage(new OneTimeMessage(REDUNDANT_MESSAGE));
    }
}

/**
 * Publishes `procedureLoaded`, last in a load, by which CourseMessage judges a pilot's Direct To the load moved as a
 * Direct To (design of session 19a, section 8): the move publishes no change of the active waypoint. Not cached: a later
 * subscriber must not take an old load for a new one
 */
export function publishProcedureLoaded(props: PageProps): void {
    props.bus.getPublisher<ProcedureLoadEvents>().pub('procedureLoaded', true, false, false);
}

/**
 * What loading a SID or STAR into FPL 0 does, decided before anything changes (planSidStarLoad). The indices count in
 * FPL 0 without the legs of its old procedure of the type, which the load removes first
 */
export interface SidStarLoadPlan {
    /** The procedure goes in front of this leg; with `addAirport` 'start' the airport goes there, the SID after it */
    insertAt: number;
    /** The airport the airport question adds: at the start before a SID, at the end after a STAR; null for none */
    addAirport: 'start' | 'end' | null;
    /** The en route waypoint right before `insertAt` that is the procedure's first waypoint, deleted by the load; null for none */
    adjacentDuplicate: number | null;
    /** How many legs go from the start of FPL 0 to make room, after the adjacent duplicate: 0, or the count the question names */
    deleteFront: number;
    /** Whether another en route waypoint is a waypoint of the procedure: `Redundant WPTs In FPL` */
    redundant: boolean;
}

/**
 * The place of a SID or STAR in `kept` (design of session 20, section 7.1), and whether the airport is added
 * - **A STAR** goes in front of the last occurrence of its airport (#480, the core's procedureAirportIndex), stepped
 *   back over an approach to that airport standing right before it (the trainer, 2026-12-11, F4); an approach to
 *   another airport there stays in front of the STAR (design 7.1: the approach that ends at that airport occurrence; a
 *   pilot can append the airport after an approach to another airport, which went to the end, #536); else in front
 *   of the first leg of an approach to its airport, which stands for the airport: no question, no airport added (G1;
 *   the KLN 90B differs);
 *   else at the end, the airport added after it (section 4, F2). An approach to another airport does not stand for the
 *   STAR's (a call of the design).
 * - **A SID** goes right after the first occurrence of its airport (#480; 5-31); else the airport is added at the start
 *   and the SID goes after it (a call of the design: the KLN 90B's order, figure 5-37).
 */
function placeSidStar(kept: KLNFlightplanLeg[], airport: AirportFacility, type: KLNLegType.SID | KLNLegType.STAR): {
    insertAt: number,
    addAirport: 'start' | 'end' | null
} {
    const airportAt = procedureAirportIndex(kept, airport, type);
    if (type === KLNLegType.SID) {
        return airportAt === -1 ? {insertAt: 0, addAirport: 'start'} : {insertAt: airportAt + 1, addAirport: null};
    }
    const isApproachTo = (leg: KLNFlightplanLeg): boolean => leg.type === KLNLegType.APP && leg.parentFacility !== undefined
        && sameWaypoint(leg.parentFacility.icaoStruct, airport.icaoStruct);
    if (airportAt !== -1) {
        let insertAt = airportAt;
        while (insertAt > 0 && isApproachTo(kept[insertAt - 1])) {
            insertAt--;
        }
        return {insertAt, addAirport: null};
    }
    const approachAt = kept.findIndex(isApproachTo);
    return approachAt === -1 ? {insertAt: kept.length, addAirport: 'end'} : {insertAt: approachAt, addAirport: null};
}

/**
 * Decides the load of a SID or STAR into FPL 0 (design of session 20, section 7), the KLN 89's own rules over the core's
 * pieces; it changes nothing.
 * - **Where** (7.1): placeSidStar, on FPL 0 without the old procedure of the type, which the load replaces (F5).
 * - **The adjacent duplicate** (7.2): adjacentDuplicate, judged before the airport is added. For a SID the leg in front
 *   is its airport, which is never its first waypoint, so a SID deletes none (a call of the design).
 * - **Redundancy** (7.2, B-5): any other en route waypoint that is a waypoint of the procedure, after the adjacent
 *   deletion and before the room's, as the approach's.
 * - **Room** (7.4): the procedure's legs count toward the 35 of FPL 0 only, an airport the question adds toward the 20
 *   en route waypoints too; the core's roomSteps gives the waypoints that go from the start, never one of the active leg
 *   or the Direct To target, never the airport, and an airport at the start with its SID as one step (#148).
 * @param fpl0 FPL 0
 * @param active the engine's active waypoint
 * @param airport the airport of the procedure
 * @param type SID or STAR
 * @param legs the procedure's legs as the core's SidStar converted them
 * @returns the plan, or null when room cannot be made: `Fpl Is Full`, and nothing loads
 */
export function planSidStarLoad(fpl0: Flightplan, active: ActiveWaypoint, airport: AirportFacility, type: KLNLegType.SID | KLNLegType.STAR,
                                legs: KLNFlightplanLeg[]): SidStarLoadPlan | null {
    const kept = fpl0.getLegs().filter(leg => leg.type !== type);
    const {insertAt, addAirport} = placeSidStar(kept, airport, type);
    const duplicate = adjacentDuplicate(kept, insertAt, legs);
    const remaining = duplicate === null ? kept : kept.filter((_, i) => i !== duplicate);
    const redundant = SidStar.hasDuplicates(remaining.filter(leg => leg.type === KLNLegType.USER), legs);
    const steps = roomSteps(remaining, active, addAirport === null ? 0 : 1, legs.length, airport);
    if (steps === null) {
        return null;
    }
    return {insertAt, addAirport, adjacentDuplicate: duplicate, deleteFront: steps.reduce((sum, size) => sum + size, 0), redundant};
}

/**
 * Loads a SID or STAR into FPL 0 as planSidStarLoad decided, in one batch, so that the plan publishes once: the old
 * procedure of the type out, its inserted waypoints with it (the trainer, 2026-12-11, F5), the adjacent duplicate
 * deleted, the front legs deleted, the procedure inserted with the airport the question added. After it the engine follows
 * the edit by the core's rules (ActiveWaypoint): a Direct To to the deleted duplicate moves to the procedure's copy
 * (#544), a plan leg gives way to the nearest leg (#551), as after an approach's load (design of session 20, section
 * 7.3). Then the messages (postLoadMessages) and `procedureLoaded`. Shows no page: the caller shows FPL 0. The batch is
 * finished also when an edit throws, so that FPL 0 goes on publishing its changes
 * @param props the services
 * @param type SID or STAR
 * @param airport the airport of the procedure
 * @param legs the procedure's legs, as planned
 * @param plan the plan of planSidStarLoad, made just before
 */
export function loadSidStar(props: PageProps, type: KLNLegType.SID | KLNLegType.STAR, airport: AirportFacility,
                            legs: KLNFlightplanLeg[], plan: SidStarLoadPlan): void {
    const fpl0 = props.memory.flightplans[0];
    let deleted: string | null = null;
    fpl0.startBatchInsert();
    try {
        fpl0.removeProcedure(type);
        let at = plan.insertAt;
        if (plan.adjacentDuplicate !== null) {
            deleted = fpl0.getLegs()[plan.adjacentDuplicate].wpt.icaoStruct.ident;
            fpl0.deleteLeg(plan.adjacentDuplicate);
            at--;
        }
        deleteFrontLegs(fpl0, plan.deleteFront);
        //The legs the room takes lie in front of the place, unless they reach past it (an airport added at the start)
        at = Math.max(0, at - plan.deleteFront);
        const airportLeg: KLNFlightplanLeg = {wpt: airport, type: KLNLegType.USER};
        const inserted = plan.addAirport === 'start' ? [airportLeg, ...legs] : plan.addAirport === 'end' ? [...legs, airportLeg] : legs;
        inserted.forEach((leg, i) => fpl0.insertLeg(at + i, leg));
    } finally {
        fpl0.finishBatchInsert();
    }

    postLoadMessages(props, deleted, plan.redundant);
    publishProcedureLoaded(props);
}
