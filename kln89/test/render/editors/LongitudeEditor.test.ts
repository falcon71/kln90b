import {describe, expect, it} from 'vitest';
import {editorsUnit, flashLooks} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';

// The longitude editor of the test page in cells 0 to 10 of row 2, W 89\u00B055.09' at the start

const D = String.fromCharCode(0xB0);
const REST = '.'.repeat(12);
const BLANKS = ' '.repeat(12);

/** Row 2 of one flash cycle: its text, its lit mask and its dark mask */
async function row2(unit: HeadlessUnit): Promise<[string, string, string]> {
    const looks = await flashLooks(unit);
    return [looks.text[2], looks.lit[2], looks.dark[2]];
}

/** The editors' test page with the cursor on the longitude */
async function onLongitude(): Promise<ReturnType<typeof editorsUnit>> {
    const result = await editorsUnit();
    result.unit.panel.outer(4);
    await result.unit.ticks();
    return result;
}

function longitude(unit: HeadlessUnit): string {
    return unit.screen.text()[2].substring(0, 11);
}

describe('the longitude editor', () => {
    it('shows a blank for the leading zero while closed, underlined as a whole with the cursor', async () => {
        const {unit} = await onLongitude();
        expect(await row2(unit)).toEqual(['W 89\u00B055.09\'' + BLANKS, 'UUUUUUUUUUU' + REST, 'uuuuuuuuuuu' + REST]);
    });

    it('shows the template of underscores without a value, underlined as a whole with the cursor', async () => {
        const {unit, page} = await onLongitude();
        page.longitude = null;
        expect(await row2(unit)).toEqual(["____" + D + "__.__'" + BLANKS, 'UUUUUUUUUUU' + REST, 'uuuuuuuuuuu' + REST]);
    });

    it('enters a longitude over the template, and CLR brings the template back', async () => {
        const {unit, page} = await onLongitude();
        page.longitude = null;
        unit.panel.inner(1);
        await unit.ticks();
        expect(longitude(unit)).toBe("W___" + D + "__.__'");
        unit.panel.clr();
        await unit.ticks();
        expect(longitude(unit)).toBe("____" + D + "__.__'");
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(2);
        unit.panel.ent();
        await unit.ticks();
        expect(page.longitude).toBe(-10);
    });

    it('opens with W in reverse video and underscores, clockwise and counterclockwise', async () => {
        const {unit} = await onLongitude();
        unit.panel.inner(1);
        expect(await row2(unit)).toEqual(['W___\u00B0__.__\'' + BLANKS, 'IUUUUUUUUUU' + REST, 'Buuuuuuuuuu' + REST]);
        unit.panel.clr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(longitude(unit)).toBe('W___\u00B0__.__\'');
    });

    it('opens with W also from a longitude in the east, and toggles to E', async () => {
        const {unit, page} = await onLongitude();
        page.longitude = 5.5;
        await unit.ticks();
        expect(longitude(unit)).toBe('E  5\u00B030.00\'');
        unit.panel.inner(1);
        await unit.ticks();
        expect(longitude(unit)).toBe('W___\u00B0__.__\'');
        unit.panel.inner(1);
        await unit.ticks();
        expect(longitude(unit)).toBe('E___\u00B0__.__\'');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(longitude(unit)).toBe('W___\u00B0__.__\'');
    });

    it('steps the hundreds and tens of the degrees as one value from 00 to 17, wrapping', async () => {
        const {unit} = await onLongitude();
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        expect(await row2(unit)).toEqual(['W17_\u00B0__.__\'' + BLANKS, 'UIIUUUUUUUU' + REST, 'uBBuuuuuuuu' + REST]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(longitude(unit)).toBe('W00_\u00B0__.__\'');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(longitude(unit)).toBe('W17_\u00B0__.__\'');
        unit.panel.clr();
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(longitude(unit)).toBe('W00_\u00B0__.__\'');
    });

    it('stops the outer knob at the hemisphere and at the hundredths', async () => {
        const {unit} = await onLongitude();
        unit.panel.inner(1);
        unit.panel.outer(-1);
        expect((await row2(unit))[1]).toBe('IUUUUUUUUUU' + REST);
        unit.panel.outer(10);
        expect((await row2(unit))[1]).toBe('UUUUUUUUUIU' + REST);
    });

    it('shows W089\u00B05_ while open and W 89\u00B050.00\' once accepted, and moves the cursor to the offset', async () => {
        const {unit, page} = await onLongitude();
        page.longitude = 10;
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(9);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        unit.panel.outer(1);
        unit.panel.inner(6);
        expect((await row2(unit))[0]).toBe('W089\u00B05_.__\'' + BLANKS);
        unit.panel.ent();
        const looks = await flashLooks(unit);
        expect(looks.text[2]).toBe('W 89\u00B050.00\'' + BLANKS);
        expect(looks.lit[2]).toBe('.'.repeat(23));
        expect(looks.lit[3]).toBe('UUUUUU' + '.'.repeat(17));
        expect(page.longitude).toBeCloseTo(-(89 + 50 / 60), 9);
    });

    it('enters E179\u00B059.99\', the largest longitude', async () => {
        const {unit, page} = await onLongitude();
        unit.panel.inner(2);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        for (let i = 0; i < 5; i++) {
            unit.panel.outer(1);
            unit.panel.inner(-1);
        }
        unit.panel.ent();
        await unit.ticks();
        expect(longitude(unit)).toBe('E179\u00B059.99\'');
        expect(page.longitude).toBeCloseTo(179 + 59.99 / 60, 9);
    });

    it('shows a stored 180 and -180 degrees, the ends of the range, in its eleven cells', async () => {
        const {unit, page} = await onLongitude();
        page.longitude = 180;
        await unit.ticks();
        expect(unit.screen.text()[2]).toBe('E180\u00B000.00\'' + BLANKS);
        page.longitude = -180;
        await unit.ticks();
        expect(unit.screen.text()[2]).toBe('W180\u00B000.00\'' + BLANKS);
    });

    it('shows two blanks for a longitude below 10 degrees', async () => {
        const {unit, page} = await onLongitude();
        page.longitude = -(7 + 3.5 / 60);
        await unit.ticks();
        expect(longitude(unit)).toBe('W  7\u00B003.50\'');
    });

    it('brings the old longitude back with CLR', async () => {
        const {unit, page} = await onLongitude();
        unit.panel.inner(2);
        unit.panel.clr();
        expect(await row2(unit)).toEqual(['W 89\u00B055.09\'' + BLANKS, 'UUUUUUUUUUU' + REST, 'uuuuuuuuuuu' + REST]);
        expect(page.longitude).toBe(-(89 + 55.09 / 60));
    });
});
