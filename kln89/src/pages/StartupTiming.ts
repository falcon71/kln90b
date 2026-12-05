import {COLUMNS, LOGO_AIRPLANE, LOGO_AIRPLANE_TOP} from "../Screen";

// The start-up of the KLN 89B from the power-on to the Self Test page: the times of the spec of session 2, section 3,
// measured frame by frame in the two videos of a KLN 89B with ORS 02 ("KLN-89B Approach programming" from 00:01 and
// "KLN89B KVGT Checkride Prep" from 00:00), which agree within 0.05 s. The maintainer's decision (2026-12-05): fixed
// times, no randomization.

/**
 * The dark screen from the power-on to the first animation step, in ms. The approach video; its frames place the
 * first lit cell between 2.3 and 3.3 s, 2.6 s is the likely value
 */
export const DARK_TIME = 2600;
/** One step of the animation, in ms (the approach video 0.410 s, the KVGT video 0.42 s) */
export const STEP_TIME = 410;
/** The logo alone after the last step of the animation, in ms (the approach video 12.15 s, the KVGT video 12.08 s) */
export const LOGO_TIME = 12100;
/** The Power-On page with its text, in ms (the approach video 3.90 s, the KVGT video 3.94 s) */
export const POWER_ON_PAGE_TIME = 3900;

/** The steps of the animation with bars; the step after them is the logo alone (the trainer and the videos) */
export const BAR_STEPS = 14;

/** The middle cell, where the bars start (the trainer) */
const MIDDLE = 11;

/**
 * What the screen shows at a time of the start-up: the dark screen, a step of the animation (1 to 14), the logo alone,
 * the Power-On page with its text, or done (the Self Test page follows)
 */
export type StartupState = { phase: 'dark' } | { phase: 'animation', step: number } | { phase: 'logo' } | { phase: 'powerOn' } | { phase: 'done' };

/** The logo after the animation, the step of the animation after the last bar */
const LOGO_START = DARK_TIME + BAR_STEPS * STEP_TIME;
const POWER_ON_START = LOGO_START + LOGO_TIME;
const DONE = POWER_ON_START + POWER_ON_PAGE_TIME;

/**
 * The state of the start-up at a time after the power-on
 * @param elapsedMs the time since the power-on, in ms
 */
export function startupState(elapsedMs: number): StartupState {
    if (elapsedMs < DARK_TIME) {
        return {phase: 'dark'};
    } else if (elapsedMs < LOGO_START) {
        return {phase: 'animation', step: Math.floor((elapsedMs - DARK_TIME) / STEP_TIME) + 1};
    } else if (elapsedMs < POWER_ON_START) {
        return {phase: 'logo'};
    } else if (elapsedMs < DONE) {
        return {phase: 'powerOn'};
    }
    return {phase: 'done'};
}

/**
 * The next time after this one at which the state changes, in ms after the power-on; null once the start-up is done
 * @param elapsedMs the time since the power-on, in ms
 */
export function nextStartupChange(elapsedMs: number): number | null {
    if (elapsedMs < DARK_TIME) {
        return DARK_TIME;
    } else if (elapsedMs < LOGO_START) {
        return DARK_TIME + (Math.floor((elapsedMs - DARK_TIME) / STEP_TIME) + 1) * STEP_TIME;
    } else if (elapsedMs < POWER_ON_START) {
        return POWER_ON_START;
    } else if (elapsedMs < DONE) {
        return DONE;
    }
    return null;
}

/**
 * The logo page, 23 cells by 4 rows (the trainer, dot for dot, 2026-12-04; the 89B videos): the airplane in cells 3
 * and 4 of row 1 and cells 3 to 7 of row 2, the lettering in the normal glyphs. The trainer says KLN 89B, as the 89B
 * videos do.
 */
export const LOGO_ROWS: readonly string[] = [
    '                       ',
    `   ${LOGO_AIRPLANE_TOP}   BENDIX/KING    `,
    `   ${LOGO_AIRPLANE}  KLN 89B      `,
    '            GPS        ',
];

/**
 * The text of the Power-On page (3-2, figure 3-3; the cells are the trainer's, 2026-12-04). The unit and its software
 * are the KLN 89B with ORS 02, the year 1998, as on the maintainer's photo and in the 89B videos (the trainer and the
 * guide show other years and software). Row 1 flashes.
 */
export const POWER_ON_ROWS: readonly string[] = [
    'KLN 89B   GPS    ORS 02',
    ' Self-Test in Progress ',
    '  \u00A91998 AlliedSignal   ',
    '    Avionics, Inc.     ',
];

/** A run of neighboring cells of one look: text in the normal font, or blanks in reverse video (a bar) */
export interface AnimationRun {
    text: string;
    reverse: boolean;
}

/**
 * What a step of the animation shows: per text row the runs of cells, left to right, 23 cells in all (spec of session
 * 2, section 4; the trainer's frames of 2026-12-04, step for step, and the videos). Two bars of three cells start on
 * the middle cell and move outward one cell per step: cell c is covered at step s when s - 3 <= |c - 11| <= s - 1,
 * over all four text rows. The cells the bars have passed show the logo page, the cells they have not reached are dark.
 * Step 15, after the bars, is the logo alone.
 * @param step the step, 1 to 15
 */
export function animationRows(step: number): AnimationRun[][] {
    if (!Number.isInteger(step) || step < 1 || step > BAR_STEPS + 1) {
        throw new Error(`animationRows: no step ${step}`);
    }
    return LOGO_ROWS.map(logo => {
        const runs: AnimationRun[] = [];
        for (let c = 0; c < COLUMNS; c++) {
            const distance = Math.abs(c - MIDDLE);
            const reverse = distance >= step - 3 && distance <= step - 1;
            const ch = reverse || distance > step - 1 ? ' ' : logo[c];
            const last = runs[runs.length - 1];
            if (last !== undefined && last.reverse === reverse) {
                last.text += ch;
            } else {
                runs.push({text: ch, reverse});
            }
        }
        return runs;
    });
}
