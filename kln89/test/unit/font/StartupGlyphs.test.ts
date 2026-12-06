/// <reference types="node" />
import {describe, expect, it} from 'vitest';
import fs from 'fs';
import {LOGO_AIRPLANE, LOGO_AIRPLANE_TOP, UNIT_KPH} from '../../../src/Screen';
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
