import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN} from '../../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "../FieldLook";

/** The glyph of a cell that is not entered yet: the trainer's underscore, a line on dot row 7 of the cell */
const NOT_ENTERED = '_';

/**
 * One part of an entry, which the inner knob steps through and the outer knob selects: a day, a month, a digit, the
 * hours as one value. Its values are texts of one width, in the order of the knob, the lowest first.
 */
export interface EditorPart {
    readonly values: readonly string[];
    /**
     * The value the first inner click of an entry gives this part, in either direction: the hemisphere and the sign
     * (the KLN 89 trainer, 2026-12-05). Only the first part of an entry is set by that click. Without it the first click
     * gives the lowest value clockwise and the highest counterclockwise.
     */
    readonly openingValue?: number;
    /**
     * The value of a part the entry has not reached, in place of the underscores: shown, stepped from by the inner knob
     * and taken by ENT. The remark line's blank: its first click steps from the blank, to `A` clockwise and to `-`
     * counter-clockwise (the KLN 89 trainer, 2026-12-05). Without it a part not reached shows underscores.
     */
    readonly restValue?: number;
}

/** The cells of an editor, in order: its parts and the fixed texts between them (a blank, `\u00B0`, `.`, `:`) */
export type EditorLayout = readonly (EditorPart | string)[];

/** The texts 00 to the given number, two digits each */
export function twoDigits(from: number, to: number): string[] {
    const texts = [];
    for (let i = from; i <= to; i++) {
        texts.push(String(i).padStart(2, '0'));
    }
    return texts;
}

/** The digits 0 to the given one */
export function digits(to: number): string[] {
    const texts = [];
    for (let i = 0; i <= to; i++) {
        texts.push(String(i));
    }
    return texts;
}

/**
 * A field whose value the pilot enters part by part (spec of session 2, section 8; the KLN 89 trainer, 2026-12-05).
 * The KLN 90B's controls/editors/Editor.tsx was the start. What differs:
 * - The parts are values of the base class (EditorPart), not child fields with elements of their own. An entry shows as
 *   at most three elements: the cells before the active part, the active part, the cells after it. The screen contract
 *   allows one font class per element, and the active part is in reverse video while the rest is underlined.
 * - The first inner click opens the entry on the first part with its first value in the direction turned (the lowest
 *   clockwise, the highest counterclockwise), or with the part's opening value; every other part shows underscores
 *   until the inner knob gives it a value. The old value is never the start.
 * - Closed, the field shows the text of its subclass, which reads the value each display tick; the KLN 90B's editors
 *   hold the value. So a date or a time shown from the clock runs, and stands still only while an entry is open.
 * - An invalid entry closes with the old value and keeps the cursor; the subclass's onInvalid is told, and no message
 *   is published (the Initialization page has no scratchpad; SET 2 gives its own message). An assumption for the
 *   Initialization page: the trainer was not checked for an invalid date there.
 * - The cursor's look is the data field's: underlined, and on the dark tick the characters go dark while the underline
 *   stays (CursorLook.UnderlineStaysLit).
 * - The keyboard (keyboard(), the PC keyboard of keyboard mode, a feature of the KLN 90B the real unit does not have):
 *   the KLN 90B's rule (its Editor.keyboard and EditorField.keyboard) on the parts. See keyboard().
 *
 * The rules, all from the trainer of 2026-12-05 (docs/kln89-trainer-data/2026-12-05/report-startup-pages.md):
 * - Closed with the cursor: the whole field underlined, the blanks inside too.
 * - Open: the active part in reverse video, every other cell underlined. On the dark tick the reverse cells go
 *   completely dark and the other cells' characters go dark with their underline lit.
 * - Open, the outer knob moves between the parts and stops at both ends: it cannot leave the field (also 2026-10-08, T1).
 * - ENT accepts, a part never touched taking its lowest value, or its rest value (also 2026-10-08, T5), and the cursor
 *   moves on. CLR closes with the old value and the cursor stays (also 2026-10-08, T2). Closed, the editor takes neither.
 * - CRSR during an entry turns the cursor off with the old value back (2026-10-08, T3).
 */
export abstract class Editor<T> implements Field {
    readonly children = NO_CHILDREN;
    public isFocused = false;
    public isReadonly = false;
    /** Called when ENT finds an entry that is no value, a date that does not exist */
    public onInvalid?: () => void;

    private readonly parts: EditorPart[];
    /** The index of each part's value in the open entry; null for a part not entered yet */
    private readonly entry: (number | null)[];
    private open = false;
    /** The index of the active part of the open entry */
    private active = 0;
    /** The keys typed into the active part since it became active or was turned; a part of longer values takes several */
    private typed = '';

