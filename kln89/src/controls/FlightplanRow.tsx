import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {NO_CHILDREN, UiElement} from "../pages/Page";
import {CursorLook, showFieldLook} from "./FieldLook";

/** What one row of a flight plan list shows; the list writes it and then ticks the row, which draws it */
export interface FlightplanRowContent {
    /** Cell 7: a blank, a leg symbol or the active arrow */
    symbol: string;
    /** Whether cell 7 goes dark on the dark tick: the active arrow during the waypoint alert (3-35, 4-10) */
    symbolFlashes: boolean;
    /** The waypoint's number, 1 for the first; null for a row with nothing */
    number: number | null;
    /**
     * Cells 11 to 15: the ident, `_____` for the blank end position, blanks for a row with nothing; on the entry row the
     * cells of the open entry
     */
    ident: string;
    /** Cells 18 to 22, the value of the column, right-aligned; hidden under the label */
    value: string;
    /** The column's label in cells 20 to 22 behind the `>` of cell 19, null on every row but the top one */
    label: string | null;
    /** Whether the cursor is on the label: its name underlined, `>` not (the KLN 89 trainer, 2026-12-07, Q2) */
    labelFocused: boolean;
    /** Whether the cursor is on the row: its ident cells underlined (the trainer, Q2 and Q3) */
    identFocused: boolean;
    /** The cell of `ident` under the cursor of an open entry, in reverse video (WaypointEditor); null without one */
    entryCursor: number | null;
    /** Whether the row asks the delete question `Del XXXXX ?` in cells 7 to 17, the value kept (4-6; #318) */
    question: boolean;
}

/** A row with nothing */
export const EMPTY_CONTENT: FlightplanRowContent = {
    symbol: ' ', symbolFlashes: false, number: null, ident: '     ', value: '     ', label: null, labelFocused: false, identFocused: false,
    entryCursor: null, question: false,
};

/** Cells 16 and 17, between the ident and the value */
const GAP = '  ';
/** Cell 18 on the label's row: the label covers the rest of the value */
const BEFORE_LABEL = ' ';

/**
 * One row of a flight plan list (KLN 89 4-2, 4-6, 4-9; the trainer, 2026-12-07, Q5; design of session 10, sections 7.1,
 * 7.4 and 7.5), cells 7 to 22 of the screen:
 *
 * ```
 *  7  8-9  10  11-15  16-17  18-22
 *  F   1    :  KMKE          >Dis      F leg-from; the label: > in 19, the choice in 20 to 22, over the value
 *  T   2    :  BAE             63      T leg-to; the value right-aligned to 22
 *  Del BAE   ?                 63      the delete question in 7 to 17, the value kept (#318)
 * ```
 *
 * Each part is an element of its own, so that a look (the cursor on the label or on an ident, an open entry, the delete
 * question) changes classes of that part only. The value and the label share the cells 18 to 22: on the label's row the
 * value's element holds only cell 18, and without a label the label's elements are hidden. The delete question hides the
 * cells 7 to 17 (the symbol, the number, the ident and the gap) and stands in their place, so that no two elements share
 * a cell. The ident is three elements, as the open entry of a WaypointEditor draws itself: the cells before the entry's
 * cursor, the cell under it, and the cells after it; without an entry the first holds all five. The row holds its line
 * break, so that hiding the row (FlightplanList.setRows) hides its line.
 */
export class FlightplanRow implements UiElement {
    readonly children = NO_CHILDREN;
    /** What the row shows at its next tick; the list writes into it, so that no tick allocates */
    public readonly content: FlightplanRowContent = {...EMPTY_CONTENT};
    private visible: boolean;
    private readonly rowRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly mainRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly symbolRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly numberRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly identRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly activeRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly afterRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly questionRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly gapRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly valueRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly markRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly labelRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param lastLine whether the row is the page area's last line, which has no line break
     * @param visible whether the row shows at first
     */
    constructor(private readonly lastLine: boolean, visible: boolean) {
        this.visible = visible;
    }

    /** Shows or hides the row with its line at its next tick */
    public setVisible(visible: boolean): void {
        this.visible = visible;
    }

