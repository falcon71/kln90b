import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {NO_CHILDREN, UiElement} from "../pages/Page";
import {CursorLook, showFieldLook} from "./FieldLook";

/**
 * The kind of a row: a waypoint (also the blank end, the entry row and a row with nothing), a procedure's header (an
 * approach's, a SID's or a STAR's), or the fence after an approach's MAP (design of session 18, section 8.1, and of
 * session 20, section 8.1)
 */
export type FlightplanRowKind = 'leg' | 'header' | 'fence';

/** What one row of a flight plan list shows; the list writes it and then ticks the row, which draws it */
export interface FlightplanRowContent {
    kind: FlightplanRowKind;
    /** Cell 7: a blank, a leg symbol or the active arrow; on a header row too */
    symbol: string;
    /**
     * Whether cell 7 goes dark on the dark tick: the active arrow and the symbol of the to waypoint during the waypoint
     * alert (3-35, 4-10; #658)
     */
    symbolFlashes: boolean;
    /** The waypoint's number, 1 for the first; null for a row with nothing */
    number: number | null;
    /**
     * Cell 10: `:` after an en route waypoint's number, a blank after an approach waypoint's (5-9), `.` after a SID's or a
     * STAR's (5-33; a STAR's the trainer's, 2026-12-11, section 7; a SID's design of session 20, section 8.1), but a blank
     * after the start and the end fix of its DME arc (the trainer, 2026-12-15, #603)
     */
    separator: ':' | ' ' | '.';
    /**
     * Cells 11 to 15: the ident with the suffix of an approach waypoint after it (5-8), `_____` for the blank end
     * position, blanks for a row with nothing; on the entry row the cells of the open entry
     */
    ident: string;
    /** Cell 16: the suffix of an approach waypoint whose ident fills the five cells before it, else a blank */
    suffix: string;
    /** Cells 8 to 22 of a header row: the procedure's name, or the prompt under the cursor */
    header: string;
    /** Whether the cursor is on the header row: a prompt, underlined over cells 8 to 22 */
    headerFocused: boolean;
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
    /**
     * Whether the row of a DME arc's entry asks `MOVE? ` in cells 11 to 16 in place of its ident and suffix, the symbol,
     * the number and the value kept (KLN 89 5-24; the trainer, 2026-11-26 and 2026-12-11)
     */
    move: boolean;
}

/** A row with nothing */
export const EMPTY_CONTENT: FlightplanRowContent = {
    kind: 'leg', symbol: ' ', symbolFlashes: false, number: null, separator: ':', ident: '     ', suffix: ' ',
    header: ' '.repeat(15), headerFocused: false, value: '     ', label: null, labelFocused: false, identFocused: false,
    entryCursor: null, question: false, move: false,
};

/** The fence after an approach's MAP, from cell 7 (5-8; the trainer, 2026-12-10, the program's text) */
const FENCE_TEXT = '*NO WPT SEQ';

/** Cells 11 to 16 of the move question (the program's text, `MOVE? `) */
const MOVE_TEXT = 'MOVE? ';

/** Cell 17, between the suffix and the value */
const GAP = ' ';
/** Cell 18 on the label's row: the label covers the rest of the value */
const BEFORE_LABEL = ' ';

