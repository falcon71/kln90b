import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN} from '../../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "../FieldLook";

/** The marker in front of the text: the field is one the cursor can select and CLR steps (3-17) */
const MARKER = '>';

/**
 * A field marked ">" whose text CLR steps (3-17). All texts have the same length, so that the field never changes its
 * width. A text may be a function, read anew at every display tick, for a choice that shows a value (NAV 1's lines); a
 * function whose text changes its length throws. A change shows in the next display tick, as with the KLN 90B's
 * SelectField. The cursor underlines the text and not the marker (the KLN 89 trainer, NAV 1), so the marker is a cell
 * outside the element that holds the text. Its underline stays lit on the dark tick, as every data field's (spec of
 * session 2, section 5, the trainer).
 */
export class CyclicField implements Field {
    readonly children = NO_CHILDREN;
    public isEntered = false;
    public isFocused = false;
    public isReadonly = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** The length of every text: of the fixed texts, or of the first text read when all are functions */
    private width: number | null;

    /**
     * @param texts the texts in the order CLR steps through them, each a text or a function that gives it
     * @param index the index of the text shown
     * @param changed called with the new index when CLR steps the field
     * @param inner the inner knob, pushed or pulled, on the text shown: called with its index and the direction, it
     * returns whether it handled the click; by default the knob does nothing (NAV 1's CDI scale takes it)
     */
    public constructor(private readonly texts: readonly (string | (() => string))[], protected index: number, private readonly changed: (index: number) => void,
                       private readonly inner: (index: number, step: 1 | -1) => boolean = () => false) {
        //A function is not read here: a page builds its fields before the services it reads are needed
        const fixed = texts.filter((text): text is string => typeof text === 'string');
        if (fixed.some(text => text.length !== fixed[0].length)) {
            throw new Error(`The texts of a cyclic field have different lengths: ${fixed.join('|')}`);
        }
        this.width = fixed.length === 0 ? null : fixed[0].length;
    }

    /** The marker and the text shown, one cell wider than the texts */
    public get text(): string {
        return MARKER + this.shown();
    }

    /** The text of the choice shown, without the marker */
    protected shown(): string {
        const text = this.texts[this.index];
        const read = typeof text === 'string' ? text : text();
        if (this.width === null) {
            this.width = read.length;
        }
        if (read.length !== this.width) {
            throw new Error(`A text of a cyclic field changed its length to ${read.length}: ${read}`);
        }
        return read;
    }

    public render(): VNode {
        return (<span>{MARKER}<span ref={this.ref} class={this.isFocused ? 'underlined' : ''}>{this.shown()}</span></span>);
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

    /** Steps to the next text, and from the last to the first (3-17) */
    public clear(): boolean {
        this.select((this.index + 1) % this.texts.length);
        return true;
    }

    /** Shows the text of the index, and tells the owner */
    protected select(index: number): void {
        this.index = index;
        this.changed(index);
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
        return this.inner(this.index, -1);
    }

    innerRight(): boolean {
        return this.inner(this.index, 1);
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
