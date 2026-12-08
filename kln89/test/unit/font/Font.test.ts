/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {DOT_HEIGHT_PX, DOT_WIDTH_PX, fontFiles, UNITS_PER_EM, variantRows, writeFonts} from '../../../tools/font/font.mjs';
import {readGlyphs} from '../../../tools/font/glyphs.mjs';
import {deviationGlyphs} from '../../../tools/font/deviation.mjs';
import {type ReadFont, type ReadPoint, readTrueType} from '../../../../klncore/test/unit/font/readTrueType';

const files = fontFiles();
/** The fonts of the cells, which have the same characters */
const CELL_FONTS = ['kln89b.ttf', 'kln89b-reverse.ttf', 'kln89b-underline.ttf', 'kln89b-underline-only.ttf'];
const fonts = new Map<string, ReadFont>(files.map(file => [file.fileName, readTrueType(file.data)]));
const font = (fileName: string): ReadFont => fonts.get(fileName)!;

/** The contours of a character in a font */
function contoursOf(fileName: string, character: string): ReadPoint[][] {
    const read = font(fileName);
    const index = read.glyphIndex(character.codePointAt(0)!);
    expect(index, `${character} in ${fileName}`).toBeGreaterThan(0);
    return read.contours(index);
}

/** The area of a contour's corner polygon; negative for a clockwise contour, because y points up */
function signedArea(contour: ReadPoint[]): number {
    let sum = 0;
    contour.forEach((p, i) => {
        const q = contour[(i + 1) % contour.length];
        sum += p.x * q.y - q.x * p.y;
    });
    return sum / 2;
}

