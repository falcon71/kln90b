/// <reference types="node" />
// Loaded by the unit's rollup config through Node's type stripping: erasable syntax only. Imports only the core's font sources and tools.
import {mkdirSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {CELL_ROWS, type Glyph, readGlyphs} from "./glyphs.mts";
import {isComposedDeviationGlyph, matrixGlyphs} from "./deviation.mts";
import {buildTrueType, type Point, type TrueTypeGlyph} from "../../../klncore/tools/font/truetype.mts";

/**
 * The size of a dot on the panel in pixels. The stylesheet (KLN89B.scss) and the screen (src/Screen.ts) have the same
 * two values, and a test holds the three together. The real dot pitch is not square: a dot row is about 1.13 times as
 * high as a dot column is wide in the reference photo, and 1.155 times in the KLN 89 trainer. On the borrowed panel
 * of the KLN 90B only 5 by 6 pixels fit on whole pixels; a panel of the unit's own would take 7 by 8.
 */
export const DOT_WIDTH_PX = 5;
export const DOT_HEIGHT_PX = 6;

/** A dot row is this many font units high, so that a cell of nine rows is one em and the font size the row height */
const UNITS_PER_DOT_Y = 120;
const UNITS_PER_DOT_X = UNITS_PER_DOT_Y * DOT_WIDTH_PX / DOT_HEIGHT_PX;
export const UNITS_PER_EM = CELL_ROWS * UNITS_PER_DOT_Y;

/**
 * The diameter of a lit dot as a part of the dot pitch. In the reference photo the bright cores of neighboring dots
 * do not touch; the glow of the stylesheet fills the gap. The stylesheet has the same value for the unlit cells it
 * draws (`$dot-diameter` in KLN89B.scss); a test holds the two together.
 */
export const DOT_DIAMETER = 0.8;

/**
 * normal: the glyph. reverse: every dot of the cell except the glyph's. underline: the glyph and the bottom dot row,
 * which a composed glyph of the deviation indicator inverts instead. underline-only: the bottom dot row and nothing
 * else, the dark phase of the cursor's flash
 */
export type Variant = 'normal' | 'reverse' | 'underline' | 'underline-only';

/** A row of dots with every dot switched */
function invert(row: string): string {
    return Array.from(row).map(dot => dot === '#' ? '.' : '#').join('');
}

/**
 * The picture of a cell in reverse video, with the cursor's underline or with the underline alone.
 * @param rows the picture of the glyph
 * @param variant which picture to make of it
 * @param invertsUnderline whether the underline inverts the bottom dot row instead of lighting it: only a composed
 * glyph of the deviation indicator (deviation.mts), whose bar punches a dark hole of two dots into the cursor's
 * underline (the KLN 89 trainer, 2026-12-04: the bar over the cursor on NAV 1). No reading shows it for another glyph
 */
export function variantRows(rows: readonly string[], variant: Variant, invertsUnderline: boolean = false): string[] {
    switch (variant) {
        case 'normal':
            return [...rows];
        case 'reverse':
            return rows.map(invert);
        case 'underline':
            return rows.map((row, index) => index !== rows.length - 1 ? row : invertsUnderline ? invert(row) : '#'.repeat(row.length));
        case 'underline-only':
            return rows.map((row, index) => (index === rows.length - 1 ? '#' : '.').repeat(row.length));
    }
}

/** The directions of the points of an ellipse: eight on the curve, and between them eight that bend it */
const ELLIPSE_STEPS = 16;
/** A bending point lies where the tangents of its two neighbors on the curve meet: beyond the curve by this factor */
const OFF_CURVE_REACH = 1 / Math.cos(2 * Math.PI / ELLIPSE_STEPS);

/**
 * The outline of a lit dot: an ellipse around the center of its place in the lattice, as a clockwise contour.
 * @param column the dot column, from the left
 * @param row the dot row, from the top of the cell
 */
function dotContour(column: number, row: number): Point[] {
    const centerX = (column + 0.5) * UNITS_PER_DOT_X;
    const centerY = (CELL_ROWS - row - 0.5) * UNITS_PER_DOT_Y;
    const radiusX = UNITS_PER_DOT_X * DOT_DIAMETER / 2;
    const radiusY = UNITS_PER_DOT_Y * DOT_DIAMETER / 2;
    const contour: Point[] = [];
    for (let step = 0; step < ELLIPSE_STEPS; step++) {
        const onCurve = step % 2 === 0;
        const angle = -2 * Math.PI * step / ELLIPSE_STEPS; // Clockwise, as the outer contour of a glyph runs
        const reach = onCurve ? 1 : OFF_CURVE_REACH;
        contour.push({
            x: Math.round(centerX + radiusX * reach * Math.cos(angle)),
            y: Math.round(centerY + radiusY * reach * Math.sin(angle)),
            onCurve,
        });
    }
    return contour;
}

function glyphOf(rows: readonly string[], codePoints: number[]): TrueTypeGlyph {
    const contours: Point[][] = [];
    rows.forEach((dots, row) => {
        for (let column = 0; column < dots.length; column++) {
            if (dots[column] === '#') {
                contours.push(dotContour(column, row));
            }
        }
    });
    return {codePoints, advanceWidth: rows[0].length * UNITS_PER_DOT_X, contours};
}

/** A character without a glyph shows as a frame, so that it is seen on the screen */
const MISSING = ['.......', '.#####.', '.#...#.', '.#...#.', '.#...#.', '.#...#.', '.#...#.', '.#####.', '.......'];

function trueTypeOf(familyName: string, glyphs: readonly Glyph[], variant: Variant): Uint8Array {
    return buildTrueType({
        familyName,
        unitsPerEm: UNITS_PER_EM,
        ascent: UNITS_PER_EM,
        descent: 0,
        glyphs: [
            glyphOf(variantRows(MISSING, variant), []),
            ...glyphs.map(glyph => glyphOf(variantRows(glyph.rows, variant, isComposedDeviationGlyph(glyph.codePoint)), [glyph.codePoint])),
        ],
    });
}

export interface FontFile {
    fileName: string;
    /** The family name inside the file. The stylesheet gives the font its name on its own */
    familyName: string;
    data: Uint8Array;
}

/**
 * The font files of the unit, made from the glyph tables in font/: the cells of the display in four variants with the
 * same characters, with the composed glyphs of the deviation indicator (deviation.mts), and the labels and symbols of
 * the NAV 4 map.
 */
export function fontFiles(): FontFile[] {
    const matrix = matrixGlyphs();
    return [
        {fileName: 'kln89b.ttf', familyName: 'KLN89B', data: trueTypeOf('KLN89B', matrix, 'normal')},
        {fileName: 'kln89b-reverse.ttf', familyName: 'KLN89BReverse', data: trueTypeOf('KLN89BReverse', matrix, 'reverse')},
        {fileName: 'kln89b-underline.ttf', familyName: 'KLN89BUnderline', data: trueTypeOf('KLN89BUnderline', matrix, 'underline')},
        {fileName: 'kln89b-underline-only.ttf', familyName: 'KLN89BUnderlineOnly', data: trueTypeOf('KLN89BUnderlineOnly', matrix, 'underline-only')},
        {fileName: 'kln89b-map.ttf', familyName: 'KLN89BMap', data: trueTypeOf('KLN89BMap', readGlyphs('map'), 'normal')},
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
