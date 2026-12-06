import {describe, expect, it} from 'vitest';
import {editorsUnit, flashLooks} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';

// The latitude editor of the test page in cells 0 to 10 of row 1, N 42\u00B056.92' at the start

const D = String.fromCharCode(0xB0);
const REST = '.'.repeat(12);
const BLANKS = ' '.repeat(12);

/** Row 1 of one flash cycle: its text, its lit mask and its dark mask */
async function row1(unit: HeadlessUnit): Promise<[string, string, string]> {
    const looks = await flashLooks(unit);
    return [looks.text[1], looks.lit[1], looks.dark[1]];
}

/** The editors' test page with the cursor on the latitude */
async function onLatitude(): Promise<ReturnType<typeof editorsUnit>> {
    const result = await editorsUnit();
    result.unit.panel.outer(3);
    await result.unit.ticks();
    return result;
}

function latitude(unit: HeadlessUnit): string {
    return unit.screen.text()[1].substring(0, 11);
}

describe('the latitude editor', () => {
    it('shows degrees and minutes, underlined as a whole while closed with the cursor', async () => {
        const {unit} = await onLatitude();
        expect(await row1(unit)).toEqual(['N 42\u00B056.92\'' + BLANKS, 'UUUUUUUUUUU' + REST, 'uuuuuuuuuuu' + REST]);
    });

    it('opens with N in reverse video and underscores, clockwise and counterclockwise', async () => {
        const {unit} = await onLatitude();
        unit.panel.inner(1);
        expect(await row1(unit)).toEqual(['N __\u00B0__.__\'' + BLANKS, 'IUUUUUUUUUU' + REST, 'Buuuuuuuuuu' + REST]);
        unit.panel.clr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(latitude(unit)).toBe('N __\u00B0__.__\'');
    });

    it('shows the template of underscores without a value, underlined as a whole with the cursor', async () => {
        const {unit, page} = await onLatitude();
        page.latitude = null;
        expect(await row1(unit)).toEqual(["_ __" + D + "__.__'" + BLANKS, 'UUUUUUUUUUU' + REST, 'uuuuuuuuuuu' + REST]);
    });

    it('enters a latitude over the template, and CLR brings the template back', async () => {
        const {unit, page} = await onLatitude();
        page.latitude = null;
        unit.panel.inner(1);
        await unit.ticks();
        expect(latitude(unit)).toBe("N __" + D + "__.__'");
        unit.panel.clr();
        await unit.ticks();
        expect(latitude(unit)).toBe("_ __" + D + "__.__'");
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(5);
        unit.panel.ent();
        await unit.ticks();
        expect(page.latitude).toBe(40);
    });

    it('opens with N also from a latitude in the south', async () => {
        const {unit, page} = await onLatitude();
        page.latitude = -12.5;
        await unit.ticks();
        expect(latitude(unit)).toBe('S 12\u00B030.00\'');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(latitude(unit)).toBe('N __\u00B0__.__\'');
    });

    it('toggles the hemisphere in both directions', async () => {
        const {unit} = await onLatitude();
        unit.panel.inner(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(latitude(unit)).toBe('S __\u00B0__.__\'');
        unit.panel.inner(1);
        await unit.ticks();
        expect(latitude(unit)).toBe('N __\u00B0__.__\'');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(latitude(unit)).toBe('S __\u00B0__.__\'');
    });

    it('steps the tens of the degrees from 0 to 8 only, wrapping, with 8 on the first counterclockwise click', async () => {
        const {unit} = await onLatitude();
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        expect(await row1(unit)).toEqual(['N 8_\u00B0__.__\'' + BLANKS, 'UUIUUUUUUUU' + REST, 'uuBuuuuuuuu' + REST]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(latitude(unit)).toBe('N 0_\u00B0__.__\'');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(latitude(unit)).toBe('N 8_\u00B0__.__\'');
    });

    it('steps the minute digits: tens 0 to 5, the others 0 to 9, each wrapping', async () => {
        const {unit} = await onLatitude();
        unit.panel.inner(1);
        unit.panel.outer(3);
        unit.panel.inner(-1);
        expect(await row1(unit)).toEqual(['N __\u00B05_.__\'' + BLANKS, 'UUUUUIUUUUU' + REST, 'uuuuuBuuuuu' + REST]);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(latitude(unit)).toBe('N __\u00B009.__\'');
        unit.panel.outer(1);
        unit.panel.inner(-1);
        expect(await row1(unit)).toEqual(['N __\u00B009.9_\'' + BLANKS, 'UUUUUUUUIUU' + REST, 'uuuuuuuuBuu' + REST]);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(latitude(unit)).toBe('N __\u00B009.09\'');
    });

    it('stops the outer knob at the hemisphere and at the hundredths', async () => {
        const {unit} = await onLatitude();
        unit.panel.inner(1);
        unit.panel.outer(-1);
        expect((await row1(unit))[1]).toBe('IUUUUUUUUUU' + REST);
        unit.panel.outer(10);
        expect((await row1(unit))[1]).toBe('UUUUUUUUUIU' + REST);
    });

    it('takes the blanks as 0, shows a blank for the tens below 10 degrees, and moves the cursor to the longitude', async () => {
        const {unit, page} = await onLatitude();
        unit.panel.inner(1);
        unit.panel.outer(2);
        unit.panel.inner(6);
        expect((await row1(unit))[0]).toBe('N _5\u00B0__.__\'' + BLANKS);
        unit.panel.ent();
        const looks = await flashLooks(unit);
        expect(looks.text[1]).toBe('N  5\u00B000.00\'' + BLANKS);
        expect(looks.lit[1]).toBe('.'.repeat(23));
        expect(looks.lit[2]).toBe('UUUUUUUUUUU' + REST);
        expect(page.latitude).toBe(5);
    });

    it('shows the zero of the tens while open', async () => {
        const {unit} = await onLatitude();
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(latitude(unit)).toBe('N 0_\u00B0__.__\'');
    });

    it('enters S 89\u00B059.99\', the largest latitude', async () => {
        const {unit, page} = await onLatitude();
        unit.panel.inner(2);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        for (let i = 0; i < 3; i++) {
            unit.panel.outer(1);
            unit.panel.inner(-1);
        }
        unit.panel.ent();
        await unit.ticks();
        expect(latitude(unit)).toBe('S 89\u00B059.99\'');
        expect(page.latitude).toBeCloseTo(-(89 + 59.99 / 60), 9);
    });

    it('brings the old latitude back with CLR', async () => {
        const {unit, page} = await onLatitude();
        unit.panel.inner(2);
        unit.panel.outer(1);
        unit.panel.inner(3);
        unit.panel.clr();
        expect(await row1(unit)).toEqual(['N 42\u00B056.92\'' + BLANKS, 'UUUUUUUUUUU' + REST, 'uuuuuuuuuuu' + REST]);
        expect(page.latitude).toBe(42 + 56.92 / 60);
    });

    it('shows a stored 90 degrees, the end of the range, in its eleven cells', async () => {
        const {unit, page} = await onLatitude();
        page.latitude = 90;
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe('N 90\u00B000.00\'' + BLANKS);
        page.latitude = -90;
        await unit.ticks();
        expect(unit.screen.text()[1]).toBe('S 90\u00B000.00\'' + BLANKS);
    });

    it('rounds to hundredths of a minute without showing 60.00\'', async () => {
        const {unit, page} = await onLatitude();
        page.latitude = 42 + 59.996 / 60;
        await unit.ticks();
        expect(latitude(unit)).toBe('N 43\u00B000.00\'');
        page.latitude = -(9 + 59.994 / 60);
        await unit.ticks();
        expect(latitude(unit)).toBe('S  9\u00B059.99\'');
        page.latitude = -0.00001;
        await unit.ticks();
        expect(latitude(unit)).toBe('N  0\u00B000.00\'');
    });

    it('takes S and digits by keys: S 4 7 1 2 3 4 enters S 47 degrees 12.34 minutes', async () => {
        const {unit, page} = await onLatitude();
        for (const key of 'S471234') {
            expect(page.cursorController.keyboard(key)).toBe(true);
        }
        await unit.ticks();
        expect(latitude(unit)).toBe('S 47\u00B012.34\'');
        unit.panel.ent();
        await unit.ticks();
        expect(page.latitude).toBeCloseTo(-(47 + 12.34 / 60), 9);
    });

    it('refuses a 9 for the tens of the degrees and a 6 for the tens of the minutes', async () => {
        const {unit, page} = await onLatitude();
        expect(page.cursorController.keyboard('9')).toBe(false); // the hemisphere takes N and S only
        expect(page.cursorController.keyboard('N')).toBe(true);
        expect(page.cursorController.keyboard('9')).toBe(false);
        expect(page.cursorController.keyboard('8')).toBe(true);
        expect(page.cursorController.keyboard('9')).toBe(true);
        expect(page.cursorController.keyboard('6')).toBe(false);
        await unit.ticks();
        expect(latitude(unit)).toBe('N 89\u00B0__.__\'');
    });

    it('types the last decimal again: S 4 7 1 2 3 4 then 9 enters S 47 degrees 12.39 minutes', async () => {
        const {unit, page} = await onLatitude();
        for (const key of 'S4712349') {
            expect(page.cursorController.keyboard(key)).toBe(true);
        }
        await unit.ticks();
        expect(latitude(unit)).toBe('S 47\u00B012.39\'');
        unit.panel.ent();
        await unit.ticks();
        expect(page.latitude).toBeCloseTo(-(47 + 12.39 / 60), 9);
    });
});
