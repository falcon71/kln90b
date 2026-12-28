import {FSComponent, NavMath, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {NO_CHILDREN} from "../../pages/Page";
import {EnterResult, Field} from "../../pages/CursorController";
import {padInt} from "@klncore/data/NumberFormat";
import {roundBearing} from "../../data/Coordinates";
import {TickController} from "@klncore/TickController";
import {KLN90PlaneSettings} from "../../settings/KLN90BPlaneSettings";
import {Sensors} from "../../Sensors";
import {ModeController} from "@klncore/services/ModeController";

/**
 * 5-35 Unlike the BearingFieldset, this is one whole select
 */
export class ObsDtkElement implements Field {


    readonly children = NO_CHILDREN;
    public readonly isEntered: boolean = false;
    public isFocused: boolean = false;
    public isVisible: boolean = true;

    protected readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();


    /**
     * @param withoutDegreeWhenEditable Super NAV 5 (#396): where the course can be entered, the colon after OBS takes the
     * cell of the degree sign
     * @param shownInPlace Super NAV 5 (5-35, #500): whether the host shows the course in place of the desired track.
     * Hidden behind BRG or RAD, the course is no cursor stop
     */
    constructor(private readonly planeSettings: KLN90PlaneSettings,
                private readonly sensors: Sensors,
                private readonly modeController: ModeController,
                private readonly withoutDegreeWhenEditable: boolean = false,
                private readonly shownInPlace: () => boolean = () => true) {
    }

    /**
     * Read when the cursor collects its fields, so that a change of field 2 counts at the next knob step and not one
     * display tick later (#500)
     */
    public get isReadonly(): boolean {
        return !this.canObsBeEntered() || !this.shownInPlace();
    }

    /**
     * A cursor on the course stays when the unit begins to read it from the indicator (the KLN 89 trainer, 2026-12-28; the
     * maintainer, 2026-12-28; #675), but not when OBS mode ends or the host hides the course (#500)
     */
    public get keepsCursorWhenReadonly(): boolean {
        return this.modeController.isObsModeActive() && this.shownInPlace();
    }

    public clear(): boolean {
        return false;
    }

    public enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    public innerLeft(): boolean {
        return this.step(-1);
    }

    public innerRight(): boolean {
        return this.step(1);
    }

    /** The knob is taken on a course read from the indicator too, and changes nothing there (#675) */
    private step(clicks: 1 | -1): boolean {
        if (this.canObsBeEntered()) {
            this.modeController.stepObs(clicks);
        }
        return true;
    }

    public isClearAccepted(): boolean {
        return false;
    }

    public isEnterAccepted(): boolean {
        return false;
    }

    public outerLeft(): boolean {
        return false;
    }

    public outerRight(): boolean {
        return false;
    }

    public render(): VNode {
        return (
            <span ref={this.ref}>{this.getDisplayValue()}</span>);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }

        if (this.isVisible) {
            this.ref.instance.classList.remove("d-none");
        } else {
            this.ref.instance.classList.add("d-none");
        }

        if (blink && this.isFlashing()) {
            this.ref.instance.classList.add("blink");
        } else {
            this.ref.instance.classList.remove("blink");
        }

        this.ref.instance.textContent = this.getDisplayValue();

        if (this.isFocused) {
            this.ref!.instance.classList.add("inverted");
        } else {
            this.ref!.instance.classList.remove("inverted");
        }
    }

    private getDisplayValue(): string {
        const dtk = this.modeController.getDtkOrObsMagnetic();
        const degree = this.withoutDegreeWhenEditable && this.canObsBeEntered() ? "" : "°";
        return dtk === null ? `---${degree}` : `${padInt(roundBearing(dtk), 3)}${degree}`;
    }

    public canObsBeEntered(): boolean {
        return this.modeController.isObsModeActive() &&
            (this.planeSettings.output.obsTarget !== 0 || this.sensors.in.obsMag === null);
    }

    //4-9
    private isFlashing(): boolean {
        const dtk = this.modeController.getDtkOrObsMagnetic();
        return this.sensors.in.obsMag !== null && dtk !== null && Math.abs(NavMath.diffAngle(this.sensors.in.obsMag, dtk)) > 10;
    }

    public keyboard(key: string): boolean {
        return false;
    }
}