import {CalcTickable} from "@klncore/TickController";
import {Airdata} from "@klncore/inputs/Airdata";
import {IndicatorInputs} from "@klncore/inputs/IndicatorInputs";

/**
 * The calculation tick of the aircraft inputs: the indicator, then the heading, then the air data. The tick controller
 * runs it once per second while the unit is powered.
 */
export class InputsTick implements CalcTickable {
    constructor(private readonly indicator: IndicatorInputs, private readonly airdata: Airdata) {
    }

    public tick(): void {
        this.indicator.readIndicator();
        this.indicator.readHeading();
        this.airdata.tick();
    }
}
