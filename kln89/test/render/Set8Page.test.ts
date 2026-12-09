import {describe, expect, it} from 'vitest';
import {flashLooks, mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {PageProps} from '../../src/pages/Page';
import {Set8Page} from '../../src/pages/Set8Page';

const KEY = 'KLN89.TEST.profile_1.';
/** The glyph k/h of two cells */
const KPH = '\uE072\uE073';
const DOTS = '.'.repeat(23);
/** The dot column of the page bar over SET */
const SET_BAR = 136;

/** Boots a powered unit at NAV 1 and turns the knobs as a pilot does to SET 8 */
async function set8Unit(storage: Record<string, unknown> = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({storage});
    await toSet8(unit);
    return {unit, props};
}

/** From the frame at NAV 1 to SET 8: the outer knob three types on to SET 1, the inner knob seven pages on */
async function toSet8(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(3);
    unit.panel.inner(7);
    await unit.ticks();
}

/** The page area's rows */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** The cells the cursor underlines on the lit tick: `r<row> <first>-<last>`, one entry per run */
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

describe('SET 8', () => {
    it('shows the three units', async () => {
        const {unit} = await set8Unit();
        expect(unit.screen.text()).toEqual([
            '--.-nm|   SET UNITS:   ',
            '------|Baro    : "     ',
            '   Leg|Alt-APT : ft    ',
            'SET 8 |Dist-Vel: nm-kt ',
        ]);
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(SET_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set8Page);
        expect(unit.errors).toEqual([]);
    });

    it('puts the cursor on Baro, two cells wide for ", and walks the three units and Leg before them, stopping at both ends', async () => {
        const {unit} = await set8Unit();
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.lit[1]).toBe('.................UU....');
        expect(looks.dark[1]).toBe('.................uu....');
        expect(looks.text[3]).toBe('*CRSR*|Dist-Vel: nm-kt ');
        const cells: string[][] = [];
        for (const direction of [1, 1, 1, -1, -1, -1, -1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        // Counter-clockwise from Baro to Leg, the mode field of the frame (design of session 13, section 8.3)
        expect(cells).toEqual([['r2 17-18'], ['r3 17-21'], ['r3 17-21'], ['r2 17-18'], ['r1 17-18'], ['r2 3-5'], ['r2 3-5']]);
    });

    it('steps the barometer unit by the inner knob, wrapping both ways', async () => {
        const {unit} = await set8Unit();
        unit.panel.crsr();
        expect(await turn(unit, 1, 1, 3)).toEqual(['Baro    : mB    ', 'Baro    : hP    ', 'Baro    : "     ']);
        expect(await turn(unit, 1, -1, 2)).toEqual(['Baro    : hP    ', 'Baro    : mB    ']);
    });

    it('steps the altitude unit, two cells wide also for m, wrapping both ways', async () => {
        const {unit} = await set8Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        expect(await turn(unit, 2, 1, 2)).toEqual(['Alt-APT : m     ', 'Alt-APT : ft    ']);
        expect(await turn(unit, 2, -1, 1)).toEqual(['Alt-APT : m     ']);
        expect(await cursorCells(unit)).toEqual(['r2 17-18']);
    });

    it('steps the distance and speed unit between nm-kt and km-k/h, five cells wide, wrapping both ways', async () => {
        const {unit} = await set8Unit();
        unit.panel.crsr();
        unit.panel.outer(2);
        expect(await turn(unit, 3, 1, 2)).toEqual([`Dist-Vel: km-${KPH} `, 'Dist-Vel: nm-kt ']);
        expect(await turn(unit, 3, -1, 1)).toEqual([`Dist-Vel: km-${KPH} `]);
        expect(await cursorCells(unit)).toEqual(['r3 17-21']);
    });

    it('changes the setting at once, without ENT, and ENT and CLR do nothing', async () => {
        const {unit, props} = await set8Unit();
        unit.panel.crsr();
        unit.panel.inner(1);
        expect(props.userSettings.getSetting('baroUnit').get()).toBe('mB');
        const looks = await flashLooks(unit);
        expect(looks.text[2]).toBe('   Leg|Alt-APT : ft    ');
        expect(looks.dark[2].substring(0, 6)).toBe('......');
        unit.panel.ent();
        unit.panel.clr();
        expect(await cursorCells(unit)).toEqual(['r1 17-18']);
        expect(page(unit)[1]).toBe('Baro    : mB    ');
        expect(props.userSettings.getSetting('baroUnit').get()).toBe('mB');
        expect(unit.errors).toEqual([]);
    });

    it('shows the distance of the status column in km from the next tick', async () => {
        const {unit} = await set8Unit();
        unit.panel.crsr();
        unit.panel.outer(2);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe('--.-km|   SET UNITS:   ');
    });

    it('keeps the three units over a power cycle', async () => {
        const {unit} = await set8Unit();
        unit.panel.crsr();
        unit.panel.inner(2);
        unit.panel.outer(1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(1);
        await powerCycleToFrame(unit);
        await toSet8(unit);
        expect(page(unit)).toEqual(['   SET UNITS:   ', 'Baro    : hP    ', 'Alt-APT : m     ', `Dist-Vel: km-${KPH} `]);
        expect(unit.screen.text()[0]).toBe('--.-km|   SET UNITS:   ');
        const storage = unit.storage();
        expect([storage[KEY + 'baroUnit'], storage[KEY + 'altitudeUnit'], storage[KEY + 'distanceUnit']]).toEqual(['hP', 'm', 'km']);
    });

    it('shows a stored unit outside the lists as the default', async () => {
        const {unit} = await set8Unit({[KEY + 'baroUnit']: 'mmHg', [KEY + 'altitudeUnit']: 'yd', [KEY + 'distanceUnit']: 'mi'});
        expect(page(unit).slice(1)).toEqual(['Baro    : "     ', 'Alt-APT : ft    ', 'Dist-Vel: nm-kt ']);
    });

    it('chooses a unit by the key of its first character, at once, and the cursor stays (keyboard)', async () => {
        const {unit, props} = await set8Unit();
        unit.panel.crsr();
        await unit.ticks();
        const cursor = mainPage(unit).getPage().cursorController;
        expect(cursor.keyboard('H')).toBe(true);
        await unit.ticks();
        expect(page(unit)[1]).toBe('Baro    : hP    ');
        expect(props.userSettings.getSetting('baroUnit').get()).toBe('hP');
        expect(cursor.keyboard('M')).toBe(true);
        await unit.ticks();
        expect(page(unit)[1]).toBe('Baro    : mB    ');
        expect(await cursorCells(unit)).toEqual(['r1 17-18']);
        unit.panel.outer(2);
        expect(cursor.keyboard('K')).toBe(true);
        await unit.ticks();
        expect(page(unit)[3]).toBe(`Dist-Vel: km-${KPH} `);
        expect(props.userSettings.getSetting('distanceUnit').get()).toBe('km');
    });

    it('refuses a key no unit starts with: the unit stays (keyboard)', async () => {
        const {unit, props} = await set8Unit();
        unit.panel.crsr();
        const cursor = mainPage(unit).getPage().cursorController;
        expect(cursor.keyboard('X')).toBe(false);
        expect(cursor.keyboard('1')).toBe(false);
        await unit.ticks();
        expect(page(unit)[1]).toBe('Baro    : "     ');
        expect(props.userSettings.getSetting('baroUnit').get()).toBe('inHg');
        expect(await cursorCells(unit)).toEqual(['r1 17-18']);
    });
});
