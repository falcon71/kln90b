/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import {readFileSync} from 'fs';
import {createCanvas, GlobalFonts} from '@napi-rs/canvas';
import {fontFiles} from '../../../tools/font/font.mjs';

/**
 * fixtures/reference.txt holds how every code point of the two font files of the releases (2.x, before the fonts
 * were built from the glyph tables) rendered at the sizes the unit uses: the cells at 44px (11px of KLN90B.scss times
 * its zoom factor 4) and the map at 28px (7 times ZOOM_FACTOR of Canvas.tsx), one character per block of 4 by 4
 * canvas pixels, # where the block's center is lit. Skia (@napi-rs/canvas) drew it, and it was written from the old
 * files before they were deleted: the file is the proof that the tables and the build changed no glyph, and it is not
 * regenerated.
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

describe('the fonts built from the glyph tables', () => {
    it('every glyph of the fonts built from the tables renders as the fonts of the releases', () => {
        const reference = readReference();
        const frames: Record<string, Frame> = {
            cells: {font: '44px RefKLN90B', columns: 36, rows: 23, left: -4, baselineRow: 17},
            map: {font: '28px RefKLN90BMap', columns: 12, rows: 11, left: -2, baselineRow: 9},
        };
        const files = fontFiles();
        const registered: Record<string, string> = {cells: 'kln90b.ttf', map: 'kln90b-map.ttf'};
        const aliases: Record<string, string> = {cells: 'RefKLN90B', map: 'RefKLN90BMap'};
        for (const table of ['cells', 'map']) {
            const file = files.find(candidate => candidate.fileName === registered[table])!;
            expect(GlobalFonts.register(Buffer.from(file.data), aliases[table])).not.toBeNull();
        }

        const actual = new Map<string, Map<number, string[]>>();
        for (const table of ['cells', 'map']) {
            const pictures = new Map<number, string[]>();
            for (const codePoint of reference.get(table)!.keys()) {
                pictures.set(codePoint, render(String.fromCodePoint(codePoint), frames[table]));
            }
            actual.set(table, pictures);
        }
        expect(actual).toEqual(reference);
    });
});
