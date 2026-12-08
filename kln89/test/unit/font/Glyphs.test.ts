/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import {ASCII_WITHOUT_GLYPH, ORIENTATION_ARROW, XTK_LEFT, XTK_RIGHT} from '../../../src/Screen';
import {CELL_COLUMNS, CELL_ROWS, dotsOfText, EVIDENCE, type Glyph, readGlyphs} from '../../../tools/font/glyphs.mjs';

const BLANK = '.......';

function glyphNamed(glyphs: Glyph[], name: string): Glyph {
    const glyph = glyphs.find(g => g.name === name);
    expect(glyph, name).toBeDefined();
    return glyph!;
}

describe('the glyph tables', () => {
    const matrix = readGlyphs('matrix');
    const map = readGlyphs('map');

    it('a cell of the matrix font is 7 dot columns by 9 dot rows', () => {
        expect([CELL_COLUMNS, CELL_ROWS]).toEqual([7, 9]);
        expect(matrix.length).toBeGreaterThan(100);
        for (const glyph of matrix) {
            expect(glyph.rows.map(row => row.length), glyph.name).toEqual([7, 7, 7, 7, 7, 7, 7, 7, 7]);
        }
    });

    it('a glyph of the map font is nine rows high and at most a cell wide', () => {
        expect(map.length).toBeGreaterThan(40);
        for (const glyph of map) {
            expect(glyph.rows, glyph.name).toHaveLength(9);
            expect(glyph.rows[0].length, glyph.name).toBeGreaterThanOrEqual(4);
            expect(glyph.rows[0].length, glyph.name).toBeLessThanOrEqual(7);
        }
    });

    it('names the evidence of every glyph, best first', () => {
        expect(EVIDENCE).toEqual(['photo', 'trainer', 'guide']);
        for (const glyph of [...matrix, ...map]) {
            const ranks = glyph.evidence.map(word => EVIDENCE.indexOf(word));
            expect(ranks, glyph.name).toEqual([...ranks].sort((a, b) => a - b));
            expect(new Set(ranks).size, glyph.name).toBe(ranks.length);
        }
    });

    it('has every printable ASCII character the unit shows on its own code', () => {
        // The guide's fonts have no glyph of their own for these; the status column prompts are on # and { there. The list
        // is the one the code checks text against (src/Screen.ts)
        const without = ASCII_WITHOUT_GLYPH;
        for (let code = 0x20; code < 0x7F; code++) {
            const glyph = matrix.find(g => g.codePoint === code);
            if (without.includes(String.fromCharCode(code))) {
                expect(glyph, String.fromCharCode(code)).toBeUndefined();
            } else {
                expect(glyph?.name, String.fromCharCode(code)).toBe(code === 0x20 ? 'space' : String.fromCharCode(code));
            }
        }
    });

    // The two glyphs of the reference photo (89 pics/kln89b_dbid.jpg) that the figures of the Pilot's Guide draw
    // differently
    it('draws the A as the real unit does, with the crossbar on the fourth row', () => {
        expect(glyphNamed(matrix, 'A')).toEqual({
            codePoint: 0x41, name: 'A', evidence: expect.arrayContaining(['photo']),
            rows: [BLANK, '..###..', '.#...#.', '.#...#.', '.#####.', '.#...#.', '.#...#.', '.#...#.', BLANK],
        });
    });

    it('draws the L as the real unit does, five dots wide with the stem in the first column', () => {
        expect(glyphNamed(matrix, 'L')).toEqual({
            codePoint: 0x4C, name: 'L', evidence: expect.arrayContaining(['photo']),
            rows: [BLANK, '.#.....', '.#.....', '.#.....', '.#.....', '.#.....', '.#.....', '.#####.', BLANK],
        });
    });

    it('has the page bar as a glyph: the two dot rows below the top row of its cell', () => {
        expect(glyphNamed(matrix, 'page-bar')).toEqual({
            codePoint: 0xE000, name: 'page-bar', evidence: ['photo', 'trainer'],
            rows: [BLANK, '#######', '#######', BLANK, BLANK, BLANK, BLANK, BLANK, BLANK],
        });
    });

    it('has the large distance digits on the fullwidth digits, six columns wide from the top of the cell', () => {
        expect(glyphNamed(matrix, 'large-1')).toEqual({
            codePoint: 0xFF11, name: 'large-1', evidence: expect.any(Array),
            rows: ['..##...', '.###...', '.###...', '..##...', '..##...', '..##...', '.####..', '.####..', BLANK],
        });
        expect(Array.from('０１２３４５６７８９').map(c => matrix.find(g => g.codePoint === c.codePointAt(0))?.name))
            .toEqual(['large-0', 'large-1', 'large-2', 'large-3', 'large-4', 'large-5', 'large-6', 'large-7', 'large-8', 'large-9']);
    });

    it('has the two cells of the ENT prompt beside each other', () => {
        expect(glyphNamed(matrix, 'ent-prompt.1').codePoint).toBe(0xE010);
        expect(glyphNamed(matrix, 'ent-prompt.2').codePoint).toBe(0xE011);
        // As the KLN 89 trainer shows it (2026-12-04); the figures of the guide draw the letters two rows lower
        expect(dotsOfText(['\uE010\uE011'], matrix)).toEqual([
            '..............',
            '..............',
            '.###..........',
            '.#...#..#.###.',
            '.##..##.#..#..',
            '.#...#.##..#..',
            '.###.#..#..#..',
            '..............',
            '..............',
        ]);
    });

    // Read dot by dot from the KLN 89 trainer on 2026-12-04 (docs/kln89-trainer-record.md). The figures of the
    // Pilot's Guide draw these glyphs differently, so the trainer is their only evidence besides a photo
    it.each([
        ['W', ['.#...#.', '.#...#.', '.#...#.', '.#.#.#.', '.#.#.#.', '.#.#.#.', '..#.#..']],
        ['w', ['.......', '.......', '.#...#.', '.#...#.', '.#...#.', '.#.#.#.', '..#.#..']],
        ['2', ['..###..', '.#...#.', '.....#.', '....#..', '...#...', '..#....', '.#####.']],
        ['5', ['.#####.', '.#.....', '.####..', '.....#.', '.....#.', '.#...#.', '..###..']],
        ['6', ['...##..', '..#....', '.#.....', '.####..', '.#...#.', '.#...#.', '..###..']],
        ['7', ['.#####.', '.....#.', '....#..', '...#...', '..#....', '..#....', '..#....']],
        ['9', ['..###..', '.#...#.', '.#...#.', '..####.', '.....#.', '....#..', '..##...']],
        ['[', ['.####..', '.#.....', '.#.....', '.#.....', '.#.....', '.#.....', '.####..']],
        [']', ['.####..', '....#..', '....#..', '....#..', '....#..', '....#..', '.####..']],
        ['active-arrow', ['.......', '...#...', '...##..', '######.', '...##..', '...#...', '.......']],
        ['cdi-dot-left', ['.......', '.......', '..#....', '.###...', '..#....', '.......', '.......']],
    ])('draws %s as the trainer does', (name, glyphRows) => {
        const glyph = glyphNamed(matrix, name);
        expect(glyph.rows).toEqual([BLANK, ...glyphRows, BLANK]);
        expect(glyph.evidence).toContain('trainer');
        expect(glyph.evidence).not.toContain('guide');
    });

    // KLN 89 trainer, NAV 4 (2026-12-08, docs/kln89-trainer-data/2026-12-08/report-session-12-nav4.md, sections 4 and 5, F5)
    it("the trainer's map C is three columns", () => {
        const glyph = glyphNamed(map, 'C');
        expect(glyph.rows).toEqual(['....', '....', '....', '..##', '.#..', '.#..', '.#..', '..##', '....']);
        expect(glyph.evidence).toContain('trainer');
        expect(glyph.evidence).not.toContain('guide');
    });

    it("the cross-track arrows are the trainer's", () => {
        const right = glyphNamed(matrix, 'xtk-right');
        const left = glyphNamed(matrix, 'xtk-left');
        expect([right.codePoint, left.codePoint]).toEqual([0xE023, 0xE022]);
        expect([XTK_RIGHT, XTK_LEFT]).toEqual([String.fromCodePoint(0xE023), String.fromCodePoint(0xE022)]);
        expect(right.rows).toEqual([BLANK, BLANK, '....#..', '....##.', '.######', '....##.', '....#..', BLANK, BLANK]);
        expect(left.rows).toEqual([BLANK, BLANK, '...#...', '..##...', '.######', '..##...', '...#...', BLANK, BLANK]);
        expect(left.evidence).toEqual(['trainer']);
        expect(right.evidence).toEqual(['trainer']);
    });

    it("the orientation arrow of the map's menu is the up arrow one dot column left (section 7, dumps D1 to D3)", () => {
        const arrow = glyphNamed(matrix, 'orientation-arrow');
        expect(arrow.codePoint).toBe(0xE024);
        expect(ORIENTATION_ARROW).toBe(String.fromCodePoint(0xE024));
        // N up: the arrow in dot columns 56 to 60 of the display, the tip on 58; cell 8 starts at column 56
        expect(arrow.rows).toEqual([BLANK, '..#....', '.###...', '#.#.#..', '..#....', '..#....', '..#....', '..#....', BLANK]);
        expect(arrow.rows.map(row => '.' + row.substring(0, 6))).toEqual(glyphNamed(matrix, 'arrow-up').rows);
        expect(arrow.evidence).toEqual(['trainer']);
    });

    it("label-dtk is the trainer's narrow DTK", () => {
        // Two cells: the picture is 14 columns, one half in each
        const halves = [glyphNamed(matrix, 'label-dtk.1'), glyphNamed(matrix, 'label-dtk.2')];
        expect(halves.map(glyph => glyph.codePoint)).toEqual([0xE016, 0xE017]);
        expect(halves[0].rows.map((row, index) => row + halves[1].rows[index])).toEqual([
            '..............', '..............',
            '.###..###.#..#', '.#..#..#..#.#.', '.#..#..#..##..', '.#..#..#..#.#.', '.###...#..#..#',
            '..............', '..............',
        ]);
        for (const glyph of halves) {
            expect(glyph.evidence).toContain('trainer');
            expect(glyph.evidence).not.toContain('guide');
        }
    });

    it('draws the large 3 and the large 4 as the trainer does', () => {
        expect(glyphNamed(matrix, 'large-3').rows).toEqual(
            ['#####..', '######.', '....##.', '.#####.', '.####..', '....##.', '######.', '#####..', BLANK]);
        expect(glyphNamed(matrix, 'large-4').rows).toEqual(
            ['...##..', '..###..', '.#.##..', '#..##..', '######.', '######.', '...##..', '...##..', BLANK]);
    });

    it('has the message prompt as the trainer shows it, to be used in reverse video', () => {
        expect(dotsOfText(['\uE014\uE015'], matrix)).toEqual([
            '..............',
            '..###....###..',
            '..####..####..',
            '..##.####.##..',
            '..##..##..##..',
            '..##......##..',
            '..##......##..',
            '..##......##..',
            '..............',
        ]);
    });

    it('has the triangles and the bar of the course deviation indicator as glyphs of two cells', () => {
        // KLN 89 trainer, NAV 1 (2026-12-04): the triangle is 2 to 10 dots wide on five dot rows, the bar 2 dots wide
        expect(dotsOfText(['\uE032\uE033'], matrix)).toEqual([
            '..............',
            '..............',
            '......##......',
            '.....####.....',
            '....######....',
            '...########...',
            '..##########..',
            '..............',
            '..............',
        ]);
        expect(dotsOfText(['\uE034\uE035'], matrix).slice(2, 7)).toEqual(
            ['..##########..', '...########...', '....######....', '.....####.....', '......##......']);
        expect(dotsOfText(['\uE036\uE037'], matrix)).toEqual(new Array(9).fill('......##......'));
    });
});

