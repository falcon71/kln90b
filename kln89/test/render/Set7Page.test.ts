import {describe, expect, it} from 'vitest';
import {flashLooks, mainPage, poweredUnit, powerCycleToFrame} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {Set7Page} from '../../src/pages/Set7Page';

const KEY = 'KLN89.TEST.profile_1.';
const DOTS = '.'.repeat(23);
const SET_BAR = 136;
const PLUS_MINUS = '\u00B1';

/** A powered unit at SET 7: the outer knob three types on to SET 1, the inner knob six pages on */
async function set7Unit(storage: Record<string, unknown> = {}): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit({storage});
    unit.panel.outer(3);
    unit.panel.inner(6);
    await unit.ticks();
    return unit;
}

/** The page area's rows */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** The cells the cursor underlines on the lit tick: `r<row> <first>-<last>`, one entry per run, in the cells of the whole screen */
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

/** Row 2 of the page area after each click of the inner knob in the given direction */
async function turn(unit: HeadlessUnit, direction: number, clicks: number): Promise<string[]> {
    const texts: string[] = [];
    for (let i = 0; i < clicks; i++) {
        unit.panel.inner(direction);
        await unit.ticks();
        texts.push(page(unit)[2]);
    }
    return texts;
}

const buffer = (unit: HeadlessUnit) => unit.props().userSettings.getSetting('airspaceAlertBuffer').get();
const row = (digits: string, unit: string = 'ft') => `Buffer:${PLUS_MINUS}${digits}${unit}`.padEnd(16, ' ');

describe('SET 7', () => {
    it('shows ENABLED and the buffer by default', async () => {
        const unit = await set7Unit();
        expect(unit.screen.text()).toEqual([
            '--.-nm|   SUA ALERT    ',
            '------|    ENABLED     ',
            `   Leg|${row('00500')}`,
            'SET 7 |                ',
        ]);
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(SET_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set7Page);
        expect(unit.errors).toEqual([]);
    });

    it('shows DISABLED with the buffer row blank', async () => {
        const unit = await set7Unit({[KEY + 'airspaceAlertEnabled']: false});
        expect(page(unit)).toEqual(['   SUA ALERT    ', '    DISABLED    ', ' '.repeat(16), ' '.repeat(16)]);
    });

    it('walks the cursor Leg, the switch, the buffer, underlining the cells of each, stopping at both ends', async () => {
        const unit = await set7Unit();
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [1, 1, 1, -1, -1, -1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([
            ['r1 11-18'], ['r2 15-19'], ['r2 15-19'], ['r2 15-19'], ['r1 11-18'], ['r2 3-5'], ['r2 3-5'],
        ]);
    });

    it('toggles the switch both ways at once and shows or hides the buffer', async () => {
        const unit = await set7Unit();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)).toEqual(['   SUA ALERT    ', '    DISABLED    ', ' '.repeat(16), ' '.repeat(16)]);
        expect(unit.props().userSettings.getSetting('airspaceAlertEnabled').get()).toBe(false);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[1]).toBe('    ENABLED     ');
        expect(page(unit)[2]).toBe(row('00500'));
        expect(unit.props().userSettings.getSetting('airspaceAlertEnabled').get()).toBe(true);
    });

    it('hides the buffer while disabled: no stop for it', async () => {
        const unit = await set7Unit({[KEY + 'airspaceAlertEnabled']: false});
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r1 11-18']);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r1 11-18']);
        // Enabled with the cursor on the switch, the next stop is the buffer
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r2 15-19']);
    });

    it('steps the buffer by 100 ft, wrapping from 0 to 99900', async () => {
        const unit = await set7Unit();
        unit.panel.crsr();
        unit.panel.outer(2);
        expect(await turn(unit, 1, 1)).toEqual([row('00600')]);
        expect(buffer(unit)).toBe(600);
        expect(await turn(unit, -1, 7)).toEqual([
            row('00500'), row('00400'), row('00300'), row('00200'), row('00100'), row('00000'), row('99900'),
        ]);
        expect(buffer(unit)).toBe(99900);
        expect(await turn(unit, 1, 1)).toEqual([row('00000')]);
        expect(buffer(unit)).toBe(0);
    });

    it('steps the buffer by 10 m in meters, wrapping at 30440, and stores feet', async () => {
        const unit = await set7Unit({[KEY + 'altitudeUnit']: 'm'});
        expect(page(unit)[2]).toBe(row('00150', 'm'));
        unit.panel.crsr();
        unit.panel.outer(2);
        expect(await turn(unit, 1, 2)).toEqual([row('00160', 'm'), row('00170', 'm')]);
        expect(buffer(unit)).toBe(558);
        // 0 m counter-clockwise gives the top of the range
        const up = await turn(unit, -1, 18);
        expect(up[16]).toBe(row('00000', 'm'));
        expect(up[17]).toBe(row('30440', 'm'));
        expect(buffer(unit)).toBe(99869);
        expect(await turn(unit, 1, 1)).toEqual([row('00000', 'm')]);
        expect(buffer(unit)).toBe(0);
    });

    it('steps a buffer off the hundred grid to the next hundred in the direction', async () => {
        const unit = await set7Unit({[KEY + 'altitudeUnit']: 'm'});
        unit.panel.crsr();
        unit.panel.outer(2);
        await turn(unit, 1, 2);
        expect(buffer(unit)).toBe(558);
        unit.props().userSettings.getSetting('altitudeUnit').set('ft');
        await unit.ticks();
        expect(page(unit)[2]).toBe(row('00558'));
        expect(await turn(unit, 1, 1)).toEqual([row('00600')]);
        unit.props().userSettings.getSetting('airspaceAlertBuffer').set(558);
        expect(await turn(unit, -1, 1)).toEqual([row('00500')]);
        expect(buffer(unit)).toBe(500);
    });

    it('does nothing on ENT and CLR', async () => {
        const unit = await set7Unit();
        unit.panel.crsr();
        await unit.ticks();
        for (let stop = 0; stop < 2; stop++) {
            const before = unit.screen.text();
            unit.panel.ent();
            await unit.ticks();
            unit.panel.clr();
            await unit.ticks();
            expect(unit.screen.text()).toEqual(before);
            unit.panel.outer(1);
            await unit.ticks();
        }
        expect(unit.props().userSettings.getSetting('airspaceAlertEnabled').get()).toBe(true);
        expect(buffer(unit)).toBe(500);
    });

    it('keeps the switch and the buffer over a power cycle', async () => {
        const unit = await set7Unit({[KEY + 'airspaceAlertEnabled']: false, [KEY + 'airspaceAlertBuffer']: 700});
        expect(unit.props().userSettings.getSetting('airspaceAlertEnabled').get()).toBe(false);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.outer(1);
        unit.panel.inner(2);
        await unit.ticks();
        await powerCycleToFrame(unit);
        expect(unit.props().userSettings.getSetting('airspaceAlertEnabled').get()).toBe(true);
        expect(buffer(unit)).toBe(900);
    });
});
