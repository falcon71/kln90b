import {PageProps, UiElement, UIElementChildren} from "../pages/Page";
import {SelectField} from "./selects/SelectField";
import {FSComponent, NodeReference, UserSetting, VNode} from "@microsoft/msfs-sdk";
import {effectiveMapOrientation, Nav5Orientation, SuperNav5VOR} from "../settings/KLN90BUserSettings";
import {KLN90PlaneSettings} from "../settings/KLN90BPlaneSettings";
import {BearingDisplay} from "./displays/BearingDisplay";
import {Degrees} from "@klncore/data/Units";
import {CursorController} from "../pages/CursorController";

type SuperNav5RightTypes = {
    vor: SelectField,
    ndb: SelectField,
    apt: SelectField,
    orientationValue: BearingDisplay,
    orientation: SelectField,
}

export class SuperNav5Right implements UiElement {
    public readonly children: UIElementChildren<SuperNav5RightTypes>;
    protected readonly ref: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly orientationSetting: UserSetting<Nav5Orientation>;

    constructor(private props: PageProps, private cursorController: CursorController) {

        this.orientationSetting = this.props.userSettings.getSetting("superNav5MapOrientation");
        this.children = new UIElementChildren<SuperNav5RightTypes>({
            vor: new SelectField(["OFF", "  H", " LH", "TLH"], this.props.userSettings.getSetting("superNav5Vor").get(), this.saveVor.bind(this)),
            ndb: new SelectField(["OFF", " ON"], this.props.userSettings.getSetting("superNav5Ndb").get() ? 1 : 0, this.saveNdb.bind(this)),
            apt: new SelectField(["OFF", " ON"], this.props.userSettings.getSetting("superNav5Apt").get() ? 1 : 0, this.saveApt.bind(this)),
            orientationValue: new BearingDisplay(this.getOrientationValue()),
            orientation: new SelectField(this.getOrientationValueset(props.planeSettings.input.headingInput), effectiveMapOrientation(this.orientationSetting.get(), props.planeSettings.input.headingInput), this.saveMapOrientation.bind(this)),

        });
    }

    public render(): VNode {
        return (<div ref={this.ref} class="d-none super-nav5-right-controls-parent">
            <pre class="super-nav5-right-controls glow">
                ÜVOR:{this.children.get("vor").render()}<br/>
                ÝNDB:{this.children.get("ndb").render()}<br/>
                ŸAPT:{this.children.get("apt").render()}<br/>
                &nbsp{this.children.get("orientationValue").render()}{this.children.get("orientation").render()}<br/>
            </pre>
        </div>);
    }

    public tick(blink: boolean): void {
        this.children.get("orientationValue").bearing = this.getOrientationValue();

        if (this.cursorController.cursorActive) {
            this.ref.instance.classList.remove("d-none");
        } else {
            this.ref.instance.classList.add("d-none");
        }
    }

    private getOrientationValue(): Degrees | null {
        switch (effectiveMapOrientation(this.orientationSetting.get(), this.props.planeSettings.input.headingInput)) {
            case Nav5Orientation.NORTH_UP:
                return 0;
            case Nav5Orientation.DTK_UP:
                //#627: dashes without an active waypoint, in OBS mode too (the KLN 89 trainer, 2026-12-27)
                return this.props.memory.navPage.activeWaypoint.getActiveWpt() === null ? null : this.props.modeController.getDtkOrObsMagnetic();
            case Nav5Orientation.TK_UP:
                return this.props.modeController.getTrackMag();
            case Nav5Orientation.HDG_UP:
                return this.props.sensors.in.headingGyro;
        }
    }

    /**
     * 3-35, #498: HDG up is offered with a configured heading input, also while it has failed
     */
    private getOrientationValueset(headingAvailable: boolean): string[] {
        return headingAvailable ? [" N^", "Ó^", "Ö^", "Ú^"] : [" N^", "Ó^", "Ö^"];
    }

    private saveVor(vor: SuperNav5VOR): void {
        this.props.userSettings.getSetting("superNav5Vor").set(vor);
    }

    private saveNdb(ndb: number): void {
        this.props.userSettings.getSetting("superNav5Ndb").set(ndb === 1);
    }

    private saveApt(apt: number): void {
        this.props.userSettings.getSetting("superNav5Apt").set(apt === 1);
    }

    private saveMapOrientation(orientation: Nav5Orientation): void {
        this.props.userSettings.getSetting("superNav5MapOrientation").set(orientation);
    }


}