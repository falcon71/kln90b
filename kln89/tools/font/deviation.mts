/// <reference types="node" />
// Loaded by the unit's rollup config through Node's type stripping: erasable syntax only, no project imports.
import {CELL_COLUMNS, CELL_ROWS, type Glyph, readGlyphs} from "./glyphs.mts";

/*
 * The cells of the course deviation indicator, composed from the base glyphs of font/matrix.glyphs.
 *
 * The indicator is 11 cells (77 dot columns) drawn on the dot grid, not in cells (docs/font.md; the KLN 89 trainer,
 * 2026-12-04): the scale dots, cdi-dot-left in cells 0 to 4 and cdi-dot-right in cells 6 to 10; the TO or FROM
 * triangle (cdi-to, cdi-from) with its middle on the scale's center, between dot columns 37 and 38; and the bar
 * (cdi-needle), two dot columns over the whole row, which moves dot by dot. Where the bar passes beside a row of the
 * triangle, the dot right beside the triangle stays dark, and so does the dot right beyond the triangle's tip, but not
 * the one beyond its base (a photo of a real unit and a trainer screenshot, both of the TO triangle with the bar
 * centered, which the maintainer gave on 2026-12-07; the FROM triangle's tip, at its bottom, by the same rule is a
 * call). Inside the triangle the bar is not seen; bar and scale dot are merged. Every cell picture the indicator can
 * show is a glyph of its own, generated here for the font files and the glyph sheet and never committed. The display
 * chooses the characters by the same rule
 * (src/controls/displays/DeviationIndicator.tsx), and the tests hold the two together.
 *
 * The code points: U+E100 + 16 x kind + slot. The kinds are the cell pictures without the bar (DEVIATION_KINDS); slot 0
 * is the kind without the bar, slots 1 to 8 the bar with its left dot column at -1 to 6 of the cell (-1 leaves only its
 * right column in the cell, 6 only its left one). A kind that is a glyph of the table already (a scale dot, the blank)
 * has no slot 0 here: the display uses the table's glyph.
 */

export const DEVIATION_BLOCK_START = 0xE100;
/** The last code point the block may use */
export const DEVIATION_BLOCK_END = 0xE1FF;

/** The cells of the indicator */
export const INDICATOR_CELLS = 11;
/** The left one of the two dot columns in the middle of the indicator; the scale's center lies right of it */
export const CENTER_COLUMN = 37;

type Triangle = 'to' | 'from' | null;

/**
 * The kinds of cells, in the order of their code points: the name of the composed glyphs, the cell of the indicator
 * that shows it, the triangle it belongs to, and whether the table has the kind without the bar.
 */
export const DEVIATION_KINDS: { name: string, cell: number, triangle: Triangle, inTable: boolean }[] = [
    {name: 'cdi-dot-left', cell: 1, triangle: null, inTable: true},
    {name: 'cdi-dot-right', cell: 8, triangle: null, inTable: true},
    {name: 'cdi-blank', cell: 5, triangle: null, inTable: true},
    {name: 'cdi-to-left', cell: 4, triangle: 'to', inTable: false},
    {name: 'cdi-to-middle', cell: 5, triangle: 'to', inTable: false},
    {name: 'cdi-to-right', cell: 6, triangle: 'to', inTable: false},
    {name: 'cdi-from-left', cell: 4, triangle: 'from', inTable: false},
    {name: 'cdi-from-middle', cell: 5, triangle: 'from', inTable: false},
    {name: 'cdi-from-right', cell: 6, triangle: 'from', inTable: false},
];

/** The bar's left dot column relative to a cell, for slots 1 to 8 */
const FIRST_BAR_OFFSET = -1;
const LAST_BAR_OFFSET = CELL_COLUMNS - 1;

/** A picture of several cells of the table, put together again */
function picture(table: readonly Glyph[], name: string): string[] {
    const parts = table.filter(glyph => glyph.name === name || glyph.name.startsWith(`${name}.`));
    if (parts.length === 0) {
        throw new Error(`The glyph table has no glyph "${name}"`);
    }
    return [...Array(CELL_ROWS)].map((_, row) => parts.map(part => part.rows[row]).join(''));
}

/** The lit dot columns of a picture's row */
function litColumns(row: string): number[] {
    const columns = [];
    for (let column = 0; column < row.length; column++) {
        if (row[column] === '#') {
            columns.push(column);
        }
    }
    return columns;
}

/**
 * The row of a triangle's tip, its narrowest row at its top or bottom, and the row right beyond it, away from the
 * triangle.
 */
