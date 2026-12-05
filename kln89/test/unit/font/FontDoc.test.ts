/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import * as sass from 'sass';
import {fontFiles} from '../../../tools/font/font.mjs';
import {readGlyphs} from '../../../tools/font/glyphs.mjs';

/** docs/font.md with the line ends of Unix: Git may check the file out with other line ends */
function fontDoc(): string {
    return fs.readFileSync('docs/font.md', 'utf8').replace(/\r\n/g, '\n');
}

/**
 * The rows of a table of special glyphs in docs/font.md: the names of the first column, the code points of the second.
 * @param nth 0 for the table of the cells, 1 for the table of the map font
 */
function specialGlyphRows(nth: number): { names: string[], isRange: boolean, codePoints: number[] }[] {
    const doc = fontDoc().split('\n');
    const headers = doc.map((line, index) => line === '| Name | Character | What it is |' ? index : -1).filter(index => index >= 0);
    expect(headers).toHaveLength(2);
    const rows = [];
    for (let i = headers[nth] + 2; doc[i].startsWith('|'); i++) {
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

describe.each([
    ['the cells', 0, 'matrix' as const],
    ['the map font', 1, 'map' as const],
])('the special glyphs of %s in docs/font.md', (_what, nth, table) => {
    const glyphs = readGlyphs(table);
    /** The name of a glyph without the number of its cell */
    const baseName = (codePoint: number): string | undefined => glyphs.find(g => g.codePoint === codePoint)?.name.replace(/\.\d+$/, '');

    it('are all listed with their code points, and no other', () => {
        const listed = specialGlyphRows(nth).reduce((all, row) => all.concat(row.codePoints), [] as number[]);
        const special = glyphs.filter(glyph => glyph.codePoint > 0x7E).map(glyph => glyph.codePoint);
        expect(special.length).toBeGreaterThan(0);
        expect([...listed].sort((a, b) => a - b)).toEqual([...special].sort((a, b) => a - b));
    });

    it('are named as the glyph table names them', () => {
        for (const row of specialGlyphRows(nth)) {
            const names = row.codePoints.map(baseName).filter((name, index, all) => name !== all[index - 1]);
            if (row.isRange) {
                // "first to last": the two ends are named
                expect([names[0], names[names.length - 1]], row.names.join()).toEqual(row.names);
            } else {
                expect(names, row.names.join()).toEqual(row.names);
            }
        }
    });
});

describe('docs/font.md', () => {
    it('names the ASCII characters the unit has no glyph for', () => {
        const glyphs = readGlyphs('matrix');
        const sentence = /The unit has no glyph for ([^\n]*\n[^\n]*?)\.\n/.exec(fontDoc())![1];
        const named = [...sentence.matchAll(/`` (`) ``|`([^`])`/g)].map(match => match[1] ?? match[2]);
        const without = [];
        for (let code = 0x21; code < 0x7F; code++) {
            if (!glyphs.some(glyph => glyph.codePoint === code)) {
                without.push(String.fromCharCode(code));
            }
        }
        expect(named).toEqual(without);
    });

    it('lists the font files with their families and the classes that select them', () => {
        const doc = fontDoc().split('\n');
        const start = doc.indexOf('| Font file | CSS family | What it holds | Class |');
        expect(start).toBeGreaterThan(0);
        const rows = [];
        for (let i = start + 2; doc[i].startsWith('|'); i++) {
            const cells = doc[i].split('|').map(cell => cell.trim());
            rows.push([cells[1], cells[2], cells[4]].map(cell => cell.replace(/`/g, '')));
        }
        // The class of each family, from the stylesheet
        const css = sass.compile('KLN89B.scss').css;
        const classOf = (family: string): string => {
            const rule = new RegExp(`\\.([a-z-]+) \\{\\s*font-family: ${family}, monospace;\\s*}`).exec(css);
            return rule === null ? '(the default of a row)' : rule[1];
        };
        expect(rows).toEqual(fontFiles().map(file => [file.fileName, file.familyName, classOf(file.familyName)]));
    });
});
