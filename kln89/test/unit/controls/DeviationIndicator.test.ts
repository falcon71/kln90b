import {describe, expect, it} from 'vitest';
import {FROM, TO} from '@klncore/data/NavState';
import {deviationText} from '../../../src/controls/displays/DeviationIndicator';
import {decodeDeviation} from '../../harness/render/deviation';
import {dotsOfText} from '../../../tools/font/glyphs.mjs';
import {matrixGlyphs} from '../../../tools/font/deviation.mjs';

// A deviation is the engine's cross track distance: positive right of the course. The bar shows where the course is,
// so a deviation right of course puts it left of center (the KLN 90B's DeviationBar; the trainer: `Fly R 0.29nm`, the
// aircraft left of course, put the bar right of center). barColumn 0 is the bar on the two middle dot columns.

const bar = (deviation: number | null, toFrom: boolean | null, fullScale: number): number | null =>
    decodeDeviation(deviationText(deviation, toFrom, fullScale)).barColumn;

describe('deviationText', () => {
    it('is eleven characters, one per cell', () => {
        for (const deviation of [null, 0, 1.3, -4.9, 30]) {
            expect(Array.from(deviationText(deviation, TO, 5)), String(deviation)).toHaveLength(11);
        }
    });

    it('deviation 0 TO puts the bar on the center columns, with the TO triangle', () => {
        expect(decodeDeviation(deviationText(0, TO, 5))).toEqual({barColumn: 0, triangle: 'to', flag: false});
    });

    it('shows the FROM triangle for FROM, and none without a direction', () => {
        expect(decodeDeviation(deviationText(0, FROM, 5)).triangle).toBe('from');
        expect(decodeDeviation(deviationText(0, null, 5))).toEqual({barColumn: 0, triangle: null, flag: false});
    });

    it('full scale right puts the bar 35 columns left, full scale left 35 columns right', () => {
        expect(bar(5, TO, 5)).toBe(-35);
        expect(bar(-5, TO, 5)).toBe(35);
        expect(bar(1, FROM, 1)).toBe(-35);
    });

    it('half scale moves it 18 columns, either way: 17.5 rounds away from the center', () => {
        expect(bar(2.5, TO, 5)).toBe(-18);
        expect(bar(-2.5, TO, 5)).toBe(18);
    });

    it('moves the bar round(35 x deviation / scale) dots: the trainer\'s 0.29 nm at the scales 5, 1 and 0.3', () => {
        // docs/kln89-trainer-data/2026-12-04/report-display-font.md, section 6: +2, +10, +34 for Fly R 0.29nm
        expect(bar(-0.29, TO, 5)).toBe(2);
        expect(bar(-0.29, TO, 1)).toBe(10);
        expect(bar(-0.29, TO, 0.3)).toBe(34);
    });

    it('beyond full scale pegs the bar at 38 columns right of center, as the trainer does', () => {
        // Two sources, each for its own part. The offset +38: the trainer's dot reading of 2026-12-04
        // (docs/kln89-trainer-data/2026-12-04/report-display-font.md, section 6: the pegged bar in dot columns 145-146,
        // 38 right of the centered 107). The case of 26.2 nm off course at the scale 5.0: the trainer check of 2026-12-06
        // (docs/kln89-trainer-data/2026-12-06/report-direct-to.md, section 5), where the bar stood at the right end
        expect(bar(-26.2, TO, 5)).toBe(38);
        expect(bar(-1000, TO, 5)).toBe(38);
        // Between full scale and the peg the bar goes on moving by the same rule (a characterization)
        expect(bar(-5.2, TO, 5)).toBe(36);
    });

    it('beyond full scale pegs the bar at 37 columns left of center, the end of the eleven cells (a call)', () => {
        // The trainer showed only the right peg. Mirrored it would lie one dot column outside the eleven cells
        expect(bar(26.2, TO, 5)).toBe(-37);
        expect(bar(5.3, TO, 5)).toBe(-37);
        expect(bar(5.2, TO, 5)).toBe(-36);
    });

    it('null shows FLAG: the letters in cells 2, 4, 6 and 8 over the scale dots, no triangle and no bar', () => {
        // The trainer, 2026-12-06 (report-direct-to.md, section 5: F cell 12, L 14, A 16, G 18 of NAV 1, the indicator
        // in cells 10 to 20); its screenshots read dot by dot: plain letters, the dots in the other cells, cell 15 blank
        const text = deviationText(null, null, 5);
        expect(decodeDeviation(text)).toEqual({barColumn: null, triangle: null, flag: true});
        expect(text).toBe('\uE030\uE030F\uE030L A\uE031G\uE031\uE031');
        expect(deviationText(null, TO, 5)).toBe(text);
    });

    it('darkens the dot of the bar right beside the TO triangle\'s slope, as the trainer showed at 2 dots right', () => {
        // report-display-font.md, section 6 (`first-page`): NAV 1 dot columns 105 to 111 of dot rows 11 and 12 read
        // `..##.#.` and `.####..`; here the indicator's dot columns 35 to 41 of dot rows 2 and 3
        const dots = dotsOfText([deviationText(-0.29, TO, 5)], matrixGlyphs());
        expect([dots[2].substring(35, 42), dots[3].substring(35, 42)]).toEqual(['..##.#.', '.####..']);
    });
});

describe('decodeDeviation', () => {
    // Its checks are what the tests of the indicator rest on, so they are held here against pictures that are wrong
    const centered = deviationText(0, TO, 5);

    it("refuses a dot in row 0 that is not the bar's: the large 1 in cell 0 lights two columns of row 0 and none of row 8", () => {
        const text = '\uFF11' + Array.from(centered).slice(1).join('');
        expect(() => decodeDeviation(text)).toThrow('Rows 0 and 8');
    });

    it("refuses a FROM picture with the TO triangle's cell in its middle", () => {
        // FromLeft, ToMiddle and FromRight without the bar, by the code point rule of tools/font/deviation.mts
        const mixed = Array.from(deviationText(null, null, 5).replace(/[FLAG ]/g, '\uE030'));
        mixed.splice(4, 3, '\uE160', '\uE140', '\uE180');
        expect(() => decodeDeviation(mixed.join(''))).toThrow('Neither');
    });

    it('reads the bar inside the triangle, where the triangle covers it', () => {
        expect(decodeDeviation(centered)).toEqual({barColumn: 0, triangle: 'to', flag: false});
        expect(decodeDeviation(deviationText(-0.29, FROM, 5))).toEqual({barColumn: 2, triangle: 'from', flag: false});
    });
});
