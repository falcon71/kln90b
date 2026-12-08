import {describe, expect, it} from 'vitest';
import {flashLooks, mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {pageRows, showPage} from '../harness/waypointPages';
import {PageProps} from '../../src/pages/Page';
import {Set4Page} from '../../src/pages/Set4Page';

/*
 * SET 4, turn anticipation (KLN 89 4-10, figures 4-36 and 4-37; the KLN 89 trainer, SET 4 read in both states in the
 * screen logs of 2026-10-20, docs/kln89-trainer-data/2026-10-20/q2b.csv and run120.csv).
 */

const SETTING = 'KLN89.TEST.profile_1.turnAnticipation';

const ENABLED_ROWS = [
    '     TURN       ',
    ' ANTICIPATION   ',
    '   ENABLED      ',
    '                ',
];

/** A powered unit at SET 4 */
async function set4Unit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit(options);
    await showPage(booted.unit, 'SET', 4);
    await booted.unit.ticks();
    return booted;
}

function anticipation(props: PageProps): boolean {
    return props.userSettings.getSetting('turnAnticipation').get();
}

describe('SET 4', () => {
    it('shows Enabled by default', async () => {
        const {unit, props} = await set4Unit();
        expect(pageRows(unit)).toEqual(ENABLED_ROWS);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 4 ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set4Page);
        expect(anticipation(props)).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('puts the cursor on the select, eight cells from cell 10, whose characters flash and whose underline stays', async () => {
        const {unit} = await set4Unit();
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.lit[2].substring(7)).toBe('...UUUUUUUU.....');
        expect(looks.dark[2].substring(7)).toBe('...uuuuuuuu.....');
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
    });

    it('the inner knob on the select sets Disabled and the engine stops anticipating', async () => {
        const {unit, props} = await set4Unit();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('   DISABLED     ');
        //The engine reads this setting (NavCalculator)
        expect(props.userSettings.getSetting('turnAnticipation').get()).toBe(false);
        expect(unit.storage()[SETTING]).toBe(false);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('   ENABLED      ');
        expect(anticipation(props)).toBe(true);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('   DISABLED     ');
        expect(anticipation(props)).toBe(false);
        unit.panel.ent();
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('   DISABLED     ');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('kept over a power cycle', async () => {
        const {unit, props} = await set4Unit();
        unit.panel.crsr();
        unit.panel.inner(1);
        unit.panel.crsr();
        await unit.ticks();
        await powerCycleToFrame(unit);
        await showPage(unit, 'SET', 4);
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('   DISABLED     ');
        expect(anticipation(props)).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('shows a stored Disabled', async () => {
        const {unit, props} = await set4Unit({storage: {[SETTING]: false}});
        expect(pageRows(unit)[2]).toBe('   DISABLED     ');
        expect(anticipation(props)).toBe(false);
    });

    it('keyboard mode: D chooses Disabled and E Enabled, at once; another key does nothing', async () => {
        const {unit, props} = await set4Unit();
        unit.panel.crsr();
        await unit.ticks();
        const cursor = mainPage(unit).getPage().cursorController;
        expect(cursor.keyboard('D')).toBe(true);
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('   DISABLED     ');
        expect(anticipation(props)).toBe(false);
        expect(cursor.keyboard('X')).toBe(false);
        expect(cursor.keyboard('E')).toBe(true);
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('   ENABLED      ');
        expect(anticipation(props)).toBe(true);
        expect(unit.errors).toEqual([]);
    });
});
