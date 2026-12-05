import {describe, expect, it} from 'vitest';
import {editorsUnit, flashLooks} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';

// The time editor of the test page in cells 10 to 13 of row 0. The clock starts at 2026-06-01 12:00 UTC

const DATE = '01 JUN 26 ';

/** Row 0 of one flash cycle: its text, its lit mask and its dark mask */
async function row0(unit: HeadlessUnit): Promise<[string, string, string]> {
    const looks = await flashLooks(unit);
    return [looks.text[0], looks.lit[0], looks.dark[0]];
}

/** The editors' test page with the cursor on the time */
async function onTime(): Promise<ReturnType<typeof editorsUnit>> {
    const result = await editorsUnit();
    result.unit.panel.outer(1);
    await result.unit.ticks();
    return result;
}

function time(unit: HeadlessUnit): string {
    return unit.screen.text()[0].substring(10, 14);
}

describe('the time editor', () => {
    it('is underlined as a whole while closed with the cursor', async () => {
        const {unit} = await onTime();
        expect(await row0(unit)).toEqual([DATE + '1200 UTC     ', '..........UUUU.........', '..........uuuu.........']);
    });

    it('opens on the hours, one value of two cells: 00 clockwise, 23 counterclockwise', async () => {
        const {unit} = await onTime();
        unit.panel.inner(1);
        expect(await row0(unit)).toEqual([DATE + '00__ UTC     ', '..........IIUU.........', '..........BBuu.........']);
        unit.panel.clr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(time(unit)).toBe('23__');
    });

    it('wraps the hours from 23 to 00 and back', async () => {
        const {unit} = await onTime();
        unit.panel.inner(-1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(time(unit)).toBe('00__');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(time(unit)).toBe('23__');
    });

    it('steps the tens of the minutes from 0 to 5 and the minutes from 0 to 9, each wrapping', async () => {
        const {unit} = await onTime();
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        expect(await row0(unit)).toEqual([DATE + '005_ UTC     ', '..........UUIU.........', '..........uuBu.........']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(time(unit)).toBe('000_');
        unit.panel.outer(1);
        unit.panel.inner(-1);
        expect(await row0(unit)).toEqual([DATE + '0009 UTC     ', '..........UUUI.........', '..........uuuB.........']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(time(unit)).toBe('0000');
    });

    it('stops the outer knob at the hours and at the minutes', async () => {
        const {unit} = await onTime();
        unit.panel.inner(1);
        unit.panel.outer(-1);
        expect((await row0(unit))[1]).toBe('..........IIUU.........');
        unit.panel.outer(4);
        expect((await row0(unit))[1]).toBe('..........UUUI.........');
    });

    it('starts the clock at the entered time with the seconds at zero, and moves the cursor to the zone', async () => {
        const {unit, props} = await onTime();
        unit.panel.inner(15);
        unit.panel.outer(1);
        unit.panel.inner(5);
        unit.panel.ent();
        await unit.ticks();
        const now = props.clock.now();
        expect([now.getYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()]).toEqual([2026, 5, 1, 14, 40, 0]);
        expect(await row0(unit)).toEqual([DATE + '1440 UTC     ', '...............UUU.....', '...............uuu.....']);
    });

    it('takes the time in the selected zone and keeps the zone date', async () => {
        const {unit, props} = await editorsUnit({storage: {'KLN89B.TEST.profile_1.timezone': 5}});
        unit.panel.outer(1);
        // EST: 01 JUN 07:00; 23:10 EST of 01 JUN is 04:10 UTC of 02 JUN
        unit.panel.inner(24);
        unit.panel.outer(1);
        unit.panel.inner(2);
        unit.panel.ent();
        // Read before the display tick, which comes with the first calculation tick here and steps the clock a second on
        const now = props.clock.now();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe('01 JUN 26 2310 EST     ');
        expect([now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()]).toEqual([2, 4, 10, 0]);
    });

    it('brings the running time back with CLR', async () => {
        const {unit, props} = await onTime();
        unit.panel.inner(3);
        unit.panel.clr();
        expect(await row0(unit)).toEqual([DATE + '1200 UTC     ', '..........UUUU.........', '..........uuuu.........']);
        expect(props.clock.now().getHours()).toBe(12);
    });

    it('takes digit keys part by part: 1, 4, 3, 0 and ENT set 14:30', async () => {
        const {unit, props, page} = await onTime();
        for (const key of '143') {
            expect(page.cursorController.keyboard(key)).toBe(true);
        }
        await unit.ticks();
        expect(time(unit)).toBe('143_');
        expect(page.cursorController.keyboard('0')).toBe(true);
        // The last part keeps the cursor
        expect((await row0(unit))[1]).toBe('..........UUUI.........');
        unit.panel.ent();
        await unit.ticks();
        const now = props.clock.now();
        expect([now.getHours(), now.getMinutes()]).toEqual([14, 30]);
    });

    it('refuses a letter and a key no hour starts with: nothing changes, the field stays closed', async () => {
        const {unit, page} = await onTime();
        expect(page.cursorController.keyboard('A')).toBe(false);
        expect(page.cursorController.keyboard('3')).toBe(false);
        expect(await row0(unit)).toEqual([DATE + '1200 UTC     ', '..........UUUU.........', '..........uuuu.........']);
        expect(page.cursorController.keyboard('2')).toBe(true);
        expect(page.cursorController.keyboard('X')).toBe(false);
        await unit.ticks();
        expect(time(unit)).toBe('20__');
    });

    it('opens again by a key on the first part, every other part not entered, after an entry closed with CLR', async () => {
        const {unit, page} = await onTime();
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(3);
        await unit.ticks();
        expect(time(unit)).toBe('002_');
        unit.panel.clr();
        expect(page.cursorController.keyboard('1')).toBe(true);
        expect(await row0(unit)).toEqual([DATE + '10__ UTC     ', '..........IIUU.........', '..........BBuu.........']);
    });

    it('gives the first hour a digit starts, not the next one after the hour the knob set: 15, then 1 gives 10', async () => {
        const {unit, page} = await onTime();
        unit.panel.inner(16);
        await unit.ticks();
        expect(time(unit)).toBe('15__');
        expect(page.cursorController.keyboard('1')).toBe(true);
        await unit.ticks();
        expect(time(unit)).toBe('10__');
    });

    it('types the last digit of the minutes again: 1430 then 5 gives 14:35', async () => {
        const {unit, props, page} = await onTime();
        for (const key of '14305') {
            expect(page.cursorController.keyboard(key)).toBe(true);
        }
        await unit.ticks();
        expect(time(unit)).toBe('1435');
        unit.panel.ent();
        await unit.ticks();
        const now = props.clock.now();
        expect([now.getHours(), now.getMinutes()]).toEqual([14, 35]);
    });
});
