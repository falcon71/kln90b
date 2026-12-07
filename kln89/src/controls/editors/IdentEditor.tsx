import {Editor, EditorPart} from "./Editor";
import {FIRST_CELL_CHARS, LATER_CELL_CHARS} from "../IdentCells";

/** The cells of an ident */
const IDENT_CELLS = 5;
/** The first cell: A to Z and 0 to 9, no blank (IdentCells) */
const FIRST_CELL: EditorPart = {values: FIRST_CELL_CHARS};
/** A later cell: the same and the blank, which a cell the entry has not reached shows (IdentCells) */
const LATER_CELL: EditorPart = {values: LATER_CELL_CHARS, restValue: LATER_CELL_CHARS.indexOf(' ')};

/**
 * An ident of five cells typed without the fill-in, one field: the `WPT Id` of the Save page of NAV 2 (the KLN 89
 * trainer, 2026-12-06, docs/kln89-trainer-data/2026-12-06/report-session-8b-nav.md, question 1 c and e; design of
 * session 8b, section 8.2). An Editor of one part per cell, with the cell rules of IdentCells:
 * - The first click starts a new ident, whatever the field showed: `A` and blanks clockwise (the trainer; the design
 *   takes the `A` as fixed, not as the SET 5 character), `9` and blanks counter-clockwise (IdentCells' blank first
 *   cell; a call, the trainer was turned clockwise only).
 * - A later cell steps from the blank: `A` clockwise, `9` counter-clockwise (the trainer: from `A` back over the blank
 *   to `9`).
 * - The outer knob walks the cells and stops at the first and the last (Editor).
 * - ENT gives the ident with its trailing blanks to the owner; CLR and CRSR close the entry with the field's old text
 *   (Editor). The owner decides what CLR restores.
 */
export class IdentEditor extends Editor<string> {

    /**
     * @param shown the ident the closed field shows, at most five characters; read each display tick
     * @param onEnter called with the typed ident, five cells; false keeps the cursor on the field
     */
    constructor(private readonly shown: () => string, onEnter: (ident: string) => boolean) {
        super([FIRST_CELL, ...new Array<EditorPart>(IDENT_CELLS - 1).fill(LATER_CELL)], onEnter);
    }

    protected closedText(): string {
        return this.shown().padEnd(IDENT_CELLS, ' ');
    }

    protected partsToValue(values: number[]): string {
        return values.map((value, cell) => (cell === 0 ? FIRST_CELL_CHARS : LATER_CELL_CHARS)[value]).join('');
    }
}
