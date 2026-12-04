// @vitest-environment happy-dom
/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import * as sass from 'sass';
import {buildScreen, COLUMNS, DOT_HEIGHT_PX, DOT_WIDTH_PX, PAGE_BAR, PAGE_TYPES, pageBarColumn, ROWS} from '../../src/Screen';
import {DOT_HEIGHT_PX as FONT_DOT_HEIGHT_PX, DOT_WIDTH_PX as FONT_DOT_WIDTH_PX, fontFiles} from '../../tools/font/font.mjs';
import {readGlyphs} from '../../tools/font/glyphs.mjs';
import {ASSETS_DIR} from '../../tools/packageFiles.mjs';

const ROWS_OF_TEXT = [
    'ABCDEFGHIJKLMNOPQRSTUVW',
    '0123456789 0123456789 0',
    '                       ',
    'abcdefghijklmnopqrstuvw',
];

describe('pageBarColumn', () => {
    it('has the page types in the order of their names on the bezel', () => {
        expect(PAGE_TYPES).toEqual(['APT', 'VOR', 'NDB', 'INT', 'USR', 'ACT', 'NAV', 'FPL', 'CAL', 'SET', 'OTH']);
    });

    it('puts the bar of each page type where the KLN 89 trainer has it: 15 dot columns apart, from dot column 1', () => {
        // Read from the trainer's screen for every page type on 2026-12-04 (docs/kln89-trainer-record.md)
        expect(PAGE_TYPES.map(pageBarColumn)).toEqual([1, 16, 31, 46, 61, 76, 91, 106, 121, 136, 151]);
    });

    it('puts the bar of SET where the reference photo of a real unit has it', () => {
        // The fixture of the photo's dots: seven lit dots from dot column 136 on dot rows 37 and 38
        const photo = fs.readFileSync('test/fixtures/set3-photo-dots.txt', 'utf8').trimEnd().split(/\r?\n/);
        expect(photo[37].indexOf('#')).toBe(pageBarColumn('SET'));
        expect(photo[37].lastIndexOf('#')).toBe(pageBarColumn('SET') + 6);
    });
});

describe('buildScreen', () => {
    it('builds the text rows as <pre> elements inside the glow layer of the display', () => {
        const root = buildScreen(document, ROWS_OF_TEXT, null);
        expect(root.outerHTML).toBe('<div class="kln89b"><div class="screen"><div class="glow">'
            + '<pre class="row">ABCDEFGHIJKLMNOPQRSTUVW</pre>'
            + '<pre class="row">0123456789 0123456789 0</pre>'
            + '<pre class="row">                       </pre>'
            + '<pre class="row">abcdefghijklmnopqrstuvw</pre>'
            + '</div></div></div>');
    });

    it('puts the page bar at its dot column, after the rows', () => {
        const glow = buildScreen(document, ROWS_OF_TEXT, 136).querySelector('.glow')!;
        expect([...glow.children].map(child => child.className)).toEqual(['row', 'row', 'row', 'row', 'page-bar']);
        const bar = glow.querySelector<HTMLElement>('pre.page-bar')!;
        expect(bar.textContent).toBe('\uE000');
        expect(bar.style.left).toBe('680px');
        expect(buildScreen(document, ROWS_OF_TEXT, 0).querySelector<HTMLElement>('pre.page-bar')!.style.left).toBe('0px');
        expect(buildScreen(document, ROWS_OF_TEXT, 1).querySelector<HTMLElement>('pre.page-bar')!.style.left).toBe('5px');
    });

    it('has the display of the unit: 4 text rows of 23 cells', () => {
        expect([ROWS, COLUMNS]).toEqual([4, 23]);
    });

    it('refuses a row that does not fill its 23 cells, and any number of rows but 4', () => {
        expect(() => buildScreen(document, ['short', ...ROWS_OF_TEXT.slice(1)], null)).toThrow(new Error('A text row has 23 cells: "short"'));
        expect(() => buildScreen(document, [ROWS_OF_TEXT[0] + 'X', ...ROWS_OF_TEXT.slice(1)], null))
            .toThrow(new Error('A text row has 23 cells: "ABCDEFGHIJKLMNOPQRSTUVWX"'));
        expect(() => buildScreen(document, ROWS_OF_TEXT.slice(0, 3), null)).toThrow(new Error('The display has 4 text rows, not 3'));
        expect(() => buildScreen(document, [...ROWS_OF_TEXT, ROWS_OF_TEXT[0]], null)).toThrow(new Error('The display has 4 text rows, not 5'));
    });

    it('counts a cell per character, also for a character outside the Basic Multilingual Plane', () => {
        const row = '\u{1F600}'.repeat(23);
        expect(row.length).toBe(46);
        expect(buildScreen(document, [row, ...ROWS_OF_TEXT.slice(1)], null).querySelector('pre.row')!.textContent).toBe(row);
    });

    it('has the glyph of the page bar in the font', () => {
        expect(readGlyphs('matrix').find(glyph => glyph.name === 'page-bar')!.codePoint).toBe(PAGE_BAR.codePointAt(0));
    });
});

