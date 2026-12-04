import {describe, expect, it} from 'vitest';
import {buildTrueType, type Point, type TrueTypeFont} from '../../../tools/font/truetype.mjs';
import {readTrueType} from './readTrueType';

const on = (x: number, y: number): Point => ({x, y, onCurve: true});
const off = (x: number, y: number): Point => ({x, y, onCurve: false});

const TRIANGLE = [on(100, 0), on(350, 700), on(600, 0)];
// A step of more than 255 units, a step of none, and a point off the curve
const LEFT_SQUARE = [on(0, 0), on(0, 300), off(150, 450), on(300, 300), on(300, 0)];
const RIGHT_SQUARE = [on(900, -100), on(900, 200), on(1200, 200), on(1200, -100)];

function font(): TrueTypeFont {
    return {
        familyName: 'Test Family',
        unitsPerEm: 1080,
        ascent: 1000,
        descent: 80,
        glyphs: [
            {codePoints: [], advanceWidth: 700, contours: []},
            {codePoints: [0x20], advanceWidth: 700, contours: []},
            {codePoints: [0x41], advanceWidth: 700, contours: [TRIANGLE]},
            {codePoints: [0xE000, 0x42], advanceWidth: 1400, contours: [LEFT_SQUARE, RIGHT_SQUARE]},
        ],
    };
}

describe('buildTrueType', () => {
    it('writes glyphs that read back point for point', () => {
        const read = readTrueType(buildTrueType(font()));
        expect(read.numGlyphs).toBe(4);
        expect(read.contours(0)).toEqual([]);
        expect(read.contours(1)).toEqual([]);
        expect(read.contours(2)).toEqual([TRIANGLE]);
        expect(read.contours(3)).toEqual([LEFT_SQUARE, RIGHT_SQUARE]);
    });

    it('maps the characters to their glyphs and every other character to the missing glyph', () => {
        const read = readTrueType(buildTrueType(font()));
        expect([0x20, 0x41, 0x42, 0xE000].map(read.glyphIndex)).toEqual([1, 2, 3, 3]);
        expect([0x1F, 0x21, 0x40, 0x43, 0xDFFF, 0xE001, 0xFFFF].map(read.glyphIndex)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    });

    it('writes the advances and the metrics', () => {
        const read = readTrueType(buildTrueType(font()));
        expect([0, 1, 2, 3].map(read.advanceWidth)).toEqual([700, 700, 700, 1400]);
        expect(read.unitsPerEm).toBe(1080);
        expect(read.ascent).toBe(1000);
        expect(read.descent).toBe(80);
        expect(read.familyName).toBe('Test Family');
        expect(read.isFixedPitch).toBe(false);
    });

    it('marks a font whose glyphs all have the same advance as fixed pitch', () => {
        const same = font();
        same.glyphs[3].advanceWidth = 700;
        expect(readTrueType(buildTrueType(same)).isFixedPitch).toBe(true);
    });

    it('writes the tables a font engine requires, in the order of their tags, on four-byte boundaries', () => {
        const read = readTrueType(buildTrueType(font()));
        expect(read.tables.map(t => t.tag)).toEqual(['OS/2', 'cmap', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post']);
        expect(read.tables.map(t => t.offset % 4)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
        // The tables follow the directory and each other without a gap of more than the padding
        let end = 12 + 10 * 16;
        for (const table of [...read.tables].sort((a, b) => a.offset - b.offset)) {
            expect(table.offset, table.tag).toBe(end);
            end = Math.ceil((table.offset + table.length) / 4) * 4;
        }
        expect(buildTrueType(font()).byteLength).toBe(end);
    });

    it('states the checksum of every table, and the file sums to the number the format demands', () => {
        const read = readTrueType(buildTrueType(font()));
        for (const table of read.tables) {
            expect(table.checksum, table.tag).toBe(table.computedChecksum);
        }
        expect(read.fileChecksum).toBe(0xB1B0AFBA);
    });

    it('writes the same bytes for the same font', () => {
        expect(buildTrueType(font())).toEqual(buildTrueType(font()));
    });

    it('refuses a first glyph that has a character: it is the glyph for a missing one', () => {
        const wrong = font();
        wrong.glyphs[0].codePoints = [0x3F];
        expect(() => buildTrueType(wrong)).toThrow('The first glyph is the one for a missing character and has no code point');
    });

    it('refuses a character beyond the Basic Multilingual Plane, which its character map cannot hold', () => {
        const wrong = font();
        wrong.glyphs[2].codePoints = [0x1F600];
        expect(() => buildTrueType(wrong)).toThrow('A code point of glyph 2 is 128512, not a whole number from 0 to 65534');
    });

    it('refuses a character with two glyphs', () => {
        const wrong = font();
        wrong.glyphs[2].codePoints = [0x20];
        expect(() => buildTrueType(wrong)).toThrow('The code point 32 has two glyphs');
    });

    it('refuses a coordinate that is no whole font unit', () => {
        const wrong = font();
        wrong.glyphs[2].contours = [[on(100, 0), on(350.5, 700), on(600, 0)]];
        expect(() => buildTrueType(wrong)).toThrow('An x coordinate of glyph 2 is 350.5, not a whole number from -32768 to 32767');
    });

    it('refuses a contour of two points', () => {
        const wrong = font();
        wrong.glyphs[2].contours = [[on(100, 0), on(350, 700)]];
        expect(() => buildTrueType(wrong)).toThrow('A contour of glyph 2 has fewer than three points');
    });
});
