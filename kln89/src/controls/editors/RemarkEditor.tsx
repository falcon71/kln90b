import {Editor, EditorPart} from "./Editor";
import {REMARK_LINE_LENGTH} from "../../settings/KLN89BUserRemarkSettings";

/** The characters of a remark cell in the order of the inner knob, wrapping (the KLN 89 trainer, 2026-10-08 T12) */
const REMARK_CHARS: readonly string[] = [
    ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''), '-', ' ',
];

/** One cell of the line: the blank is the value of a cell the entry has not reached */
const CELL: EditorPart = {values: REMARK_CHARS, restValue: REMARK_CHARS.indexOf(' ')};

/**
 * One line of an airport remark on APT 6, one field of REMARK_LINE_LENGTH cells (3-51; spec of session 5, section 8; the
 * KLN 89 trainer, 2026-10-08 T12 and 2026-12-05). An Editor of one part per cell, each part the characters `A` to `Z`,
 * `0` to `9`, `-` and the blank:
 * - The first click clears the whole line, also one with text: `A` and blanks clockwise, `-` and blanks
 *   counter-clockwise, as if stepped from a blank (the parts' rest value).
 * - The outer knob moves between the cells and stops at the first and the last; ENT approves the line, CLR and CRSR
 *   close it with the old line (Editor).
 * - In keyboard mode a letter, a digit, the minus key and the space bar type into the cell and move to the next one.
 */
export class RemarkEditor extends Editor<string> {

    /**
     * @param shown the text of the closed line, as wide as the line; read each display tick
     * @param onEnter called with the approved line; it returns false when the line is refused (the store is full), and
     * the old line stays with the cursor on it
     */
    constructor(private readonly shown: () => string, onEnter: (line: string) => boolean) {
        super(new Array<EditorPart>(REMARK_LINE_LENGTH).fill(CELL), onEnter);
    }

    protected closedText(): string {
        return this.shown();
    }

    protected partsToValue(values: number[]): string {
        return values.map(value => REMARK_CHARS[value]).join('');
    }
}
