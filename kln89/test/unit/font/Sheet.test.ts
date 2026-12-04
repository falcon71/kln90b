/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import {readGlyphs} from '../../../tools/font/glyphs.mjs';
import {glyphSheetSvg} from '../../../tools/font/sheet.mjs';

describe('the glyph sheet', () => {
    const svg = glyphSheetSvg();

    it('is committed as docs/font-glyphs.svg; "npm run font:sheet" draws it again after a change of a glyph', () => {
        // Git may check the file out with other line ends
        expect(fs.readFileSync('docs/font-glyphs.svg', 'utf8').replace(/\r\n/g, '\n')).toBe(svg);
    });

    it('shows every glyph of both tables with its code point, its name and its evidence, each under an id of its own', () => {
        const groups = [...svg.matchAll(/<g id="((?:matrix|map)-U\+[0-9A-F]{4})">\n([\s\S]*?)<\/g>/g)].map(match => {
            const texts = [...match[2].matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(text => text[1]);
            return [match[1], ...texts];
        });
        const escaped = (name: string): string => name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const expected = (['matrix', 'map'] as const).reduce((all, table) => all.concat(readGlyphs(table).map(glyph => {
            const code = `U+${glyph.codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
            return [`${table}-${code}`, code, escaped(glyph.name), glyph.evidence.join(' ')];
        })), [] as string[][]);
        expect(groups).toEqual(expected);
        expect(new Set(groups.map(group => group[0])).size).toBe(groups.length);
    });

    /** The dots of a glyph in the sheet, as steps from its first dot */
    function dotsOf(id: string): number[][] {
        const group = new RegExp(`<g id="${id.replace('+', '\\+')}">\\n([\\s\\S]*?)</g>`).exec(svg)![1];
        const points = [...group.matchAll(/M([\d.]+) ([\d.]+)h0/g)].map(match => [Number(match[1]), Number(match[2])]);
        return points.map(point => [point[0] - points[0][0], point[1] - points[0][1]]);
    }

    it('draws one dot for every lit dot of a glyph', () => {
        // The A of the display has 18 lit dots, its space none; the A of the map font has 10
        expect(dotsOf('matrix-U+0041')).toHaveLength(18);
        expect(dotsOf('matrix-U+0020')).toHaveLength(0);
        expect(dotsOf('map-U+0041')).toHaveLength(10);
        expect(svg.split('h0').length - 1).toBe(
            [...readGlyphs('matrix'), ...readGlyphs('map')].reduce((sum, glyph) => sum + glyph.rows.join('').split('#').length - 1, 0));
    });

    it('places the dots of a glyph on its lattice, the right way up: the L has its stem on the left and its foot at the bottom', () => {
        // Six pixels per dot. The stem runs down from the first dot, and the foot runs right from the stem's last dot
        expect(dotsOf('matrix-U+004C')).toEqual([
            [0, 0], [0, 6], [0, 12], [0, 18], [0, 24], [0, 30], [0, 36], [6, 36], [12, 36], [18, 36], [24, 36],
        ]);
    });
});
