import {FSComponent, UserSetting, VNode} from "@microsoft/msfs-sdk";
import {SelectField} from "./SelectField";
import {NavPageState} from "../../data/VolatileMemory";
import {TickController} from "@klncore/TickController";
import {padInt} from "@klncore/data/NumberFormat";
import {roundBearing} from "../../data/Coordinates";
import {Sensors} from "../../Sensors";
import {SuperNav5Field2} from "../../settings/KLN90BUserSettings";
import {UIElementChildren} from "../../pages/Page";
import {ObsDtkElement} from "./ObsDtkElement";
import {KLN90PlaneSettings} from "../../settings/KLN90BPlaneSettings";
import {ModeController} from "@klncore/services/ModeController";

type SuperNav5Field2SelectorTypes = {
    obsdtk: ObsDtkElement,
}

export class SuperNav5Field2Selector extends SelectField {

    public override children: UIElementChildren<SuperNav5Field2SelectorTypes>;


    private constructor(valueSet: string[], private readonly setting: UserSetting<SuperNav5Field2>, private readonly state: NavPageState, private readonly sensors: Sensors, planeSettings: KLN90PlaneSettings, private readonly modeController: ModeController, changedCallback: (value: number) => void) {
        super(valueSet, setting.get(), changedCallback);
        this.children = new UIElementChildren<SuperNav5Field2SelectorTypes>({
            //5-35, #500: by the value, not by isVisible: the course is also hidden while field 2 itself is focused
            obsdtk: new ObsDtkElement(planeSettings, sensors, modeController, true, () => this.value === SuperNav5Field2.DTK),
        });
    }

    public static build(setting: UserSetting<SuperNav5Field2>, state: NavPageState, sensors: Sensors, planeSettings: KLN90PlaneSettings, modeController: ModeController): SuperNav5Field2Selector {
        return new SuperNav5Field2Selector(["DTK   ", "BRG   ", "RAD   "], setting, state, sensors, planeSettings, modeController, (field) => this.saveSetting(setting, field));
    }

    private static saveSetting(setting: UserSetting<SuperNav5Field2>, field: SuperNav5Field2): void {
        setting.set(field);
    }

    public override render(): VNode {
        return (
            <span><span ref={this.ref}>{this.valueSet[this.value]}</span>{this.children.get("obsdtk").render()}</span>);
    }

    /**
     * 3-35
     * @param blink
     */
    override tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }

        let field: SuperNav5Field2 = this.value;

        if (this.state.activeWaypoint.getFromLeg()?.path.isGreatCircle() === false) {
            //6-18 Overriden to DTK, when an arc is active
            field = SuperNav5Field2.DTK;
        }

        if (this.isFocused) {
            this.ref.instance.textContent = this.valueSet[this.value];
            this.ref!.instance.classList.add("inverted");
        } else {
            this.ref!.instance.classList.remove("inverted");



            switch (field) {
                case SuperNav5Field2.DTK:
                    //4-9; 5-35, #396: the colon after OBS says the course can be entered on the unit
                    if (this.modeController.isObsModeActive()) {
                        this.ref.instance.textContent = this.children.get("obsdtk").canObsBeEntered() ? "Ù:" : "Ù";
                    } else {
                        this.ref.instance.textContent = "Ó";
                    }
                    break;
                case SuperNav5Field2.BRG:
                    this.ref.instance.textContent = "Ô" + this.formatDegrees(this.modeController.getBearingToActiveMag());
                    break;
                case SuperNav5Field2.RAD:
                    this.ref.instance.textContent = "Õ" + this.formatDegrees(this.toRadial(this.modeController.getBearingToActiveMag()));
                    break;
            }
        }

        this.children.get("obsdtk").isVisible = field === SuperNav5Field2.DTK && !this.isFocused;
    }

    private toRadial(bearing: number | null): number | null {
        return bearing === null ? null : (bearing + 180) % 360;
    }

    private formatDegrees(degrees: number | null): string {
        if (degrees === null) {
            return "---°";
        }
        return `${padInt(roundBearing(degrees), 3)}°`;
    }
}