import {CalcTickable} from "@klncore/TickController";

/** What the tick drives: the outputs of the unit that analog circuitry filters */
export interface FilteredOutputs {
    setFilteredOutputs(): void;
}

export class SignalOutputFillterTick implements CalcTickable {


    constructor(private readonly outputs: FilteredOutputs) {
    }

    public tick(): void {
        this.outputs.setFilteredOutputs();

    }

}
