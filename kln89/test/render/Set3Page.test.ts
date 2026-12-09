import {describe, expect, it} from 'vitest';
import {flashLooks, mainPage, poweredUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {directTo, waypointAt} from '../harness/navigation';
import {Set3Page} from '../../src/pages/Set3Page';

const SET_BAR = 136;
const BLANK = ' '.repeat(16);
const START = [' Update DB on   ', ' ground only    ', 'Key   E507FB92  ', 'Update pub DB?  '];
const LOAD_TIME = ['Estimated load  ', 'time:      5 min', BLANK, ' Approve?       '];
const NOT_READY = [BLANK, '  Data Loader   ', '   Not Ready    ', BLANK];

/** A powered unit at SET 3: the outer knob three types on to SET 1, the inner knob two pages on */
async function set3Unit(): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit();
    unit.panel.outer(3);
    unit.panel.inner(2);
    await unit.ticks();
    return unit;
}

/** The page area's rows */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** The cells the cursor underlines on the lit tick: `r<row> <first>-<last>`, one entry per run, in the screen's cells (the page area starts at 7) */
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

/** Screen 2 reached: the cursor on Update pub DB?, ENT */
async function toLoadTime(unit: HeadlessUnit): Promise<void> {
    unit.panel.crsr();
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
}

async function toNotReady(unit: HeadlessUnit): Promise<void> {
    await toLoadTime(unit);
    unit.panel.ent();
    await unit.ticks();
}

describe('SET 3', () => {
    it('shows the start: the update on the ground only, the key (the trainer, 2026-12-09, layout; the key is the guide\'s, figure 2-2)', async () => {
        const unit = await set3Unit();
        expect(unit.screen.text()).toEqual([
            '--.-nm|' + START[0],
            '------|' + START[1],
            '   Leg|' + START[2],
            'SET 3 |' + START[3],
        ]);
        expect(unit.screen.pageBarColumn()).toBe(SET_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set3Page);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR puts the cursor on Update pub DB?, dark as a whole on the dark tick (the prompt\'s look, a call: the trainer marked nothing)', async () => {
        const unit = await set3Unit();
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(START);
        expect(await cursorCells(unit)).toEqual(['r3 7-20']);
        expect(looks.dark[3].substring(7, 21)).toBe('BBBBBBBBBBBBBB');
    });

    it('the outer knob counter-clockwise from Update pub DB? reaches Leg (the trainer: Leg is a stop)', async () => {
        const unit = await set3Unit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        await unit.ticks();
        const lit = (await flashLooks(unit)).lit;
        expect(lit[2].substring(3, 6)).toBe('UUU');
        expect(lit[3].substring(7, 21)).not.toContain('U');
    });

    it('ENT on Update pub DB? shows the load time and Approve? with the cursor on it (figure 2-4)', async () => {
        const unit = await set3Unit();
        await toLoadTime(unit);
        expect(page(unit)).toEqual(LOAD_TIME);
        expect(await cursorCells(unit)).toEqual(['r3 8-15']);
    });

    it('ENT on Approve? shows Data Loader Not Ready, centered (2-8 the message; the place is a call), the cursor off', async () => {
        const unit = await set3Unit();
        await toNotReady(unit);
        expect(page(unit)).toEqual(NOT_READY);
        expect(unit.screen.text()[2].substring(0, 6)).toBe('   Leg');
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 3 ');
        expect(await cursorCells(unit)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('CLR steps back from screen 3 to 2 with the cursor on Approve?, to 1 with it on Update pub DB?, then turns it off (2-7)', async () => {
        const unit = await set3Unit();
        await toNotReady(unit);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)).toEqual(LOAD_TIME);
        expect(await cursorCells(unit)).toEqual(['r3 8-15']);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)).toEqual(START);
        expect(await cursorCells(unit)).toEqual(['r3 7-20']);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)).toEqual(START);
        expect(await cursorCells(unit)).toEqual([]);
        //With the cursor off CLR does nothing
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)).toEqual(START);
        //The core ignores the return value of CLR, so only the page itself shows that it says it handled nothing
        expect(mainPage(unit).getPage().clear()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('the page shown again starts at the start (2-7: the update ends when the page is left; the return is a call)', async () => {
        const unit = await set3Unit();
        await toNotReady(unit);
        unit.panel.outer(1);
        await unit.ticks();
        expect(page(unit)).not.toEqual(NOT_READY);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set3Page);
        expect(page(unit)).toEqual(START);
        expect(await cursorCells(unit)).toEqual([]);
    });

    it('navigation goes on: a Direct To set before stays active after Data Loader Not Ready (a call, the load never starts)', async () => {
        const unit = await set3Unit();
        const props = unit.props();
        const here = {lat: 47, lon: 8};
        const target = waypointAt('NTH', {lat: 47.5, lon: 8});
        directTo(props, here, target);
        await unit.ticks();
        await toNotReady(unit);
        await unit.ticks(10);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('NTH');
        expect(page(unit)).toEqual(NOT_READY);
    });
});
