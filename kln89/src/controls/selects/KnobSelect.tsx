import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN} from '../../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "../FieldLook";

/**
 * A select whose inner knob steps the choice at once, used by the three units of SET 8 and by SET 12's Real and Fast.
 * From SET 8 (3-58; the KLN 89 trainer, 2026-12-05): the inner knob selects the next or the previous text at once,
 * without ENT, and wraps in both directions. ENT and CLR do nothing on it; the cursor stays. The texts have one width,
 * so that the underline covers the whole field also for a shorter unit: `"` and `m` are padded with a blank (the
 * trainer underlines two cells for them). Its look with the cursor is the data field's: the characters flash and the
 * underline stays lit (the trainer).
 */
export class KnobSelect implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public isFocused = false;
    public isReadonly = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param texts the texts in the order of the knob, all of one width
     * @param index the index of the text shown, read each display tick
     * @param setIndex called with the new index when the knob turns
     */
    constructor(private readonly texts: readonly string[], private readonly index: () => number, private readonly setIndex: (index: number) => void) {
        if (texts.some(text => text.length !== texts[0].length)) {
            throw new Error(`The texts of a unit select have different widths: ${texts.join('|')}`);
        }
    }

    public render(): VNode {
        return (<span ref={this.ref} class={this.isFocused ? 'underlined' : ''}>{this.texts[this.index()]}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = this.texts[this.index()];
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
        showFieldLook(this.ref.instance, this.isFocused, blink, CursorLook.UnderlineStaysLit);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    private step(step: number): boolean {
        this.setIndex((this.index() + step + this.texts.length) % this.texts.length);
        return true;
    }

    innerLeft(): boolean {
        return this.step(-1);
    }

    innerRight(): boolean {
        return this.step(1);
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

    /**
     * A key of the PC keyboard chooses the first text after the one shown that starts with it, wrapping, at once; the
     * cursor stays, so the key pressed again chooses the next such text (spec of session 4, section 7). Case does not
     * matter: the keys are capitals, `M` chooses `mB`
     */
    public keyboard(key: string): boolean {
        const index = nextStartingWith(this.texts, this.index(), key);
        if (index === null) {
            return false;
        }
        this.setIndex(index);
        return true;
    }
}

/**
 * The index of the first text after the given one that starts with the key, wrapping, the given one last; null when no
 * text starts with it. Case does not matter
 * @param texts the texts in the order of the knob
 * @param current the index of the text shown
 * @param key the key
 */
export function nextStartingWith(texts: readonly string[], current: number, key: string): number | null {
    for (let i = 1; i <= texts.length; i++) {
        const index = (current + i) % texts.length;
        if (texts[index].charAt(0).toUpperCase() === key.toUpperCase()) {
            return index;
        }
    }
    return null;
}
