import {describe, expect, it} from 'vitest';
import {Screen} from '../../harness/render/screen';

/** A root element with the given markup, as the screen of a unit holds it */
function screenOf(html: string): Screen {
    const root = document.createElement('div');
    root.innerHTML = html;
    return new Screen(root);
}

const BLANK = ' '.repeat(23);
const NORMAL = '.'.repeat(23);

describe('the screen reader', () => {
    it('reads four blank rows and no bar from an empty screen', () => {
        const screen = screenOf('');
        expect(screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(screen.mask()).toEqual([NORMAL, NORMAL, NORMAL, NORMAL]);
        expect(screen.pageBarColumn()).toBeNull();
    });

    it('puts each element at its row and column, and two elements side by side on one row', () => {
        const screen = screenOf('<pre data-row="1" data-column="0">--.-nm</pre><pre data-row="1" data-column="6">|Two</pre>');
        expect(screen.text()).toEqual([BLANK, '--.-nm|Two             ', BLANK, BLANK]);
    });

    it('starts the next row at the column of the element after a <br> and after a newline', () => {
        const screen = screenOf('<div data-row="0" data-column="7">AB<br>CD</div><pre data-row="2" data-column="20">EF\nGH</pre>');
        expect(screen.text()).toEqual([
            '       AB              ',
            '       CD              ',
            '                    EF ',
            '                    GH ',
        ]);
    });

    it('reads the text of nested elements on, from the cell where it stands', () => {
        const screen = screenOf('<pre data-row="3" data-column="2">a<span>bc</span><span><span>d</span></span>e</pre>');
        expect(screen.text()[3]).toBe('  abcde                ');
    });

    it('does not read a d-none subtree', () => {
        const screen = screenOf('<pre data-row="0" data-column="0">AB<span class="d-none">CD</span>EF</pre>'
            + '<div class="d-none"><pre data-row="1" data-column="0">hidden</pre></div>');
        expect(screen.text()).toEqual(['ABEF                   ', BLANK, BLANK, BLANK]);
    });

    it('refuses a cell that two elements draw: both glyphs would light up in it', () => {
        expect(() => screenOf('<pre data-row="0" data-column="0">ABCDEFGH</pre><pre data-row="0" data-column="2" class="inverted">xyz</pre>').text())
            .toThrow('Screen: row 0, column 2 is drawn twice, by "ABCDEFGH" and by "xyz"');
        // A blank draws nothing either, so it covers nothing
        expect(() => screenOf('<pre data-row="1" data-column="5">A</pre><pre data-row="1" data-column="5"> </pre>').mask())
            .toThrow('Screen: row 1, column 5 is drawn twice, by "A" and by " "');
    });

    it('reads what another element shows in a cell once the first one is hidden', () => {
        const screen = screenOf('<pre data-row="0" data-column="0" class="d-none">ABC</pre><pre data-row="0" data-column="0">xyz</pre>');
        expect(screen.text()[0]).toBe('xyz                    ');
    });

    it('reads the classes of the cursor, reverse video and blink in the mask, on the element or an ancestor, and blink over underlined', () => {
        const screen = screenOf('<pre data-row="0" data-column="0">a<span class="underlined">bc</span>'
            + '<span class="underline-only">de</span><span class="inverted">fg</span><span class="blink">hi</span>'
            + '<span class="underlined"><span class="blink">jk</span></span><span class="blink"><span class="underlined">lm</span></span></pre>'
            + '<div class="inverted"><pre data-row="1" data-column="0">no</pre></div>');
        expect(screen.text()[0]).toBe('abcdefghijklm          ');
        expect(screen.mask()).toEqual([
            '.UUuuIIBBBBBB..........',
            'II.....................',
            NORMAL,
            NORMAL,
        ]);
    });

    it('reads a font class on the element or an ancestor, and blink over it', () => {
        const screen = screenOf('<pre data-row="0" data-column="0">a<span class="underlined">bc</span><span class="underlined blink">d</span></pre>'
            + '<div class="underlined"><pre data-row="1" data-column="0">e<span class="inverted">f</span></pre></div>');
        expect(screen.text()[0]).toBe('abcd                   ');
        expect(screen.mask()).toEqual([
            '.UUB...................',
            'UI.....................',
            NORMAL,
            NORMAL,
        ]);
    });

    it('takes the class of the nearest element among the four fonts', () => {
        const screen = screenOf('<pre data-row="0" data-column="0" class="inverted">a<span class="underlined">b</span></pre>');
        expect(screen.mask()[0]).toBe('IU.....................');
    });

    it('refuses an element with two font classes, whose font the stylesheet and the reader pick by the order of their lists', () => {
        for (const classes of ['underlined underline-only', 'underline-only inverted', 'inverted underlined']) {
            expect(() => screenOf(`<pre data-row="0" data-column="0"><span class="${classes}">ab</span></pre>`).mask(), classes)
                .toThrow(`Screen: an element has the font classes`);
        }
        // blink is no font class
        expect(screenOf('<pre data-row="0" data-column="0"><span class="underlined blink">ab</span></pre>').mask()[0])
            .toBe('BB.....................');
    });

    it('reads the dot column of the page bar from its left edge in pixels, and not its glyph', () => {
        const screen = screenOf('<pre data-row="0" data-column="0">X</pre><pre class="page-bar" style="left: 680px">\uE000</pre>');
        expect(screen.pageBarColumn()).toBe(136);
        expect(screen.text()).toEqual(['X                      ', BLANK, BLANK, BLANK]);
    });

    it('reads no bar when the bar is hidden', () => {
        expect(screenOf('<pre class="page-bar d-none" style="left: 680px">\uE000</pre>').pageBarColumn()).toBeNull();
    });

    it('refuses text outside the screen, outside a positioned element, and a positioned element inside another', () => {
        expect(() => screenOf('<pre data-row="0" data-column="20">ABCD</pre>').text())
            .toThrow('Screen: "D" in row 0 lies right of the last column');
        expect(() => screenOf('<pre data-row="3" data-column="0">A\nB</pre>').text())
            .toThrow('Screen: "B" lies below the last row');
        expect(() => screenOf('<div>loose</div>').text()).toThrow('Screen: text "loose" outside an element with data-row');
        expect(() => screenOf('<div data-row="0" data-column="0"><pre data-row="1" data-column="1">A</pre></div>').text())
            .toThrow('Screen: an element with data-row inside another');
    });

    it.each([
        ['a negative column', 'data-row="0" data-column="-1"', 'data-column "-1"'],
        ['a column past the last', 'data-row="0" data-column="23"', 'data-column "23"'],
        ['a column that is no number', 'data-row="0" data-column="x"', 'data-column "x"'],
        ['a fractional column', 'data-row="0" data-column="1.5"', 'data-column "1.5"'],
        ['no column', 'data-row="0"', 'data-column "null"'],
        ['a row past the last', 'data-row="4" data-column="0"', 'data-row "4"'],
        ['a row that is no number', 'data-row="" data-column="0"', 'data-row ""'],
        ['no row', 'data-column="0"', 'data-row "null"'],
    ])('refuses %s, which the stylesheet cannot place', (_, attributes, message) => {
        expect(() => screenOf(`<pre ${attributes}>AB</pre>`).text()).toThrow(`Screen: ${message} is not a cell of the screen: <pre>AB`);
    });

    it('reads the shifted grid apart from the text rows', () => {
        // NAV 4's own text stands on four rows shifted 4 dot rows down (design of session 12, section 7; the trainer's
        // report of 2026-12-08, its conventions)
        const screen = screenOf('<pre data-row="0" data-column="0">--.-nm</pre>'
            + '<pre data-grid="map" data-row="2" data-column="7">Menu?</pre>'
            + '<pre data-grid="map" data-row="3" data-column="7"><span class="underlined">  10</span></pre>'
            + '<pre data-grid="map" data-row="3" data-column="17"><span class="blink">BAE</span>  <span class="underline-only">x</span></pre>');
        expect(screen.text()).toEqual(['--.-nm' + ' '.repeat(17), BLANK, BLANK, BLANK]);
        expect(screen.mask()).toEqual([NORMAL, NORMAL, NORMAL, NORMAL]);
        expect(screen.mapText()).toEqual([
            BLANK,
            BLANK,
            '       Menu?           ',
            '         10      BAE  x',
        ]);
        expect(screen.mapMask()).toEqual([
            NORMAL,
            NORMAL,
            NORMAL,
            '.......UUUU......BBB..u',
        ]);
        // Without a shifted element the shifted grid is blank
        expect(screenOf('<pre data-row="0" data-column="0">A</pre>').mapText()).toEqual([BLANK, BLANK, BLANK, BLANK]);
    });

    it('refuses a shifted element outside cells 7 to 22, and two shifted elements in one cell', () => {
        expect(() => screenOf('<pre data-grid="map" data-row="0" data-column="6">A</pre>').mapText())
            .toThrow('Screen: a shifted element starts in column 6, outside cells 7 to 22: <pre>A');
        expect(() => screenOf('<pre data-grid="map" data-row="0" data-column="20">ABCD</pre>').mapText())
            .toThrow('Screen: "D" in shifted row 0 lies right of the last column');
        expect(() => screenOf('<pre data-grid="map" data-row="3" data-column="7">A\nB</pre>').mapText())
            .toThrow('Screen: "B" lies below the last shifted row');
        expect(() => screenOf('<pre data-grid="map" data-row="1" data-column="7">ABC</pre>'
            + '<pre data-grid="map" data-row="1" data-column="9">x</pre>').mapText())
            .toThrow('Screen: shifted row 1, column 9 is drawn twice, by "ABC" and by "x"');
        // The text rows read the same elements, so they refuse them too
        expect(() => screenOf('<pre data-grid="map" data-row="0" data-column="6">A</pre>').text()).toThrow('outside cells 7 to 22');
    });

    it('refuses a shifted cell over a cell of the text rows that is drawn: both would light the same dots', () => {
        // Shifted row 1 lies over dot rows 13 to 21: the lower part of text row 1 and the upper part of text row 2
        expect(() => screenOf('<pre data-row="2" data-column="7">  x</pre>'
            + '<pre data-grid="map" data-row="1" data-column="9">A</pre>').mapText())
            .toThrow('Screen: shifted row 1, column 9 lies over row 2, drawn by "  x"');
        expect(() => screenOf('<pre data-row="1" data-column="9">y</pre>'
            + '<pre data-grid="map" data-row="1" data-column="9">A</pre>').text())
            .toThrow('Screen: shifted row 1, column 9 lies over row 1, drawn by "y"');
        // A text cell beside it, or a shifted cell over a hidden one, is no overlap
        expect(screenOf('<pre data-row="1" data-column="0">yyyyyyyyy</pre><pre data-row="2" data-column="10">z</pre>'
            + '<pre class="d-none" data-row="1" data-column="9">h</pre>'
            + '<pre data-grid="map" data-row="1" data-column="9">A</pre>').mapText()[1]).toBe('         A             ');
    });

    it('refuses a shifted element of another grid, and one without a position', () => {
        expect(() => screenOf('<pre data-grid="other" data-row="0" data-column="7">A</pre>').text())
            .toThrow('Screen: data-grid "other" is no grid of the screen: <pre>A');
        expect(() => screenOf('<pre data-grid="map">A</pre>').text())
            .toThrow('Screen: data-row "null" is not a cell of the screen: <pre>A');
        expect(() => screenOf('<div data-row="0" data-column="7"><pre data-grid="map" data-row="0" data-column="7">A</pre></div>').text())
            .toThrow('Screen: an element with data-row inside another');
    });

    it('refuses text hidden by other means than d-none, which it could not tell from shown text', () => {
        expect(() => screenOf('<pre data-row="0" data-column="0">A<span style="display: none">B</span></pre>').text())
            .toThrow('Screen: an element is hidden by other means than d-none: <span>B');
        expect(() => screenOf('<div hidden><pre data-row="0" data-column="0">A</pre></div>').text())
            .toThrow('Screen: an element is hidden by other means than d-none: <div>A');
        expect(() => screenOf('<pre class="page-bar" style="left: 680px; display: none">\uE000</pre>').pageBarColumn())
            .toThrow('Screen: an element is hidden by other means than d-none: <pre>');
    });
});
