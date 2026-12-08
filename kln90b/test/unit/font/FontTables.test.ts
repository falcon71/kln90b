/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import {fontFiles, readKln90bGlyphs} from '../../../tools/font/font.mjs';
import {glyphSheetSvg} from '../../../tools/font/sheet.mjs';
import {readTrueType} from '../../../../klncore/test/unit/font/readTrueType';

/** The facts of the font files of the releases, read from them with fontTools on 2026-12-08, before they were deleted */
describe('the KLN 90B\'s glyph tables and the fonts built from them', () => {
    const fonts = new Map(fontFiles().map(file => [file.fileName, readTrueType(file.data)]));
    const cells = fonts.get('kln90b.ttf')!;
    const map = fonts.get('kln90b-map.ttf')!;

    it('holds the code points the fonts of the releases mapped: 188 in the cells, 45 on the map', () => {
        expect(readKln90bGlyphs('matrix')).toHaveLength(188);
        expect(readKln90bGlyphs('map')).toHaveLength(45);
        // The glyph for a missing character comes first and has no code point
        expect([cells.numGlyphs, map.numGlyphs]).toEqual([189, 46]);
    });

    it('has the metrics of the fonts of the releases', () => {
        for (const font of [cells, map]) {
            expect([font.unitsPerEm, font.ascent, font.descent]).toEqual([2048, 2048, 0]);
        }
        expect(cells.familyName).toBe('KLN90B');
        expect(map.familyName).toBe('KLN90BMap');
    });

    /** fixtures/advances.txt: per table the advance of every code point and the missing glyph, from the old files */
    function readAdvances(): Map<string, {advances: Map<number, number>, missing: number[]}> {
        const tables = new Map<string, {advances: Map<number, number>, missing: number[]}>();
        let table: {advances: Map<number, number>, missing: number[]} | undefined;
        for (const line of fs.readFileSync('test/unit/font/fixtures/advances.txt', 'utf8').split(/\r?\n/)) {
            if (line === '' || (line.startsWith('#') && !line.startsWith('# cells') && !line.startsWith('# map'))) {
                continue;
            }
            if (line.startsWith('# ')) {
                table = {advances: new Map(), missing: []};
                tables.set(line.substring(2), table);
            } else if (line.startsWith('missing ')) {
                table!.missing = line.split(' ').slice(1).map(Number);
            } else {
                const [codePoint, advance] = line.split(' ');
                table!.advances.set(parseInt(codePoint.substring(2), 16), Number(advance));
            }
        }
        return tables;
    }

    it.each([['cells', cells], ['map', map]] as const)('has the advance of every code point of the %s font, and the missing glyph, as the font of the releases', (name, font) => {
        const reference = readAdvances().get(name)!;
        const actual = new Map<number, number>();
        for (const codePoint of reference.advances.keys()) {
            actual.set(codePoint, font.advanceWidth(font.glyphIndex(codePoint)));
        }
        expect(actual).toEqual(reference.advances);
        // Glyph 0: its advance and its box (xMin, yMin, xMax, yMax)
        const box = font.bounds(0)!;
        expect([font.advanceWidth(0), box.xMin, box.yMin, box.xMax, box.yMax]).toEqual(reference.missing);
    });

    it('names the advances of a few glyphs in pixels: whole pixels cut down to font units, the map\'s space 2.5 pixels', () => {
        const advance = (font: typeof cells, codePoint: number): number => font.advanceWidth(font.glyphIndex(codePoint));
        // A is 9 pixels of 2048 / 11, AE 27, E grave 12; the old files cut 1675.6 and 5026.9 down
        expect([0x41, 0xC6, 0xC8, 0xC9, 0xDB].map(codePoint => advance(cells, codePoint))).toEqual([1675, 5026, 2234, 2420, 3537]);
        // A is 6 pixels of 2048 / 7, the space 2.5
        expect([0x41, 0x20].map(codePoint => advance(map, codePoint))).toEqual([1755, 731]);
    });

    it('lets the deviation bar reach 5 pixels below and above the em, outside the cell, and a glyph start left of its origin', () => {
        const pixel = 2048 / 11;
        const bar = cells.bounds(cells.glyphIndex(0x405))!;
        expect([Math.round(bar.yMin / pixel), Math.round(bar.yMax / pixel)]).toEqual([-5, 16]);
        const wide = cells.bounds(cells.glyphIndex(0x40A))!;
        expect([Math.round(wide.xMin / pixel), Math.round(wide.xMax / pixel)]).toEqual([-2, 11]);
    });

    it('names "font" as the evidence of every glyph, because the pictures were read from the fonts of the releases', () => {
        for (const table of ['matrix', 'map'] as const) {
            expect(new Set(readKln90bGlyphs(table).map(glyph => glyph.evidence.join(' ')))).toEqual(new Set(['font']));
        }
    });

    it('is drawn as docs/font-glyphs.svg; "npm run font:sheet" draws it again after a change of a glyph', () => {
        // Git may check the file out with other line ends
        expect(fs.readFileSync('docs/font-glyphs.svg', 'utf8').replace(/\r\n/g, '\n')).toBe(glyphSheetSvg());
    });
});