function tipRow(rows: readonly string[]): { row: number, beyond: number } {
    const lit = rows.map((row, index) => ({index, count: litColumns(row).length})).filter(row => row.count > 0);
    const first = lit[0];
    const last = lit[lit.length - 1];
    return first.count <= last.count ? {row: first.index, beyond: first.index - 1} : {row: last.index, beyond: last.index + 1};
}

/**
 * The dots of the indicator, 77 columns by 9 rows.
 * @param table the glyph table
 * @param triangle the triangle, or none
 * @param barLeft the bar's left dot column in the indicator, or null without a bar
 */
export function indicatorPicture(table: readonly Glyph[], triangle: Triangle, barLeft: number | null): string[] {
    const width = INDICATOR_CELLS * CELL_COLUMNS;
    const dots = [...Array(CELL_ROWS)].map(() => Array<string>(width).fill('.'));
    const draw = (rows: readonly string[], left: number, lit: (row: number, column: number) => boolean = () => true): void => {
        rows.forEach((row, r) => litColumns(row).forEach(column => {
            const at = left + column;
            if (at >= 0 && at < width && lit(r, at)) {
                dots[r][at] = '#';
            }
        }));
    };

    const dotLeft = picture(table, 'cdi-dot-left');
    const dotRight = picture(table, 'cdi-dot-right');
    for (let cell = 0; cell < INDICATOR_CELLS; cell++) {
        if (cell < 5) {
            draw(dotLeft, cell * CELL_COLUMNS);
        } else if (cell > 5) {
            draw(dotRight, cell * CELL_COLUMNS);
        }
    }

    // The triangle's picture has its middle between its two middle dot columns, as the scale has
    const triangleRows = triangle === null ? null : picture(table, triangle === 'to' ? 'cdi-to' : 'cdi-from');
    const triangleLeft = triangleRows === null ? 0 : CENTER_COLUMN + 1 - triangleRows[0].length / 2;
    if (barLeft !== null) {
        const needle = picture(table, 'cdi-needle');
        const needleLeft = Math.min(...needle.map(row => litColumns(row)[0] ?? Infinity));
        // The dots right beside each row of the triangle stay dark, and so do the dots right beyond its tip
        const tip = triangleRows === null ? null : tipRow(triangleRows);
        const dark = (row: number, column: number): boolean => {
            if (triangleRows === null || tip === null) {
                return false;
            }
            const lit = litColumns(triangleRows[row]).map(c => triangleLeft + c);
            if (lit.length > 0) {
                return column === lit[0] - 1 || column === lit[lit.length - 1] + 1;
            }
            return row === tip.beyond && litColumns(triangleRows[tip.row]).some(c => triangleLeft + c === column);
        };
        draw(needle, barLeft - needleLeft, (row, column) => !dark(row, column));
    }
    if (triangleRows !== null) {
        draw(triangleRows, triangleLeft);
    }
    return dots.map(row => row.join(''));
}

/** Whether a code point is one of the composed glyphs of the indicator, in the block of this file */
export function isComposedDeviationGlyph(codePoint: number): boolean {
    return codePoint >= DEVIATION_BLOCK_START && codePoint <= DEVIATION_BLOCK_END;
}

/** The code point of a kind of cell with the bar at an offset in the cell, or without the bar (null) */
export function deviationCodePoint(kind: number, barOffset: number | null): number {
    return DEVIATION_BLOCK_START + 16 * kind + (barOffset === null ? 0 : barOffset - FIRST_BAR_OFFSET + 1);
}

/**
 * The composed glyphs of the indicator: every kind of cell with the bar at each offset that touches the cell, and the
 * triangle's cells without the bar.
 * @param table the glyph table, font/matrix.glyphs
 */
export function deviationGlyphs(table: readonly Glyph[]): Glyph[] {
    const glyphs: Glyph[] = [];
    DEVIATION_KINDS.forEach((kind, index) => {
        const offsets: (number | null)[] = kind.inTable ? [] : [null];
        for (let offset = FIRST_BAR_OFFSET; offset <= LAST_BAR_OFFSET; offset++) {
            offsets.push(offset);
        }
        for (const offset of offsets) {
            const cellLeft = kind.cell * CELL_COLUMNS;
            const dots = indicatorPicture(table, kind.triangle, offset === null ? null : cellLeft + offset);
            glyphs.push({
                codePoint: deviationCodePoint(index, offset),
                name: offset === null ? kind.name : `${kind.name}+bar${offset}`,
                evidence: ['trainer'],
                rows: dots.map(row => row.substring(cellLeft, cellLeft + CELL_COLUMNS)),
            });
        }
    });
    return glyphs;
}

/** Every glyph of the cells: the table's, then the composed glyphs of the deviation indicator */
export function matrixGlyphs(): Glyph[] {
    const table = readGlyphs('matrix');
    return [...table, ...deviationGlyphs(table)];
}
