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

    it('shows every glyph of both tables with its code point, its name and its evidence', () => {
        const groups = [...svg.matchAll(/<g id="(U\+[0-9A-F]{4})">\n([\s\S]*?)<\/g>/g)].map(match => {
            const texts = [...match[2].matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(text => text[1]);
            return [match[1], ...texts];
        });
        const unescaped = (name: string): string => name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const expected = [...readGlyphs('matrix'), ...readGlyphs('map')].map(glyph => {
            const code = `U+${glyph.codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
            return [code, code, unescaped(glyph.name), glyph.evidence.join(' ')];
        });
        expect(groups).toEqual(expected);
    });

    it('draws one dot for every lit dot of a glyph', () => {
        const dotsOf = (id: string, nth: number): number => {
            const group = [...svg.matchAll(new RegExp(`<g id="${id.replace('+', '\\+')}">\\n([\\s\\S]*?)</g>`, 'g'))][nth][1];
            return group.split('h0').length - 1;
        };
        // The A of the display has 18 lit dots, its space none; the second U+0041 is the A of the map font, with 10
        expect(dotsOf('U+0041', 0)).toBe(18);
        expect(dotsOf('U+0020', 0)).toBe(0);
        expect(dotsOf('U+0041', 1)).toBe(10);
        expect(svg.split('h0').length - 1).toBe(
            [...readGlyphs('matrix'), ...readGlyphs('map')].reduce((sum, glyph) => sum + glyph.rows.join('').split('#').length - 1, 0));
    });

    it('places the dots of a glyph on its lattice: the hyphen is five dots in a row', () => {
        const hyphen = /<g id="U\+002D">\n[\s\S]*?<path d="([^"]*)"/.exec(svg)![1];
        const points = [...hyphen.matchAll(/M([\d.]+) ([\d.]+)h0/g)].map(match => [Number(match[1]), Number(match[2])]);
        expect(points).toHaveLength(5);
        expect(points.map(p => p[0] - points[0][0])).toEqual([0, 6, 12, 18, 24]);
        expect(points.map(p => p[1] - points[0][1])).toEqual([0, 0, 0, 0, 0]);
    });
});
