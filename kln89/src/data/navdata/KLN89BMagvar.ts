import {AirportFacility, Facility, FacilityType, FacilityUtils, IcaoValue, LatLonInterface, MagVar} from "@microsoft/msfs-sdk";
import {KLNMagvar, MagvarState} from "@klncore/data/navdata/KLNMagvar";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/**
 * The state of the KLN 89's variation: the core's, with the manual mode. `userMagvar` is the pilot's value, east
 * positive, kept while Auto is on, so that a switch back to manual shows the last value (4-47 step 3; design of session
 * 13, section 10.3). A power-on keeps both after a short interruption and drops them after a long one (4-47;
 * VolatileMemory.reset)
 */
export interface KLN89BMagvarState extends MagvarState {
    manual: boolean;
    /**
     * Whether the pilot has switched to a manual value (CLR from Auto) or applied one on SET 2 since the power-on. False
     * after every power-on, also one within 5 minutes that keeps `manual` and `userMagvar`: the unit raises its two
     * messages of a manual value only for a value set in the running session (the KLN 89 trainer, 2026-12-09; design of
     * session 15, section 16a)
     */
    setSincePowerOn: boolean;
}

/**
 * The airport of the approach whose waypoint is active, or null: the active leg is a leg of an approach in FPL 0, the
 * missed approach included, also as the target of a Direct To to the approach's copy (design of session 19a, section 8).
 * A Direct To kept off the plan after its approach was deleted still holds the approach's leg, but is no longer in FPL 0
 * (getActiveFplIdx -1), so it is no approach waypoint
 */
export function activeApproachAirport(active: ActiveWaypoint): AirportFacility | null {
    if (active.getActiveFplIdx() < 0) {
        return null;
    }
    const leg = active.getActiveLeg();
    if (leg === null || leg.type !== KLNLegType.APP) {
        return null;
    }
    return leg.parentFacility ?? null;
}

/**
 * The magnetic variation of the KLN 89B, ORS 02 (4-46, 4-47; design of session 13, sections 10.1 and 10.2):
 * - Auto: the model at the receiver's position inside the coverage, true north outside it (the core would take the
 *   pilot's value there, which this unit keeps while Auto is on).
 * - Manual: the pilot's value everywhere, inside the coverage too, and kept there, where the KLN 90B goes back to the
 *   model. It reaches every magnetic number but what belongs to a VOR (the KLN 89 trainer, 2026-12-08, design section
 *   3b): a VOR's published variation stays for its radials and for the OBS course to it (the trainer, 2026-10-25). The
 *   runway numbers of APT 4 never ask this class (AptPage).
 * - An approach: while the active waypoint is one of an approach in FPL 0 the unit navigates by the approach's own
 *   variation, in Auto and over a manual value, also outside the coverage (4-46, 4-47 list its message; the KLN 89
 *   trainer, 2026-12-10, report-session-19a-approaches.md section 2: an approach copy kept its course over a manual
 *   value). Its value is the SDK's MagVar at the approach's airport, the maintainer's call of 2026-12-10 (design of
 *   session 19a, sections 3 and 8: the airports' own published values in the sim's navdata were too often wrong). It
 *   reaches only the navigation, a closed list: getNavigationMagvar (the engine's DTK, bearing and track in Leg mode and
 *   its outputs), getMagvarForObs and FPL 0's rows of the approach's legs (getMagvarForLeg). getCurrentMagvar, and with
 *   it the waypoint pages, CAL 7, the air data page, NAV 4's heading up, the SUA page and SET 2, keeps the variation at
 *   the aircraft or the manual value.
 * `isMagvarValid` stays the core's: it decides Auto and its message.
 */
export class KLN89BMagvar extends KLNMagvar {

    /** The airport of the last approach variation asked and its value: getMagvarForLeg runs per row in display ticks */
    private cachedAirport: IcaoValue | null = null;
    private cachedMagvar: number = 0;

    /**
     * @param approachAirport the airport of the approach whose waypoint is active, or null (activeApproachAirport)
     */
    constructor(position: () => LatLonInterface, private readonly kln89State: KLN89BMagvarState,
                private readonly approachAirport: () => AirportFacility | null) {
        super(position, kln89State);
    }

    /** Whether the active waypoint is one of an approach in FPL 0, whose variation the navigation then uses */
    public usesApproachVariation(): boolean {
        return this.approachAirport() !== null;
    }

    /**
     * The variation of an approach, east positive: the SDK's MagVar at its airport (the maintainer's call of 2026-12-10,
     * design of session 19a, section 8), taken once per airport and held
     */
    public approachMagvar(airport: AirportFacility): number {
        if (this.cachedAirport === null || !sameWaypoint(this.cachedAirport, airport.icaoStruct)) {
            this.cachedAirport = airport.icaoStruct;
            this.cachedMagvar = MagVar.get(airport);
        }
        return this.cachedMagvar;
    }

