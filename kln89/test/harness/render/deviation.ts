/// <reference types="node" />
import {CELL_COLUMNS, dotsOfText, type Glyph} from '../../../tools/font/glyphs.mjs';
import {matrixGlyphs} from '../../../tools/font/deviation.mjs';

/** What the deviation indicator shows, read from its dots */
export interface DecodedDeviation {
    /**
     * The bar's left dot column relative to the scale's center: 0 puts the bar on the two middle dot columns, a positive
     * value moves it right. null without a bar
     */
    barColumn: number | null;
    triangle: 'to' | 'from' | null;
    /** `FLAG` over the scale */
    flag: boolean;
}

/** The left one of the two dot columns in the middle of the eleven cells; the scale's center lies right of it */
const CENTER_COLUMN = 37;
/** The dot columns of the triangle's wide row: ten dots around the center */
const TRIANGLE_LEFT = CENTER_COLUMN - 4;
const TRIANGLE_RIGHT = CENTER_COLUMN + 5;
/** The triangle's rows: dot rows 2 to 6 of the cell */
const TRIANGLE_TOP = 2;
/**
 * The TO triangle over its ten dot columns, rows 2 to 6: 2, 4, 6, 8 and 10 dots wide around the center (the trainer,
 * report-display-font.md of 2026-12-04, section 6). FROM is the same upside down. Written here and not read from the
 * glyph table, so that the decoder does not follow a change of the table
 */
const TO_ROWS = [
    '....##....',
    '...####...',
    '..######..',
    '.########.',
    '##########',
];
const FROM_ROWS = [...TO_ROWS].reverse();
const NO_TRIANGLE_ROWS = TO_ROWS.map(row => '.'.repeat(row.length));

let glyphs: Glyph[] | null = null;

/** The glyphs of the cells: the table and the composed glyphs of the indicator, as the build puts them into the fonts */
function cellGlyphs(): Glyph[] {
    if (glyphs === null) {
        glyphs = matrixGlyphs();
    }
    return glyphs;
}

function glyphRows(character: string): string[] {
    return cellGlyphs().find(glyph => glyph.codePoint === character.codePointAt(0))!.rows;
}

/**
 * Reads the eleven characters of the deviation indicator through the dots of their glyphs, not through the code that
 * made them: the bar is the only thing lit in the dot rows above and below the scale, the triangle points the way its
 * five rows say, and `FLAG` is the letters F, L, A and G in cells 2, 4, 6 and 8.
 */
export function decodeDeviation(text: string): DecodedDeviation {
    const characters = Array.from(text);
    if (characters.length !== 11) {
        throw new Error(`The deviation indicator has 11 cells, not ${characters.length}: ${JSON.stringify(text)}`);
    }
    const dots = dotsOfText([text], cellGlyphs());

    const flagLetters: [number, string][] = [[2, 'F'], [4, 'L'], [6, 'A'], [8, 'G']];
    const flag = flagLetters.every(([cell, letter]) => {
        const rows = dots.map(row => row.substring(cell * CELL_COLUMNS, (cell + 1) * CELL_COLUMNS));
        return rows.join() === glyphRows(letter).join();
    });

    // Rows 0 and 8 hold nothing but the bar: the scale dots, the triangle and the letters of FLAG lie within dot rows 1
    // to 7. Both rows light the same columns, two side by side or none
    const lit = (row: number): number[] => {
        const columns = [];
        for (let column = 0; column < dots[row].length; column++) {
            if (dots[row][column] === '#') {
                columns.push(column);
            }
        }
        return columns;
    };
    const barColumns = lit(0);
    if (barColumns.join() !== lit(8).join() || barColumns.length === 1 || barColumns.length > 2
        || (barColumns.length === 2 && barColumns[1] !== barColumns[0] + 1)) {
        throw new Error(`Rows 0 and 8 hold more than a bar of two dot columns: ${lit(0).join()} | ${lit(8).join()}\n${dots.join('\n')}`);
    }
    const barColumn = barColumns.length === 0 ? null : barColumns[0] - CENTER_COLUMN;

    // The whole triangle, row by row, over its ten dot columns; the bar's columns are not read, because the triangle
    // covers the bar and darkens the dot beside its slope (tools/font/deviation.mts). The letters of FLAG reach into
    // these columns, so with FLAG there is no triangle to read
    const triangleRows = TO_ROWS.map((_, index) => {
        const row = dots[TRIANGLE_TOP + index];
        let read = '';
        for (let column = TRIANGLE_LEFT; column <= TRIANGLE_RIGHT; column++) {
            read += barColumns.includes(column) ? '?' : row[column];
        }
        return read;
    });
    const matches = (expected: string[]): boolean => triangleRows.every((row, index) =>
        Array.from(row).every((dot, column) => dot === '?' || dot === expected[index][column]));
    let triangle: 'to' | 'from' | null = null;
    if (!flag) {
        if (matches(TO_ROWS)) {
            triangle = 'to';
        } else if (matches(FROM_ROWS)) {
            triangle = 'from';
        } else if (!matches(NO_TRIANGLE_ROWS)) {
            throw new Error(`Neither the TO nor the FROM triangle nor none:\n${triangleRows.join('\n')}`);
        }
    }
    return {barColumn, triangle, flag};
}
