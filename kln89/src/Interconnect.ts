import {SimVarValueType} from "@microsoft/msfs-sdk";
import {AircraftInputPorts, InputPort, SimVarInput} from "@klncore/inputs/InputPort";

/**
 * One output of the unit. No port fails before the failure system comes (kln89/CLAUDE.md), so it has no state of its
 * own, unlike the KLN 90B's
 */
export interface OutputPort {
    readonly name: string;

    write(simVar: string, unit: SimVarValueType | string, value: number | boolean | string): void;
}

/** An output that writes its SimVars */
export class SimVarOutput implements OutputPort {
    constructor(public readonly name: string) {
    }

    public write(simVar: string, unit: SimVarValueType | string, value: number | boolean | string): void {
        SimVar.SetSimVarValue(simVar, unit, value);
    }
}

/** Where a write goes that must not reach the sim: the GPS SimVars without Output.WriteGPSSimVars. It drops every write */
export const NULL_OUTPUT: OutputPort = {
    name: "none",
    write(): void {
    },
};

/**
 * The inputs of the unit, one object each, behind the ports that the shared input code reads through. The KLN 89 has no
 * ARINC 429 input (Installation Manual figure 2-1): the air data and the heading come in on the serial input, as far
 * as the unit takes them at all, and the selected course comes from the OBS resolver. No failure system exists before
 * the first release (kln89/CLAUDE.md), so no port ever fails.
 */
export class Interconnect implements AircraftInputPorts {
    /**
     * The sim's GPS SimVars, the null port without Output.WriteGPSSimVars, as the KLN 90B's Interconnect.gps(). They
     * stand for the unit's navigation outputs together (the analog deviation and the serial output); session 9 gives the
     * outputs their ports
     */
    public readonly gps: OutputPort;

    /** The gray code pressure altitude of an encoding altimeter */
    public readonly grayCode: InputPort = new SimVarInput("gray code");
    /** The serial input, RS-232 */
    public readonly rs232In: InputPort = new SimVarInput("RS-232 in");
    /** The selected course of the indicator */
    public readonly obsResolver: InputPort = new SimVarInput("OBS resolver");
    /** Whether the GPS is displayed on the indicator */
    public readonly gpsDisplayed: InputPort = new SimVarInput("GPS displayed");

    /**
     * @param settings Whether the unit writes the GPS SimVars (Output.WriteGPSSimVars), read once: the KLN 89 has no
     * LVar that switches it at runtime
     */
    constructor(settings: { output: { writeGPSSimVars: boolean } }) {
        this.gps = settings.output.writeGPSSimVars ? new SimVarOutput("GPS SimVars") : NULL_OUTPUT;
    }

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
