import {CalcTickable} from "@klncore/TickController";
import {Airdata} from "@klncore/inputs/Airdata";
import {IndicatorInputs} from "@klncore/inputs/IndicatorInputs";
import {GPS} from "@klncore/gps/Gps";

/**
 * The calculation tick of the aircraft inputs and the receiver: the indicator, then the heading, then the receiver, then
 * the air data, the order of the KLN 90B's SensorsIn without its fuel computer. The receiver's measurement reads the
 * altitude of the tick before by design. The tick controller runs it once per second while the unit is powered.
 */
export class InputsTick implements CalcTickable {
    constructor(private readonly indicator: IndicatorInputs, private readonly gps: GPS, private readonly airdata: Airdata) {
    }

    public tick(): void {
        this.indicator.readIndicator();
        this.indicator.readHeading();
        this.gps.tick();
        this.airdata.tick();
    }

    /** The receiver carries its clock over the time the ticks stood */
    public onTicksStopped(): void {
        this.gps.onTicksStopped();
    }
}
