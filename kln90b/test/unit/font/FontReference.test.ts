/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import {readFileSync} from 'fs';
import {createCanvas, GlobalFonts} from '@napi-rs/canvas';
import {fontFiles, readKln90bGlyphs} from '../../../tools/font/font.mjs';

/**
 * fixtures/reference.txt holds how every code point of the two font files of the releases (2.x, before the fonts
 * were built from the glyph tables) rendered at the sizes the unit uses: the cells at 44px (11px of KLN90B.scss times
 * its zoom factor 4) and the map at 28px (7 times ZOOM_FACTOR of Canvas.tsx), one character per block of 4 by 4
 * canvas pixels, # where the block's center is lit. Skia (@napi-rs/canvas) drew it, and it was written from the old
 * files before they were deleted: the file is the proof that the tables and the build changed no glyph, and it is not
 * regenerated. The cells are still a font, which is rendered; the map has no font since #577 and plots the table's
 * pictures, so its pictures are compared with the reference as they are.
 */
interface Frame {
    font: string;
    columns: number;
    rows: number;
    /** The pixel column of the frame's left edge, relative to the glyph's origin */
    left: number;
    /** The pixel row of the baseline from the top of the frame */
    baselineRow: number;
}

const BLOCK = 4;

function readReference(): Map<string, Map<number, string[]>> {
    const tables = new Map<string, Map<number, string[]>>();
    let table: Map<number, string[]> | undefined;
    let current = 0;
    for (const line of readFileSync('test/unit/font/fixtures/reference.txt', 'utf8').split(/\r?\n/)) {
        if (line.startsWith('# ')) {
            table = new Map();
            tables.set(line.split(' ')[1], table);
        } else if (line.startsWith('U+')) {
            current = parseInt(line.substring(2), 16);
            table!.set(current, []);
        } else if (line !== '') {
            table!.get(current)!.push(line);
        }
    }
    return tables;
}
function render(character: string, frame: Frame): string[] {
    const canvas = createCanvas(frame.columns * BLOCK, frame.rows * BLOCK);
    const ctx = canvas.getContext('2d');
    ctx.font = frame.font;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.fillText(character, -frame.left * BLOCK, frame.baselineRow * BLOCK);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const rows: string[] = [];
    for (let row = 0; row < frame.rows; row++) {
        let dots = '';
        for (let column = 0; column < frame.columns; column++) {
            const alpha = data[((row * BLOCK + BLOCK / 2) * canvas.width + column * BLOCK + BLOCK / 2) * 4 + 3];
            dots += alpha >= 128 ? '#' : '.';
        }
        rows.push(dots);
    }
    return rows;
}

/**
 * A picture of the map's table in the frame of the reference: the frame's left edge lies frame.left pixels from the
 * glyph's origin, the picture starts pictureLeft pixels left of it (the header's left=), and its bottom row is the row
 * above the baseline
 */
function framed(rows: string[], pictureLeft: number, frame: Frame): string[] {
    const top = frame.baselineRow - rows.length;
    const out: string[] = [];
    for (let row = 0; row < frame.rows; row++) {
        let dots = '';
        for (let column = 0; column < frame.columns; column++) {
            const x = column + frame.left + pictureLeft;
            const picture = rows[row - top];
            dots += picture !== undefined && picture[x] === '#' ? '#' : '.';
        }
        out.push(dots);
    }
    return out;
}

describe('the fonts built from the glyph tables', () => {
    it('every glyph of the cell font built from its table renders as the font of the releases', () => {
        const reference = readReference().get('cells')!;
        const frame: Frame = {font: '44px RefKLN90B', columns: 36, rows: 23, left: -4, baselineRow: 17};
        const file = fontFiles().find(candidate => candidate.fileName === 'kln90b.ttf')!;
        expect(GlobalFonts.register(Buffer.from(file.data), 'RefKLN90B')).not.toBeNull();

        const actual = new Map<number, string[]>();
        for (const codePoint of reference.keys()) {
            actual.set(codePoint, render(String.fromCodePoint(codePoint), frame));
        }
        expect(actual).toEqual(reference);
    });

    it('every picture of the map table is the glyph of the map font of the releases', () => {
        const reference = readReference().get('map')!;
        const frame: Frame = {font: '', columns: 12, rows: 11, left: -2, baselineRow: 9};
        const glyphs = readKln90bGlyphs('map');

        const actual = new Map<number, string[]>();
        for (const codePoint of reference.keys()) {
            const glyph = glyphs.find(candidate => candidate.codePoint === codePoint);
            actual.set(codePoint, glyph === undefined ? [] : framed(glyph.rows, glyph.left ?? 0, frame));
        }
        expect(actual).toEqual(reference);
        expect(glyphs.map(glyph => glyph.codePoint).sort((a, b) => a - b)).toEqual([...reference.keys()].sort((a, b) => a - b));
    });
});
