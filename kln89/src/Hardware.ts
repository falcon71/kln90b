import {SimVarValueType} from "@microsoft/msfs-sdk";
import {LVarNames} from "./LVars";

/**
 * The physical state of the unit that has no connector pin: the position of the inner knob, and whether the unit is
 * taken out of the aircraft
 */
export class Hardware {

    public isScanPulled: boolean = false;

    /**
     * True while the unit is disabled for hot swapping (L:KLN90B_Disabled, as on the KLN 90B; spec of
     * session 9, section 7.2). A disabled unit is one that has been taken out of the aircraft, not one that is switched
     * off, so the flag is the physical state of the device and lives here, beside the inner knob. While it is set the
     * unit:
     * - takes no input: no H event reaches it, the power events included, so its power follows only the electricity
     *   SimVar of panel.xml (the KLN 90B's #138);
     * - writes none of the GPS SimVars and does not claim GPS OVERRIDDEN, also not at a power change (the KLN 90B's
     *   #350). A power change still writes the null state of the L:KLN90B_* outputs;
     * - runs no ticks;
     * - resumes where it left off when it is put back.
     *
     * The boot sets it once from L:KLN90B_Disabled, before the outputs exist, so that a unit that is disabled at the
     * load does not claim the GPS (the KLN 90B's #609). From the end of the boot only SimVarSync.setDisabled sets it,
     * from its 100 ms poll of the LVar. Nothing else reads the LVar: every gate reads this flag (the KLN 90B's ruling:
     * reading the LVar is expensive), and lags the LVar by at most one poll.
     */
    public isDisabled: boolean = false;

    /** Null until the boot has parsed panel.xml, which names the LVars' prefix (#578) */
    private lvars: LVarNames | null = null;

    /**
     * Gives the unit the names of its LVars and writes the knob's position, which before was only kept: the prefix of
     * the names is a key of panel.xml, which the boot reads after the first events can arrive (#578)
     */
    public setLVars(lvars: LVarNames): void {
        this.lvars = lvars;
        SimVar.SetSimVarValue(lvars.SCAN, SimVarValueType.Bool, this.isScanPulled);
    }

    /** Writes the LVar only when the position changes */
    public setScanPulled(pulled: boolean): void {
        if (pulled !== this.isScanPulled) {
            this.isScanPulled = pulled;
            if (this.lvars !== null) {
                SimVar.SetSimVarValue(this.lvars.SCAN, SimVarValueType.Bool, pulled);
            }
        }
    }

}
