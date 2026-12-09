import {describe, expect, it} from 'vitest';
import {flashLooks, mainPage, poweredUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {Set9Page} from '../../src/pages/Set9Page';

const KEY = 'KLN89.TEST.profile_1.';
const INSTALLED = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output></Instrument></PlaneHTMLConfig>';
const DOTS = '.'.repeat(23);
const SET_BAR = 136;
const PLUS_MINUS = '\u00B1';

/** A powered unit at SET 9: the outer knob three types on to SET 1, the inner knob eight pages on. Alerting installed by default */
async function set9Unit(storage: Record<string, unknown> = {}, installed: boolean = true): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit(installed ? {storage, panelXml: INSTALLED} : {storage});
    unit.panel.outer(3);
    unit.panel.inner(8);
    await unit.ticks();
    return unit;
}

/** The page area's rows */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** The cells the cursor underlines on the lit tick: `r<row> <first>-<last>`, one entry per run, in the page area's cells */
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

/** The text of one row of the page area after each click of the inner knob in the given direction */
async function turn(unit: HeadlessUnit, row: number, direction: number, clicks: number): Promise<string[]> {
    const texts: string[] = [];
    for (let i = 0; i < clicks; i++) {
        unit.panel.inner(direction);
        await unit.ticks();
        texts.push(page(unit)[row]);
    }
    return texts;
}

