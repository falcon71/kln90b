import {AirportFacility, EventBus, ExtendedApproachType, Facility, Publisher} from "@microsoft/msfs-sdk";
import {ArcData} from "@klncore/data/flightplan/ArcData";

export const enum KLNLegType {
    USER, //Anything that could be entered by the user. Allows editing
    SID,
    STAR,
    APP, //No editing allowed
}

export const enum KLNFixType {
    IAF,
    FAF,
    MAP,
    MAHP,
}

export interface ProcedureInformation {
    readonly displayName: string,
    readonly procedureName: string,
    readonly approachSuffix?: string,
    readonly approachType?: ExtendedApproachType,
    readonly transition?: string,
    readonly runwayNumber?: number,
    readonly runwayDesignator?: RunwayDesignator,
}

export interface KLNFlightplanLeg {
    wpt: Facility,
    readonly type: KLNLegType,
    readonly parentFacility?: AirportFacility,
    readonly procedure?: ProcedureInformation,
    readonly flyOver?: boolean,
    readonly fixType?: KLNFixType,
    readonly askObs?: boolean,
    arcData?: ArcData,
}


export interface FlightplanEvents {
    flightplanChanged: Flightplan;
}

/** #221: the sizes of a unit's flight plans, passed by the unit that creates them */
export interface FlightplanSizes {
    /** The most en-route waypoints a flight plan holds. A numbered plan holds only en-route waypoints, so this is its whole size */
    readonly enRouteLegs: number;
    /** The most legs FPL 0 holds with its SID, STAR and approach legs, which come on top of the en-route limit */
    readonly fpl0Legs: number;
}

/** #221: the en-route legs, the ones the pilot enters (procedure legs are SID, STAR, APP) */
export function countEnRouteLegs(legs: KLNFlightplanLeg[]): number {
    return legs.filter(leg => leg.type === KLNLegType.USER).length;
}

/**
 * #221: whether a plan with these legs takes `enRoute` more en-route legs and `procedure` more procedure legs.
 * FPL 0 (`fplIdx` 0) has both limits, a numbered plan only its size.
 */
export function legsFit(fplIdx: number, legs: KLNFlightplanLeg[], enRoute: number, procedure: number, sizes: FlightplanSizes): boolean {
    const total = legs.length + enRoute + procedure;
    if (fplIdx !== 0) {
        return total <= sizes.enRouteLegs;
    }
    return countEnRouteLegs(legs) + enRoute <= sizes.enRouteLegs && total <= sizes.fpl0Legs;
}

/**
 * We don't use the WT Flighplan, because the KLN Flightplan really is dead simple
 */
export class Flightplan {
    private readonly publisher: Publisher<FlightplanEvents>;
    private publishingEnabled = true;
    /**
     * #551: counts the structural edits of this plan: inserts and deletes of legs and arcs, the pilot's removal of a
     * procedure, and loading new legs. ActiveWaypoint compares it with the count it last saw, since an edit further down
     * FPL 0 changes none of the legs it compares by instance, and in Leg mode every edit makes the leg nearest the aircraft
     * active (checked in the KLN 89 trainer, 2026-11-29). Not counted: an arc entry moved in place (setArcEntry, which
     * ActiveWaypoint.onArcEntryMoved handles), and the procedure removal at a power-on after a long interruption
     * (removeProcedures, #423), which is not the pilot's edit and comes before the GPS has a fix. Batches count too: the
     * check runs lazily and sees one change either way
     */
    public editCount = 0;

    constructor(public readonly idx: number, private legs: KLNFlightplanLeg[], bus: EventBus, public readonly sizes: FlightplanSizes) {
        this.publisher = bus.getPublisher<FlightplanEvents>();
    }

    /** #221: whether this plan takes `enRoute` more en-route and `procedure` more procedure legs */
    public fits(enRoute: number, procedure: number): boolean {
        return legsFit(this.idx, this.legs, enRoute, procedure, this.sizes);
    }

    /**
     * Don't call this directly, use insertLegIntoFpl
     * @param idx
     * @param leg
     */
    public insertLeg(idx: number, leg: KLNFlightplanLeg) {
        const enRoute = leg.type === KLNLegType.USER ? 1 : 0;
        if (!this.fits(enRoute, 1 - enRoute)) {
            throw new Error(`Cannot have more than ${this.sizes.enRouteLegs} legs!`);
        }
        this.legs.splice(idx, 0, leg);
        this.editCount++;
        if (this.publishingEnabled) {
            this.publisher.pub("flightplanChanged", this);
        }
    }