/** The declarations of the rule with exactly this selector in compiled CSS */
function rule(css: string, selector: string): Record<string, string> {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css);
    expect(match, `the rule ${selector}`).not.toBeNull();
    const declarations: Record<string, string> = {};
    for (const declaration of match![1].split(';')) {
        const colon = declaration.indexOf(':');
        if (colon > 0) {
            declarations[declaration.substring(0, colon).trim()] = declaration.substring(colon + 1).trim().replace(/\s+/g, ' ');
        }
    }
    return declarations;
}

describe('the stylesheet', () => {
    // Git may check the file out with other line ends
    const source = fs.readFileSync('KLN89B.scss', 'utf8').replace(/\r\n/g, '\n');
    const css = sass.compile('KLN89B.scss').css;

    it('has the dot of the font tool and of the screen: 5 by 6 pixels', () => {
        const variable = (name: string): number => Number(new RegExp(`^\\$${name}: (\\d+)px;$`, 'm').exec(source)![1]);
        expect([variable('dot-width'), variable('dot-height')]).toEqual([5, 6]);
        expect([DOT_WIDTH_PX, DOT_HEIGHT_PX]).toEqual([5, 6]);
        expect([FONT_DOT_WIDTH_PX, FONT_DOT_HEIGHT_PX]).toEqual([5, 6]);
    });

    it('makes the display 161 by 40 dots and puts it in the middle of the borrowed panel, on whole pixels', () => {
        expect(rule(css, '.kln89b')).toMatchObject({position: 'absolute', left: '0', top: '0', width: '860px', height: '388px'});
        // 805 by 240 pixels; 55 and 148 pixels are left over, and the halves are rounded down
        expect(rule(css, '.screen')).toMatchObject({position: 'absolute', left: '27px', top: '74px', width: '805px', height: '240px'});
    });

    it('makes a text row nine dot rows high, with the font size as the height of the cell', () => {
        expect(rule(css, '.row, .page-bar')).toMatchObject({
            'margin': '0', 'padding': '0', 'height': '54px', 'font-size': '54px', 'line-height': '54px',
            'white-space': 'pre', 'font-family': 'KLN89B, monospace',
        });
    });

    it('puts the cell of the page bar on dot row 36, below the four text rows', () => {
        expect(rule(css, '.page-bar')).toEqual({position: 'absolute', top: '216px'});
    });

    it('glows: the lit layer has three shadows around every dot, and no blur', () => {
        // In Coherent GT a blur runs the neighboring dots of a row together: the maintainer compared four variants in
        // the sim on 2026-12-04 and chose the shadows without the blur
        const filter = rule(css, '.glow').filter;
        expect(filter).toMatch(/^drop-shadow\(0 0 1px [^)]+\) drop-shadow\(0 0 3px [^)]+\) drop-shadow\(0 0 12px rgba\([^)]+\)\)$/);
        expect(css).not.toContain('blur(');
    });

    it('switches a field to reverse video, to the cursor underline and to the map font by a class', () => {
        expect(rule(css, '.inverted')).toEqual({'font-family': 'KLN89BReverse, monospace'});
        expect(rule(css, '.underlined')).toEqual({'font-family': 'KLN89BUnderline, monospace'});
        expect(rule(css, '.map')).toEqual({'font-family': 'KLN89BMap, monospace'});
        expect(rule(css, '.blink')).toEqual({color: 'transparent'});
    });

    it('loads exactly the font files the build writes, each under its family name', () => {
        const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(match => {
            const family = /font-family:\s*"([^"]+)"/.exec(match[1])![1];
            const url = /src:\s*url\("([^"]+)"\) format\("truetype"\)/.exec(match[1])![1];
            return [family, url];
        });
        expect(faces).toEqual(fontFiles().map(file => [file.familyName, `./${ASSETS_DIR}/${file.fileName}`]));
        expect(faces).toHaveLength(4);
    });

    it('names no custom element, because the element name is borrowed', () => {
        const selectors = [...css.matchAll(/(?:^|\})\s*([^{}@]+)\{/gm)].map(match => match[1].trim());
        expect(selectors.length).toBeGreaterThan(5);
        for (const selector of selectors) {
            expect(selector, selector).toMatch(/^(\.[a-z0-9-]+)(, \.[a-z0-9-]+)*$/);
        }
    });
});
