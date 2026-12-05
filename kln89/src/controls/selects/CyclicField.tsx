import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN} from '../../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "../FieldLook";

/** The marker in front of the text: the field is one the cursor can select and CLR steps (3-17) */
const MARKER = '>';

/**
 * A field marked ">" whose text CLR steps (3-17). All texts have the same length, so that the field never changes its
 * width. A change shows in the next display tick, as with the KLN 90B's SelectField. The cursor underlines the text and
 * not the marker (the KLN 89 trainer, NAV 1), so the marker is a cell outside the element that holds the text. Its
 * underline stays lit on the dark tick, as every data field's (spec of session 2, section 5, the trainer).
 */
export class CyclicField implements Field {
    readonly children = NO_CHILDREN;
    public isEntered = false;
    public isFocused = false;
    public isReadonly = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param texts the texts in the order CLR steps through them
     * @param index the index of the text shown
     * @param changed called with the new index when CLR steps the field
     */
    public constructor(private readonly texts: readonly string[], private index: number, private readonly changed: (index: number) => void) {
        if (texts.some(text => text.length !== texts[0].length)) {
            throw new Error(`The texts of a cyclic field have different lengths: ${texts.join('|')}`);
        }
    }

    /** The marker and the text shown, one cell wider than the texts */
    public get text(): string {
        return MARKER + this.texts[this.index];
    }

    public render(): VNode {
        return (<span>{MARKER}<span ref={this.ref} class={this.isFocused ? 'underlined' : ''}>{this.texts[this.index]}</span></span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = this.texts[this.index];
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
        showFieldLook(this.ref.instance, this.isFocused, blink, CursorLook.UnderlineStaysLit);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    /** Steps to the next text, and from the last to the first (3-17) */
    public clear(): boolean {
        this.index = (this.index + 1) % this.texts.length;
        this.changed(this.index);
        return true;
    }

    public isClearAccepted(): boolean {
        return true;
    }

    outerLeft(): boolean {
        return false;
    }

    outerRight(): boolean {
        return false;
    }

    innerLeft(): boolean {
        return false;
    }

    innerRight(): boolean {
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
