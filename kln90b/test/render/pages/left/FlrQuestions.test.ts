import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit} from '../../../harness/boot';
import {Screen} from '../../../harness/render/screen';
import {openFlr1, openFlr2, openFlr3, rows} from '../../../harness/render/flrPages';
import {MainPage} from '../../../../src/pages/MainPage';

// #483: the questions of the FLR pages (CONFIRM? on FLR 1, REPAIR ? on FLR 2, FAIL ? on FLR 3) are withdrawn like
// every other question of the unit: when the cursor leaves the field (#317) or goes off (#385). A single ENT later
// must only ask again, never act. The pages are fictional (#458), so this is the unit's general rule, not a check
// against the real unit. One table holds all three pages to the same rules

interface FlrQuestion {
    page: string;
    /** Opens the page with the cursor on the field that asks; the second field, when there is one, is next to it */
    open: (unit: HeadlessUnit) => Promise<void>;
    /** The key that asks */
    ask: (unit: HeadlessUnit) => Promise<void>;
    row: number;
    text: string;
    question: string;
    /** The outer knob step that leaves the field for another one, and the step towards the end of the fields */
    toOtherField: number;
    towardsEnd: number;
    /** What the question would do, read after the keys */
    acted: (unit: HeadlessUnit) => boolean;
}

const QUESTIONS: FlrQuestion[] = [
    {
        page: 'FLR 1',
        open: async unit => {
            unit.props.failures.fail('altitude');
            await openFlr1(unit);
            await unit.panel.cursor('L');
            await unit.panel.cursorTo('L', 'SERVICE?');
        },
        ask: unit => unit.panel.ent(),
        row: 5,
        text: 'SERVICE?',
        question: 'CONFIRM?',
        toOtherField: -1, // MTBF
        towardsEnd: 1, // SERVICE? is the last field
        acted: unit => !unit.props.failures.isActive('altitude'),
    },
    {
        page: 'FLR 2',
        open: async unit => {
            unit.props.failures.fail('altitude');
            unit.props.failures.fail('rs232In');
            await openFlr2(unit);
            await unit.panel.cursor('L'); // ALTITUDE, the first entry
        },
        ask: unit => unit.panel.clr(),
        row: 1,
        text: 'ALTITUDE',
        question: 'REPAIR    ?',
        toOtherField: 1, // RS-232 IN
        towardsEnd: -1, // ALTITUDE is the first field
        acted: unit => !unit.props.failures.isActive('altitude'),
    },
    {
        page: 'FLR 3',
        open: async unit => {
            await openFlr3(unit);
            await unit.panel.cursor('L'); // 429 OUTPUT, the first entry
        },
        ask: unit => unit.panel.ent(),
        row: 1,
        text: '429 OUTPUT',
        question: 'FAIL      ?',
        toOtherField: 1, // ALTITUDE
        towardsEnd: -1, // 429 OUTPUT is the first field
        acted: unit => unit.props.failures.isActive('arinc429Out'),
    },
];

async function asked(q: FlrQuestion): Promise<HeadlessUnit> {
    const unit = await bootUnit();
    await q.open(unit);
    await q.ask(unit);
    await vi.advanceTimersByTimeAsync(1000);
    expect(rows()[q.row]).toBe(q.question); // Precondition: the question stands
    return unit;
}

describe.each(QUESTIONS)('$page: the question is withdrawn (#483)', q => {
    it('when the cursor goes off', async () => {
        const unit = await asked(q);

        await unit.panel.cursor('L');
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().status().left).toBe(q.page); // The cursor is off
        expect(rows()[q.row]).toBe(q.text);
        expect(q.acted(unit)).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('so that one ENT after the cursor is back does not act', async () => {
        const unit = await asked(q);
        await unit.panel.cursor('L');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', q.text);

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(q.acted(unit)).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('when the outer knob moves the cursor to another field', async () => {
        const unit = await asked(q);

        await unit.panel.outer('L', q.toOtherField);
        await vi.advanceTimersByTimeAsync(1000);

        expect(rows()[q.row]).toBe(q.text);
        expect(Screen.read().status().left).toBe('CRSR');
        expect(unit.panel.focused('L').text.trim()).not.toBe(q.text); // The cursor has moved on
        expect(q.acted(unit)).toBe(false);
    });

    // CursorController: the cursor stops at the end of the fields (#218), the question is withdrawn all the same (#317)
    it('when the outer knob turns against the end of the fields', async () => {
        const unit = await asked(q);

        await unit.panel.outer('L', q.towardsEnd);
        await vi.advanceTimersByTimeAsync(1000);

        expect(rows()[q.row]).toBe(q.text);
        expect(unit.panel.focused('L').text.trim()).toBe(q.text); // The cursor stays on the field
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(q.acted(unit)).toBe(false);
    });

    // CLR closes the blank DIR page, and the cursor is on its field again (#607)
    it('when Direct To is opened over the page and left', async () => {
        const unit = await asked(q);

        await unit.panel.dct();
        await vi.advanceTimersByTimeAsync(500);
        expect(rows()[0]).toBe('DIRECT TO:'); // Precondition
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(1000);

        expect(rows()[q.row]).toBe(q.text);
        expect(unit.panel.focused('L').text.trim()).toBe(q.text);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(q.acted(unit)).toBe(false);
        expect(unit.errors).toEqual([]);
    });
});

describe('FLR 1 SERVICE? and CLR (#483)', () => {
    // With nothing asked, the button has no use for CLR: the other side gets it, as from any field that does not take
    // it (CursorController.clear)
    it('leaves CLR to the right page while it asks nothing', async () => {
        const unit = await bootUnit();
        await openFlr1(unit);
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'SERVICE?');
        const right = (unit.props.pageManager.getCurrentPage() as MainPage).getRightPage();
        const rightClear = vi.spyOn(right, 'clear');

        await unit.panel.clr();

        expect(rightClear).toHaveBeenCalledTimes(1);
        expect(rows()[5]).toBe('SERVICE?');
    });

    // The question is an open entry: it takes CLR before the right page (#307)
    it('takes CLR first while it asks', async () => {
        const unit = await bootUnit();
        await openFlr1(unit);
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'SERVICE?');
        await unit.panel.ent();
        const right = (unit.props.pageManager.getCurrentPage() as MainPage).getRightPage();
        const rightClear = vi.spyOn(right, 'clear');

        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(1000);

        expect(rightClear).not.toHaveBeenCalled();
        expect(rows()[5]).toBe('SERVICE?');
    });
});