    /** The approach's variation while its waypoint is active, else the variation at the aircraft or the manual value */
    public override getNavigationMagvar(): number {
        const airport = this.approachAirport();
        return airport === null ? this.getCurrentMagvar() : this.approachMagvar(airport);
    }

    /**
     * FPL 0's row of an approach's leg takes the approach's variation, whether or not the approach is active; an en route
     * row the core's rule, or the manual value (getMagvarForCoordinates; design of session 19a, section 8)
     */
    public override getMagvarForLeg(leg: KLNFlightplanLeg, prev: KLNFlightplanLeg): number {
        if (leg.type === KLNLegType.APP && leg.parentFacility !== undefined) {
            return this.approachMagvar(leg.parentFacility);
        }
        return super.getMagvarForLeg(leg, prev);
    }

    public isManual(): boolean {
        return this.kln89State.manual;
    }

    /** Whether a manual value was set since the power-on, which the messages of a manual value wait for (ModeMessages) */
    public isManualSetSincePowerOn(): boolean {
        return this.kln89State.manual && this.kln89State.setSincePowerOn;
    }

    /** CLR on SET 2's field switches between Auto and the last manual value (4-47 step 3, ORS 02) */
    public setManual(manual: boolean): void {
        this.kln89State.manual = manual;
        if (manual) {
            this.kln89State.setSincePowerOn = true;
        }
    }

    /** The value entered on SET 2, east positive, which switches to manual (4-47 steps 4 and 5) */
    public setManualMagvar(eastDeg: number): void {
        this.kln89State.userMagvar = eastDeg;
        this.kln89State.manual = true;
        this.kln89State.setSincePowerOn = true;
    }

    public override getCurrentMagvar(): number {
        if (this.kln89State.manual) {
            return this.kln89State.userMagvar;
        }
        //4-46: outside the coverage Auto is true north
        return this.isMagvarValid() ? super.getCurrentMagvar() : 0;
    }

    /**
     * The model is followed as in the core, but the pilot's value is never reset inside the coverage: the KLN 89 keeps it
     * there (4-47; the KLN 89 trainer, 2026-10-25 and 2026-12-08, design section 3b)
     */
    public override tick(): void {
        const kept = this.kln89State.userMagvar;
        super.tick();
        this.kln89State.userMagvar = kept;
    }

    /**
     * Whether a manual value leaves the waypoint its own published variation: a VOR's (the KLN 89 trainer, 2026-10-25 and
     * 2026-12-08, design of session 13, sections 3a and 3b). The one place of the rule, which referenceMagvar (and with it
     * getMagvarForObs) applies and by which `Mag Var for Published` / `VOR Being Used` lists (ModeMessages)
     */
    public usesPublishedVorVariation(wpt: Facility): boolean {
        return FacilityUtils.isFacilityType(wpt, FacilityType.VOR);
    }

    /**
     * In manual mode a VOR keeps its published variation and any other reference takes the manual value (the KLN 89
     * trainer, 2026-12-08, design section 3b: the radial of INT 2 and USR 2 from an airport moved by the difference, the
     * one from a VOR stayed); in Auto the core's rule
     */
    public override referenceMagvar(ref: Facility): number {
        if (this.kln89State.manual && !this.usesPublishedVorVariation(ref)) {
            return this.kln89State.userMagvar;
        }
        return super.referenceMagvar(ref);
    }

    /**
     * In manual mode the rule of a reference, also outside the coverage: with a VOR active, its published variation is
     * used for the OBS course (4-47; the KLN 89 trainer, 2026-10-25), else the manual value. In Auto the core's rule
     * (true north outside the coverage, also for a VOR, #190). With an approach's waypoint active, a VOR too, the
     * approach's variation (design of session 19a, section 8)
     */
    public override getMagvarForObs(wpt: Facility | null): number {
        const airport = this.approachAirport();
        if (airport !== null) {
            return this.approachMagvar(airport);
        }
        if (this.kln89State.manual) {
            return wpt === null ? this.kln89State.userMagvar : this.referenceMagvar(wpt);
        }
        return super.getMagvarForObs(wpt);
    }

    /** FPL 0's DTK column takes the manual value on every row (the KLN 89 trainer, 2026-12-08, design section 3b) */
    public override getMagvarForCoordinates(coords: LatLonInterface): number {
        if (this.kln89State.manual) {
            return this.kln89State.userMagvar;
        }
        return super.getMagvarForCoordinates(coords);
    }
}
