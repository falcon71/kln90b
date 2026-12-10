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

//The physical interfaces of the KLN 89, one object each, after the signal descriptions and the pin lists of its
//installation manual (IM 1-2 to 1-4, 2-4 to 2-8; the interconnect drawing, figure 2-17). Two connectors, P891 and P892,
//and no ARINC 429 at all. Every SimVar the unit reads or writes for an input or an output goes through the port of the
//interface the real unit uses for it, so the code says which SimVars an interface carries (spec of session 9, section
//4). The "Real unit:" comments at the call sites explain the value; the comments here explain the wire.

/**
 * The interfaces of the unit, one port each, behind the ports that the shared input code reads through. The KLN 89 has
 * no ARINC 429 input (IM figure 2-1): the air data and the heading come in on the serial input, as far as the unit takes
 * them at all, and the selected course comes from the OBS resolver. No failure system exists before the first release
 * (kln89/CLAUDE.md), so no port ever fails.
 */
export class Interconnect implements AircraftInputPorts {
    /**
     * The lateral deviation, P892-11 +L and P892-12 +R: a differential pair of +/-300 mV range that drives up to five 1 kOhm
     * loads (IM 1-3, 2-6). Carries the D-bar's deflection and its scale
     */
    public readonly analogNav: OutputPort = new SimVarOutput("lateral deviation");
    /**
     * The flags of the lateral deviation, three pairs of pins the unit drives apart (IM 1-3, 1-4): the lateral deviation
     * flag, P891-10 + against P891-11 - (350 to 900 mV valid, about 50 mV in view; IM 1-3, 2-5); the lateral superflag,
     * P892-9, near the bus voltage when valid and 3.5 V or less when not (IM 1-3, 2-6); and the TO/FROM pair, P892-32 +TO
     * against P892-33 +FROM, 100 to 900 mV positive for TO and negative for FROM (IM 1-4, 2-8). One port, because the
     * sim has one flag for all of them
     */
    public readonly superflag: OutputPort = new SimVarOutput("lateral flags");
    /**
     * The OBI bus, P891-7 sync, P891-8 clock, P891-9 data: the bearing to the active waypoint in the manufacturer's
     * serial format, for its own RMIs, or as sine and cosine through a KDA 692 (IM 1-2, 2-4, 2-5)
     */
    public readonly obiBus: OutputPort = new SimVarOutput("OBI bus");
    /**
     * The waypoint annunciator, P891-15: pulled low to light a remote lamp, sinks up to 250 mA; on while waypoint alerting
     * runs (IM 1-3, 2-5)
     */
    public readonly wptAnnunciator: OutputPort = new SimVarOutput("WPT annunciator");
    /**
     * The message annunciator, P891-16: pulled low to light a remote lamp, sinks up to 250 mA; on while the message prompt
     * is on (IM 1-3, 2-5)
     */
    public readonly msgAnnunciator: OutputPort = new SimVarOutput("MSG annunciator");
    /**
     * The altitude alert annunciator, P891-19 ALT ALERT: pulled low to sound a Sonalert or light a remote lamp, unless the
     * pin is strapped to ground (Output.AltitudeAlertEnabled false) (IM 1-3, 2-5, 2-7, 2-62)
     */
    public readonly altitudeAlertAnnunciator: OutputPort = new SimVarOutput("altitude alert annunciator");
    /**
     * The altitude alert audio, P892-15 and P892-16: a 1 kHz tone to an audio panel input, its level set by the volume of
     * SET 9 (IM 1-3, 1-4, 2-6)
     */
    public readonly altitudeAlertAudio: OutputPort = new SimVarOutput("altitude alert audio");
    /**
     * The approach arm annunciator, P891-17, and the approach active annunciator, P891-18: pulled low to light a remote
     * lamp, sink up to 250 mA each; on in approach arm and approach active mode (IM 1-3, 2-5)
     */
    public readonly approachLamps: OutputPort = new SimVarOutput("approach annunciators");
    /**
     * FCS LOC ENG, P892-17: a discrete for a flight control system, active while the deviation's scale is 0.3 NM, and
     * already while it changes from 1.0 to 0.3 (IM 2-7)
     */
    public readonly fcsLocEng: OutputPort = new SimVarOutput("FCS LOC ENG");
    /**
     * The general RS-232 output, P891-2: 9600 baud, 8 data bits, no parity, one stop bit, one block per item, every item
     * at least every 2 s (IM 2-4, A-8 to A-12). The KLN 89 has no configuration for it (IM 2-61 to 2-64 have none) and no
     * other data output, so it always carries the navigation data
     */
    public readonly rs232Out: OutputPort = new SimVarOutput("RS-232 out");
    /** Fictional: what no wire carries, the sim's own SimVars */
    public readonly sim: OutputPort = new SimVarOutput("sim");

    /** The aircraft's power, P892-19, 11 to 33 V DC against the ground of P892-20 (IM 1-1, 2-7) */
    public readonly power: InputPort = new SimVarInput("A/C power");
    /** The gray code pressure altitude of an encoding altimeter */
    public readonly grayCode: InputPort = new SimVarInput("gray code");
    /** The serial input, RS-232 */
    public readonly rs232In: InputPort = new SimVarInput("RS-232 in");
    /** The selected course of the indicator */
    public readonly obsResolver: InputPort = new SimVarInput("OBS resolver");
    /** Whether the GPS is displayed on the indicator */
    public readonly gpsDisplayed: InputPort = new SimVarInput("GPS displayed");

    /**
     * @param settings Output.WriteGPSSimVars, read at every call of gps(): the poll of the overrides switches it at runtime
     */
    constructor(private readonly settings: { output: { writeGPSSimVars: boolean } }) {
    }

    /**
     * The port of an output whose SimVar is one of the sim's GPS SimVars: the port while Output.WriteGPSSimVars holds,
     * else the null port, as the KLN 90B's Interconnect.gps(). The setting is read at every call, so that a change takes
     * effect at the next write. The L:KLN90B_* outputs of the real pins never go through here
     */
    public gps(port: OutputPort): OutputPort {
        return this.writesGpsSimVars ? port : NULL_OUTPUT;
    }

    /** Whether the unit writes the sim's GPS SimVars now (Output.WriteGPSSimVars) */
    public get writesGpsSimVars(): boolean {
        return this.settings.output.writeGPSSimVars;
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