/** The middle of a dot: of the box of its points on the curve */
function center(contour: ReadPoint[]): [number, number] {
    const xs = contour.filter(p => p.onCurve).map(p => p.x);
    const ys = contour.filter(p => p.onCurve).map(p => p.y);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** The centers of the seven dots of the bottom dot row of a cell, dot row 8 */
const UNDERLINE = [[50, 60], [150, 60], [250, 60], [350, 60], [450, 60], [550, 60], [650, 60]];

const HYPHEN = ['.......', '.......', '.......', '.......', '.#####.', '.......', '.......', '.......', '.......'];

describe('variantRows', () => {
    it('keeps the glyph for the normal font', () => {
        expect(variantRows(HYPHEN, 'normal')).toEqual(HYPHEN);
    });

    it('lights every dot of the cell except the glyph for reverse video', () => {
        expect(variantRows(HYPHEN, 'reverse')).toEqual(
            ['#######', '#######', '#######', '#######', '#.....#', '#######', '#######', '#######', '#######']);
    });

    it('lights the bottom dot row of the cell under the glyph for the cursor', () => {
        expect(variantRows(HYPHEN, 'underline')).toEqual(
            ['.......', '.......', '.......', '.......', '.#####.', '.......', '.......', '.......', '#######']);
    });

    it('inverts the bottom dot row for the cursor under a composed glyph of the indicator, so that the bar punches a hole of two dots in it', () => {
        // The trainer, 2026-12-04 (docs/kln89-trainer-data/2026-12-04/report-display-font.md, section 4 on NAV 1 with
        // the cursor on line 2, and section 6): the bar over the cursor's underline inverts it, a dark hole of two dots
        const table = readGlyphs('matrix');
        const withBar = deviationGlyphs(table).find(glyph => glyph.name === 'cdi-dot-left+bar2')!;
        expect(withBar.rows[8]).toBe('..##...');
        expect(variantRows(withBar.rows, 'underline', true)[8]).toBe('##..###');
        expect(variantRows(withBar.rows, 'underline', true).slice(0, 8)).toEqual(withBar.rows.slice(0, 8));
    });

    it('lights the whole bottom dot row under every other glyph, also one that reaches the row itself', () => {
        // No reading shows a hole under another glyph: `|` and the full cell keep an unbroken underline
        const table = readGlyphs('matrix');
        for (const name of ['|', 'full-cell']) {
            const glyph = table.find(g => g.name === name)!;
            expect(glyph.rows[8], name).toMatch(/#/);
            expect(variantRows(glyph.rows, 'underline')[8], name).toBe('#######');
        }
    });

    it('lights only the bottom dot row of the cell for the dark phase of the cursor', () => {
        expect(variantRows(HYPHEN, 'underline-only')).toEqual(
            ['.......', '.......', '.......', '.......', '.......', '.......', '.......', '.......', '#######']);
    });
});

describe('the font files', () => {
    it('are the cells of the display in four variants and the map font', () => {
        expect(files.map(file => [file.fileName, file.familyName])).toEqual([
            ['kln89b.ttf', 'KLN89B'],
            ['kln89b-reverse.ttf', 'KLN89BReverse'],
            ['kln89b-underline.ttf', 'KLN89BUnderline'],
            ['kln89b-underline-only.ttf', 'KLN89BUnderlineOnly'],
            ['kln89b-map.ttf', 'KLN89BMap'],
        ]);
        expect(files.map(file => readTrueType(file.data).familyName))
            .toEqual(['KLN89B', 'KLN89BReverse', 'KLN89BUnderline', 'KLN89BUnderlineOnly', 'KLN89BMap']);
    });

    it('are valid font files', () => {
        for (const file of files) {
            const read = readTrueType(file.data);
            expect(read.fileChecksum, file.fileName).toBe(0xB1B0AFBA);
            for (const table of read.tables) {
                expect(table.checksum, `${file.fileName} ${table.tag}`).toBe(table.computedChecksum);
            }
        }
    });

    it('have a cell of nine dot rows as their em, so that the font size is the height of a text row', () => {
        expect(UNITS_PER_EM).toBe(1080);
        for (const file of files) {
            const read = readTrueType(file.data);
            expect([read.unitsPerEm, read.ascent, read.descent], file.fileName).toEqual([1080, 1080, 0]);
        }
    });

    it('are made for a dot of 5 by 6 pixels: 100 by 120 font units', () => {
        expect([DOT_WIDTH_PX, DOT_HEIGHT_PX]).toEqual([5, 6]);
        // The hyphen: five dots on dot row 4, in dot columns 1 to 5
        expect(contoursOf('kln89b.ttf', '-').map(center)).toEqual([[150, 540], [250, 540], [350, 540], [450, 540], [550, 540]]);
    });

    it('draw a glyph the right way up and the right way round: the L has its stem on the left and its foot at the bottom', () => {
        // The stem in dot column 1 on dot rows 1 to 7, counted from the top of the cell, and the foot on dot row 7.
        // The font's y points up from the bottom of the cell
        expect(contoursOf('kln89b.ttf', 'L').map(center)).toEqual([
            [150, 900], [150, 780], [150, 660], [150, 540], [150, 420], [150, 300],
            [150, 180], [250, 180], [350, 180], [450, 180], [550, 180],
        ]);
        // The underline of the cursor is the bottom dot row of the cell
        expect(contoursOf('kln89b-underline.ttf', ' ').map(center)).toEqual(UNDERLINE);
    });

    it('have the underline alone for the dark phase of the cursor: the A and the space are the seven dots of dot row 8', () => {
        expect(contoursOf('kln89b-underline-only.ttf', 'A').map(center)).toEqual(UNDERLINE);
        expect(contoursOf('kln89b-underline-only.ttf', ' ').map(center)).toEqual(UNDERLINE);
    });

    it('place every glyph where its outline is: its left side bearing and its box are those of its points', () => {
        for (const [fileName, read] of fonts) {
            for (let index = 0; index < read.numGlyphs; index++) {
                const points = read.contours(index).reduce((all, contour) => all.concat(contour), [] as ReadPoint[]);
                if (points.length === 0) {
                    expect(read.bounds(index), `${fileName} glyph ${index}`).toBeNull();
                    expect(read.leftSideBearing(index), `${fileName} glyph ${index}`).toBe(0);
                } else {
                    const box = {
                        xMin: Math.min(...points.map(p => p.x)), yMin: Math.min(...points.map(p => p.y)),
                        xMax: Math.max(...points.map(p => p.x)), yMax: Math.max(...points.map(p => p.y)),
                    };
                    expect(read.bounds(index), `${fileName} glyph ${index}`).toEqual(box);
                    expect(read.leftSideBearing(index), `${fileName} glyph ${index}`).toBe(box.xMin);
                }
            }
        }
    });

    it('have the control program that keeps FreeType from hinting the dots on its own', () => {
        for (const [fileName, read] of fonts) {
            expect(read.prep.length, fileName).toBe(13);
        }
    });

    it('draw a lit dot as an ellipse of 0.8 of the dot pitch, clockwise, with a bending point between two on the curve', () => {
        const dot = contoursOf('kln89b.ttf', '-')[0];
        expect(dot).toHaveLength(16);
        expect(dot.map(p => p.onCurve)).toEqual([true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false]);
        // Around (150, 540) with the radii 40 and 48
        expect(dot.filter((_, i) => i % 4 === 0)).toEqual([
            {x: 190, y: 540, onCurve: true}, {x: 150, y: 492, onCurve: true}, {x: 110, y: 540, onCurve: true}, {x: 150, y: 588, onCurve: true},
        ]);
        // The diagonal point lies on the ellipse, and its bending neighbors outside of it
        expect(dot[2]).toEqual({x: 178, y: 506, onCurve: true});
        expect(dot[1]).toEqual({x: 190, y: 520, onCurve: false});
        // Clockwise, so the area is negative. The polygon of the sixteen points lies around the ellipse:
        // 8 * tan(22.5 degrees) * 40 * 48 = 6362 square units, and the rounding to whole units moves it a little
        expect(Math.abs(signedArea(dot) + 6362)).toBeLessThan(15);
    });

    it('give every cell the same advance: seven dot columns', () => {
        for (const fileName of CELL_FONTS) {
            const read = font(fileName);
            expect(read.isFixedPitch, fileName).toBe(true);
            for (let index = 0; index < read.numGlyphs; index++) {
                expect(read.advanceWidth(index), `${fileName} glyph ${index}`).toBe(700);
            }
        }
    });

    it('have one contour for every lit dot: the A has 18, in reverse video 45, with the underline 25', () => {
        expect(contoursOf('kln89b.ttf', 'A')).toHaveLength(18);
        expect(contoursOf('kln89b-reverse.ttf', 'A')).toHaveLength(45);
        expect(contoursOf('kln89b-underline.ttf', 'A')).toHaveLength(25);
    });

    it('have an empty space, a full one in reverse video and an underlined one for the cursor', () => {
        expect(font('kln89b.ttf').contours(font('kln89b.ttf').glyphIndex(0x20))).toEqual([]);
        expect(contoursOf('kln89b-reverse.ttf', ' ')).toHaveLength(63);
        expect(contoursOf('kln89b-underline.ttf', ' ')).toHaveLength(7);
    });

    it('hold every glyph of the table and every composed glyph of the deviation indicator under its character in all four variants', () => {
        const glyphs = [...readGlyphs('matrix'), ...deviationGlyphs(readGlyphs('matrix'))];
        expect(glyphs.length).toBeGreaterThan(readGlyphs('matrix').length);
        for (const [fileName] of fonts) {
            if (fileName !== 'kln89b-map.ttf') {
                expect(font(fileName).numGlyphs, fileName).toBe(glyphs.length + 1);
            }
        }
        const composed = new Set(deviationGlyphs(readGlyphs('matrix')).map(glyph => glyph.codePoint));
        for (const glyph of glyphs) {
            const lit = glyph.rows.join('').split('#').length - 1;
            const litInBottomRow = glyph.rows[8].split('#').length - 1;
            const counts = CELL_FONTS
                .map(fileName => font(fileName).contours(font(fileName).glyphIndex(glyph.codePoint)).length);
            // The underline lights the whole bottom row; under a composed glyph of the indicator it inverts the row: its
            // lit dots go dark, its dark dots light
            const underlined = composed.has(glyph.codePoint)
                ? lit - litInBottomRow + (7 - litInBottomRow)
                : lit - litInBottomRow + 7;
            expect(counts, glyph.name).toEqual([lit, 63 - lit, underlined, 7]);
        }
        // Both rules are met: a composed glyph with the bar in the bottom row, and a table glyph that reaches it
        expect(glyphs.some(glyph => composed.has(glyph.codePoint) && glyph.rows[8].includes('#'))).toBe(true);
        expect(glyphs.some(glyph => !composed.has(glyph.codePoint) && glyph.rows[8].includes('#'))).toBe(true);
    });

    it('have a frame as the glyph for a missing character', () => {
        expect(font('kln89b.ttf').glyphIndex('<'.codePointAt(0)!)).toBe(0);
        // The edge of a glyph's five columns and seven rows
        const frame: [number, number][] = [];
        for (const y of [900, 780, 660, 540, 420, 300, 180]) {
            for (const x of [150, 250, 350, 450, 550]) {
                if (y === 900 || y === 180 || x === 150 || x === 550) {
                    frame.push([x, y]);
                }
            }
        }
        expect(font('kln89b.ttf').contours(0).map(center)).toEqual(frame);
        expect(font('kln89b-reverse.ttf').contours(0)).toHaveLength(43);
    });

    it('give a glyph of the map font the width of its picture', () => {
        const map = font('kln89b-map.ttf');
        expect(map.isFixedPitch).toBe(false);
        expect(['0', 'C', 'M', '◆'].map(c => map.advanceWidth(map.glyphIndex(c.codePointAt(0)!)))).toEqual([400, 500, 600, 700]);
        // The 1 of the map font: a stem of five dots with a flag and a foot
        expect(contoursOf('kln89b-map.ttf', '1')).toHaveLength(8);
        expect(map.numGlyphs).toBe(readGlyphs('map').length + 1);
    });
});

describe('writeFonts', () => {
    it('writes the font files into the folder, which it creates', () => {
        const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kln89-fonts-')), 'Instrument', 'Assets');
        try {
            writeFonts(dir);
            expect(fs.readdirSync(dir).sort())
                .toEqual(['kln89b-map.ttf', 'kln89b-reverse.ttf', 'kln89b-underline-only.ttf', 'kln89b-underline.ttf', 'kln89b.ttf']);
            for (const file of files) {
                expect(new Uint8Array(fs.readFileSync(path.join(dir, file.fileName))), file.fileName).toEqual(file.data);
            }
        } finally {
            fs.rmSync(path.dirname(path.dirname(dir)), {recursive: true, force: true});
        }
    });
});
