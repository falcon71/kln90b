// @vitest-environment happy-dom
/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import * as sass from 'sass';
import {
    CELL_HEIGHT_PX, CELL_WIDTH_PX, COLUMNS, DOT_DIAMETER as SCREEN_DOT_DIAMETER, DOT_HEIGHT_PX, DOT_WIDTH_PX, LIT_COLOR,
    PAGE_AREA_COLUMN, PAGE_BAR, PAGE_COLUMNS, PAGE_TYPES, pageBarColumn, pageId, ROWS, SCREEN_LEFT_PX, SCREEN_TOP_PX,
    STATUS_COLUMNS,
} from '../../src/Screen';
import {DOT_WIDTH_PX as READER_DOT_WIDTH_PX} from '../harness/render/screen';
import {
    DOT_DIAMETER, DOT_HEIGHT_PX as FONT_DOT_HEIGHT_PX, DOT_WIDTH_PX as FONT_DOT_WIDTH_PX, fontFiles,
} from '../../tools/font/font.mjs';
import {readGlyphs} from '../../tools/font/glyphs.mjs';
import {ASSETS_DIR} from '../../tools/packageFiles.mjs';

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

describe('the grid', () => {
    it('has the display of the unit: 4 text rows of 23 cells, the status column, the divider and the page area', () => {
        expect([ROWS, COLUMNS]).toEqual([4, 23]);
        expect([STATUS_COLUMNS, PAGE_AREA_COLUMN, PAGE_COLUMNS]).toEqual([6, 7, 16]);
        expect(PAGE_AREA_COLUMN + PAGE_COLUMNS).toBe(COLUMNS);
    });

    it('has the glyph of the page bar in the font', () => {
        expect(readGlyphs('matrix').find(glyph => glyph.name === 'page-bar')!.codePoint).toBe(PAGE_BAR.codePointAt(0));
    });
});