    /**
     * Starts a batch insert of multiple waypoints. Prevents multiple event publishes.
     * Would mess up the async asobo FPL sync
     */
    public startBatchInsert() {
        this.publishingEnabled = false;
    }

    public finishBatchInsert() {
        this.publisher.pub("flightplanChanged", this);
        this.publishingEnabled = true;
    }

    /**
     * 6-17: replaces the entry of the DME arc at `idx`, when MOVE ? has moved it. The leg changes in place, so the active
     * waypoint, which holds the leg object, sees the new entry. Publishes like insertLeg, so that the flight planner mirror
     * follows (#419); inside a batch it does not
     */
    public setArcEntry(idx: number, arcData: ArcData): void {
        const leg = this.legs[idx];
        leg.arcData = arcData;
        leg.wpt = arcData.entryFacility;
        if (this.publishingEnabled) {
            this.publisher.pub("flightplanChanged", this);
        }
    }

    public deleteLeg(idx: number) {
        this.legs.splice(idx, 1);
        this.editCount++;
        if (this.publishingEnabled) {
            this.publisher.pub("flightplanChanged", this);
        }
    }

    /**
     * #511: deletes the DME arc whose end fix is at `endIdx`: the end fix and the entry in front of it, in one edit with
     * one publish (none inside a batch, as deleteLeg)
     */
    public deleteArc(endIdx: number) {
        this.legs.splice(endIdx - 1, 2);
        this.editCount++;
        if (this.publishingEnabled) {
            this.publisher.pub("flightplanChanged", this);
        }
    }

    public getLegs(): KLNFlightplanLeg[] {
        return this.legs;
    }

    public delete(): void {
        this.legs = [];
        this.editCount++;
        if (this.publishingEnabled) {
            this.publisher.pub("flightplanChanged", this);
        }
    }

    /**
     * Removes all approaches, SIDs and STARs from this flightplan.
     * Occurs when the device was powered off for more than 5 minutes. Copying FPL 0 does not call it, as `load`
     * filters the procedure legs itself
     */
    public removeProcedures(): void {
        this.removeLegs(leg => leg.type !== KLNLegType.USER, false);
    }

    public removeProcedure(type: KLNLegType): void {
        this.removeLegs(leg => leg.type === type, true);
    }

    /**
     * #347: removes the legs and publishes, so that the flight planner mirror follows. Only when legs went: a publish at
     * every power-on would rebuild the SDK planner for nothing. Inside a batch (startBatchInsert, #222, the procedure
     * loads of APT 7 and 8) it does not publish: finishBatchInsert publishes once for the whole batch. `countsAsEdit`:
     * whether the removal is the pilot's edit, which raises editCount (#551)
     */
    private removeLegs(predicate: (leg: KLNFlightplanLeg) => boolean, countsAsEdit: boolean): void {
        const kept = this.legs.filter(leg => !predicate(leg));
        if (kept.length === this.legs.length) {
            return;
        }
        this.legs = kept;
        if (countsAsEdit) {
            this.editCount++;
        }
        if (this.publishingEnabled) {
            this.publisher.pub("flightplanChanged", this);
        }
    }

    public load(fpl: Flightplan) {
        this.legs = fpl.legs.filter(leg => leg.type === KLNLegType.USER);
        this.editCount++;
        this.publisher.pub("flightplanChanged", this);
    }

    /**
     * #378: replaces all legs, procedures included, and publishes once. Unlike `load`, which copies a numbered plan and
     * drops its procedures (6-23), this is for the EFB route import, which loads FPL 0 with the SID, STAR and approach
     * the unit can take. The caller ensures the limits (fitEfbRoute)
     */
    public loadLegs(legs: KLNFlightplanLeg[]): void {
        this.legs = [...legs];
        this.editCount++;
        this.publisher.pub("flightplanChanged", this);
    }

    public loadInverted(fpl: Flightplan) {
        this.legs = [...fpl.legs];
        this.legs.reverse();
        this.editCount++;
        this.publisher.pub("flightplanChanged", this);
    }

}