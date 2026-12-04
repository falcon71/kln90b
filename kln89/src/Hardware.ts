import {SimVarValueType} from "@microsoft/msfs-sdk";
import {LVAR_SCAN} from "./LVars";

/** The physical state of the front panel that has no connector pin: the position of the inner knob */
export class Hardware {

    public isScanPulled: boolean = false;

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