describe('pageId', () => {
    it('writes the type, a blank or "+", and the number in six cells, left aligned (3-11)', () => {
        expect(pageId('NAV', 1, false)).toBe('NAV 1 ');
        expect(pageId('SET', 11, false)).toBe('SET 11');
        expect(pageId('APT', 4, true)).toBe('APT+4 ');
        expect(pageId('FPL', 25, true)).toBe('FPL+25');
        expect(pageId('ACT', null, false)).toBe('ACT   ');
    });

    it('refuses an id longer than the status column', () => {
        expect(() => pageId('FPL', 100, false)).toThrow(new Error('The page id "FPL 100" is longer than 6 cells'));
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

/** The properties that draw something of their own on an element: a background, a shadow, a border, an outline */
const PAINTING = ['background', 'box-shadow', 'text-shadow', 'border', 'outline'];

/**
 * Every declaration of the display's rules in compiled CSS that paints (PAINTING), as selector, property and value in the
 * order of the stylesheet. The rules of the two error pages are left out: they are plain HTML over the panel, shown
 * only on an error
 */
function paints(css: string): string[][] {
    const found: string[][] = [];
    for (const match of css.matchAll(/(?:^|\})\s*([^{}@]+)\{([^}]*)\}/gm)) {
        const selector = match[1].trim();
        if (selector.includes('error')) {
            continue;
        }
        for (const declaration of match[2].split(';')) {
            const colon = declaration.indexOf(':');
            const property = declaration.substring(0, Math.max(colon, 0)).trim();
            if (PAINTING.some(painting => property.startsWith(painting))) {
                found.push([selector, property, declaration.substring(colon + 1).trim().replace(/\s+/g, ' ')]);
            }
        }
    }
    return found;
}

/** The filter of the lit layer: the three shadows of the glow and the halo (docs/font.md, "The look") */
const GLOW = 'drop-shadow(0 0 1px #ff4a00) drop-shadow(0 0 3px #ff2200) drop-shadow(0 0 12px rgba(255, 30, 0, 0.6)) '
    + 'drop-shadow(0 0 60px rgba(255, 30, 0, 0.85))';
/** The pattern of the unlit cells: clear where a dot of 5 by 5 pixels has its circle, dark around it */
const CELLS = 'radial-gradient(ellipse 2px 2px at center, transparent 0, transparent 85%, rgba(0, 0, 0, 0.4) 125%)';

describe('the stylesheet', () => {
    // Git may check the file out with other line ends
    const source = fs.readFileSync('KLN89B.scss', 'utf8').replace(/\r\n/g, '\n');
    const css = sass.compile('KLN89B.scss').css;

    it('has the dot of the font tool and of the screen: 5 by 5 pixels, square as on the real display (#620)', () => {
        const variable = (name: string): number => Number(new RegExp(`^\\$${name}: (\\d+)px;$`, 'm').exec(source)![1]);
        expect([variable('dot-width'), variable('dot-height')]).toEqual([5, 5]);
        expect([DOT_WIDTH_PX, DOT_HEIGHT_PX]).toEqual([5, 5]);
        expect([FONT_DOT_WIDTH_PX, FONT_DOT_HEIGHT_PX]).toEqual([5, 5]);
        // The screen reader of the tests turns the page bar's left edge into a dot column with it
        expect(READER_DOT_WIDTH_PX).toBe(5);
    });

    it("has the dot's diameter and color of the font tool and of the screen, which NAV 4's map paints its dots with", () => {
        expect(/^\$dot-diameter: ([\d.]+);$/m.exec(source)![1]).toBe('0.8');
        expect([DOT_DIAMETER, SCREEN_DOT_DIAMETER]).toEqual([0.8, 0.8]);
        expect(/^\$lit: (#[0-9a-f]{6});$/m.exec(source)![1]).toBe('#ffe45e');
        expect(LIT_COLOR).toBe('#ffe45e');
    });

    it('makes the display 161 by 40 dots and puts it in the middle of the borrowed panel, on whole pixels', () => {
        expect(rule(css, '.kln89b')).toMatchObject({position: 'absolute', left: '0', top: '0', width: '860px', height: '388px'});
        // 805 by 200 pixels; 55 and 188 pixels are left over, and the halves are rounded down
        expect(rule(css, '.screen')).toMatchObject({position: 'absolute', left: '27px', top: '94px', width: '805px', height: '200px'});
        // Keyboard mode finds the cell of a click on the panel by the same corner and cell size
        expect(rule(css, '.screen')).toMatchObject({left: `${SCREEN_LEFT_PX}px`, top: `${SCREEN_TOP_PX}px`});
        expect(rule(css, '[data-row], .page-bar')['font-size']).toBe(`${CELL_HEIGHT_PX}px`);
        expect([SCREEN_LEFT_PX, SCREEN_TOP_PX, CELL_WIDTH_PX, CELL_HEIGHT_PX]).toEqual([27, 94, 35, 45]);
    });

    it('lays the hidden input of keyboard mode over the whole panel, invisible', () => {
        expect(rule(css, '.keyboard')).toMatchObject({
            'position': 'absolute', 'left': '0', 'top': '0', 'width': '100%', 'height': '100%', 'color': 'transparent',
            'background-color': 'transparent', 'border': 'none',
        });
        expect(rule(css, '.keyboard::selection')).toEqual({background: 'transparent'});
    });

    it('lays the text that loads the fonts in the base font and the size of a text row, invisible', () => {
        expect(rule(css, '.font-preload')).toEqual({
            'position': 'absolute', 'left': '0', 'top': '0', 'font-family': 'KLN89B, monospace', 'font-size': '45px',
            'line-height': '45px', 'white-space': 'pre', 'color': 'transparent', 'pointer-events': 'none',
        });
    });

    it('makes a text row nine dot rows high, with the font size as the height of the cell', () => {
        expect(rule(css, '[data-row], .page-bar')).toEqual({
            'position': 'absolute', 'margin': '0', 'padding': '0', 'font-size': '45px', 'line-height': '45px',
            'white-space': 'pre', 'font-family': 'KLN89B, monospace', 'color': '#ffe45e',
        });
    });

    it('places an element at the row and the column of its first cell, on whole cells', () => {
        for (let row = 0; row < ROWS; row++) {
            expect(rule(css, `[data-row="${row}"]`)).toEqual({top: `${row * 45}px`});
        }
        for (let column = 0; column < COLUMNS; column++) {
            expect(rule(css, `[data-column="${column}"]`)).toEqual({left: `${column * 35}px`});
        }
        expect(css).not.toContain('[data-row="4"]');
        expect(css).not.toContain('[data-column="23"]');
    });

    it('places an element of the shifted grid of the map 4 dot rows lower than a text row, in the same columns', () => {
        // NAV 4's text rows start at dot rows 4, 13, 22 and 31 (the trainer's report of 2026-12-08, its conventions;
        // design of session 12, section 7)
        for (let row = 0; row < ROWS; row++) {
            expect(rule(css, `[data-grid=map][data-row="${row}"]`)).toEqual({top: `${(4 + row * 9) * 5}px`});
        }
        // Two attributes win over the one of a text row by their specificity, whatever the order of the rules
        expect(css).not.toContain('[data-grid=map][data-row="4"]');
    });

    it('lets text inside a placed element flow on from its cell, in the font of the cells', () => {
        expect(rule(css, '[data-row] *')).toEqual({margin: '0', padding: '0', 'font-family': 'inherit'});
        // The classes of the fonts come later, so that they win over the inherited font
        expect(css.indexOf('[data-row] *')).toBeLessThan(css.indexOf('.inverted'));
    });

    it('puts the cell of the page bar on dot row 36, below the four text rows', () => {
        expect(rule(css, '.page-bar')).toEqual({top: '180px', height: '45px'});
    });

    it('hides a d-none element', () => {
        expect(rule(css, '.d-none')).toEqual({display: 'none'});
    });

    it('hides an error page by d-none: the rule of d-none comes after the display of the error pages, and wins', () => {
        expect(rule(css, '.errorpage, .panelxmlerrorpage').display).toBe('flex');
        expect(css.indexOf('.d-none {')).toBeGreaterThan(css.indexOf('.errorpage, .panelxmlerrorpage {'));
    });

    it('glows: the lit layer has three shadows around every dot and a fourth, wide one as the halo, and no blur', () => {
        // In Coherent GT a blur runs the neighboring dots of a row together: the maintainer compared four variants in
        // the sim on 2026-12-04 and chose the shadows without the blur. The halo is the look the maintainer chose in the
        // sim on 2026-12-07 (docs/font.md)
        expect(rule(css, '.glow').filter).toBe(GLOW);
        expect(css).not.toContain('blur(');
    });

    it('casts the halo from a layer as large as the panel, and ends it at the edge of the panel', () => {
        expect(rule(css, '.glow')).toMatchObject({position: 'absolute', left: '0', top: '0', width: '100%', height: '100%'});
        expect(rule(css, '.kln89b').overflow).toBe('hidden');
    });

    it('gives the four layers of the display these declarations and no other', () => {
        // One more could emit light without being a background (a box shadow, an outline), or change what lies over
        // what: a z-index lifts a layer over the hidden input and the error pages, whose place only the order of the DOM
        // holds (test/render/Display.test.ts). The display has no clip: the look was chosen in the sim without one. In
        // Chromium a clip of .screen cuts what is drawn outside the dot matrix and not the halo, which the layer around
        // it casts; nobody has looked at that in the sim
        const matrix = {position: 'absolute', left: '27px', top: '94px', width: '805px', height: '200px'};
        expect(rule(css, '.kln89b')).toEqual({
            position: 'absolute', left: '0', top: '0', width: '860px', height: '388px', 'background-color': 'black', overflow: 'hidden',
        });
        expect(rule(css, '.glow')).toEqual({position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', filter: GLOW});
        expect(rule(css, '.screen')).toEqual(matrix);
        expect(rule(css, '.cells')).toEqual({...matrix, 'background-image': CELLS, 'background-size': '5px 5px'});
    });

    it('has no backdrop: outside the error pages nothing paints but these, and none of them emits light', () => {
        // The sim takes every pixel of the instrument as emitted light: a backdrop glows at night with the unit off
        // (the maintainer, 2026-12-07). A new background, shadow, border or outline of the display has to be entered here
        expect(paints(css)).toEqual([
            ['.kln89b', 'background-color', 'black'],
            ['.cells', 'background-image', CELLS],
            ['.cells', 'background-size', '5px 5px'],
            ['.keyboard', 'background-color', 'transparent'],
            ['.keyboard', 'border', 'none'],
            ['.keyboard', 'outline', 'none'],
            ['.keyboard::selection', 'background', 'transparent'],
        ]);
        // NAV 4's canvas has no rule that paints: its script paints only the lit dots (DotPainter, test/unit/controls)
        expect(rule(css, '.nav4-map')).toEqual({position: 'absolute', left: '245px', top: '0', width: '560px', height: '200px'});
    });

    it("lays NAV 4's map over dot columns 49 to 160 and all 40 dot rows, as large as its canvas (design of session 12, section 7)", () => {
        expect(rule(css, '.nav4-map')).toMatchObject({
            left: `${PAGE_AREA_COLUMN * 7 * DOT_WIDTH_PX}px`, width: `${112 * DOT_WIDTH_PX}px`, height: `${40 * DOT_HEIGHT_PX}px`,
        });
    });

    it('lays the unlit cells over the dot matrix: the display\'s box, a tile of one dot, clear where the font\'s dot is', () => {
        const screen = rule(css, '.screen');
        expect(rule(css, '.cells')).toMatchObject({
            position: 'absolute', left: screen.left, top: screen.top, width: screen.width, height: screen.height,
        });
        expect(rule(css, '.cells')['background-size']).toBe(`${DOT_WIDTH_PX}px ${DOT_HEIGHT_PX}px`);
        // The radii of the ellipse the font tool draws for a lit dot
        const radius = (pitch: number): string => `${Math.round(pitch * DOT_DIAMETER / 2 * 1000) / 1000}px`;
        expect(rule(css, '.cells')['background-image']).toContain(`ellipse ${radius(DOT_WIDTH_PX)} ${radius(DOT_HEIGHT_PX)} at center`);
    });

    it('switches a field to reverse video, to the cursor underline, and to the underline alone by a class', () => {
        expect(rule(css, '.inverted')).toEqual({'font-family': 'KLN89BReverse, monospace'});
        expect(rule(css, '.underlined')).toEqual({'font-family': 'KLN89BUnderline, monospace'});
        expect(rule(css, '.underline-only')).toEqual({'font-family': 'KLN89BUnderlineOnly, monospace'});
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

    it('names no element, because the element name is borrowed: only classes and the two attributes of a cell', () => {
        const selectors = [...css.matchAll(/(?:^|\})\s*([^{}@]+)\{/gm)].map(match => match[1].trim());
        expect(selectors.length).toBeGreaterThan(5);
        // A class may carry ::selection (the hidden input of keyboard mode)
        // The shifted grid of the map is an attribute too (design of session 12, section 7)
        const simple = /(\.[a-z0-9-]+(::selection)?|\[data-(row|column)(="\d+")?\]( \*)?|\[data-grid=map\]\[data-row="\d"\])/.source;
        for (const selector of selectors) {
            expect(selector, selector).toMatch(new RegExp(`^${simple}(, ${simple})*$`));
        }
    });
});