    private readonly beforeRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly activeRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly afterRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param layout the parts and the fixed texts of the field
     * @param enterCallback called with the entered value when ENT accepts it. It may refuse the value by returning false:
     * the field then shows its old value and keeps the cursor
     */
    protected constructor(private readonly layout: EditorLayout, private readonly enterCallback: (value: T) => boolean | void) {
        this.parts = layout.filter((item): item is EditorPart => typeof item !== 'string');
        for (const part of this.parts) {
            if (part.values.some(value => value.length !== part.values[0].length)) {
                throw new Error(`The values of an editor part have different widths: ${part.values.join('|')}`);
            }
        }
        this.entry = this.parts.map(() => null);
    }

    /** The text of the closed field, as wide as the field. It is read each display tick */
    protected abstract closedText(): string;

    /**
     * The value of a complete entry, or null when it is none (a date that does not exist)
     * @param values the index of each part's value, in the order of the parts
     */
    protected abstract partsToValue(values: number[]): T | null;

    public get isEntered(): boolean {
        return this.open;
    }

    public render(): VNode {
        //A page that appears with the cursor on the editor shows it underlined from its first render, as Button does
        return (<span>
            <span ref={this.beforeRef} class={this.isFocused ? 'underlined' : ''}>{this.closedText()}</span>
            <span ref={this.activeRef}></span>
            <span ref={this.afterRef}></span>
        </span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.beforeRef, this.activeRef, this.afterRef)) {
            return;
        }
        const [before, active, after] = this.open ? this.openTexts() : [this.closedText(), '', ''];
        Editor.show(this.beforeRef.instance, before);
        Editor.show(this.activeRef.instance, active);
        Editor.show(this.afterRef.instance, after);

