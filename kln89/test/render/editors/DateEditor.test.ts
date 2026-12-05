import {describe, expect, it} from 'vitest';
import {TimeStamp} from '@klncore/data/Time';
import {editorsUnit, flashLooks} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {LCL_INDEX} from '../../../src/data/Timezones';

// The date editor of the test page in cells 0 to 8 of row 0, the time in 10 to 13, the zone in 15 to 17. The clock starts
// at 2026-06-01 12:00 UTC

const REST = '.'.repeat(14);

/** Row 0 of one flash cycle: its text, its lit mask and its dark mask */
async function row0(unit: HeadlessUnit): Promise<[string, string, string]> {
    const looks = await flashLooks(unit);
    return [looks.text[0], looks.lit[0], looks.dark[0]];
}

describe('the date editor', () => {
    it('is underlined as a whole while closed with the cursor, and keeps the underline on the dark tick', async () => {
        const {unit} = await editorsUnit();
        expect(await row0(unit)).toEqual(['01 JUN 26 1200 UTC     ', 'UUUUUUUUU' + REST, 'uuuuuuuuu' + REST]);
    });

    it('opens on the day with 01 clockwise, the rest underscores, the day in reverse video', async () => {
        const {unit} = await editorsUnit();
        unit.panel.inner(1);
        expect(await row0(unit)).toEqual(['01 ___ __ 1200 UTC     ', 'IIUUUUUUU' + REST, 'BBuuuuuuu' + REST]);
    });

    it('opens on the day with 31 counterclockwise', async () => {
        const {unit} = await editorsUnit();
        unit.panel.inner(-1);
        expect((await row0(unit))[0]).toBe('31 ___ __ 1200 UTC     ');
    });

    it('steps the day from 01 to 31 in every month and wraps both ways', async () => {
        const {unit} = await editorsUnit();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('31 ___ __');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 ___ __');
        unit.panel.inner(29);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('30 ___ __');
        unit.panel.outer(1);
        unit.panel.inner(2);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('30 FEB __');
    });

    it('moves to the month with the outer knob, which gives JAN clockwise and DEC counterclockwise and wraps', async () => {
        const {unit} = await editorsUnit();
        unit.panel.inner(1);
        unit.panel.outer(1);
        expect(await row0(unit)).toEqual(['01 ___ __ 1200 UTC     ', 'UUUIIIUUU' + REST, 'uuuBBBuuu' + REST]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 JAN __');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 DEC __');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 JAN __');
    });

    it('gives DEC on the first counterclockwise click on the month', async () => {
        const {unit} = await editorsUnit();
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 DEC __');
    });

    it('steps each digit of the year from 0 to 9, wrapping, with 9 on the first counterclockwise click', async () => {
        const {unit} = await editorsUnit();
        unit.panel.inner(1);
        unit.panel.outer(2);
        expect(await row0(unit)).toEqual(['01 ___ __ 1200 UTC     ', 'UUUUUUUIU' + REST, 'uuuuuuuBu' + REST]);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 ___ 9_');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 ___ 0_');
        unit.panel.outer(1);
        unit.panel.inner(1);
        expect(await row0(unit)).toEqual(['01 ___ 00 1200 UTC     ', 'UUUUUUUUI' + REST, 'uuuuuuuuB' + REST]);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 ___ 09');
    });

    it('stops the outer knob at the day and at the last digit of the year, and the entry stays open', async () => {
        const {unit} = await editorsUnit();
        unit.panel.inner(1);
        unit.panel.outer(-1);
        expect(await row0(unit)).toEqual(['01 ___ __ 1200 UTC     ', 'IIUUUUUUU' + REST, 'BBuuuuuuu' + REST]);
        unit.panel.outer(5);
        expect(await row0(unit)).toEqual(['01 ___ __ 1200 UTC     ', 'UUUUUUUUI' + REST, 'uuuuuuuuB' + REST]);
    });

    it('takes the lowest value for the parts not touched: 05 ___ __ gives 05 JAN 00, and the cursor moves to the time', async () => {
        const {unit, page, props} = await editorsUnit();
        unit.panel.inner(5);
        unit.panel.ent();
        expect(await row0(unit)).toEqual(['05 JAN 00 1200 UTC     ', '..........UUUU.........', '..........uuuu.........']);
        expect(page.dates).toEqual([{year: 2000, month: 0, day: 5}]);
        const now = props.clock.now();
        expect([now.getYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()]).toEqual([2000, 0, 5, 12, 0]);
    });

    it('takes a year of 88 as 1988', async () => {
        const {unit, page} = await editorsUnit();
        unit.panel.inner(1);
        unit.panel.outer(2);
        unit.panel.inner(9);
        unit.panel.outer(1);
        unit.panel.inner(9);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 JAN 88');
        expect(page.dates).toEqual([{year: 1988, month: 0, day: 1}]);
    });

    it('brings the old date back with CLR and keeps the cursor on the closed field', async () => {
        const {unit, page} = await editorsUnit();
        unit.panel.inner(7);
        unit.panel.outer(1);
        unit.panel.inner(3);
        unit.panel.clr();
        expect(await row0(unit)).toEqual(['01 JUN 26 1200 UTC     ', 'UUUUUUUUU' + REST, 'uuuuuuuuu' + REST]);
        expect(page.dates).toEqual([]);
    });

    it('opens again with every part blank after CLR on a partly filled entry', async () => {
        const {unit} = await editorsUnit();
        unit.panel.inner(7);
        unit.panel.outer(1);
        unit.panel.inner(3);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('07 MAR __');
        unit.panel.clr();
        unit.panel.inner(1);
        expect(await row0(unit)).toEqual(['01 ___ __ 1200 UTC     ', 'IIUUUUUUU' + REST, 'BBuuuuuuu' + REST]);
    });

    it('does nothing on ENT and CLR while closed', async () => {
        const {unit, page} = await editorsUnit();
        unit.panel.ent();
        unit.panel.clr();
        expect(await row0(unit)).toEqual(['01 JUN 26 1200 UTC     ', 'UUUUUUUUU' + REST, 'uuuuuuuuu' + REST]);
        expect(page.dates).toEqual([]);
    });

    it('closes the entry with the old date when CRSR turns the cursor off', async () => {
        const {unit} = await editorsUnit();
        unit.panel.inner(7);
        unit.panel.crsr();
        expect(await row0(unit)).toEqual(['01 JUN 26 1200 UTC     ', '.'.repeat(23), '.'.repeat(23)]);
    });

    /** Enters day, month and year with the inner knob, from the first click of each part */
    async function enterDate(unit: HeadlessUnit, day: number, month: number, yearTens: number, yearOnes: number): Promise<void> {
        unit.panel.inner(day);
        unit.panel.outer(1);
        unit.panel.inner(month + 1);
        unit.panel.outer(1);
        unit.panel.inner(yearTens + 1);
        unit.panel.outer(1);
        unit.panel.inner(yearOnes + 1);
        unit.panel.ent();
        await unit.ticks();
    }

    it('keeps the old date for 30 FEB, leaves the cursor on the closed field and reports the invalid date', async () => {
        const {unit, page} = await editorsUnit();
        await enterDate(unit, 30, 1, 8, 8);
        expect(await row0(unit)).toEqual(['01 JUN 26 1200 UTC     ', 'UUUUUUUUU' + REST, 'uuuuuuuuu' + REST]);
        expect(page.invalidDates).toBe(1);
        expect(page.dates).toEqual([]);
    });

    it('accepts 29 FEB 00 and refuses 29 FEB 01 and 31 APR 01', async () => {
        const {unit, page} = await editorsUnit();
        await enterDate(unit, 29, 1, 0, 1);
        await enterDate(unit, 31, 3, 0, 1);
        expect(page.invalidDates).toBe(2);
        expect(unit.screen.text()[0].substring(0, 9)).toBe('01 JUN 26');
        await enterDate(unit, 29, 1, 0, 0);
        expect(page.invalidDates).toBe(2);
        expect(page.dates).toEqual([{year: 2000, month: 1, day: 29}]);
        expect(unit.screen.text()[0].substring(0, 9)).toBe('29 FEB 00');
    });

    it('takes a date in the zone and keeps the zone time of day: LCL +12:00 on the UTC day before', async () => {
        const {unit, props} = await editorsUnit({storage: {'KLN89B.TEST.profile_1.timezone': LCL_INDEX, 'KLN89B.TEST.profile_1.localTimeOffset': 720}});
        props.clock.set(TimeStamp.create(Date.UTC(2026, 5, 1, 22, 55, 10)));
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe('02 JUN 26 1055 LCL     ');
        await enterDate(unit, 5, 5, 2, 6);
        expect(unit.screen.text()[0]).toBe('05 JUN 26 1055 LCL     ');
        const now = props.clock.now();
        expect([now.getYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()]).toEqual([2026, 5, 4, 22, 55]);
    });

    it('takes a key on the month that a month starts with: M gives MAR, M again MAY, and the part stays', async () => {
        const {unit, page} = await editorsUnit();
        expect(page.cursorController.keyboard('0')).toBe(true);
        expect(page.cursorController.keyboard('5')).toBe(true);
        expect(page.cursorController.keyboard('M')).toBe(true);
        expect(await row0(unit)).toEqual(['05 MAR __ 1200 UTC     ', 'UUUIIIUUU' + REST, 'uuuBBBuuu' + REST]);
        expect(page.cursorController.keyboard('M')).toBe(true);
        expect(await row0(unit)).toEqual(['05 MAY __ 1200 UTC     ', 'UUUIIIUUU' + REST, 'uuuBBBuuu' + REST]);
        expect(page.cursorController.keyboard('Q')).toBe(false);
        expect(page.cursorController.keyboard('7')).toBe(false);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('05 MAY __');
        // Typed on, the month shown stays while it matches (MA is MAY, not MAR), and Y completes it: the year is next
        expect(page.cursorController.keyboard('A')).toBe(true);
        expect(await row0(unit)).toEqual(['05 MAY __ 1200 UTC     ', 'UUUIIIUUU' + REST, 'uuuBBBuuu' + REST]);
        expect(page.cursorController.keyboard('Y')).toBe(true);
        expect(await row0(unit)).toEqual(['05 MAY __ 1200 UTC     ', 'UUUUUUUIU' + REST, 'uuuuuuuBu' + REST]);
    });

    it('takes a month typed out, J U L, and moves on to the year, whose digits end the entry with ENT', async () => {
        const {unit, page} = await editorsUnit();
        for (const key of '12JUL98') {
            expect(page.cursorController.keyboard(key)).toBe(true);
        }
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('12 JUL 98');
        unit.panel.ent();
        await unit.ticks();
        expect(page.dates).toEqual([{year: 1998, month: 6, day: 12}]);
    });

    it('refuses a digit that does not continue the day typed: 3 3 stays 30, 0 0 stays 01', async () => {
        const {unit, page} = await editorsUnit();
        expect(page.cursorController.keyboard('3')).toBe(true);
        expect(page.cursorController.keyboard('3')).toBe(false);
        expect(page.cursorController.keyboard('J')).toBe(false);
        expect(await row0(unit)).toEqual(['30 ___ __ 1200 UTC     ', 'IIUUUUUUU' + REST, 'BBuuuuuuu' + REST]);
        for (const key of '0JUN98') {
            expect(page.cursorController.keyboard(key)).toBe(true);
        }
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('30 JUN 98');
        unit.panel.clr();
        expect(page.cursorController.keyboard('0')).toBe(true);
        expect(page.cursorController.keyboard('0')).toBe(false);
        expect(await row0(unit)).toEqual(['01 ___ __ 1200 UTC     ', 'IIUUUUUUU' + REST, 'BBuuuuuuu' + REST]);
    });

    it('takes a whole date typed as the unit shows it: 07 JUL 98', async () => {
        const {unit, page} = await editorsUnit();
        for (const key of '07JUL98') {
            expect(page.cursorController.keyboard(key)).toBe(true);
        }
        unit.panel.ent();
        await unit.ticks();
        expect(page.dates).toEqual([{year: 1998, month: 6, day: 7}]);
    });

    it('forgets the letters typed into the month when the knob turns it: J, the knob to FEB, then U is refused', async () => {
        const {unit, page} = await editorsUnit();
        for (const key of '05J') {
            expect(page.cursorController.keyboard(key)).toBe(true);
        }
        unit.panel.inner(1);
        expect(page.cursorController.keyboard('U')).toBe(false);
        await unit.ticks();
        expect(unit.screen.text()[0].substring(0, 9)).toBe('05 FEB __');
    });

    it('types the last digit of the year again, and still refuses a second 3 on the day', async () => {
        const {unit, page} = await editorsUnit();
        expect(page.cursorController.keyboard('3')).toBe(true);
        expect(page.cursorController.keyboard('3')).toBe(false);
        for (const key of '0JUN984') {
            expect(page.cursorController.keyboard(key)).toBe(true);
        }
        unit.panel.ent();
        await unit.ticks();
        expect(page.dates).toEqual([{year: 1994, month: 5, day: 30}]);
    });
});
