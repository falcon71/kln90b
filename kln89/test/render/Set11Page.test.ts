import {describe, expect, it} from 'vitest';
import {flashLooks, mainPage, poweredUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {Set11Page} from '../../src/pages/Set11Page';

const KEY = 'KLN89.TEST.profile_1.';
const DOTS = '.'.repeat(23);
const SET_BAR = 136;

/** A powered unit at SET 11: the outer knob three types on to SET 1, the inner knob ten pages on */
async function set11Unit(storage: Record<string, unknown> = {}): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit({storage});
    unit.panel.outer(3);
    unit.panel.inner(10);
    await unit.ticks();
    return unit;
}

/** The page area's rows */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** The cells the cursor underlines on the lit tick, `r<row> <first>-<last>`, in the page area's cells */
async function cursorCells(unit: HeadlessUnit): Promise<string[]> {
    const lit = (await flashLooks(unit)).lit;
    const runs: string[] = [];
    lit.forEach((row, index) => {
        for (const match of row.matchAll(/U+/g)) {
            runs.push(`r${index} ${match.index}-${match.index! + match[0].length - 1}`);
        }
    });
    return runs;
}

describe('SET 11', () => {
    // Source: 3-9 and figures 3-25 and 3-26 for the texts; the trainer (2026-12-09) for the step 4 and `Default`
    it('shows the title and the step 4 with Default', async () => {
        const unit = await set11Unit();
        expect(unit.screen.text()).toEqual([
            '--.-nm|  MIN DISPLAY   ',
            '------| BRIGHTNESS ADJ ',
            '   Leg|                ',
            'SET 11|      4 Default ',
        ]);
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(SET_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set11Page);
        expect(unit.errors).toEqual([]);
    });

    // Source: the trainer (2026-12-09): the cursor lands on the digit
    it('puts the cursor on the digit, after Leg', async () => {
        const unit = await set11Unit();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r3 13-13']);
        unit.panel.outer(-1);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
    });

    // Source: the trainer (2026-12-09): at once, Default only at 4, no wrap
    it('steps the digit at once, drops Default off 4, and stops at 9 and at 0', async () => {
        const unit = await set11Unit();
        const settings = unit.props().userSettings;
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[3]).toBe('      5         ');
        expect(settings.getSetting('minBrightness').get()).toBe(5);
        for (let i = 0; i < 8; i++) {
            unit.panel.inner(1);
        }
        await unit.ticks();
        expect(page(unit)[3]).toBe('      9         ');
        unit.panel.inner(-1);
        for (let i = 0; i < 12; i++) {
            unit.panel.inner(-1);
        }
        await unit.ticks();
        expect(page(unit)[3]).toBe('      0         ');
        expect(settings.getSetting('minBrightness').get()).toBe(0);
        for (let i = 0; i < 4; i++) {
            unit.panel.inner(1);
        }
        await unit.ticks();
        expect(page(unit)[3]).toBe('      4 Default ');
    });

    // Source: the trainer (2026-12-09): the setting is kept over a relaunch
    it('shows a stored step', async () => {
        const unit = await set11Unit({[KEY + 'minBrightness']: 7});
        expect(page(unit)[3]).toBe('      7         ');
    });
});
