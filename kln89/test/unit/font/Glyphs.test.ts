/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import {ASCII_WITHOUT_GLYPH} from '../../../src/Screen';
import {CELL_COLUMNS, CELL_ROWS, dotsOfText, EVIDENCE, type Glyph, parseGlyphs, readGlyphs} from '../../../tools/font/glyphs.mjs';

/** A glyph table of one glyph with this header and this picture */
function table(header: string, picture: string[]): string {
    return [header, ...picture, ''].join('\n');
}

const BLANK = '.......';

function glyphNamed(glyphs: Glyph[], name: string): Glyph {
    const glyph = glyphs.find(g => g.name === name);
    expect(glyph, name).toBeDefined();
    return glyph!;
}

describe('parseGlyphs', () => {
    it('reads the code point, the name, the evidence and the picture of a glyph', () => {
        const picture = [BLANK, '.#####.', '...#...', '...#...', '...#...', '...#...', '...#...', '...#...', BLANK];
        expect(parseGlyphs(table('U+0054 T photo trainer', picture), 7)).toEqual([
            {codePoint: 0x54, name: 'T', evidence: ['photo', 'trainer'], rows: picture},
        ]);
    });

    it('skips the lines that start with a semicolon, before a glyph and inside it', () => {
        const text = '; the file\n\nU+002D - guide\n; a note\n' + [BLANK, BLANK, BLANK, BLANK, '.#####.', BLANK, BLANK, BLANK, BLANK].join('\n');
        expect(parseGlyphs(text, 7)).toEqual([
            {codePoint: 0x2D, name: '-', evidence: ['guide'], rows: [BLANK, BLANK, BLANK, BLANK, '.#####.', BLANK, BLANK, BLANK, BLANK]},
        ]);
    });

    it('cuts a picture of two cells into its halves, one code point each', () => {
        const picture = [
            '..............',
            '#............#',
            '.#..........#.',
            '..#........#..',
            '...#......#...',
            '....#....#....',
            '.....#..#.....',
            '......##......',
            '.......#......',
        ];
        expect(parseGlyphs(table('U+E010,U+E011 funnel guide', picture), 7)).toEqual([
            {
                codePoint: 0xE010, name: 'funnel.1', evidence: ['guide'],
                rows: ['.......', '#......', '.#.....', '..#....', '...#...', '....#..', '.....#.', '......#', '.......'],
            },
            {
                codePoint: 0xE011, name: 'funnel.2', evidence: ['guide'],
                rows: ['.......', '......#', '.....#.', '....#..', '...#...', '..#....', '.#.....', '#......', '#......'],
            },
        ]);
    });

    it('reads a table with the line ends of Windows as one with the line ends of Unix', () => {
        const picture = [BLANK, '.#####.', '...#...', '...#...', '...#...', '...#...', '...#...', '...#...', BLANK];
        const text = ['; a comment', '', 'U+0054 T photo', '; a note', ...picture, '', 'U+002D - guide', ...picture, ''].join('\r\n');
        expect(parseGlyphs(text, 7)).toEqual([
            {codePoint: 0x54, name: 'T', evidence: ['photo'], rows: picture},
            {codePoint: 0x2D, name: '-', evidence: ['guide'], rows: picture},
        ]);
    });

    it('keeps a picture of the map font whole, whatever its width', () => {
        const picture = ['....', '....', '....', '.###', '.#.#', '.#.#', '.#.#', '.###', '....'];
        expect(parseGlyphs(table('U+0030 0 guide', picture), null)).toEqual([
            {codePoint: 0x30, name: '0', evidence: ['guide'], rows: picture},
        ]);
    });

    const cell = [BLANK, BLANK, BLANK, BLANK, '.#####.', BLANK, BLANK, BLANK, BLANK];

    it.each([
        ['a picture of eight rows', table('U+0041 A guide', cell.slice(1)), 'Glyph "A" (line 1): the picture has 8 rows, not 9'],
        ['a ragged picture', table('U+0041 A guide', [...cell.slice(0, 8), '......']), 'Glyph "A" (line 1): the rows of the picture differ in length'],
        ['a picture that is no whole number of cells', table('U+0041 A guide', cell.map(row => row + '.')), 'Glyph "A" (line 1): the picture is 8 columns wide, which is no whole number of cells'],
        ['one code point for two cells', table('U+0041 A guide', cell.map(row => row + row)), 'Glyph "A" (line 1): 1 code points for 2 cells'],
        ['two code points for one cell', table('U+0041,U+0042 A guide', cell), 'Glyph "A" (line 1): 2 code points for 1 cells'],
        ['an unknown evidence', table('U+0041 A photo rumor', cell), 'Glyph "A" (line 1): unknown evidence "rumor"'],
        ['a character that is no dot', table('U+0041 A guide', [...cell.slice(0, 8), '...X...']), 'Glyph "A" (line 1): line 10 is not a picture row: ...X...'],
        ['a code point used twice', table('U+0041 A guide', cell) + '\n' + table('U+0041 B guide', cell), 'Glyph "B" (line 12): the code point U+0041 is used twice'],
        ['a name used twice', table('U+0041 A guide', cell) + '\n' + table('U+0042 A guide', cell), 'Glyph "A" (line 12): the name is used twice'],
        ['a line that is no header', 'A guide\n' + cell.join('\n'), 'Line 1 is not a glyph header: A guide'],
        ['a header without evidence', table('U+0041 A', cell), 'Line 1 is not a glyph header: U+0041 A'],
    ])('refuses %s and says where', (_what, text, message) => {
        expect(() => parseGlyphs(text, 7)).toThrow(new Error(message));
    });

    it('refuses two code points in the map font, where a glyph is one picture', () => {
        expect(() => parseGlyphs(table('U+0041,U+0042 A guide', cell.map(row => row + row)), null))
            .toThrow(new Error('Glyph "A" (line 1): 2 code points for 1 cells'));
    });
});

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
