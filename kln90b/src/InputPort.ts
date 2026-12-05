import {SimVarValueType} from "@microsoft/msfs-sdk";

/**
 * One physical input of the unit
 */
export interface InputPort {
    readonly name: string;
    /**
     * False while nothing arrives on this interface: a failure of the part is effective (#458). Readers check it once
     * per tick, not per SimVar
     */
    readonly isReceiving: boolean;

    read(simVar: string, unit: SimVarValueType | string): any;
}

export class SimVarInput implements InputPort {
    /**
     * @param name The name of the interface
     * @param isFailed Whether a failure of the part is effective; never, for a port no failure takes
     */
    constructor(public readonly name: string, private readonly isFailed: () => boolean = () => false) {
    }

    /**
     * False while a failure of the part is effective (#458). read() does not look: the readers ask once per tick and
     * treat the value as missing
     */
    public get isReceiving(): boolean {
        return !this.isFailed();
    }

    public read(simVar: string, unit: SimVarValueType | string): any {
        return SimVar.GetSimVarValue(simVar, unit);
    }
}

/**
 * The input ports that code reading the aircraft's indicators and air data asks for. A unit's interconnect implements
 * it with the ports of its own connector
 */
export interface AircraftInputPorts {
    /** The gray code pressure altitude of an encoding altimeter */
    readonly grayCode: InputPort;
    /** The serial input that carries the barometer setting, and the air data and the heading of a unit that has no other */
    readonly rs232In: InputPort;
    /** The air data computer */
    readonly airdata: InputPort;
    /** The selected course of the indicator */
    readonly obs: InputPort;
    /** The heading */
    readonly heading: InputPort;
    /** Whether the GPS is displayed on the indicator */
    readonly gpsDisplayed: InputPort;
}
