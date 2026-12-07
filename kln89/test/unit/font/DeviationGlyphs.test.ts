/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import {CELL_COLUMNS, dotsOfText, type Glyph, readGlyphs} from '../../../tools/font/glyphs.mjs';
import {DEVIATION_BLOCK_END, DEVIATION_BLOCK_START, deviationGlyphs, matrixGlyphs} from '../../../tools/font/deviation.mjs';
import {deviationText} from '../../../src/controls/displays/DeviationIndicator';
import {FROM, TO} from '@klncore/data/NavState';

// The deviation indicator is 11 cells, 77 dot columns. The trainer's readings (docs/kln89-trainer-data/2026-12-04/
// report-display-font.md, section 6), on the Self Test page from dot column 77 and on NAV 1 from dot column 70, both
// counted here from the indicator's first dot column:
// - the scale dots, a plus of 3 by 3 on dot rows 3 to 5, centered on 2, 9, 16, 23, 30 and 45, 52, 59, 66, 73; the
//   center of the scale lies between dot columns 37 and 38;
// - the TO triangle on dot rows 2 to 6, 2 to 10 dots wide around the center, the FROM triangle upside down;
// - the bar, two dot columns, all nine dot rows; where it passes beside a row of the triangle, the dot right beside the
//   triangle stays dark, and so does the dot right beyond the triangle's tip (dot row 1 above the TO triangle, a photo
//   of a real unit and a trainer screenshot of 2026-12-07; dot row 7 below the FROM triangle, a call), but not the one
//   beyond its base; inside the triangle it is not seen. Bar and scale dot are merged.

const WIDTH = 77;
const DOT_CENTERS = [2, 9, 16, 23, 30, 45, 52, 59, 66, 73];
const TO_ROWS: [number, number][] = [[37, 38], [36, 39], [35, 40], [34, 41], [33, 42]];

/** The indicator's dots, built from the trainer's readings above and nothing else */
function picture(triangle: 'to' | 'from' | null, barLeft: number | null): string[] {
    const dots = [...Array(9)].map(() => Array(WIDTH).fill('.'));
    for (const center of DOT_CENTERS) {
        dots[3][center] = dots[4][center - 1] = dots[4][center] = dots[4][center + 1] = dots[5][center] = '#';
    }
    const rows = triangle === 'to' ? TO_ROWS : triangle === 'from' ? [...TO_ROWS].reverse() : [];
    const beyondTip = triangle === 'to' ? 1 : triangle === 'from' ? 7 : null;
    if (barLeft !== null) {
        for (let row = 0; row < 9; row++) {
            const run = rows[row - 2];
            for (const column of [barLeft, barLeft + 1]) {
                const besideRow = run !== undefined && (column === run[0] - 1 || column === run[1] + 1);
                const overTip = row === beyondTip && (column === 37 || column === 38);
                if (!besideRow && !overTip) {
                    dots[row][column] = '#';
                }
            }
        }
    }
    rows.forEach(([from, to], index) => {
        for (let column = from; column <= to; column++) {
            dots[2 + index][column] = '#';
        }
    });
    return dots.map(row => row.join(''));
}

/** The pictures of the cells of a picture of the indicator */
function cells(dots: string[]): string[][] {
    return [...Array(11)].map((_, cell) => dots.map(row => row.substring(cell * CELL_COLUMNS, (cell + 1) * CELL_COLUMNS)));
}

const table = readGlyphs('matrix');
const composed = deviationGlyphs(table);
const all = matrixGlyphs();
const named = (name: string): Glyph => table.find(glyph => glyph.name === name)!;

/** Every picture the indicator shows: the bar's left dot column from 0 (pegged left) to 75 (pegged right), or none */
const BAR_POSITIONS = [null, ...[...Array(76)].map((_, column) => column)];
const TRIANGLES = ['to', 'from', null] as const;

