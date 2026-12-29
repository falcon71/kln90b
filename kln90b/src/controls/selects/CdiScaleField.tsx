import {padFixed} from "@klncore/data/NumberFormat";
import {selectableScales, shownScale} from "@klncore/data/navdata/CdiScaleChoices";
import {ScaleStep} from "@klncore/data/navdata/CdiScale";
import {SelectField} from "./SelectField";
import {NavPageState} from "../../data/VolatileMemory";

const formatScale = (scale: number): string => padFixed(scale, 1, 2);

/**
 * The CDI scale field of MOD 1 and MOD 2 (5-38)
 */
export class CdiScaleField extends SelectField {
    private readonly shown: { scales: ScaleStep[] };

    constructor(private readonly navState: NavPageState) {
        const shown = {scales: selectableScales(navState)};
        //#260: a knob click sets the scale from the list the pilot saw, not from the list of a mode that changed since
        super(shown.scales.map(formatScale), shown.scales.indexOf(shownScale(navState)), idx => navState.cdiScale.setStep(shown.scales[idx]));
        this.shown = shown;
    }

    public override tick(blink: boolean): void {
        //The choices follow the mode at every display tick (#260)
        this.shown.scales = selectableScales(this.navState);
        this.valueSet = this.shown.scales.map(formatScale);
        this.value = this.shown.scales.indexOf(shownScale(this.navState));
        super.tick(blink);
    }
}
