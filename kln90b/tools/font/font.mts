/// <reference types="node" />
// Loaded by the unit's rollup config through Node's type stripping: erasable syntax only. Imports only the core's font sources and tools.
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {type Glyph, parseGlyphs} from "../../../klncore/src/font/GlyphTable.ts";
import {buildTrueType, type Point, type TrueTypeGlyph} from "../../../klncore/tools/font/truetype.mts";

/** The words a glyph's header may name as its evidence: the picture was read from the font file of the releases */
export const EVIDENCE: readonly string[] = ['font'];

/** The font units of an em, as in the font files of the releases */
export const UNITS_PER_EM = 2048;

/**
 * How a table's pictures lie on the font. A pixel is a square: an em is `pixelsPerEm` pixels high, and the stylesheet
 * (KLN90B.scss) and the map (Canvas.tsx) use the font at that many pixels times their zoom factor, so that a pixel
 * lands on whole screen pixels.
 */
interface TableLayout {
    fileName: string;
    familyName: string;
    /** The pixels of an em: 11 for the cells, 7 for the map */
    pixelsPerEm: number;
    /** The rows of every picture */
    pictureRows: number;
    /** The rows of a picture above the baseline: the picture's top lies this many pixels above it */
    rowsAboveBaseline: number;
    /** The advance of the glyph for a missing character in font units, as in the old file */
    missingAdvance: number;
}

/**
 * The cells have 21 rows, not the 13 of a cell: the deviation bar and its scale reach 5 pixels above and below the
 * em (the em has 11 rows, 5 to 15 counted from the top) and so over the rows of the neighboring lines. Every
 * glyph of the font lies inside these rows, and the one with the most extent uses all of them.
 */
const CELLS: TableLayout = {
    fileName: 'kln90b.ttf', familyName: 'KLN90B', pixelsPerEm: 11, pictureRows: 21, rowsAboveBaseline: 16, missingAdvance: 1761,
};
const MAP: TableLayout = {
    fileName: 'kln90b-map.ttf', familyName: 'KLN90BMap', pixelsPerEm: 7, pictureRows: 7, rowsAboveBaseline: 7, missingAdvance: 1867,
};

/** The width of the block that is the glyph of a missing character, in font units, in both old files */
const MISSING_WIDTH = 1575;

/**
 * The glyphs of a table in font/. The path is relative to the project folder, where npm runs the build and the tests.
 * @param table matrix for the cells of the display, map for the labels and symbols of the map
 */
export function readKln90bGlyphs(table: 'matrix' | 'map'): Glyph[] {
    const layout = table === 'matrix' ? CELLS : MAP;
    return parseGlyphs(readFileSync(`font/${table}.glyphs`, 'utf8'), null, EVIDENCE, layout.pictureRows);
}

/** A rectangle as a clockwise contour, as the outer contour of a glyph runs (y points up) */
function rectangle(x0: number, y0: number, x1: number, y1: number): Point[] {
    return [
        {x: x0, y: y0, onCurve: true},
        {x: x0, y: y1, onCurve: true},
        {x: x1, y: y1, onCurve: true},
        {x: x1, y: y0, onCurve: true},
    ];
}

/**
 * The glyph of a picture: a rectangle for every run of lit pixels in a row. A pixel's edges are the same number of
 * font units wherever the pixel is used, so that the runs of neighboring rows meet without a gap.
 */
function glyphOf(glyph: Glyph, layout: TableLayout): TrueTypeGlyph {
    const unit = UNITS_PER_EM / layout.pixelsPerEm;
    const left = glyph.left ?? 0;
    const contours: Point[][] = [];
    glyph.rows.forEach((row, rowIndex) => {
        const y1 = Math.round((layout.rowsAboveBaseline - rowIndex) * unit);
        const y0 = Math.round((layout.rowsAboveBaseline - rowIndex - 1) * unit);
        for (let column = 0; column < row.length; column++) {
            if (row[column] !== '#') {
                continue;
            }
            let end = column;
            while (end < row.length && row[end] === '#') {
                end++;
            }
            contours.push(rectangle(Math.round((left + column) * unit), y0, Math.round((left + end) * unit), y1));
            column = end;
        }
    });
    // The files of the releases cut the advance down to whole font units
    const advance = Math.floor((glyph.advance ?? glyph.rows[0].length) * unit);
    return {codePoints: [glyph.codePoint], advanceWidth: advance, contours};
}

function trueTypeOf(layout: TableLayout, glyphs: readonly Glyph[]): Uint8Array {
    return buildTrueType({
        familyName: layout.familyName,
        unitsPerEm: UNITS_PER_EM,
        ascent: UNITS_PER_EM,
        descent: 0,
        glyphs: [
            {codePoints: [], advanceWidth: layout.missingAdvance, contours: [rectangle(0, 0, MISSING_WIDTH, UNITS_PER_EM)]},
            ...glyphs.map(glyph => glyphOf(glyph, layout)),
        ],
    });
}

export interface FontFile {
    fileName: string;
    /** The family name inside the file. The stylesheet gives the font its name on its own */
    familyName: string;
    data: Uint8Array;
}

/** The font files of the unit, made from the glyph tables in font/: the cells of the display and the map's labels */
export function fontFiles(): FontFile[] {
    return [
        {fileName: CELLS.fileName, familyName: CELLS.familyName, data: trueTypeOf(CELLS, readKln90bGlyphs('matrix'))},
        {fileName: MAP.fileName, familyName: MAP.familyName, data: trueTypeOf(MAP, readKln90bGlyphs('map'))},
    ];
}

/**
 * Writes the font files of the unit.
 * @param assetsDir the folder for them; it is created if it does not exist
 */
export function writeFonts(assetsDir: string): void {
    mkdirSync(assetsDir, {recursive: true});
    for (const file of fontFiles()) {
        writeFileSync(join(assetsDir, file.fileName), file.data);
    }
}
