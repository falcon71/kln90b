import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {TickController} from "@klncore/TickController";
import {padFixed} from "@klncore/data/NumberFormat";
import {NavPageState} from "../../data/VolatileMemory";
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN} from "../../pages/Page";

/**
 * The CDI scale field of MOD 1 and MOD 2 (5-38). It shows the scale in use, also on its way between two steps, once a second and at a click (the
 * KLN 89 trainer, 2026-12-29), so it is no SelectField with a list of values. The knob, clockwise the wider side, works by the rule of
 * CdiScale.click on the mode of the moment, not on what the field shows (#260, #660)
 */
export class CdiScaleField implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public isFocused = false;
    public readonly isReadonly = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(private readonly navState: NavPageState) {
    }

    public render(): VNode {
        return (<span ref={this.ref}>{this.text()}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }

        this.ref.instance.textContent = this.text();

        if (this.isFocused) {
            this.ref.instance.classList.add("inverted");
        } else {
            this.ref.instance.classList.remove("inverted");
        }
    }

    private text(): string {
        return padFixed(this.navState.cdiScale.shown, 1, 2);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    public innerLeft(): boolean {
        this.navState.cdiScale.click(true);
        return true;
    }

    public innerRight(): boolean {
        this.navState.cdiScale.click(false);
        return true;
    }

    public outerLeft(): boolean {
        return false;
    }

    public outerRight(): boolean {
        return false;
    }

    public isEnterAccepted(): boolean {
        return false;
    }

    public enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    public isClearAccepted(): boolean {
        return false;
    }

    public clear(): boolean {
        return false;
    }

    public keyboard(key: string): boolean {
        return false;
    }
}
