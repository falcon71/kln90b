/// <reference types="node" />
// Loaded by the unit's rollup config through Node's type stripping: erasable syntax only.
import {readFileSync} from "node:fs";
import {type Glyph, parseGlyphs} from "../../../klncore/src/font/GlyphTable.ts";

export {type Glyph, parseGlyphs};

/** The dot columns of a cell of the display. A normal glyph uses columns 1 to 5 */
export const CELL_COLUMNS = 7;
/** The dot rows of a cell of the display. A normal glyph uses rows 1 to 7 */
export const CELL_ROWS = 9;

/**
 * What a glyph's picture rests on, best first: a photo of a real unit, the KLN 89 trainer read dot by dot, or only the
 * figures of the Pilot's Guide, which are not exact.
 */
export const EVIDENCE: readonly string[] = ['photo', 'trainer', 'guide'];

/**
 * The glyphs of a table in font/. The path is relative to the project folder, where npm runs the build and the tests.
 * @param table matrix for the cells of the display, map for the labels and symbols of the NAV 4 map
 */
export function readGlyphs(table: 'matrix' | 'map'): Glyph[] {
    return parseGlyphs(readFileSync(`font/${table}.glyphs`, 'utf8'), table === 'matrix' ? CELL_COLUMNS : null, EVIDENCE, CELL_ROWS);
}

/**
 * The dots of rows of text, as the display shows them: for every text row the dot rows of its cells, each a string
 * of '#' and '.' with the pictures of the row's characters side by side.
 * @param textRows the text, one string per row
 * @param glyphs the glyphs to draw it with
 */
export function dotsOfText(textRows: readonly string[], glyphs: readonly Glyph[]): string[] {
    const byCodePoint = new Map<number, Glyph>();
    for (const glyph of glyphs) {
        byCodePoint.set(glyph.codePoint, glyph);
    }

    const dots: string[] = [];
    for (const textRow of textRows) {
        const cells = Array.from(textRow).map(character => {
            const glyph = byCodePoint.get(character.codePointAt(0)!);
            if (glyph === undefined) {
                const hex = character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0');
                throw new Error(`No glyph for "${character}" (U+${hex})`);
            }
            return glyph;
        });
        const height = cells.length === 0 ? CELL_ROWS : cells[0].rows.length;
        for (let row = 0; row < height; row++) {
            dots.push(cells.map(glyph => glyph.rows[row]).join(''));
        }
    }
    return dots;
}
