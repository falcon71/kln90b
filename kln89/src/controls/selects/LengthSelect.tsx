import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN} from '../../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "../FieldLook";

/**
 * The runway length of SET 6 (KLN 89 3-28; the KLN 89 trainer, 2026-12-06): the inner knob steps the length at once,
 * without ENT, and saves it; ENT and CLR do nothing and the cursor stays. It looks as a KnobSelect does: the characters
 * flash and the underline stays lit. Its text changes with the unit of SET 8, and is padded to the width of the longer
 * unit so that the underline covers the same cells for `m` as for `ft`.
 */
export class LengthSelect implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public isFocused = false;
    public isReadonly = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param text the text shown, read each display tick, always of the same width
     * @param step called with the direction when the knob turns
     */
    constructor(private readonly text: () => string, private readonly step: (direction: 1 | -1) => void) {
    }

    public render(): VNode {
        return (<span ref={this.ref} class={this.isFocused ? 'underlined' : ''}>{this.text()}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = this.text();
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
        showFieldLook(this.ref.instance, this.isFocused, blink, CursorLook.UnderlineStaysLit);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    innerLeft(): boolean {
        this.step(-1);
        return true;
    }

    innerRight(): boolean {
        this.step(1);
        return true;
    }

    outerLeft(): boolean {
        return false;
    }

    outerRight(): boolean {
        return false;
    }

    isEnterAccepted(): boolean {
        return false;
    }

    enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    clear(): boolean {
        return false;
    }

    isClearAccepted(): boolean {
        return false;
    }

    public keyboard(): boolean {
        return false;
    }
}