        showFieldLook(this.beforeRef.instance, this.isFocused, blink, CursorLook.UnderlineStaysLit);
        showFieldLook(this.afterRef.instance, this.open, blink, CursorLook.UnderlineStaysLit);
        //The reverse cells go dark as a whole on the dark tick (the trainer)
        this.activeRef.instance.classList.toggle('inverted', this.open);
        this.activeRef.instance.classList.toggle('blink', this.open && blink);
    }

    private static show(element: HTMLElement, text: string): void {
        if (element.textContent !== text) {
            element.textContent = text;
        }
    }

    /** The cells before the active part, the active part and the cells after it */
    private openTexts(): [string, string, string] {
        const texts: [string, string, string] = ['', '', ''];
        let partIndex = 0;
        let section = 0;
        for (const item of this.layout) {
            if (typeof item === 'string') {
                texts[section] += item;
                continue;
            }
            const value = this.entry[partIndex];
            const text = value === null ? NOT_ENTERED.repeat(item.values[0].length) : item.values[value];
            if (partIndex === this.active) {
                texts[1] = text;
                section = 2;
            } else {
                texts[section] += text;
            }
            partIndex++;
        }
        return texts;
    }

    public setFocused(focused: boolean): void {
        if (!focused) {
            this.close();
        }
        this.isFocused = focused;
    }

    private close(): void {
        this.open = false;
        this.typed = '';
    }

    /** The value a part gets from its first inner click: one step from its rest value, else the lowest or the highest */
    private firstValue(partIndex: number, step: number): number {
        const part = this.parts[partIndex];
        const count = part.values.length;
        if (part.restValue !== undefined) {
            return (part.restValue + step + count) % count;
        }
        return step > 0 ? 0 : count - 1;
    }

    /** A new entry: every part at its rest value, or not entered */
    private startEntry(): void {
        this.open = true;
        this.active = 0;
        this.typed = '';
        this.parts.forEach((part, i) => this.entry[i] = part.restValue ?? null);
    }

    private turn(step: number): boolean {
        this.typed = '';
        if (!this.open) {
            this.startEntry();
            this.entry[0] = this.parts[0].openingValue ?? this.firstValue(0, step);
            return true;
        }
        const count = this.parts[this.active].values.length;
        const value = this.entry[this.active];
        //Every part wraps in both directions (the trainer, 2026-10-08, T4, and 2026-12-05)
        this.entry[this.active] = value === null ? this.firstValue(this.active, step) : (value + step + count) % count;
        return true;
    }

    innerLeft(): boolean {
        return this.turn(-1);
    }

    innerRight(): boolean {
        return this.turn(1);
    }

    /** Open, the knob stops at the first part and the entry stays open. Closed, the cursor moves on */
    outerLeft(): boolean {
        if (!this.open) {
            return false;
        }
        this.active = Math.max(0, this.active - 1);
        this.typed = '';
        return true;
    }

    /** Open, the knob stops at the last part and the entry stays open. Closed, the cursor moves on */
    outerRight(): boolean {
        if (!this.open) {
            return false;
        }
        this.active = Math.min(this.parts.length - 1, this.active + 1);
        this.typed = '';
        return true;
    }

    isEnterAccepted(): boolean {
        return this.open;
    }

    /** The value ENT would take from the open entry; null while none is open, or when the entry is no value */
    public openValue(): T | null {
        //A part never touched takes its lowest value: `05 ___ __` gives `05 JAN 00` (the trainer)
        return this.open ? this.partsToValue(this.entry.map(v => v ?? 0)) : null;
    }

    enter(): Promise<EnterResult> {
        if (!this.open) {
            return Promise.resolve(EnterResult.Not_Handled);
        }
        const value = this.openValue();
        this.close();
        if (value === null) {
            //The old value comes back and the cursor stays on the closed field (the trainer, SET 2)
            this.onInvalid?.();
            return Promise.resolve(EnterResult.Handled_Keep_Focus);
        }
        if (this.enterCallback(value) === false) {
            return Promise.resolve(EnterResult.Handled_Keep_Focus);
        }
        return Promise.resolve(EnterResult.Handled_Move_Focus);
    }

    clear(): boolean {
        if (!this.open) {
            return false;
        }
        this.close();
        return true;
    }

    isClearAccepted(): boolean {
        return this.open;
    }

    /**
     * A key of the PC keyboard, the KLN 90B's rule (its Editor.keyboard and EditorField.keyboard) carried over to the
     * parts. A closed editor opens on the first part with the key, or stays closed and unchanged when the first part does
     * not take it (#485 of the KLN 90B). The active part takes the key:
     * - A part of one-cell values (a digit, the hemisphere) when one of its values is the key.
     * - A part of longer values (the hours, the day, the month) when a value starts with the keys typed into it so far and
     *   this key (`1` then `4` gives 14, `J` `U` `L` gives JUL), keeping its value while that still matches. Otherwise a
     *   letter starts again: the first value after the one shown that starts with it, wrapping (`M` gives MAR, `M` again
     *   MAY). A digit that does not continue the digits typed is refused (`3` `3` on the day: 30, and the second `3`
     *   changes nothing), and a first digit gives the first value that starts with it (`1` on the hours: 10).
     *
     * A part whose value is complete by the keys (all its cells typed) passes the cursor to the next part. The last part
     * keeps the cursor, and the next key types it again from its first cell (`1430` then `5` gives 14:35). A part that
     * took only some of its cells keeps the cursor too, so that the key can be pressed again or the value typed on; a
     * digit that does not continue it is refused (`3` `3` on the day). A key the part does not take changes nothing.
     */
    public keyboard(key: string): boolean {
        if (!this.open) {
            const first = this.match(0, null, '', key);
            if (first === null) {
                return false;
            }
            this.startEntry();
        }
        //The last part keeps the cursor when it is complete: the next key types it again from its first cell
        const typed = this.typed.length === this.parts[this.active].values[0].length ? '' : this.typed;
        const match = this.match(this.active, this.entry[this.active], typed, key);
        if (match === null) {
            return false;
        }
        this.entry[this.active] = match.value;
        this.typed = match.typed;
        if (match.typed.length === this.parts[this.active].values[0].length && this.active < this.parts.length - 1) {
            this.active++;
            this.typed = '';
        }
        return true;
    }

    /**
     * The value a part takes for a key, and the keys typed into it then; null when the part does not take the key
     * @param partIndex the part
     * @param current the index of the part's value, or null
     * @param typed the keys typed into the part before
     * @param key the key
     */
    private match(partIndex: number, current: number | null, typed: string, key: string): { value: number, typed: string } | null {
        const values = this.parts[partIndex].values;
        const starts = (prefix: string) => (value: string) => value.toUpperCase().startsWith(prefix.toUpperCase());
        const extended = typed + key;
        if (typed !== '' && values.some(starts(extended))) {
            //The value shown is kept while it still matches the keys
            const value = current !== null && starts(extended)(values[current]) ? current : values.findIndex(starts(extended));
            return {value, typed: extended};
        }
        const isDigit = /^[0-9]$/.test(key);
        if (typed !== '' && isDigit) {
            //A digit that does not continue the digits typed is refused: it does not start another value
            return null;
        }
        const count = values.length;
        //A letter steps through the values it starts (M: MAR, then MAY); a digit is the first digit of its value
        const from = current === null || isDigit ? 0 : current + 1;
        for (let i = 0; i < count; i++) {
            const index = (from + i) % count;
            if (starts(key)(values[index])) {
                return {value: index, typed: key};
            }
        }
        return null;
    }
}
