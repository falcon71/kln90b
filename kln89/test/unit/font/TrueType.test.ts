import {describe, expect, it} from 'vitest';
import {buildTrueType, type Point, type TrueTypeFont} from '../../../tools/font/truetype.mjs';
import {readTrueType} from './readTrueType';

const on = (x: number, y: number): Point => ({x, y, onCurve: true});
const off = (x: number, y: number): Point => ({x, y, onCurve: false});

const TRIANGLE = [on(100, 0), on(350, 700), on(600, 0)];
// A step of more than 255 units, a step of none, and a point off the curve
const LEFT_SQUARE = [on(0, 0), on(0, 300), off(150, 450), on(300, 300), on(300, 0)];
const RIGHT_SQUARE = [on(900, -100), on(900, 200), on(1200, 200), on(1200, -100)];
// Steps of 255 units, which fit one byte, and of 256 in both directions, which do not
const STEPS = [on(10, 10), on(265, 10), on(521, 10), on(521, 266), on(265, 266)];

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
            {codePoints: [0xE000, 0xE005], advanceWidth: 1400, contours: [LEFT_SQUARE, RIGHT_SQUARE]},
            // Two characters further than the triangle and two glyphs further: the character between them has no glyph
            {codePoints: [0x43], advanceWidth: 700, contours: [STEPS]},
        ],
    };
}

