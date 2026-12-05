import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {
    animationRows,
    DARK_TIME,
    LOGO_ROWS,
    LOGO_TIME,
    nextStartupChange,
    POWER_ON_PAGE_TIME,
    POWER_ON_ROWS,
    startupState,
    STEP_TIME,
} from '../../../src/pages/StartupTiming';

/**
 * The trainer's frames of the start-up, read dot by dot on 2026-12-04: 40 dot rows of 160 dot columns each. The path is
 * from the project folder, the working directory of the tests
 */
const FRAMES = '../docs/kln89-trainer-data/2026-12-05/startup/';

/** The times of the animation steps 1 to 15 after the power-on, from the table of the spec of session 2, section 3 */
const STEP_STARTS = [2600, 3010, 3420, 3830, 4240, 4650, 5060, 5470, 5880, 6290, 6700, 7110, 7520, 7930, 8340];

describe('the start-up timing', () => {
    it('has the constants of the spec', () => {
        expect([DARK_TIME, STEP_TIME, LOGO_TIME, POWER_ON_PAGE_TIME]).toEqual([2600, 410, 12100, 3900]);
    });

    it('is dark, animates, shows the logo and the Power-On page, and is done, at the times of the table', () => {
        expect(startupState(0)).toEqual({phase: 'dark'});
        expect(startupState(2599)).toEqual({phase: 'dark'});
        expect(startupState(2600)).toEqual({phase: 'animation', step: 1});
        expect(startupState(3009)).toEqual({phase: 'animation', step: 1});
        expect(startupState(3010)).toEqual({phase: 'animation', step: 2});
        expect(startupState(8339)).toEqual({phase: 'animation', step: 14});
        expect(startupState(8340)).toEqual({phase: 'logo'});
        expect(startupState(20439)).toEqual({phase: 'logo'});
        expect(startupState(20440)).toEqual({phase: 'powerOn'});
        expect(startupState(24339)).toEqual({phase: 'powerOn'});
        expect(startupState(24340)).toEqual({phase: 'done'});
        expect(startupState(60000)).toEqual({phase: 'done'});
    });

    it('starts every step at its time, and shows the step before one millisecond earlier', () => {
        for (let step = 2; step <= 14; step++) {
            expect(startupState(STEP_STARTS[step - 1] - 1)).toEqual({phase: 'animation', step: step - 1});
            expect(startupState(STEP_STARTS[step - 1])).toEqual({phase: 'animation', step});
        }
        expect(startupState(STEP_STARTS[14] - 1)).toEqual({phase: 'animation', step: 14});
        expect(startupState(STEP_STARTS[14])).toEqual({phase: 'logo'});
    });

    it('names the next change from any time, and none once done', () => {
        expect(nextStartupChange(0)).toBe(2600);
        expect(nextStartupChange(2599)).toBe(2600);
        expect(nextStartupChange(2600)).toBe(3010);
        expect(nextStartupChange(3009)).toBe(3010);
        expect(nextStartupChange(7930)).toBe(8340);
        expect(nextStartupChange(8340)).toBe(20440);
        expect(nextStartupChange(20439)).toBe(20440);
        expect(nextStartupChange(20440)).toBe(24340);
        expect(nextStartupChange(24339)).toBe(24340);
        expect(nextStartupChange(24340)).toBeNull();
    });
});

describe('the pages of the start-up', () => {
    it('has the logo page of the trainer', () => {
        expect(LOGO_ROWS).toEqual([
            '                       ',
            '   \uE060\uE061   BENDIX/KING    ',
            '   \uE062\uE063\uE064\uE065\uE066  KLN 89B      ',
            '            GPS        ',
        ]);
    });

    it('has the text of the Power-On page, 23 cells a row', () => {
        expect(POWER_ON_ROWS).toEqual([
            'KLN 89B   GPS    ORS 02',
            ' Self-Test in Progress ',
            '  \u00A91998 AlliedSignal   ',
            '    Avionics, Inc.     ',
        ]);
    });
});

