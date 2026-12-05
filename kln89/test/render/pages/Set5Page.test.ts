import {describe, expect, it} from 'vitest';
import {flashLooks, mainPage, powerCycleToFrame, poweredUnit} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage} from '../../harness/waypointPages';
import {Set5Page} from '../../../src/pages/Set5Page';

const SETTING = 'KLN89B.TEST.profile_1.defaultFirstCharacter';

/** A powered unit at SET 5 */
async function set5Unit(options: BootOptions = {}): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit(options);
    await showPage(unit, 'SET', 5);
    await unit.ticks();
    return unit;
}

/** The character of the field, cell 17 of row 3 */
function entry(unit: HeadlessUnit): string {
    return unit.screen.text()[3].charAt(17);
}

/** The characters after each click of the inner knob */
async function turn(unit: HeadlessUnit, direction: 1 | -1, clicks: number): Promise<string> {
    let chars = '';
    for (let i = 0; i < clicks; i++) {
        unit.panel.inner(direction);
        await unit.ticks();
        chars += entry(unit);
    }
    return chars;
}

describe('SET 5', () => {
    it('shows the four rows by the cell', async () => {
        const unit = await set5Unit();
        expect(pageRows(unit)).toEqual([
            'Default First   ',
            ' Character of   ',
            'Wpt Identifier  ',
            '   Entry: A     ',
        ]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 5 ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set5Page);
        expect(unit.errors).toEqual([]);
    });

    it('puts a one-cell cursor on cell 17, whose character flashes and whose underline stays', async () => {
        const unit = await set5Unit();
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.lit[3].substring(7)).toBe('..........U.....');
        expect(looks.dark[3].substring(7)).toBe('..........u.....');
        expect(looks.lit.slice(0, 3).map(row => row.substring(7))).toEqual(['.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
    });

    it('steps A to Z, then 0 to 9 and round again, with no blank, and keeps the cursor at ENT and CLR', async () => {
        const unit = await set5Unit();
        unit.panel.crsr();
        expect(await turn(unit, 1, 36)).toBe('BCDEFGHIJKLMNOPQRSTUVWXYZ0123456789A');
        expect(await turn(unit, -1, 2)).toBe('98');
        unit.panel.ent();
        unit.panel.clr();
        await unit.ticks();
        expect(entry(unit)).toBe('8');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('sets the character at once without ENT, and keeps it over a power cycle', async () => {
        const unit = await set5Unit();
        unit.panel.crsr();
        unit.panel.inner(10); //K
        await unit.ticks();
        expect(unit.storage()[SETTING]).toBe('K');
        unit.panel.crsr();
        await powerCycleToFrame(unit);
        await showPage(unit, 'SET', 5);
        await unit.ticks();
        expect(entry(unit)).toBe('K');
        expect(unit.errors).toEqual([]);
    });

    it('shows a stored digit', async () => {
        const unit = await set5Unit({storage: {[SETTING]: '7'}});
        expect(pageRows(unit)[3]).toBe('   Entry: 7     ');
        unit.panel.crsr();
        expect(await turn(unit, 1, 3)).toBe('89A');
    });
});

describe('SET 5 with a stored value outside the list', () => {
    for (const stored of ['x', '']) {
        it(`shows A for "${stored}", and steps to B`, async () => {
            const unit = await set5Unit({storage: {[SETTING]: stored}});
            expect(pageRows(unit)[3]).toBe('   Entry: A     ');
            unit.panel.crsr();
            expect(await turn(unit, 1, 1)).toBe('B');
            expect(unit.storage()[SETTING]).toBe('B');
            expect(unit.errors).toEqual([]);
        });
    }
});

describe('the SET 5 character on a waypoint page', () => {
    /** SET 5 set to K by the knob, then VOR 1 with the cursor on its first cell */
    async function vorWithK(facilities = testDatabase()): Promise<HeadlessUnit> {
        const unit = await set5Unit({facilities});
        unit.panel.crsr();
        unit.panel.inner(10); //K
        unit.panel.crsr();
        await unit.ticks();
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        unit.panel.crsr();
        return unit;
    }

    const NO_VORS = testDatabase().filter(f => f.icaoStruct.type !== 'V');

    it('opens an empty ident at K clockwise', async () => {
        const unit = await vorWithK(NO_VORS);
        expect(pageRows(unit)[0]).toBe('         ---.-- ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' K       ---.-- ');
        expect(unit.errors).toEqual([]);
    });

    it('opens an empty ident at J counter-clockwise', async () => {
        const unit = await vorWithK(NO_VORS);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' J       ---.-- ');
        expect(unit.errors).toEqual([]);
    });

    it('opens an empty ident at a digit set, and at the digit before it counter-clockwise', async () => {
        for (const [direction, expected] of [[1, '7'], [-1, '6']] as const) {
            const {unit} = await poweredUnit({facilities: NO_VORS, storage: {[SETTING]: '7'}});
            await showPage(unit, 'VOR', 1);
            unit.panel.crsr();
            unit.panel.inner(direction);
            await unit.ticks();
            expect(pageRows(unit)[0]).toBe(` ${expected}       ---.-- `);
            expect(unit.errors).toEqual([]);
        }
    });

    it('steps from the character of an ident shown', async () => {
        const unit = await vorWithK();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' C       ---.-- ');
        expect(unit.errors).toEqual([]);
    });

    it('sets the character of a key at once and keeps the cursor; a blank and a key twice are handled (keyboard)', async () => {
        const unit = await set5Unit();
        unit.panel.crsr();
        await unit.ticks();
        const cursor = mainPage(unit).getPage().cursorController;
        expect(cursor.keyboard('K')).toBe(true);
        await unit.ticks();
        expect(entry(unit)).toBe('K');
        expect(unit.storage()[SETTING]).toBe('K');
        expect(cursor.keyboard('K')).toBe(true);
        expect(cursor.keyboard('7')).toBe(true);
        await unit.ticks();
        expect(entry(unit)).toBe('7');
        expect(cursor.keyboard(' ')).toBe(false);
        await unit.ticks();
        expect(entry(unit)).toBe('7');
        expect(unit.screen.mask()[3].charAt(17)).toMatch(/[Uu]/);
    });
});