describe('buildTrueType', () => {
    it('writes glyphs that read back point for point', () => {
        const read = readTrueType(buildTrueType(font()));
        expect(read.numGlyphs).toBe(5);
        expect(read.contours(0)).toEqual([]);
        expect(read.contours(1)).toEqual([]);
        expect(read.contours(2)).toEqual([TRIANGLE]);
        expect(read.contours(3)).toEqual([LEFT_SQUARE, RIGHT_SQUARE]);
        expect(read.contours(4)).toEqual([STEPS]);
    });

    it('maps the characters to their glyphs and every other character to the missing glyph', () => {
        const read = readTrueType(buildTrueType(font()));
        expect([0x20, 0x41, 0x43, 0xE000, 0xE005].map(read.glyphIndex)).toEqual([1, 2, 4, 3, 3]);
        expect([0x1F, 0x21, 0x40, 0x42, 0x44, 0xDFFF, 0xE001, 0xE004, 0xE006, 0xFFFF].map(read.glyphIndex))
            .toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    });

    it('writes a character map a binary search can use', () => {
        const cmap = readTrueType(buildTrueType(font())).cmap;
        // The same subtable for the Unicode platform and for Windows, right behind the two records
        expect(cmap.records).toEqual([{platform: 0, encoding: 3, offset: 20}, {platform: 3, encoding: 1, offset: 20}]);
        // Six segments: one per character, because no two follow each other with their glyphs, and the end mark
        expect(cmap.segCountX2).toBe(12);
        expect([cmap.searchRange, cmap.entrySelector, cmap.rangeShift]).toEqual([8, 2, 4]);
        expect(cmap.length).toBe(16 + 6 * 8);
    });

    it('puts characters that follow each other, with glyphs that follow each other, into one segment', () => {
        const run = font();
        run.glyphs[3].codePoints = [0x42];
        const read = readTrueType(buildTrueType(run));
        expect([0x41, 0x42, 0x43].map(read.glyphIndex)).toEqual([2, 3, 4]);
        // The space, the run of three and the end mark
        expect(read.cmap.segCountX2).toBe(6);
    });

    it('writes the advance and the left side bearing of every glyph', () => {
        const read = readTrueType(buildTrueType(font()));
        expect([0, 1, 2, 3, 4].map(read.advanceWidth)).toEqual([700, 700, 700, 1400, 700]);
        // The left side bearing is the left edge of the glyph, which is what the flags of the head table promise
        expect([0, 1, 2, 3, 4].map(read.leftSideBearing)).toEqual([0, 0, 100, 0, 10]);
        expect(read.head.flags & 0x0002).toBe(0x0002);
        expect(read.hhea).toEqual({advanceWidthMax: 1400, minLeftSideBearing: 0, minRightSideBearing: 100, xMaxExtent: 1200, numberOfHMetrics: 5});
    });

    it('writes the bounding box of every glyph and of the font, from the glyphs that have contours', () => {
        const read = readTrueType(buildTrueType(font()));
        expect([0, 1, 2, 3, 4].map(read.bounds)).toEqual([
            null,
            null,
            {xMin: 100, yMin: 0, xMax: 600, yMax: 700},
            {xMin: 0, yMin: -100, xMax: 1200, yMax: 450},
            {xMin: 10, yMin: 10, xMax: 521, yMax: 266},
        ]);
        expect(read.head).toMatchObject({xMin: 0, yMin: -100, xMax: 1200, yMax: 700});

        const high = font();
        high.glyphs = [high.glyphs[0], high.glyphs[4]];
        const readHigh = readTrueType(buildTrueType(high));
        expect(readHigh.head).toMatchObject({xMin: 10, yMin: 10, xMax: 521, yMax: 266});
        expect(readHigh.hhea).toMatchObject({minLeftSideBearing: 10, minRightSideBearing: 179, xMaxExtent: 521});
    });

    it('writes the metrics that give a line its height, in every table that holds them', () => {
        const read = readTrueType(buildTrueType(font()));
        expect([read.unitsPerEm, read.ascent, read.descent]).toEqual([1080, 1000, 80]);
        expect(read.os2).toMatchObject({version: 4, typoAscender: 1000, typoDescender: -80, winAscent: 1000, winDescent: 80});
        // A regular font whose line height is taken from the typographic metrics
        expect(read.os2.fsSelection).toBe(0x00C0);
    });

    it('writes the limits and the ranges a font engine sizes its buffers by', () => {
        const read = readTrueType(buildTrueType(font()));
        // The two squares have nine points in two contours
        expect(read.maxp).toMatchObject({maxPoints: 9, maxContours: 2, maxSizeOfInstructions: 0});
        expect(read.os2).toMatchObject({firstChar: 0x20, lastChar: 0xE005, breakChar: 0x20, unicodeRange1: 1, unicodeRange2: 0x10000000});
        expect(read.postVersion).toBe(0x00030000);
        expect(read.head.indexToLocFormat).toBe(1);

        const withoutSpace = font();
        withoutSpace.glyphs = [withoutSpace.glyphs[0], withoutSpace.glyphs[3]];
        expect(readTrueType(buildTrueType(withoutSpace)).os2).toMatchObject({firstChar: 0xE000, breakChar: 0, unicodeRange1: 0});
    });

    it('writes the offset of every glyph and the end of the last one', () => {
        const read = readTrueType(buildTrueType(font()));
        const glyf = read.tables.find(t => t.tag === 'glyf')!;
        expect(read.loca).toHaveLength(6);
        // The two empty glyphs take no bytes, and every glyph starts on a four-byte boundary
        expect(read.loca.slice(0, 3)).toEqual([0, 0, 0]);
        expect(read.loca[5]).toBe(glyf.length);
        expect(read.loca.map(offset => offset % 4)).toEqual([0, 0, 0, 0, 0, 0]);
        expect([...read.loca].sort((a, b) => a - b)).toEqual(read.loca);
        expect(new Set(read.loca.slice(2)).size).toBe(4);
    });

    it('names the font for the Macintosh and for Windows, with a PostScript name without spaces', () => {
        const read = readTrueType(buildTrueType(font()));
        const texts = ['Test Family', 'Regular', 'Test Family Regular', 'Test Family', 'Version 1.0', 'TestFamily'];
        expect(read.names).toEqual([
            ...texts.map((text, i) => ({platform: 1, encoding: 0, language: 0, nameId: i + 1, text})),
            ...texts.map((text, i) => ({platform: 3, encoding: 1, language: 0x409, nameId: i + 1, text})),
        ]);
        expect(read.familyName).toBe('Test Family');
        expect(read.isFixedPitch).toBe(false);
    });

    it('marks a font whose glyphs all have the same advance as fixed pitch', () => {
        const same = font();
        same.glyphs[3].advanceWidth = 700;
        expect(readTrueType(buildTrueType(same)).isFixedPitch).toBe(true);
    });

    it('has a control program of more than seven bytes, so that FreeType does not hint the outlines on its own', () => {
        // FreeType takes a font with a control program of seven bytes or fewer as unhinted and runs its auto-hinter,
        // which moves the dots of the KLN 89B's fonts by parts of a pixel (review of 2026-12-04, measured in FreeType)
        const read = readTrueType(buildTrueType(font()));
        expect(read.prep).toEqual([0xB8, 0x01, 0xFF, 0x85, 0xB0, 0x04, 0x8D, 0xB0, 0x00, 0x21, 0xB0, 0x00, 0x21]);
        expect(read.prep.length).toBeGreaterThan(7);
        expect(read.maxp.maxStackElements).toBe(1);
    });

    it('writes the tables a font engine requires, in the order of their tags, on four-byte boundaries', () => {
        const read = readTrueType(buildTrueType(font()));
        expect(read.tables.map(t => t.tag)).toEqual(['OS/2', 'cmap', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post', 'prep']);
        expect(read.tables.map(t => t.offset % 4)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
        // For a binary search of eleven tables: the largest power of two below, times the 16 bytes of a record
        expect(read.directory).toEqual({searchRange: 128, entrySelector: 3, rangeShift: 48});
        // The tables follow the directory and each other without a gap of more than the padding
        let end = 12 + 11 * 16;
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

    it('dates every font 2026-12-04, so that a build writes the same bytes on any day', () => {
        const read = readTrueType(buildTrueType(font()));
        // Seconds from 1904-01-01 to 2026-12-04: 44898 days
        expect(read.head.created).toBe(3879187200);
        expect(read.head.modified).toBe(3879187200);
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

    it.each([
        ['an x coordinate', [on(100, 0), on(350.5, 700), on(600, 0)], 'An x coordinate of glyph 2 is 350.5, not a whole number from -32768 to 32767'],
        ['a y coordinate', [on(100, 0), on(350, 700.5), on(600, 0)], 'A y coordinate of glyph 2 is 700.5, not a whole number from -32768 to 32767'],
        ['a y coordinate', [on(100, 0), on(350, 40000), on(600, 0)], 'A y coordinate of glyph 2 is 40000, not a whole number from -32768 to 32767'],
    ])('refuses %s that is no whole font unit a glyph can store', (_what, contour, message) => {
        const wrong = font();
        wrong.glyphs[2].contours = [contour];
        expect(() => buildTrueType(wrong)).toThrow(message);
    });

    it('refuses two points that are further apart than a glyph can store', () => {
        const wrong = font();
        wrong.glyphs[2].contours = [[on(-20000, 0), on(20000, 0), on(0, 100)]];
        expect(() => buildTrueType(wrong)).toThrow('Two points that follow each other are 40000 units apart, more than a glyph can store');
    });

    it('refuses a contour of two points', () => {
        const wrong = font();
        wrong.glyphs[2].contours = [[on(100, 0), on(350, 700)]];
        expect(() => buildTrueType(wrong)).toThrow('A contour of glyph 2 has fewer than three points');
    });

    it.each([
        ['unitsPerEm', {unitsPerEm: 8}, 'unitsPerEm is 8, not a whole number from 16 to 16384'],
        ['unitsPerEm', {unitsPerEm: 1080.5}, 'unitsPerEm is 1080.5, not a whole number from 16 to 16384'],
        ['the ascent', {ascent: -1}, 'ascent is -1, not a whole number from 0 to 32767'],
        ['the descent', {descent: 40000}, 'descent is 40000, not a whole number from 0 to 32767'],
    ])('refuses %s out of its range', (_what, change, message) => {
        expect(() => buildTrueType({...font(), ...change})).toThrow(message);
    });

    it('refuses an advance that is no whole number of font units', () => {
        const wrong = font();
        wrong.glyphs[2].advanceWidth = 700.5;
        expect(() => buildTrueType(wrong)).toThrow('The advance of glyph 2 is 700.5, not a whole number from 0 to 65535');
        wrong.glyphs[2].advanceWidth = -1;
        expect(() => buildTrueType(wrong)).toThrow('The advance of glyph 2 is -1, not a whole number from 0 to 65535');
    });
});