describe('the animation', () => {
    const blank = (cells: number) => ({text: ' '.repeat(cells), reverse: false});
    const bar = (cells: number) => ({text: ' '.repeat(cells), reverse: true});

    it('covers only the middle cell at step 1, in all four rows', () => {
        expect(animationRows(1)).toEqual(Array(4).fill([blank(11), bar(1), blank(11)]));
    });

    it('splits into two bars of three cells at step 4, with the logo in cell 11 only', () => {
        expect(animationRows(4)).toEqual([
            [blank(8), bar(3), blank(1), bar(3), blank(8)],
            [blank(8), bar(3), {text: 'D', reverse: false}, bar(3), blank(8)],
            [blank(8), bar(3), {text: 'L', reverse: false}, bar(3), blank(8)],
            [blank(8), bar(3), blank(1), bar(3), blank(8)],
        ]);
    });

    it('shows the logo in cells 10 to 12 at step 5, and blanks outside the bars', () => {
        expect(animationRows(5)[1]).toEqual([blank(7), bar(3), {text: 'NDI', reverse: false}, bar(3), blank(7)]);
        expect(animationRows(5)[2]).toEqual([blank(7), bar(3), {text: 'KLN', reverse: false}, bar(3), blank(7)]);
    });

    it('covers cells 0 and 22 at step 14 and shows the whole logo between them', () => {
        expect(animationRows(14)).toEqual([
            [bar(1), {text: ' '.repeat(21), reverse: false}, bar(1)],
            [bar(1), {text: '  \uE060\uE061   BENDIX/KING   ', reverse: false}, bar(1)],
            [bar(1), {text: '  \uE062\uE063\uE064\uE065\uE066  KLN 89B     ', reverse: false}, bar(1)],
            [bar(1), {text: '           GPS       ', reverse: false}, bar(1)],
        ]);
    });

    it('is the logo alone at step 15', () => {
        expect(animationRows(15)).toEqual(LOGO_ROWS.map(row => [{text: row, reverse: false}]));
    });

    it('has 23 cells in every row of every step', () => {
        for (let step = 1; step <= 15; step++) {
            for (const row of animationRows(step)) {
                expect(row.map(run => run.text).join('')).toHaveLength(23);
            }
        }
    });

    it('refuses a step outside 1 to 15', () => {
        expect(() => animationRows(0)).toThrow('no step 0');
        expect(() => animationRows(16)).toThrow('no step 16');
    });

    /**
     * The cells of the trainer's frame that are lit in all their dots: the bars. The trainer's bezel hides dot column 160,
     * the last of cell 22, so there the visible dots count
     */
    function trainerBarCells(frame: number): string[] {
        const dots = readFileSync(`${FRAMES}frame-${String(frame).padStart(3, '0')}.txt`, 'utf8').split(/\r?\n/);
        expect(dots.slice(0, 40).every(line => line.length === 160)).toBe(true);
        const cells: string[] = [];
        for (let row = 0; row < 4; row++) {
            for (let cell = 0; cell < 23; cell++) {
                let lit = true;
                for (let dotRow = 9 * row; dotRow < 9 * row + 9; dotRow++) {
                    for (let dotColumn = 7 * cell; dotColumn < Math.min(7 * cell + 7, 160); dotColumn++) {
                        lit = lit && dots[dotRow][dotColumn] === '#';
                    }
                }
                if (lit) {
                    cells.push(`${row}:${cell}`);
                }
            }
        }
        return cells;
    }

    /** The cells animationRows shows in reverse video */
    function reverseCells(step: number): string[] {
        const cells: string[] = [];
        animationRows(step).forEach((runs, row) => {
            let cell = 0;
            for (const run of runs) {
                for (let i = 0; i < run.text.length; i++, cell++) {
                    if (run.reverse) {
                        cells.push(`${row}:${cell}`);
                    }
                }
            }
        });
        return cells;
    }

    it.each(Array.from({length: 15}, (_, i) => i + 1))('covers at step %i the cells the trainer\'s frame shows fully lit', step => {
        // Frame 001 of the trainer is step 1, ..., frame 014 step 14, frame 015 the logo alone
        const trainer = trainerBarCells(step);
        expect(reverseCells(step)).toEqual(trainer);
        if (step === 15) {
            expect(trainer).toEqual([]);
        }
    });

    it('reads the bars of the trainer\'s frames: cells 8-10 and 12-14 of every row at step 4, cells 0 and 22 at step 14', () => {
        const rows = (cells: number[]) => [0, 1, 2, 3].flatMap(row => cells.map(cell => `${row}:${cell}`));
        expect(trainerBarCells(4)).toEqual(rows([8, 9, 10, 12, 13, 14]));
        expect(trainerBarCells(14)).toEqual(rows([0, 22]));
    });
});
