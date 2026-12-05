import {CalcTickable} from "@klncore/TickController";
import {Airdata} from "@klncore/inputs/Airdata";
import {IndicatorInputs} from "@klncore/inputs/IndicatorInputs";
import {GPS} from "@klncore/gps/Gps";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";

/**
 * The calculation tick of the aircraft inputs and the receiver: the indicator, then the heading, then the receiver, then
 * the air data, the order of the KLN 90B's SensorsIn without its fuel computer, and then the magnetic model at the
 * receiver's new position, which the KLN 90B ticks right after its sensors. The receiver's measurement reads the
 * altitude of the tick before by design. The tick controller runs it once per second while the unit is powered.
 */
export class InputsTick implements CalcTickable {
    constructor(private readonly indicator: IndicatorInputs, private readonly gps: GPS, private readonly airdata: Airdata,
                private readonly magvar: KLNMagvar) {
    }

    public tick(): void {
        this.indicator.readIndicator();
        this.indicator.readHeading();
        this.gps.tick();
        this.airdata.tick();
        this.magvar.tick();
    }

    /** The receiver carries its clock over the time the ticks stood */
    public onTicksStopped(): void {
        this.gps.onTicksStopped();
    }
}
