/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import {fontFiles, readKln90bGlyphs} from '../../../tools/font/font.mjs';
import {glyphSheetSvg} from '../../../tools/font/sheet.mjs';
import {readTrueType} from '../../../../klncore/test/unit/font/readTrueType';
import {KLN90B_MAP_GLYPHS} from '../../../src/controls/Canvas';

/**
 * The facts of the font files of the releases, read from them with fontTools on 2026-12-08, before they were deleted.
 * The cells are still a font. The map has none since #577: it plots the pictures of its table, which advance by the
 * widths the table gives them (src/controls/Canvas.tsx, KLN90B_MAP_GLYPHS)
 */
describe('the KLN 90B\'s glyph tables and the fonts built from them', () => {
    const fonts = new Map(fontFiles().map(file => [file.fileName, readTrueType(file.data)]));
    const cells = fonts.get('kln90b.ttf')!;

    it('holds the code points the fonts of the releases mapped: 188 in the cells, 45 on the map', () => {
        expect(readKln90bGlyphs('matrix')).toHaveLength(188);
        expect(readKln90bGlyphs('map')).toHaveLength(45);
        // The glyph for a missing character comes first and has no code point
        expect(cells.numGlyphs).toBe(189);
        // The map has no font file any more
        expect([...fonts.keys()]).toEqual(['kln90b.ttf']);
    });

    it('has the metrics of the font of the releases', () => {
        expect([cells.unitsPerEm, cells.ascent, cells.descent]).toEqual([2048, 2048, 0]);
        expect(cells.familyName).toBe('KLN90B');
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

    it('has the advance of every code point of the cells font, and the missing glyph, as the font of the releases', () => {
        const reference = readAdvances().get('cells')!;
        const actual = new Map<number, number>();
        for (const codePoint of reference.advances.keys()) {
            actual.set(codePoint, cells.advanceWidth(cells.glyphIndex(codePoint)));
        }
        expect(actual).toEqual(reference.advances);
        // Glyph 0: its advance and its box (xMin, yMin, xMax, yMax)
        const box = cells.bounds(0)!;
        expect([cells.advanceWidth(0), box.xMin, box.yMin, box.xMax, box.yMax]).toEqual(reference.missing);
    });

    // The map font's file had 2048 units per em of 7 pixels and cut an advance down to whole units
    it('advances every glyph of the map as the map font of the releases did', () => {
        const reference = readAdvances().get('map')!;
        const actual = new Map<number, number>();
        for (const codePoint of reference.advances.keys()) {
            actual.set(codePoint, Math.floor(KLN90B_MAP_GLYPHS.width(String.fromCharCode(codePoint)) * 2048 / 7));
        }
        expect(actual).toEqual(reference.advances);
    });

    it('names the advances of a few glyphs in pixels: whole pixels cut down to font units, the map\'s space 2.5 pixels', () => {
        const advance = (font: typeof cells, codePoint: number): number => font.advanceWidth(font.glyphIndex(codePoint));
        // A is 9 pixels of 2048 / 11, AE 27, E grave 12; the old files cut 1675.6 and 5026.9 down
        expect([0x41, 0xC6, 0xC8, 0xC9, 0xDB].map(codePoint => advance(cells, codePoint))).toEqual([1675, 5026, 2234, 2420, 3537]);
        // On the map A is 6 pixels, the space 2.5
        expect(['A', ' '].map(ch => KLN90B_MAP_GLYPHS.width(ch))).toEqual([6, 2.5]);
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
