import {describe, expect, it} from 'vitest';
import {parseGlyphs} from '../../../src/font/GlyphTable';

/** A glyph table of one glyph with this header and this picture */
function table(header: string, picture: string[]): string {
    return [header, ...picture, ''].join('\n');
}

const BLANK = '.......';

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

    it('takes the words of the evidence from the caller, the KLN 89 words by default', () => {
        const text = table('U+0041 A scan', cell);
        expect(parseGlyphs(text, 7, ['scan'])).toEqual([{codePoint: 0x41, name: 'A', evidence: ['scan'], rows: cell}]);
        expect(() => parseGlyphs(text, 7)).toThrow(new Error('Glyph "A" (line 1): unknown evidence "scan"'));
        expect(() => parseGlyphs(table('U+0041 A photo', cell), 7, ['scan']))
            .toThrow(new Error('Glyph "A" (line 1): unknown evidence "photo"'));
    });
});