/**
 * One row of a flight plan list (KLN 89 4-2, 4-6, 4-9, 5-7 to 5-9, 5-33; the trainer, 2026-12-07, Q5, 2026-12-10 and
 * 2026-12-11; design of session 10, sections 7.1, 7.4 and 7.5, of session 18, section 8.1, and of session 20, section
 * 8.1), cells 7 to 22 of the screen:
 *
 * ```
 *  7  8-9  10  11-15  16  17  18-22
 *  F   1    :  KMKE              >Dis      F leg-from; the label: > in 19, the choice in 20 to 22, over the value
 *  T   2    :  BAE                 63      T leg-to; the value right-aligned to 22
 *  Del BAE   ?                     63      the delete question in 7 to 17, the value kept (#318)
 *      1   MOVE?   ...  63      the move question of an arc entry in 11 to 16, the rest kept (KLN 89 5-24)
 *      TRUDO1-STAR                         a STAR's or a SID's header: cells 8 to 22 one text, the name right-aligned in 8-13
 *      7    .  TRUDO               61      a SID's or a STAR's waypoint: the `.` separator, the bare ident
 *      NDB   23   KUGN                     an approach's header: cells 8 to 22 one text
 *      3       UGi                144      an approach waypoint: a blank separator, the suffix after the ident
 *      4       LEESR  i           150      the suffix of a five-letter ident in cell 16
 *  *NO WPT SEQ                             the fence: cells 7 to 17, the value's cells after it (the label on the top row)
 * ```
 *
 * Each part is an element of its own, so that a look (the cursor on the label or on an ident, an open entry, the delete
 * question) changes classes of that part only. The value and the label share the cells 18 to 22: on the label's row the
 * value's element holds only cell 18, and without a label the label's elements are hidden. The delete question hides the
 * cells 7 to 17 (the symbol, the number, the ident, the suffix and the gap) and stands in their place, so that no two
 * elements share a cell; the move question hides the ident and the suffix only, cells 11 to 16, and stands in theirs;
 * the fence hides cells 7 to 17 as the delete question does, and the header hides every cell from 8 on but its own.
 * The ident is
 * three elements, as the open entry of a WaypointEditor draws itself: the cells before the entry's cursor, the cell under
 * it, and the cells after it; without an entry the first holds all five. The row holds its line break, so that hiding the
 * row (FlightplanList.setRows) hides its line.
 *
 * The header under the cursor is a prompt (`CHANGE APPR?`, `DELETE APPR?`, `CHANGE STAR?` and the others), underlined
 * over its 15 cells and dark as a whole on the dark tick, as the delete question (the trainer, 2026-12-10, q5-fpl0-or2:
 * the whole row dark; 2026-12-11, section 7, for the STAR's).
 */
