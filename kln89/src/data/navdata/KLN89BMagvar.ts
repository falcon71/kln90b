import {Facility, FacilityType, FacilityUtils, LatLonInterface} from "@microsoft/msfs-sdk";
import {KLNMagvar, MagvarState} from "@klncore/data/navdata/KLNMagvar";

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
 * The magnetic variation of the KLN 89B, ORS 02 (4-46, 4-47; design of session 13, sections 10.1 and 10.2):
 * - Auto: the model at the receiver's position inside the coverage, true north outside it (the core would take the
 *   pilot's value there, which this unit keeps while Auto is on).
 * - Manual: the pilot's value everywhere, inside the coverage too, and kept there, where the KLN 90B goes back to the
 *   model. It reaches every magnetic number but what belongs to a VOR (the KLN 89 trainer, 2026-12-08, design section
 *   3b): a VOR's published variation stays for its radials and for the OBS course to it (the trainer, 2026-10-25). The
 *   runway numbers of APT 4 never ask this class (AptPage).
 * `isMagvarValid` stays the core's: it decides Auto and its message.
 */
export class KLN89BMagvar extends KLNMagvar {

    constructor(position: () => LatLonInterface, private readonly kln89State: KLN89BMagvarState) {
        super(position, kln89State);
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
     * (true north outside the coverage, also for a VOR, #190)
     */
    public override getMagvarForObs(wpt: Facility | null): number {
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
