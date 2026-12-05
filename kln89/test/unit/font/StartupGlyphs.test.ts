/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import {LOGO_AIRPLANE, LOGO_AIRPLANE_TOP, SELF_TEST_CDI, UNIT_KPH} from '../../../src/Screen';
import {dotsOfText, readGlyphs} from '../../../tools/font/glyphs.mjs';

const glyphs = readGlyphs('matrix');

/** The 40 dot rows of the trainer's static logo page (docs/kln89-trainer-data/2026-12-05/startup/logo.txt) */
function logoDots(): string[] {
    const lines = fs.readFileSync('../docs/kln89-trainer-data/2026-12-05/startup/logo.txt', 'utf8').split(/\r?\n/);
    const dots = lines.filter(line => /^[.#]{100,}$/.test(line));
    expect(dots).toHaveLength(40);
    return dots;
}

/** A region of the dots: nine dot rows from the first, a number of dot columns from the first */
function region(dots: string[], firstRow: number, firstColumn: number, width: number): string[] {
    return dots.slice(firstRow, firstRow + 9).map(row => row.substring(firstColumn, firstColumn + width));
}

describe('the airplane of the start-up logo', () => {
    it('logo-airplane-top is cells 3 and 4 of text row 1 of the trainer page', () => {
        expect(dotsOfText([LOGO_AIRPLANE_TOP], glyphs)).toEqual(region(logoDots(), 9, 21, 14));
    });

    it('logo-airplane is cells 3 to 7 of text row 2 of the trainer page', () => {
        expect(dotsOfText([LOGO_AIRPLANE], glyphs)).toEqual(region(logoDots(), 18, 21, 35));
    });

    it('has 112 lit dots in both glyphs together', () => {
        const lit = dotsOfText([LOGO_AIRPLANE_TOP, LOGO_AIRPLANE], glyphs).join('').split('#').length - 1;
        expect(lit).toBe(112);
    });
});

describe('self-test-cdi', () => {
    it('is the scale dots, the FROM triangle and the bar of the trainer, in cells 11 to 21 (dot columns 77 to 153)', () => {
        const first = 77;
        const picture = [...Array(9)].map(() => Array(77).fill('.'));
        const light = (row: number, column: number): void => {
            picture[row][column - first] = '#';
        };
        // Scale dots: a plus of 3 by 3 on dot rows 3 to 5, centered on these dot columns
        for (const center of [79, 86, 93, 100, 107, 122, 129, 136, 143, 150]) {
            light(3, center);
            light(4, center - 1);
            light(4, center);
            light(4, center + 1);
            light(5, center);
        }
        // FROM triangle: dot rows 2 to 6, wide side up
        [[110, 119], [111, 118], [112, 117], [113, 116], [114, 115]].forEach(([from, to], index) => {
            for (let column = from; column <= to; column++) {
                light(2 + index, column);
            }
        });
        // Bar: dot columns 132 and 133, all nine dot rows
        for (let row = 0; row < 9; row++) {
            light(row, 132);
            light(row, 133);
        }
        // Overlap rule: lit dots are merged (OR). The trainer's picture has no dot where the triangle or the bar meets
        // a scale dot (the triangle's slope stays two dot columns from the dots at 107 and 122, and the bar is
        // between the dots at 129 and 136), so the dark dot beside the triangle's slope does not occur here.
        expect(dotsOfText([SELF_TEST_CDI], glyphs)).toEqual(picture.map(row => row.join('')));
    });
});

describe('unit-kph', () => {
    it('is the two cell pictures of the trainer', () => {
        expect(dotsOfText([UNIT_KPH], glyphs)).toEqual([
            '..............',
            '.#..#....#....',
            '.#.#....#.....',
            '.##....#.#....',
            '.#.#..#..#....',
            '.#..##...###..',
            '....#....#..#.',
            '...#.....#..#.',
            '..............',
        ]);
    });
});