describe('SET 9', () => {
    it('shows Altitude and Alert OFF with nothing below', async () => {
        const unit = await set9Unit();
        expect(unit.screen.text()).toEqual([
            '--.-nm|   Altitude     ',
            '------| Alert: OFF     ',
            '   Leg|                ',
            'SET 9 |                ',
        ]);
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(SET_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set9Page);
        expect(unit.errors).toEqual([]);
    });

    it('shows Warn and Volume with Alert ON', async () => {
        const unit = await set9Unit({[KEY + 'altAlertEnabled']: true});
        expect(page(unit)).toEqual([
            '   Altitude     ',
            ' Alert: ON      ',
            ` Warn: ${PLUS_MINUS}300ft   `,
            ' Volume: 99     ',
        ]);
    });

    it('walks the cursor Leg, Alert, Warn, Volume, underlining the cells of each value, stopping at both ends', async () => {
        const unit = await set9Unit({[KEY + 'altAlertEnabled']: true});
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [1, 1, 1, -1, -1, -1, -1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([
            ['r1 15-17'], ['r2 15-17'], ['r3 16-17'], ['r3 16-17'], ['r2 15-17'], ['r1 15-17'], ['r2 3-5'], ['r2 3-5'],
        ]);
    });

    it('toggles Alert both ways at once and shows or hides the two rows', async () => {
        const unit = await set9Unit();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)).toEqual(['   Altitude     ', ' Alert: ON      ', ` Warn: ${PLUS_MINUS}300ft   `, ' Volume: 99     ']);
        expect(unit.props().userSettings.getSetting('altAlertEnabled').get()).toBe(true);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)).toEqual(['   Altitude     ', ' Alert: OFF     ', ' '.repeat(16), ' '.repeat(16)]);
        expect(unit.props().userSettings.getSetting('altAlertEnabled').get()).toBe(false);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[1]).toBe(' Alert: ON      ');
    });

    it('has no Warn or Volume stop while Alert is OFF', async () => {
        const unit = await set9Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r1 15-17']);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r1 15-17']);
        // Turned ON with the cursor on Alert, the next stop is Warn
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r2 15-17']);
    });

    it('steps Warn by 100 ft from 200 to 900, wrapping both ways, and keeps feet', async () => {
        const unit = await set9Unit({[KEY + 'altAlertEnabled']: true, [KEY + 'altAlertWarn']: 900});
        unit.panel.crsr();
        unit.panel.outer(1);
        expect(await turn(unit, 2, 1, 2)).toEqual([` Warn: ${PLUS_MINUS}200ft   `, ` Warn: ${PLUS_MINUS}300ft   `]);
        expect(unit.props().userSettings.getSetting('altAlertWarn').get()).toBe(300);
        expect(await turn(unit, 2, -1, 2)).toEqual([` Warn: ${PLUS_MINUS}200ft   `, ` Warn: ${PLUS_MINUS}900ft   `]);
        expect(unit.props().userSettings.getSetting('altAlertWarn').get()).toBe(900);
    });

    it('steps Volume from 00 to 99, wrapping both ways', async () => {
        const unit = await set9Unit({[KEY + 'altAlertEnabled']: true});
        unit.panel.crsr();
        unit.panel.outer(2);
        expect(await turn(unit, 3, 1, 3)).toEqual([' Volume: 00     ', ' Volume: 01     ', ' Volume: 02     ']);
        expect(await turn(unit, 3, -1, 3)).toEqual([' Volume: 01     ', ' Volume: 00     ', ' Volume: 99     ']);
        expect(unit.props().userSettings.getSetting('altAlertVolume').get()).toBe(99);
    });

    it('does nothing on ENT and CLR', async () => {
        const unit = await set9Unit({[KEY + 'altAlertEnabled']: true});
        unit.panel.crsr();
        await unit.ticks();
        for (let stop = 0; stop < 3; stop++) {
            const before = unit.screen.text();
            unit.panel.ent();
            await unit.ticks();
            unit.panel.clr();
            await unit.ticks();
            expect(unit.screen.text()).toEqual(before);
            unit.panel.outer(1);
            await unit.ticks();
        }
        expect(unit.props().userSettings.getSetting('altAlertEnabled').get()).toBe(true);
        expect(unit.props().userSettings.getSetting('altAlertWarn').get()).toBe(300);
        expect(unit.props().userSettings.getSetting('altAlertVolume').get()).toBe(99);
    });

    it('shows Warn in meters by SET 8 from 60 to 270 by 10, stores the feet and never stalls', async () => {
        const unit = await set9Unit({[KEY + 'altAlertEnabled']: true, [KEY + 'altitudeUnit']: 'm'});
        expect(page(unit)[2]).toBe(` Warn: ${PLUS_MINUS} 90m    `);
        unit.panel.crsr();
        unit.panel.outer(1);
        const shown: string[] = [];
        for (let i = 0; i < 4; i++) {
            shown.push((await turn(unit, 2, -1, 1))[0]);
        }
        expect(shown).toEqual([
            ` Warn: ${PLUS_MINUS} 80m    `, ` Warn: ${PLUS_MINUS} 70m    `, ` Warn: ${PLUS_MINUS} 60m    `, ` Warn: ${PLUS_MINUS}270m    `,
        ]);
        expect(unit.props().userSettings.getSetting('altAlertWarn').get()).toBe(886);
        expect(await turn(unit, 2, 1, 1)).toEqual([` Warn: ${PLUS_MINUS} 60m    `]);
        expect(unit.props().userSettings.getSetting('altAlertWarn').get()).toBe(197);
        // Every step of the range moves the value, none repeats
        const all: string[] = [];
        for (let i = 0; i < 22; i++) {
            all.push((await turn(unit, 2, 1, 1))[0]);
        }
        expect(new Set(all).size).toBe(22);
        expect(all[0]).toBe(` Warn: ${PLUS_MINUS} 70m    `);
        expect(all[20]).toBe(` Warn: ${PLUS_MINUS}270m    `);
        expect(all[21]).toBe(` Warn: ${PLUS_MINUS} 60m    `);
    });

    it('shows Feature Disabled without the panel key, with the cursor on Leg only and the settings untouched', async () => {
        const unit = await set9Unit({[KEY + 'altAlertEnabled']: true}, false);
        expect(page(unit)).toEqual(['   Altitude     ', '   Alert        ', 'Feature Disabled', ' '.repeat(16)]);
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        expect(unit.props().userSettings.getSetting('altAlertEnabled').get()).toBe(true);
        expect(unit.props().userSettings.getSetting('altAlertVolume').get()).toBe(99);
    });
});
