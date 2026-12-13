import {FlightplanEvents} from "../data/flightplan/Flightplan";
import {
    EventBus,
    Facility,
    FacilityClient,
    FlightPathAirplaneSpeedMode,
    FlightPathAirplaneWindMode,
    FlightPathCalculator,
    FlightPlan,
    FlightPlanner,
    FlightPlanSegmentType,
    LatLonInterface,
    LegType,
} from "@microsoft/msfs-sdk";
import {ActiveWaypoint, ActiveWaypointChangedEvents} from "../data/flightplan/ActiveWaypoint";
import {PowerEvent} from "../PowerEvent";
import {FacilityRepositorySyncData, FacilityRepositorySyncType, KLNFacilityRepository} from "../data/navdata/KLNFacilityRepository";
import {sameWaypoint} from "../data/navdata/WaypointIdentity";


const DTO_PLAN_INDEX = 1;

/** The Direct To plan, plan 1 */
export interface PlannerDirectTo {
    /** Written as an IF at this point, without an ident */
    readonly from: LatLonInterface;
    /** The target first, then the waypoints after it, each a DF leg; plan 1's lateral leg and Direct To data are 1 */
    readonly legs: readonly Facility[];
}

/** What the unit sends as its flight plan, in the planner's terms */
export interface PlannerPlans {
    /** Plan 0's waypoints in order, each a DF leg */
    readonly plan0: readonly Facility[];
    /** Plan 0's lateral leg (setLateralLeg) */
    readonly plan0Lateral: number;
    /** Plan 0's Direct To data (setDirectToData), -1 for none */
    readonly plan0DirectTo: number;
    /** Null deletes plan 1 and makes plan 0 the active plan */
    readonly directTo: PlannerDirectTo | null;
}

/**
 * The unit's selection of what the planner holds, after the flight plan output of its data port
 * @param activeIdx the active index of FPL 0 the writer was told of
 */
export type PlannerContent = (activeIdx: number) => PlannerPlans;

/** When the unit writes the planner */
export interface PlannerGates {
    /**
     * Output.WriteGPSSimVars, read at each call: false leaves the planner alone, it writes nothing at all, not even the
     * empty plans (#142)
     */
    writesGpsSimVars(): boolean;

    /**
     * The planner stands for what the unit sends on the nav data port (#458, design "The planner at a failure and a
     * power-off"): a switched-off unit and a failed port send nothing, and the receiving side has no route. False
     * empties the planner
     */
    isSending(): boolean;

    /** #398: a unit disabled for hot swapping writes nothing */
    isDisabled(): boolean;
}

export class WTFlightplanSync {
    private readonly flightplanner: FlightPlanner;

    /**
     * @param id The SDK planner's id, the unit's own
     */
    constructor(bus: EventBus, facilityLoader: FacilityClient, private readonly id: string, private readonly activeWaypoint: ActiveWaypoint, private readonly gates: PlannerGates, private readonly content: PlannerContent) {
        bus.getSubscriber<FlightplanEvents>().on("flightplanChanged").handle(klnPlan => {
            if (klnPlan.idx !== 0 || !this.isWriting()) {
                return;
            }

            this.syncToWTFlightplan(this.activeWaypoint.getActiveFplIdx());
        });
        bus.getSubscriber<ActiveWaypointChangedEvents>().on("activeWaypointChanged").handle(activeIdx => {
            if (!this.isWriting()) {
                return;
            }

            this.syncToWTFlightplan(activeIdx);
        });
        //#594: a user waypoint moved on its page (the KLN 90B's user waypoint pages, the KLN 89's USR 1 and USR 2) is
        //changed in place by KLNFacilityRepository.update, which FPL 0 holds and which fires no event of the plan. The
        //planner's DF leg copied the position, so it is written again when it holds the waypoint. An add or a removal
        //that changes FPL 0 comes with flightplanChanged
        bus.getSubscriber<any>().on(KLNFacilityRepository.SYNC_TOPIC).handle((data: FacilityRepositorySyncData) => {
            if (data.type !== FacilityRepositorySyncType.Update || !this.isWriting()) {
                return;
            }
            const activeIdx = this.activeWaypoint.getActiveFplIdx();
            const plans = this.content(activeIdx);
            if (data.facs.some(fac => this.holds(plans, fac))) {
                this.syncToWTFlightplan(activeIdx);
            }
        });

        const calculator = new FlightPathCalculator(
            facilityLoader,
            {
                id: id,
                initSyncRole: 'primary',
                defaultClimbRate: 300,
                defaultSpeed: 50,
                bankAngle: [[10, 60], [40, 300]],
                holdBankAngle: null,
                courseReversalBankAngle: null,
                turnAnticipationBankAngle: [[10, 60], [15, 100]],
                maxBankAngle: 25,
                airplaneSpeedMode: FlightPathAirplaneSpeedMode.GroundSpeed,
                airplaneWindMode: FlightPathAirplaneWindMode.None,
            },
            bus,
        );

        //Real unit: fictional as a container. The SDK planner stands for the flight plan the unit sends on its data
        //output (the unit's PlannerContent); its plan indexes, segments, leg types and path calculator have no counterpart
        this.flightplanner = FlightPlanner.getPlanner(id, bus, {calculator: calculator});
        this.flightplanner.createFlightPlan(0);
        this.flightplanner.setActivePlanIndex(0);

        //#458: a power-off empties the planner, a power-on syncs it once
        //The bus replays the last power event to a new subscriber: a force-ready boot syncs once here, a cold one is
        //still off and syncs empty (nothing to change)
        bus.getSubscriber<PowerEvent>().on("powerEvent").handle(() => this.sync());
    }

