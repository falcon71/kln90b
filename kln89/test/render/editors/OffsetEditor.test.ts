import {describe, expect, it} from 'vitest';
import {editorsUnit, flashLooks} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';

// The offset editor of the test page in cells 0 to 5 of row 3, +00:00 at the start

const REST = '.'.repeat(17);
const BLANKS = ' '.repeat(17);

/** Row 3 of one flash cycle: its text, its lit mask and its dark mask */
async function row3(unit: HeadlessUnit): Promise<[string, string, string]> {
    const looks = await flashLooks(unit);
    return [looks.text[3], looks.lit[3], looks.dark[3]];
}

/** The editors' test page with the cursor on the offset */
async function onOffset(): Promise<ReturnType<typeof editorsUnit>> {
    const result = await editorsUnit();
    result.unit.panel.outer(5);
    await result.unit.ticks();
    return result;
}

function offset(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

describe('the offset editor', () => {
    it('is underlined as a whole while closed with the cursor', async () => {
        const {unit} = await onOffset();
        expect(await row3(unit)).toEqual(['+00:00' + BLANKS, 'UUUUUU' + REST, 'uuuuuu' + REST]);
    });

    it('opens with + in reverse video in both directions, also from a negative offset', async () => {
        const {unit, page} = await onOffset();
        page.offset = -210;
        await unit.ticks();
        expect(offset(unit)).toBe('-03:30');
        unit.panel.inner(-1);
        expect(await row3(unit)).toEqual(['+__:__' + BLANKS, 'IUUUUU' + REST, 'Buuuuu' + REST]);
        unit.panel.clr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(offset(unit)).toBe('+__:__');
        unit.panel.inner(1);
        await unit.ticks();
        expect(offset(unit)).toBe('-__:__');
    });

    it('steps the hours as one value from 00 to 12, wrapping, with 12 on the first counterclockwise click', async () => {
        const {unit} = await onOffset();
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        expect(await row3(unit)).toEqual(['+12:__' + BLANKS, 'UIIUUU' + REST, 'uBBuuu' + REST]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(offset(unit)).toBe('+00:__');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(offset(unit)).toBe('+12:__');
    });

    it('toggles the minutes between 00 and 30', async () => {
        const {unit} = await onOffset();
        unit.panel.inner(1);
        unit.panel.outer(2);
        unit.panel.inner(1);
        expect(await row3(unit)).toEqual(['+__:00' + BLANKS, 'UUUUII' + REST, 'uuuuBB' + REST]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(offset(unit)).toBe('+__:30');
        unit.panel.inner(1);
        await unit.ticks();
        expect(offset(unit)).toBe('+__:00');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(offset(unit)).toBe('+__:30');
    });

    it('stops the outer knob at the sign and at the minutes', async () => {
        const {unit} = await onOffset();
        unit.panel.inner(1);
        unit.panel.outer(-1);
        expect((await row3(unit))[1]).toBe('IUUUUU' + REST);
        unit.panel.outer(5);
        expect((await row3(unit))[1]).toBe('UUUUII' + REST);
    });

    it('accepts -10:30 as -630 minutes', async () => {
        const {unit, page} = await onOffset();
        unit.panel.inner(2);
        unit.panel.outer(1);
        unit.panel.inner(11);
        unit.panel.outer(1);
        unit.panel.inner(2);
        unit.panel.ent();
        await unit.ticks();
        expect(page.offset).toBe(-630);
        expect(offset(unit)).toBe('-10:30');
    });

    it('takes the parts not touched as 00, also after the minus sign, which gives 0 and not -0', async () => {
        const {unit, page} = await onOffset();
        page.offset = 90;
        unit.panel.inner(2);
        unit.panel.ent();
        await unit.ticks();
        expect(Object.is(page.offset, 0)).toBe(true);
        expect(offset(unit)).toBe('+00:00');
    });

    it('brings the old offset back with CLR', async () => {
        const {unit, page} = await onOffset();
        page.offset = 330;
        unit.panel.inner(2);
        unit.panel.clr();
        expect(await row3(unit)).toEqual(['+05:30' + BLANKS, 'UUUUUU' + REST, 'uuuuuu' + REST]);
        expect(page.offset).toBe(330);
    });
});
