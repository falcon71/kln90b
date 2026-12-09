import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN} from '../../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "../FieldLook";

/**
 * A field on which only CLR acts, at once: `Elapsed` of CAL 3, which CLR resets (4-26; the KLN 89 trainer, 2026-12-09,
 * report-session-15-cal.md, section 4: the inner knob does nothing on it), and the `Wpt`/`Fpl` toggle of CAL 1 and CAL 2
 * (ClrToggleField). The knobs do nothing on it (the outer knob moves the cursor), nor do ENT and the keys of the PC
 * keyboard. Its look with the cursor is the data field's: the characters flash and the underline stays lit (FieldLook),
 * under the text shown, whose width may change.
 */
export class ClrField implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public readonly isReadonly = false;
    public isFocused = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param text the text shown, read in each display tick
     * @param onClear called at CLR
     */
    constructor(private readonly text: () => string, private readonly onClear: () => void) {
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

    public clear(): boolean {
        this.onClear();
        return true;
    }

    public isClearAccepted(): boolean {
        return true;
    }

    innerLeft(): boolean {
        return false;
    }

    innerRight(): boolean {
        return false;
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

    public keyboard(key: string): boolean {
        return false;
    }
}