    /**
     * Mirrors FPL 0 right away, or empties the planner while the unit is off or the nav data port is failed (#458).
     * Each unit's SimVarSync calls it when the unit's runtime override switches Output.WriteGPSSimVars on (the KLN 90B's
     * L:KLN90B_WriteGpsSimvars; the KLN 89 borrows the same LVar for now), since the planner would stay empty or stale
     * until the next change otherwise, and when the unit is put back after hot swapping (#398); the KLN 90B's
     * FailureOutputs at a failure and a repair of the nav data port.
     * With Output.WriteGPSSimVars off it writes nothing at all, not even the empty plans: the unit leaves the planner
     * alone then (#142), and the rule above holds only while the option is set (#458)
     */
    public sync() {
        if (!this.gates.writesGpsSimVars()) {
            return;
        }
        if (!this.gates.isSending()) {
            this.syncEmpty();
            return;
        }
        this.syncToWTFlightplan(this.activeWaypoint.getActiveFplIdx());
    }

    /**
     * Whether a change of FPL 0 or of the active waypoint reaches the planner: only with Output.WriteGPSSimVars set
     * (#142) and while the unit sends (#458). The KLN 90B's isSending is false without the option anyway
     */
    private isWriting(): boolean {
        return this.gates.writesGpsSimVars() && this.gates.isSending();
    }

    /**
     * Whether the planner holds the waypoint, in plan 0 or in the Direct To's legs (#594)
     */
    private holds(plans: PlannerPlans, fac: Facility): boolean {
        const isFac = (wpt: Facility) => sameWaypoint(wpt.icaoStruct, fac.icaoStruct);
        return plans.plan0.some(isFac) || (plans.directTo !== null && plans.directTo.legs.some(isFac));
    }

    private syncEmpty() {
        if (this.gates.isDisabled()) {
            return; //#398
        }
        const wtPlan = this.flightplanner.getFlightPlan(0);
        if (wtPlan.length > 0) {
            const batchID = wtPlan.openBatch("KLN_sync");
            this.emptyFlightplan(wtPlan);
            wtPlan.closeBatch(batchID);
        }
        this.flightplanner.deleteFlightPlan(DTO_PLAN_INDEX);
        this.flightplanner.setActivePlanIndex(0);
    }

    private syncToWTFlightplan(activeIdx: number) {
        if (this.gates.isDisabled()) {
            //#398: a unit disabled for hot swapping writes no outputs, whatever asks for the sync. SimVarSync syncs once
            //when it is put back
            return;
        }
        const plans = this.content(activeIdx);
        this.writeFpl0(plans);
        this.writeDtoPlan(plans.directTo);

        console.log("wtPlan", this.flightplanner);
    }

    private writeFpl0(plans: PlannerPlans) {
        const wtPlan = this.flightplanner.getFlightPlan(0);
        if (plans.plan0.length === 0 && wtPlan.length === 0) {
            return; //Nothing to change. A batch draws a UUID, which moves the seeded random of the tests
        }
        const batchID = wtPlan.openBatch("KLN_sync");

        this.emptyFlightplan(wtPlan);
        wtPlan.addSegment(0, FlightPlanSegmentType.Enroute);
        for (const wpt of plans.plan0) {
            wtPlan.addLeg(0, this.createLeg(wpt));
        }
        wtPlan.setLateralLeg(plans.plan0Lateral);
        wtPlan.setDirectToData(plans.plan0DirectTo);
        wtPlan.closeBatch(batchID);
    }

    private writeDtoPlan(directTo: PlannerDirectTo | null) {
        //DTO is done on flightplan 1 like the Garmins
        //Since the KLN always keeps the entire flightplan, we do all DTOs here, not just random DTOs
        if (directTo !== null) {
            const dtoPlan = this.flightplanner.createFlightPlan(DTO_PLAN_INDEX);
            const batchID = dtoPlan.openBatch("KLN_sync");
            this.emptyFlightplan(dtoPlan);
            dtoPlan.addSegment(0, FlightPlanSegmentType.RandomDirectTo);

            const fromLeg = FlightPlan.createLeg({
                type: LegType.IF,
                lat: directTo.from.lat,
                lon: directTo.from.lon,
            });
            dtoPlan.addLeg(0, fromLeg);

            for (const wpt of directTo.legs) {
                dtoPlan.addLeg(0, this.createLeg(wpt));
            }
            dtoPlan.setLateralLeg(1);
            dtoPlan.setDirectToData(1);
            dtoPlan.closeBatch(batchID);
            this.flightplanner.setActivePlanIndex(DTO_PLAN_INDEX);
        } else {
            this.flightplanner.deleteFlightPlan(DTO_PLAN_INDEX);
            this.flightplanner.setActivePlanIndex(0);
        }
    }

    /**
     * A DF leg: the leg type is fictional, no unit's flight plan output carries one. Only fixIcaoStruct is given: the SDK
     * derives the deprecated fixIcao string from it as a V1 string
     */
    private createLeg(wpt: Facility) {
        return FlightPlan.createLeg({
            type: LegType.DF,
            fixIcaoStruct: wpt.icaoStruct,
            lat: wpt.lat,
            lon: wpt.lon,
        });
    }

    private emptyFlightplan(wtPlan: FlightPlan) {
        if (wtPlan.length == 0) {
            return;
        }

        wtPlan.removeSegment(0);
    }

}
