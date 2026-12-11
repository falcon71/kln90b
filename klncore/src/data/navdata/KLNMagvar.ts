import {Facility, FacilityType, FacilityUtils, LatLonInterface, MagVar, VorFacility} from "@microsoft/msfs-sdk";
import {Degrees} from "../Units";
import {CalcTickable} from "../../TickController";
import {isInMagvarCoverage} from "./MagvarCoverage";
import {KLNFlightplanLeg} from "../flightplan/Flightplan";

/**
 * What the variation needs from the unit that runs it: the pilot's variation and the waypoint of an OBS mode.
 */
export interface MagvarState {
    /**
     * The pilot's variation, east positive, which getCurrentMagvar gives while the model's is not valid. The core's tick()
     * sets it to 0 while the variation is valid (KLN 90B 5-44); a unit that keeps it there overrides tick() (the KLN 89's
     * manual variation, KLN 89 4-47)
     */
    userMagvar: number;

    /** The active waypoint while the unit is in an OBS mode, else null */
    obsWaypoint(): LatLonInterface | null;
}

export class KLNMagvar implements CalcTickable {

    private dbMagvar: number = 0;
    private lat: number = 0;


    constructor(private readonly position: () => LatLonInterface, private readonly state: MagvarState) {
    }


    /**
     * KLN 90B 5-44: the variation is valid inside N 74 / S 60, and in OBS mode only while the active waypoint lies inside too
     * (#190)
     */
    public isMagvarValid() {
        if (!isInMagvarCoverage(this.lat)) {
            return false;
        }
        const obsWaypoint = this.state.obsWaypoint();
        return obsWaypoint === null || isInMagvarCoverage(obsWaypoint.lat);
    }

    public trueToMag(tru: Degrees, magvar?: number): Degrees;
    public trueToMag(tru: Degrees | null, magvar?: number): Degrees | null;
    public trueToMag(tru: Degrees | null, magvar: number = this.getCurrentMagvar()): Degrees | null {
        if (tru === null) {
            return null;
        }
        return MagVar.trueToMagnetic(tru, magvar);
    }

    public magToTrue(mag: Degrees, magvar: number = this.getCurrentMagvar()): Degrees {
        return MagVar.magneticToTrue(mag, magvar);
    }

    /**
     * The variation that turns a true radial from a reference into the magnetic radial the unit shows, east positive.
     * A VOR (database or user) uses its own published variation; any other waypoint the variation model at its position.
     * Checked in the KLN 89 trainer, 2026-10-07 (VOR, #280) and 2026-10-12 (airport, NDB, intersection, user waypoint)
     */
    public static getReferenceMagvar(ref: Facility): number {
        if (FacilityUtils.isFacilityType(ref, FacilityType.VOR)) {
            return -(ref as VorFacility).magneticVariation; //The sim stores a VOR's variation with west positive (Nav2Page)
        }
        return MagVar.get(ref);
    }

    /**
     * The variation of a reference, east positive. An ordinary method over the static one, so that a unit may override
     * which variation a reference uses (KLN 90B 5-37; KLN 89 4-38 item 6)
     */
    public referenceMagvar(ref: Facility): number {
        return KLNMagvar.getReferenceMagvar(ref);
    }

    /**
     * The variation of the OBS course at the active waypoint, east positive. The OBS course is laid through the waypoint
     * and measured there (KLN 90B 5-37, KLN 89 4-38 item 6), so with a valid variation (KLN 90B 5-44) the waypoint's own
     * applies: a VOR's published one, any other waypoint the model at its position (referenceMagvar; the KLN 89 trainer
     * showed it at the waypoint, 2026-10-25, #371). Without a valid variation it is true north or the SET 2 value, also
     * for a VOR (#190)
     */
    public getMagvarForObs(wpt: Facility | null): number {
        if (wpt === null || !this.isMagvarValid()) {
            return this.getCurrentMagvar();
        }
        return this.referenceMagvar(wpt);
    }

    public getCurrentMagvar(): number {
        return this.isMagvarValid() ? this.dbMagvar : this.state.userMagvar;
    }

    /**
     * The variation of the navigation to the active waypoint, east positive: what the engine's DTK, bearing and track in
     * Leg mode and its outputs are magnetic by. The present one here, as the KLN 90B uses it; a unit may override it (the
     * KLN 89 navigates an approach by the approach's variation, whose message KLN 89 4-46 and 4-47 list).
     * getCurrentMagvar, and with it the default of trueToMag and magToTrue, keeps its meaning for every other caller
     */
    public getNavigationMagvar(): number {
        return this.getCurrentMagvar();
    }

    public getMagvarForCoordinates(coords: LatLonInterface): number {
        return MagVar.get(coords);
    }

    /**
     * The variation of the DTK of a plan row, the leg to leg.wpt from prev.wpt, east positive: the variation at the
     * waypoint before (getMagvarForCoordinates), as the KLN 90B uses it. A unit may override it for a leg of its
     * own kind (the KLN 89 shows an approach's legs by the approach's variation, KLN 89 4-46 and 4-47 list its message)
     */
    public getMagvarForLeg(leg: KLNFlightplanLeg, prev: KLNFlightplanLeg): number {
        return this.getMagvarForCoordinates(prev.wpt);
    }


    public tick(): void {
        const coords = this.position();
        this.lat = coords.lat;
        if (this.isMagvarValid()) {
            this.dbMagvar = MagVar.get(coords);
            this.state.userMagvar = 0; //Let's reset this to true north every time we cross 74°
        }
    }


}