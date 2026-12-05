import {ICAO, IcaoValue} from "@microsoft/msfs-sdk";

/**
 * The rules of one cell of an ident, which both ident controls share (spec of session 4, section 7; the KLN 89 trainer,
 * 2026-10-15 and 2026-12-05). Pure functions, no DOM.
 */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const DIGITS = '0123456789'.split('');

/** The first cell: A to Z, then 0 to 9, and round again; no blank */
export const FIRST_CELL_CHARS: readonly string[] = [...LETTERS, ...DIGITS];

/** A later cell: the same, with a blank between 9 and A */
export const LATER_CELL_CHARS: readonly string[] = [...LETTERS, ...DIGITS, ' '];

function charsOf(cell: number): readonly string[] {
    return cell === 0 ? FIRST_CELL_CHARS : LATER_CELL_CHARS;
}

/**
 * Whether a cell offers a character: a letter or a digit, and on a later cell also the blank. A key of the PC keyboard
 * that the cell does not offer is refused
 * @param cell the cell's index in the ident, 0 for the first
 * @param char the character
 */
export function cellOffers(cell: number, char: string): boolean {
    return charsOf(cell).indexOf(char) !== -1;
}

/**
 * The character after or before the one a cell shows, wrapping. A first cell that shows a blank (an empty ident) starts
 * at A clockwise and at 9 counter-clockwise
 * @param cell the cell's index in the ident, 0 for the first
 * @param current the character the cell shows
 * @param direction 1 clockwise, -1 counter-clockwise
 */
export function stepChar(cell: number, current: string, direction: -1 | 1): string {
    const chars = charsOf(cell);
    const index = chars.indexOf(current);
    if (index === -1) {
        return direction > 0 ? chars[0] : DIGITS[DIGITS.length - 1];
    }
    return chars[(index + direction + chars.length) % chars.length];
}

/**
 * The first character of an entry that starts on an empty ident: the SET 5 character clockwise, the one before it
 * counter-clockwise (3-15; the trainer, 2026-12-05: `K` and `J`, `A` and `9`)
 * @param defaultChar the character of SET 5
 * @param direction 1 clockwise, -1 counter-clockwise
 */
export function openingChar(defaultChar: string, direction: -1 | 1): string {
    return direction > 0 ? defaultChar : stepChar(0, defaultChar, -1);
}

/**
 * The prefix a click searches: the cells before the one clicked, blank padded, and the new character. The cells after
 * it are not part of it: the fill-in decides them (3-14)
 * @param ident the ident the cells show
 * @param cell the cell clicked
 * @param char its new character
 */
export function withChar(ident: string, cell: number, char: string): string {
    return ident.padEnd(cell, ' ').substring(0, cell) + char;
}

/**
 * The order of idents both ident controls search in: alphanumeric by the ident, digits before letters (3-14; the
 * trainer's lists, 2026-12-05), and the same idents by their ICAO, so that the order is stable
 */
export function compareIdents(a: IcaoValue, b: IcaoValue): number {
    if (a.ident !== b.ident) {
        return a.ident < b.ident ? -1 : 1;
    }
    const a2 = ICAO.valueToStringV2(a);
    const b2 = ICAO.valueToStringV2(b);
    return a2 < b2 ? -1 : a2 > b2 ? 1 : 0;
}
