/// <reference types="node" />
// Loaded by the unit's rollup config through Node's type stripping: erasable syntax only, no project imports.
import {readFileSync} from "node:fs";

/** The dot columns of a cell of the display. A normal glyph uses columns 1 to 5 */
export const CELL_COLUMNS = 7;
/** The dot rows of a cell of the display. A normal glyph uses rows 1 to 7 */
export const CELL_ROWS = 9;

/**
 * What a glyph's picture rests on, best first: a photo of a real unit, the KLN 89 trainer read dot by dot, or only
 * the figures of the Pilot's Guide, which are not exact.
 */
export const EVIDENCE = ['photo', 'trainer', 'guide'];

/** One cell of the matrix font, or one picture of the map font. A row is a string of '#' (lit) and '.' */
export interface Glyph {
    codePoint: number;
    name: string;
    evidence: string[];
    rows: string[];
}

const HEADER = /^(U\+[0-9A-F]{4}(?:,U\+[0-9A-F]{4})*) (\S+) (\S.*)$/;
const PICTURE_ROW = /^[#.]+$/;

/**
 * Reads a glyph table (font/matrix.glyphs explains the format).
 * @param text the table
 * @param cellColumns the width of a cell in the matrix font: a picture of several cells is cut into one glyph per
 *        cell, each with its own code point. null for the map font, where a glyph is as wide as its picture.
 */
export function parseGlyphs(text: string, cellColumns: number | null): Glyph[] {
    const lines = text.split(/\r?\n/);
    const glyphs: Glyph[] = [];
    const usedCodePoints = new Set<number>();
    const usedNames = new Set<string>();

    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (line === '' || line.startsWith(';')) {
            i++;
            continue;
        }
        const headerLine = i + 1;
        const header = HEADER.exec(line);
        if (header === null) {
            throw new Error(`Line ${headerLine} is not a glyph header: ${line}`);
        }
        const codePoints = header[1].split(',').map(cp => parseInt(cp.substring(2), 16));
        const name = header[2];
        const evidence = header[3].split(' ');
        const fail = (problem: string): never => {
            throw new Error(`Glyph "${name}" (line ${headerLine}): ${problem}`);
        };

        const rows: string[] = [];
        for (i++; i < lines.length && lines[i] !== ''; i++) {
            if (lines[i].startsWith(';')) {
                continue;
            }
            if (!PICTURE_ROW.test(lines[i])) {
                fail(`line ${i + 1} is not a picture row: ${lines[i]}`);
            }
            rows.push(lines[i]);
        }

        if (rows.length !== CELL_ROWS) {
            fail(`the picture has ${rows.length} rows, not ${CELL_ROWS}`);
        }
        const width = rows[0].length;
        if (rows.some(row => row.length !== width)) {
            fail('the rows of the picture differ in length');
        }
        const unknownEvidence = evidence.find(word => !EVIDENCE.includes(word));
        if (unknownEvidence !== undefined) {
            fail(`unknown evidence "${unknownEvidence}"`);
        }
        if (cellColumns !== null && width % cellColumns !== 0) {
            fail(`the picture is ${width} columns wide, which is no whole number of cells`);
        }
        const cells = cellColumns === null ? 1 : width / cellColumns;
        if (codePoints.length !== cells) {
            fail(`${codePoints.length} code points for ${cells} cells`);
        }
        if (usedNames.has(name)) {
            fail('the name is used twice');
        }
        usedNames.add(name);

        codePoints.forEach((codePoint, cell) => {
            if (usedCodePoints.has(codePoint)) {
                fail(`the code point U+${codePoint.toString(16).toUpperCase().padStart(4, '0')} is used twice`);
            }
            usedCodePoints.add(codePoint);
            const cellWidth = width / cells;
            glyphs.push({
                codePoint,
                name: cells === 1 ? name : `${name}.${cell + 1}`,
                evidence,
                rows: rows.map(row => row.substring(cell * cellWidth, (cell + 1) * cellWidth)),
            });
        });
    }
    return glyphs;
}

/**
 * The glyphs of a table in font/. The path is relative to the project folder, where npm runs the build and the tests.
 * @param table matrix for the cells of the display, map for the labels and symbols of the NAV 4 map
 */
export function readGlyphs(table: 'matrix' | 'map'): Glyph[] {
    return parseGlyphs(readFileSync(`font/${table}.glyphs`, 'utf8'), table === 'matrix' ? CELL_COLUMNS : null);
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