    public render(): VNode {
        const c = this.content;
        const label = c.label !== null;
        return (
            <span ref={this.rowRef} class={this.visible ? '' : 'd-none'}>
                <span ref={this.mainRef} class={c.question ? 'd-none' : ''}>
                    <span ref={this.symbolRef}>{c.symbol}</span>
                    <span ref={this.numberRef}>{numberCells(c.number)}</span>
                    <span ref={this.identRef} class={c.identFocused ? 'underlined' : ''}>{c.ident}</span>
                    <span ref={this.activeRef}></span>
                    <span ref={this.afterRef}></span>
                </span>
                <span ref={this.questionRef} class={c.question ? '' : 'd-none'}>{questionText(c)}</span>
                <span ref={this.gapRef} class={c.question ? 'd-none' : ''}>{GAP}</span>
                <span ref={this.valueRef}>{valueCells(c)}</span>
                <span ref={this.markRef} class={label ? '' : 'd-none'}>{'>'}</span>
                <span ref={this.labelRef} class={label ? (c.labelFocused ? 'underlined' : '') : 'd-none'}>{c.label ?? '   '}</span>
                {this.lastLine ? '' : '\n'}
            </span>
        );
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.rowRef, this.mainRef, this.symbolRef, this.numberRef, this.identRef, this.activeRef,
            this.afterRef, this.questionRef, this.gapRef, this.valueRef, this.markRef, this.labelRef)) {
            return;
        }
        const c = this.content;
        const label = c.label !== null;
        this.rowRef.instance.classList.toggle('d-none', !this.visible);
        this.mainRef.instance.classList.toggle('d-none', c.question);
        this.questionRef.instance.classList.toggle('d-none', !c.question);
        this.gapRef.instance.classList.toggle('d-none', c.question);
        setText(this.symbolRef.instance, c.symbol);
        this.symbolRef.instance.classList.toggle('blink', c.symbolFlashes && blink);
        setText(this.numberRef.instance, numberCells(c.number));
        this.tickIdent(blink);
        setText(this.questionRef.instance, questionText(c));
        //A prompt: on the dark tick it goes dark as a whole, its underline too (design 7.10)
        showFieldLook(this.questionRef.instance, c.question, blink, CursorLook.AllDark);
        setText(this.valueRef.instance, valueCells(c));
        this.markRef.instance.classList.toggle('d-none', !label);
        this.labelRef.instance.classList.toggle('d-none', !label);
        if (label) {
            setText(this.labelRef.instance, c.label!);
        }
        //The look of a data field: the name goes dark on the dark tick, its underline and the `>` stay lit (Q2, Follow-up 1)
        showFieldLook(this.labelRef.instance, label && c.labelFocused, blink, CursorLook.UnderlineStaysLit);
    }

    /**
     * The ident cells. Closed: a data field's look under the cursor, the dashes of the blank end flashing under it (Q4).
     * An open entry as the WaypointEditor draws one: the cell under its cursor in reverse video and dark as a whole on the
     * dark tick, the other cells underlined with their characters dark on it (the trainer, 2026-12-05)
     */
    private tickIdent(blink: boolean): void {
        const c = this.content;
        const open = c.entryCursor !== null;
        const cursor = c.entryCursor ?? 0;
        setText(this.identRef.instance, open ? c.ident.substring(0, cursor) : c.ident);
        setText(this.activeRef.instance, open ? c.ident.charAt(cursor) : '');
        setText(this.afterRef.instance, open ? c.ident.substring(cursor + 1) : '');
        showFieldLook(this.identRef.instance, c.identFocused || open, blink, CursorLook.UnderlineStaysLit);
        showFieldLook(this.afterRef.instance, open, blink, CursorLook.UnderlineStaysLit);
        this.activeRef.instance.classList.toggle('inverted', open);
        this.activeRef.instance.classList.toggle('blink', open && blink);
    }
}

/** Cells 8 to 10: the number right-aligned in 8 and 9, the colon in 10; blanks without a number */
function numberCells(number: number | null): string {
    return number === null ? '   ' : `${String(number).padStart(2, ' ')}:`;
}

/** Cells 7 to 17 of the delete question: `Del` in 7 to 9, the ident in 11 to 15, the `?` in 17 (#318) */
function questionText(content: FlightplanRowContent): string {
    return `Del ${content.ident} ?`;
}

/** Cells 18 to 22 without the label, cell 18 with it */
function valueCells(content: FlightplanRowContent): string {
    return content.label === null ? content.value : BEFORE_LABEL;
}

/** Writes the text into the element when it differs, so that an unchanged display tick changes no DOM */
export function setText(element: HTMLElement, text: string): void {
    if (element.textContent !== text) {
        element.textContent = text;
    }
}
