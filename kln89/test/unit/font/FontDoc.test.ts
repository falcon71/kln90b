/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import {readGlyphs} from '../../../tools/font/glyphs.mjs';

/** The rows of the table of special glyphs in docs/font.md: the names of the first column, the code points of the second */
function specialGlyphRows(): { names: string[], isRange: boolean, codePoints: number[] }[] {
    const doc = fs.readFileSync('docs/font.md', 'utf8').split(/\r?\n/);
    const start = doc.indexOf('| Name | Character | What it is |');
    expect(start).toBeGreaterThan(0);
    const rows = [];
    for (let i = start + 2; doc[i].startsWith('|'); i++) {
        const [, nameCell, characterCell] = doc[i].split('|');
        const names = [...nameCell.matchAll(/`([^`]+)`/g)].map(match => match[1]);
        const points = [...characterCell.matchAll(/U\+([0-9A-F]{4})/g)].map(match => parseInt(match[1], 16));
        let codePoints = points;
        if (/U\+[0-9A-F]{4} to U\+[0-9A-F]{4}/.test(characterCell)) {
            expect(points, doc[i]).toHaveLength(2);
            codePoints = [];
            for (let codePoint = points[0]; codePoint <= points[1]; codePoint++) {
                codePoints.push(codePoint);
            }
        }
        rows.push({names, isRange: / to /.test(nameCell), codePoints});
    }
    return rows;
}

describe('docs/font.md', () => {
    const glyphs = readGlyphs('matrix');
    /** The name of a glyph without the number of its cell */
    const baseName = (codePoint: number): string | undefined => glyphs.find(g => g.codePoint === codePoint)?.name.replace(/\.\d$/, '');

    it('lists every special glyph of the cells with its code points, and no other', () => {
        const listed = specialGlyphRows().reduce((all, row) => all.concat(row.codePoints), [] as number[]);
        const special = glyphs.filter(glyph => glyph.codePoint > 0x7E).map(glyph => glyph.codePoint);
        expect([...listed].sort((a, b) => a - b)).toEqual([...special].sort((a, b) => a - b));
    });

    it('names each of them as the glyph table does', () => {
        for (const row of specialGlyphRows()) {
            const names = row.codePoints.map(baseName).filter((name, index, all) => name !== all[index - 1]);
            if (row.isRange) {
                // "first to last": the two ends are named
                expect([names[0], names[names.length - 1]], row.names.join()).toEqual(row.names);
            } else {
                expect(names, row.names.join()).toEqual(row.names);
            }
        }
    });

    it('names the ASCII characters the unit has no glyph for', () => {
        // Git may check the file out with other line ends
        const doc = fs.readFileSync('docs/font.md', 'utf8').replace(/\r\n/g, '\n');
        const sentence = /The unit has no glyph for ([^\n]*\n[^\n]*?)\.\n/.exec(doc)![1];
        const named = [...sentence.matchAll(/`` (`) ``|`([^`])`/g)].map(match => match[1] ?? match[2]);
        const without = [];
        for (let code = 0x21; code < 0x7F; code++) {
            if (!glyphs.some(glyph => glyph.codePoint === code)) {
                without.push(String.fromCharCode(code));
            }
        }
        expect(named).toEqual(without);
    });
});