export class FlightplanRow implements UiElement {
    readonly children = NO_CHILDREN;
    /** What the row shows at its next tick; the list writes into it, so that no tick allocates */
    public readonly content: FlightplanRowContent = {...EMPTY_CONTENT};
    private visible: boolean;
    private readonly rowRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly symbolRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly mainRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly numberRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly identRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly activeRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly afterRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly suffixRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly moveRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly questionRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly fenceRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly headerRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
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
        const parts = shownParts(c);
        return (
            <span ref={this.rowRef} class={this.visible ? '' : 'd-none'}>
                <span ref={this.symbolRef} class={hiddenUnless(parts.symbol)}>{c.symbol}</span>
                <span ref={this.mainRef} class={hiddenUnless(parts.main)}>
                    <span ref={this.numberRef}>{numberCells(c)}</span>
                    <span ref={this.identRef} class={joinClasses(c.identFocused ? 'underlined' : '', hiddenUnless(parts.ident))}>{c.ident}</span>
                    <span ref={this.activeRef}></span>
                    <span ref={this.afterRef}></span>
                </span>
                <span ref={this.suffixRef} class={hiddenUnless(parts.ident)}>{c.suffix}</span>
                <span ref={this.moveRef} class={hiddenUnless(parts.move)}>{MOVE_TEXT}</span>
                <span ref={this.questionRef} class={hiddenUnless(parts.question)}>{questionText(c)}</span>
                <span ref={this.fenceRef} class={hiddenUnless(parts.fence)}>{FENCE_TEXT}</span>
                <span ref={this.headerRef} class={hiddenUnless(parts.header)}>{c.header}</span>
                <span ref={this.gapRef} class={hiddenUnless(parts.main)}>{GAP}</span>
                <span ref={this.valueRef} class={hiddenUnless(parts.value)}>{valueCells(c)}</span>
                <span ref={this.markRef} class={hiddenUnless(parts.label)}>{'>'}</span>
                <span ref={this.labelRef} class={parts.label ? (c.labelFocused ? 'underlined' : '') : 'd-none'}>{c.label ?? '   '}</span>
                {this.lastLine ? '' : '\n'}
            </span>
        );
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.rowRef, this.symbolRef, this.mainRef, this.numberRef, this.identRef, this.activeRef,
            this.afterRef, this.suffixRef, this.moveRef, this.questionRef, this.fenceRef, this.headerRef, this.gapRef, this.valueRef,
            this.markRef, this.labelRef)) {
            return;
        }
        const c = this.content;
        const parts = shownParts(c);
        this.rowRef.instance.classList.toggle('d-none', !this.visible);
        this.symbolRef.instance.classList.toggle('d-none', !parts.symbol);
        this.mainRef.instance.classList.toggle('d-none', !parts.main);
        this.suffixRef.instance.classList.toggle('d-none', !parts.ident);
        this.moveRef.instance.classList.toggle('d-none', !parts.move);
        //The whole field flashes, its underline over cells 11 to 16 too (the trainer, 2026-12-11)
        showFieldLook(this.moveRef.instance, parts.move, blink, CursorLook.AllDark);
        this.questionRef.instance.classList.toggle('d-none', !parts.question);
        this.fenceRef.instance.classList.toggle('d-none', !parts.fence);
        this.headerRef.instance.classList.toggle('d-none', !parts.header);
        this.gapRef.instance.classList.toggle('d-none', !parts.main);
        this.valueRef.instance.classList.toggle('d-none', !parts.value);
        setText(this.symbolRef.instance, c.symbol);
        this.symbolRef.instance.classList.toggle('blink', c.symbolFlashes && blink);
        setText(this.numberRef.instance, numberCells(c));
        this.tickIdent(blink);
        setText(this.suffixRef.instance, c.suffix);
        setText(this.questionRef.instance, questionText(c));
        //A prompt: on the dark tick it goes dark as a whole, its underline too (design 7.10)
        showFieldLook(this.questionRef.instance, parts.question, blink, CursorLook.AllDark);
        setText(this.headerRef.instance, c.header);
        showFieldLook(this.headerRef.instance, parts.header && c.headerFocused, blink, CursorLook.AllDark);
        setText(this.valueRef.instance, valueCells(c));
        this.markRef.instance.classList.toggle('d-none', !parts.label);
        this.labelRef.instance.classList.toggle('d-none', !parts.label);
        if (parts.label) {
            setText(this.labelRef.instance, c.label!);
        }
        //The look of a data field: the name goes dark on the dark tick, its underline and the `>` stay lit (Q2, Follow-up 1)
        showFieldLook(this.labelRef.instance, parts.label && c.labelFocused, blink, CursorLook.UnderlineStaysLit);
    }

    /**
     * The ident cells. Closed: a data field's look under the cursor, the dashes of the blank end flashing under it (Q4).
     * An open entry as the WaypointEditor draws one: the cell under its cursor in reverse video and dark as a whole on the
     * dark tick, the other cells underlined with their characters dark on it (the trainer, 2026-12-05)
     */
    private tickIdent(blink: boolean): void {
        const c = this.content;
        const shown = shownParts(c).ident;
        this.identRef.instance.classList.toggle('d-none', !shown);
        this.activeRef.instance.classList.toggle('d-none', !shown);
        this.afterRef.instance.classList.toggle('d-none', !shown);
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

/** The parts of a row that show, by its kind and the delete question; the others are hidden */
interface ShownParts {
    /** Cell 7 */
    symbol: boolean;
    /** The number, the ident, the suffix and the gap: cells 8 to 17 of a waypoint's row */
    main: boolean;
    /** The ident and the suffix, cells 11 to 16: the move question takes their place */
    ident: boolean;
    /** The move question of an arc entry, cells 11 to 16 */
    move: boolean;
    question: boolean;
    fence: boolean;
    header: boolean;
    /** Cells 18 to 22, or cell 18 beside the label */
    value: boolean;
    /** The `>` and the label's name */
    label: boolean;
}

function shownParts(c: FlightplanRowContent): ShownParts {
    const waypoint = c.kind === 'leg' && !c.question;
    return {
        symbol: c.kind === 'header' || waypoint,
        main: waypoint,
        ident: waypoint && !c.move,
        move: waypoint && c.move,
        question: c.kind === 'leg' && c.question,
        fence: c.kind === 'fence',
        header: c.kind === 'header',
        value: c.kind !== 'header',
        label: c.kind !== 'header' && c.label !== null,
    };
}

function joinClasses(...classes: string[]): string {
    return classes.filter(c => c !== '').join(' ');
}

function hiddenUnless(shown: boolean): string {
    return shown ? '' : 'd-none';
}

/** Cells 8 to 10: the number right-aligned in 8 and 9, the separator in 10; blanks without a number */
function numberCells(content: FlightplanRowContent): string {
    return content.number === null ? '   ' : `${String(content.number).padStart(2, ' ')}${content.separator}`;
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
