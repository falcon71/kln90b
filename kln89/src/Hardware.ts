import {SimVarValueType} from "@microsoft/msfs-sdk";
import {LVAR_SCAN} from "./LVars";

/**
 * The physical state of the unit that has no connector pin: the position of the inner knob, and whether the unit is
 * taken out of the aircraft
 */
export class Hardware {

    public isScanPulled: boolean = false;

    /**
     * True while the unit is disabled for hot swapping (L:KLN89_Disabled, the KLN 90B's L:KLN90B_Disabled; spec of
     * session 9, section 7.2). A disabled unit is one that has been taken out of the aircraft, not one that is switched
     * off, so the flag is the physical state of the device and lives here, beside the inner knob. While it is set the
     * unit:
     * - takes no input: no H event reaches it, the power events included, so its power follows only the electricity
     *   SimVar of panel.xml (the KLN 90B's #138);
     * - writes none of the GPS SimVars and does not claim GPS OVERRIDDEN, also not at a power change (the KLN 90B's
     *   #350). A power change still writes the null state of the L:KLN89_* outputs;
     * - runs no ticks;
     * - resumes where it left off when it is put back.
     *
     * Only SimVarSync.setDisabled sets it, from its 100 ms poll of L:KLN89_Disabled, which is the only read of that LVar.
     * Every gate reads this flag, never the LVar (the KLN 90B's ruling: reading the LVar is expensive), and lags the LVar
     * by at most one poll.
     */
    public isDisabled: boolean = false;

    constructor() {
        SimVar.SetSimVarValue(LVAR_SCAN, SimVarValueType.Bool, this.isScanPulled);
    }

    /** Writes the LVar only when the position changes */
    public setScanPulled(pulled: boolean): void {
        if (pulled !== this.isScanPulled) {
            this.isScanPulled = pulled;
            SimVar.SetSimVarValue(LVAR_SCAN, SimVarValueType.Bool, pulled);
        }
    }

}
