import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN} from '../../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "../FieldLook";

/**
 * A whole value the inner knob steps at once: the altitudes, the offset, the groundspeed and the vertical speed of ALT 2,
 * the barometer of ALT 1 and the warn deviation and the volume of SET 9 (design of session 14, sections 8.1, 9.1 and
 * 11.1; KLN 89 4-14, 4-16). The page owns the value and its rule (the step, the range, the wrap): the field shows the
 * text the page gives it and tells the page the direction of the click. ENT and CLR do nothing and the cursor stays; the
 * outer knob leaves the field (the cursor controller). Its look with the cursor is the data field's: the characters
 * flash and the underline stays lit (the trainer; KnobSelect), over `width` cells.
 *
 * No page has to tell the cursor controller when `readonly` changes: the controller reads `isReadonly` again each time
 * it looks at its fields (`CursorController.getFields`), and moves the cursor on when the field under it turns readonly.
 */
export class StepField implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public isFocused = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param width the cells of the field and its underline; a shorter text is padded with blanks on the right. A function
     *              for a field whose cells follow a unit of SET 8, read in each display tick (ALT 1's barometer: five cells
     *              in inHg, four in mB and hP)
     * @param text the text shown, read in each display tick
     * @param step called with the direction of the click of the inner knob
     * @param readonly whether the cursor skips the field, read at each tick; the text stays shown
     */
    constructor(private readonly width: number | (() => number), private readonly text: () => string, private readonly step: (direction: 1 | -1) => void,
                private readonly readonly: () => boolean = () => false) {
    }

    public get isReadonly(): boolean {
        return this.readonly();
    }

    private shown(): string {
        const width = typeof this.width === 'number' ? this.width : this.width();
        return this.text().padEnd(width, ' ').substring(0, width);
    }

    public render(): VNode {
        return (<span ref={this.ref} class={this.isFocused ? 'underlined' : ''}>{this.shown()}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = this.shown();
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

    /** The keys of the PC keyboard type nothing into a field the knob steps */
    public keyboard(key: string): boolean {
        return false;
    }
}