describe('the composed glyphs of the deviation indicator', () => {
    it('draw every picture of the indicator cell by cell: each triangle or none, the bar at every dot column or none', () => {
        const pictures = new Set(all.map(glyph => glyph.rows.join('/')));
        for (const triangle of TRIANGLES) {
            for (const barLeft of BAR_POSITIONS) {
                cells(picture(triangle, barLeft)).forEach((cell, index) => {
                    expect(pictures.has(cell.join('/')), `${triangle} bar ${barLeft} cell ${index}\n${cell.join('\n')}`).toBe(true);
                });
            }
        }
    });

    it('are each needed: every one is a cell of one of those pictures', () => {
        const shown = new Set<string>();
        for (const triangle of TRIANGLES) {
            for (const barLeft of BAR_POSITIONS) {
                cells(picture(triangle, barLeft)).forEach(cell => shown.add(cell.join('/')));
            }
        }
        expect(composed.length).toBeGreaterThan(0);
        for (const glyph of composed) {
            expect(shown.has(glyph.rows.join('/')), glyph.name).toBe(true);
        }
    });

    it('are the union of a dot cell or a blank cell and the bar\'s columns, for every offset of the bar in the cell', () => {
        // Away from the triangle the bar and the cell are simply merged (OR). Offset -1 leaves only the bar's right
        // column in the cell, offset 6 only its left one
        const bases: [string, string[]][] = [
            ['cdi-dot-left', named('cdi-dot-left').rows],
            ['cdi-dot-right', named('cdi-dot-right').rows],
            ['cdi-blank', named('space').rows],
        ];
        for (const [base, rows] of bases) {
            for (let offset = -1; offset <= 6; offset++) {
                const glyph = composed.find(g => g.name === `${base}+bar${offset}`);
                expect(glyph, `${base}+bar${offset}`).toBeDefined();
                const expected = rows.map(row => Array.from(row)
                    .map((dot, column) => column === offset || column === offset + 1 ? '#' : dot).join(''));
                expect(glyph!.rows, glyph!.name).toEqual(expected);
            }
        }
    });

    it('have code points of their own in the block from U+E100, which the glyph table does not use', () => {
        expect(DEVIATION_BLOCK_START).toBe(0xE100);
        const used = new Set(table.map(glyph => glyph.codePoint));
        const own = new Set<number>();
        for (const glyph of composed) {
            expect(glyph.codePoint, glyph.name).toBeGreaterThanOrEqual(DEVIATION_BLOCK_START);
            expect(glyph.codePoint, glyph.name).toBeLessThanOrEqual(DEVIATION_BLOCK_END);
            expect(used.has(glyph.codePoint), glyph.name).toBe(false);
            own.add(glyph.codePoint);
        }
        expect(own.size).toBe(composed.length);
        expect(table.some(glyph => glyph.codePoint >= DEVIATION_BLOCK_START && glyph.codePoint <= DEVIATION_BLOCK_END)).toBe(false);
    });

    it('rest on the trainer, as their base glyphs do', () => {
        for (const glyph of composed) {
            expect(glyph.evidence, glyph.name).toEqual(['trainer']);
        }
    });
});

/** The old glyph self-test-cdi of the Self Test page, put together from the trainer's dots (2026-12-04, 2026-12-05) */
const OLD_SELF_TEST = [
    '.......................................................##....................',
    '.......................................................##....................',
    '.................................##########............##....................',
    '..#......#......#......#......#...########...#......#..##..#......#......#...',
    '.###....###....###....###....###...######...###....###.##.###....###....###..',
    '..#......#......#......#......#.....####.....#......#..##..#......#......#...',
    '.....................................##................##....................',
    '.......................................................##....................',
    '.......................................................##....................',
];

describe('the bar over the triangle', () => {
    it('on course, TO, leaves a gap of one dot row above the tip and none below the base, as the real unit shows', () => {
        // A photo of a real unit and a trainer screenshot, 2026-12-07: dot columns 33 to 42 of the indicator
        const middle = dotsOfText([deviationText(0, TO, 5)], all).map(row => row.substring(33, 43));
        expect(middle).toEqual([
            '....##....',
            '..........',
            '....##....',
            '...####...',
            '..######..',
            '.########.',
            '##########',
            '....##....',
            '....##....',
        ]);
    });
});

describe('the composed picture against the old self-test-cdi', () => {
    it('at deviation 0, FROM, equals the old self-test picture except for the bar, which is on the center columns', () => {
        // The old bar was on dot columns 55 and 56 (132 and 133 of the screen); centered it is on 37 and 38, inside the
        // FROM triangle on its rows and dark in dot row 7, right below the triangle's tip
        const expected = OLD_SELF_TEST.map((row, r) => Array.from(row)
            .map((dot, column) => column === 37 || column === 38 ? (r === 7 ? '.' : '#') : column === 55 || column === 56 ? '.' : dot).join(''));
        expect(dotsOfText([deviationText(0, FROM, 5)], all)).toEqual(expected);
    });

    it('half scale left of course, FROM, scale 5 nm, is the old self-test picture dot for dot', () => {
        expect(dotsOfText([deviationText(-2.5, FROM, 5)], all)).toEqual(OLD_SELF_TEST);
    });

    it('is what this test builds from the trainer\'s readings, for the old picture', () => {
        expect(picture('from', 55)).toEqual(OLD_SELF_TEST);
    });
});
