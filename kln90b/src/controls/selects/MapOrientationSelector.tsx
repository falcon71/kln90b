import {FSComponent, UserSetting} from "@microsoft/msfs-sdk";
import {SelectField} from "./SelectField";
import {KLN90PlaneSettings} from "../../settings/KLN90BPlaneSettings";
import {TickController} from "@klncore/TickController";
import {padInt} from "@klncore/data/NumberFormat";
import {roundBearing} from "../../data/Coordinates";
import {Sensors} from "../../Sensors";
import {effectiveMapOrientation, Nav5Orientation} from "../../settings/KLN90BUserSettings";
import {ModeController} from "@klncore/services/ModeController";
import {NavPageState} from "../../data/VolatileMemory";


export class MapOrientationSelector extends SelectField {


    private constructor(valueSet: string[], value: number, private readonly options: KLN90PlaneSettings, private readonly orientationSetting: UserSetting<Nav5Orientation>, private readonly sensors: Sensors, private readonly modeController: ModeController, private readonly navState: NavPageState, changedCallback: (value: number) => void) {
        super(valueSet, value, changedCallback);
    }

    public static build(options: KLN90PlaneSettings, orientationSetting: UserSetting<Nav5Orientation>, sensors: Sensors, modeController: ModeController, navState: NavPageState): MapOrientationSelector {
        return new MapOrientationSelector(this.getValueset(options.input.headingInput), effectiveMapOrientation(orientationSetting.get(), options.input.headingInput), options, orientationSetting, sensors, modeController, navState, (orientation) => this.saveMapOrientation(orientationSetting, orientation));
    }

    /**
     * 3-35, #498: HDG up is offered with a configured heading input, also while it has failed
     */
    private static getValueset(headingAvailable: boolean): string[] {
        return headingAvailable ? ["N^  ", "DTK^", "TK^ ", "HDG^"] : ["N^  ", "DTK^", "TK^ "];
    }

    private static saveMapOrientation(orientationSetting: UserSetting<Nav5Orientation>, orientation: Nav5Orientation): void {
        orientationSetting.set(orientation);
    }

    /**
     * 3-35
     * @param blink
     */
    override tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }

        if (this.isFocused) {
            this.ref.instance.textContent = this.valueSet[this.value];
            this.ref!.instance.classList.add("inverted");
        } else {
            this.ref!.instance.classList.remove("inverted");

            switch (effectiveMapOrientation(this.value, this.options.input.headingInput)) {
                case Nav5Orientation.NORTH_UP:
                    this.ref.instance.textContent = "N^  ";
                    break;
                case Nav5Orientation.DTK_UP:
                    //#627: dashes without an active waypoint, in OBS mode too (the KLN 89 trainer, 2026-12-27)
                    this.ref.instance.textContent = this.formatDegrees(this.navState.activeWaypoint.getActiveWpt() === null ? null : this.modeController.getDtkOrObsMagnetic());
                    break;
                case Nav5Orientation.TK_UP:
                    this.ref.instance.textContent = this.formatDegrees(this.modeController.getTrackMag());
                    break;
                case Nav5Orientation.HDG_UP:
                    this.ref.instance.textContent = this.formatDegrees(this.sensors.in.headingGyro);
                    break;
            }
        }
    }

    private formatDegrees(degrees: number | null): string {
        if (degrees === null) {
            return "---°";
        }
        return `${padInt(roundBearing(degrees), 3)}°`;
    }
}