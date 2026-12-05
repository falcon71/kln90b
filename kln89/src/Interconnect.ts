import {AircraftInputPorts, InputPort, SimVarInput} from "@klncore/inputs/InputPort";

/**
 * The inputs of the unit, one object each, behind the ports that the shared input code reads through. The KLN 89 has no
 * ARINC 429 input (Installation Manual figure 2-1): the air data and the heading come in on the serial input, as far
 * as the unit takes them at all, and the selected course comes from the OBS resolver. No failure system exists before
 * the first release (kln89/CLAUDE.md), so no port ever fails.
 */
export class Interconnect implements AircraftInputPorts {
    /** The gray code pressure altitude of an encoding altimeter */
    public readonly grayCode: InputPort = new SimVarInput("gray code");
    /** The serial input, RS-232 */
    public readonly rs232In: InputPort = new SimVarInput("RS-232 in");
    /** The selected course of the indicator */
    public readonly obsResolver: InputPort = new SimVarInput("OBS resolver");
    /** Whether the GPS is displayed on the indicator */
    public readonly gpsDisplayed: InputPort = new SimVarInput("GPS displayed");

    /** No air data computer on its own interface: the serial input carries it */
    public get airdata(): InputPort {
        return this.rs232In;
    }

    /** No heading interface of its own: the serial input carries it */
    public get heading(): InputPort {
        return this.rs232In;
    }

    /** The selected course comes from the OBS resolver */
    public get obs(): InputPort {
        return this.obsResolver;
    }
}