describe('dotsOfText', () => {
    const matrix = readGlyphs('matrix');

    it('draws the cells of a row side by side and the rows below each other', () => {
        expect(dotsOfText(['-|', '. '], matrix)).toEqual([
            '..........#...',
            '..........#...',
            '..........#...',
            '..........#...',
            '.#####....#...',
            '..........#...',
            '..........#...',
            '..........#...',
            '..........#...',
            '..............',
            '..............',
            '..............',
            '..............',
            '..............',
            '..............',
            '..##..........',
            '..##..........',
            '..............',
        ]);
    });

    it('draws nine dot rows without a dot for a row without a character', () => {
        expect(dotsOfText(['', '-'], matrix)).toEqual(
            ['', '', '', '', '', '', '', '', '', BLANK, BLANK, BLANK, BLANK, '.#####.', BLANK, BLANK, BLANK, BLANK]);
    });

    it('refuses a character without a glyph, so that a typo is not a blank cell', () => {
        expect(() => dotsOfText(['Leg<'], matrix)).toThrow(new Error('No glyph for "<" (U+003C)'));
    });
});

describe('the reference photo of a real unit', () => {
    // 89 pics/kln89b_dbid.jpg in the maintainer's reference library: a KLN 89B with ORS 02 on its SET 3 page. Every lit
    // dot of the photo was located and fitted to a lattice (2026-12-04); the fixture holds the result, 161 dot
    // columns by 39 dot rows, with one glare speck removed. It does not come from the glyph table.
    const photo = fs.readFileSync('test/fixtures/set3-photo-dots.txt', 'utf8').trimEnd().split(/\r?\n/);
    const rows = [
        '--.-nm| Update DB on   ',
        '------| ground only    ',
        '   Leg|Key   DEADBABE  ',
        'SET 3 |Update pub DB?  ',
    ];

    it('is 161 dot columns wide: 23 cells of 7', () => {
        expect(photo.map(row => row.length)).toEqual(new Array(39).fill(161));
    });

    it('shows, dot for dot, what the glyph table draws for its text', () => {
        expect(dotsOfText(rows, readGlyphs('matrix'))).toEqual(photo.slice(0, 36));
    });

    it('is the photo evidence of exactly the glyphs it shows: its characters and the page bar', () => {
        const shown = new Set(Array.from(rows.join('')).map(character => character.codePointAt(0)));
        shown.add(0xE000);
        const withPhoto = readGlyphs('matrix').filter(glyph => glyph.evidence.includes('photo')).map(glyph => glyph.codePoint);
        expect(withPhoto.sort((a, b) => a - b)).toEqual([...shown].sort((a, b) => a! - b!));
        expect(readGlyphs('map').filter(glyph => glyph.evidence.includes('photo'))).toEqual([]);
    });

    it('shows the page bar under SET: seven dots from dot column 136, on dot rows 37 and 38', () => {
        const bar = '.'.repeat(136) + '#######' + '.'.repeat(18);
        expect(photo.slice(36)).toEqual(['.'.repeat(161), bar, bar]);
        // The glyph's cell on dot row 36, at dot column 136
        const cell = dotsOfText(['\uE000'], readGlyphs('matrix'));
        expect(cell.slice(0, 3).map(row => '.'.repeat(136) + row + '.'.repeat(18))).toEqual(photo.slice(36));
    });
});
