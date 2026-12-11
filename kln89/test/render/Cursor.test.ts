import {afterEach, describe, expect, it, vi} from 'vitest';
import {HeadlessUnit} from '../harness/boot';
import {
    CursorOnCyclicTestPage,
    FieldsTestPage,
    FullScreenFieldsTestPage,
    mainPage,
    NAV1_EMPTY,
    NoFieldTestPage,
    powerCycleToFrame,
    poweredUnit,
    ScanTestPage,
    ScreensTestPage,
    showOverlayTestPage,
    showTestPage,
} from '../harness/pages';
import {PAGE_TREE} from '../../src/pages/PageTrees';
import {PAGE_AREA_COLUMN, PAGE_TYPES} from '../../src/Screen';

afterEach(() => {
    vi.restoreAllMocks();
});

const ENT_PROMPT = '\uE010\uE011';
const ALL_NORMAL = Array(4).fill('.'.repeat(23));

/** Row 3 of a placeholder: the marker normal, the thirteen cells of its text underlined, and in the dark phase their underline alone */
const PLACEHOLDER_LIT = '........UUUUUUUUUUUUU..';
const PLACEHOLDER_DARK = '........uuuuuuuuuuuuu..';

/** Turns the knobs from NAV 1 to APT 7, the placeholder left: the APT type, then back past APT 8 */
async function toApt7(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(-6);
    unit.panel.inner(-2);
    await unit.ticks();
}

/** A powered unit on APT 7, a placeholder page */
async function onApt7(): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit();
    await toApt7(unit);
    expect(unit.screen.text()[3]).toBe('APT 7 |                ');
    return unit;
}

/** The screen after each of four display ticks: one cycle of the flash */
async function flashCycle(unit: HeadlessUnit): Promise<{ text: string[], mask: string[] }[]> {
    const reads = [];
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        reads.push({text: unit.screen.text(), mask: unit.screen.mask()});
    }
    return reads;
}

/** The field of the page area in row 3 of a placeholder: the marker and its text */
function placeholderField(unit: HeadlessUnit): string {
    return unit.screen.text()[2].substring(7, 21);
}

/**
 * The rows of the page area that show the cursor: underlined cells, lit or in the dark phase, in which a data field
 * keeps its underline and a button goes dark as a whole. The status column is left out: its ENT prompt goes dark too
 */
function cursorRows(unit: HeadlessUnit): number[] {
    return unit.screen.mask().map((row, index) => /[UuB]/.test(row.substring(PAGE_AREA_COLUMN)) ? index : -1)
        .filter(index => index !== -1);
}

/** Whether the mode field of the status column, cells 3 to 5 of row 2, shows the cursor (design of session 13, section 8) */
function onModeField(unit: HeadlessUnit): boolean {
    return /^[UuB]{3}$/.test(unit.screen.mask()[2].substring(3, 6));
}

describe('the cursor on a placeholder page', () => {
    it('underlines the field and shows *CRSR*; the text flashes dark on one tick in four, the underline stays', async () => {
        const unit = await onApt7();
        unit.panel.crsr();
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text).toEqual(reads[0].text);
            expect(read.mask[3]).toBe('.'.repeat(23));
        }
        expect(reads[0].text).toEqual([
            '--.-nm|                ',
            '------|                ',
            '   Leg|>Not built yet  ',
            '*CRSR*|                ',
        ]);
        expect(reads.map(read => read.mask[2]).sort())
            .toEqual([PLACEHOLDER_LIT, PLACEHOLDER_LIT, PLACEHOLDER_LIT, PLACEHOLDER_DARK].sort());
        expect(reads.filter(read => read.mask[2] === PLACEHOLDER_DARK)).toHaveLength(1);
        expect(unit.screen.pageBarColumn()).toBe(1); //The bar over APT, the first type on the bezel
        expect(unit.errors).toEqual([]);
    });

    it('goes off with CRSR again: the page id is back and no cell is underlined', async () => {
        const unit = await onApt7();
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.crsr();
        for (const read of await flashCycle(unit)) {
            expect(read.text[3]).toBe('APT 7 |                ');
            expect(read.mask).toEqual(ALL_NORMAL);
        }
    });

    it('steps the field with CLR and keeps the choice over a page change, until a power cycle', async () => {
        const unit = await onApt7();
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(placeholderField(unit)).toBe('>Session 20   ');
        unit.panel.clr();
        await unit.ticks();
        expect(placeholderField(unit)).toBe('>Not built yet');
        unit.panel.clr();
        await unit.ticks();
        expect(placeholderField(unit)).toBe('>Session 20   ');

        unit.panel.crsr();
        //A real page in between. No second placeholder is left, so this no longer shows that the choice belongs to its
        //page; it shows that the choice survives a page change and is still there when it comes back
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('APT 6 |                ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('APT 7 |                ');
        expect(placeholderField(unit)).toBe('>Session 20   ');

        await powerCycleToFrame(unit);
        await toApt7(unit);
        expect(unit.screen.text()[3]).toBe('APT 7 |                ');
        expect(placeholderField(unit)).toBe('>Not built yet');
    });

    it('takes CLR only with the cursor on', async () => {
        const unit = await onApt7();
        unit.panel.clr();
        await unit.ticks();
        expect(placeholderField(unit)).toBe('>Not built yet');
    });

    it('leaves the field and the page alone when the inner knob turns with the cursor on', async () => {
        const unit = await onApt7();
        unit.panel.crsr();
        await unit.ticks();
        const before = unit.screen.text();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(-2);
        await unit.ticks();
        expect(unit.screen.text()).toEqual(before);
        expect(cursorRows(unit)).toEqual([2]);
    });

    it('stays on the one field clockwise and reaches Leg counter-clockwise, and the page stays (session 13, 8.3)', async () => {
        const unit = await onApt7();
        unit.panel.crsr();
        await unit.ticks();
        const before = unit.screen.text();
        unit.panel.outer(1);
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([2]);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([]);
        expect(onModeField(unit)).toBe(true);
        unit.panel.outer(1);
        await unit.ticks();
        expect(unit.screen.text()).toEqual(before);
        expect(cursorRows(unit)).toEqual([2]);
        expect(onModeField(unit)).toBe(false);
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('APT 7 |                ');
    });

    it('forgets the choice of NAV 1 at a power cycle before the first frame is drawn', async () => {
        // The memory is reset before the main page is built: a reset after it would leave the new NAV 1 on the old choice
        const {unit} = await poweredUnit();
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()[1].substring(7)).toBe('> Fly -  --.-nm ');
        await powerCycleToFrame(unit);
        expect(unit.screen.text()[1].substring(7)).toBe(NAV1_EMPTY[1]);
    });

    it('is off after a power cycle with the cursor on (Review Focus 3)', async () => {
        const unit = await onApt7();
        unit.panel.crsr();
        await unit.ticks();
        await powerCycleToFrame(unit);
        for (const read of await flashCycle(unit)) {
            expect(read.text[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
            expect(read.mask).toEqual(ALL_NORMAL);
        }
    });

    it('changes nothing on the screen before the next display tick after CRSR and CLR', async () => {
        const unit = await onApt7();
        let text = unit.screen.text();
        let mask = unit.screen.mask();
        unit.panel.crsr();
        expect(unit.screen.text()).toEqual(text);
        expect(unit.screen.mask()).toEqual(mask);
        await unit.ticks();
        expect(unit.screen.text()).not.toEqual(text);

        text = unit.screen.text();
        mask = unit.screen.mask();
        unit.panel.clr();
        expect(unit.screen.text()).toEqual(text);
        expect(unit.screen.mask()).toEqual(mask);
        await unit.ticks();
        expect(placeholderField(unit)).toBe('>Session 20   ');
    });
});

describe('the cursor on a page of several fields', () => {
    it('starts on the first field, skips the text and the readonly button and stops at both ends', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new FieldsTestPage(props));
        expect(unit.screen.text()[1]).toBe('------|Text Locked     ');
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([0]);
        // The marker of the cyclic field is not underlined
        expect(unit.screen.mask()[0].substring(7, 11)).toMatch(/^\.[Uu]{3}$/);

        // Counter-clockwise from the first field to the mode field of the frame, Leg, which stops it (session 13, 8.3)
        const rows = [];
        const onMode = [];
        for (const clicks of [1, 1, 1, -1, -1, -1, -1, 1]) {
            unit.panel.outer(clicks);
            await unit.ticks();
            rows.push(cursorRows(unit));
            onMode.push(onModeField(unit));
        }
        expect(rows).toEqual([[2], [3], [3], [2], [0], [], [], [0]]);
        expect(onMode).toEqual([false, false, false, false, false, true, true, false]);
    });

    it('starts on the first field each time it is turned on (the KLN 89 trainer, T7)', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new FieldsTestPage(props));
        unit.panel.crsr();
        unit.panel.outer(2);
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([3]);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([]);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([0]);
    });

    it('flashes the ENT prompt in row 3 while the cursor is on a button, dark on one tick in four', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new FieldsTestPage(props));
        expect(unit.screen.text()[2].substring(0, 6)).toBe('   Leg');
        unit.panel.crsr();
        for (const read of await flashCycle(unit)) {
            expect(read.text[2].substring(0, 6)).toBe('   Leg');
        }

        unit.panel.outer(1);
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text[2].substring(0, 6)).toBe(`${ENT_PROMPT} Leg`);
        }
        expect(reads.map(read => read.mask[2].substring(0, 6)).sort()).toEqual(['......', '......', '......', 'BB....']);
    });

    it('leaves the cursor on the cyclic field at ENT, which the field does not take (#354 of the KLN 90B)', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new FieldsTestPage(props));
        unit.panel.crsr();
        unit.panel.ent();
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([0]);
        expect(unit.errors).toEqual([]);
    });

    it('gives the pulled inner knob to the field with the cursor on, and to the scan of the page with the cursor off', async () => {
        // The table of MainPage's dispatch in the spec of session 1, section 9: with the cursor on, as the pushed knob
        const {unit, props} = await poweredUnit();
        const page = new ScanTestPage(props);
        await showTestPage(unit, page);
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page.scans).toEqual([]);
        expect(page.children.get('field').turns).toEqual([1, -1]);
        expect(unit.screen.text()[3]).toBe('*CRSR*|                ');

        unit.panel.crsr();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page.scans).toEqual([1, -1]);
        expect(page.children.get('field').turns).toEqual([1, -1]);
        expect(unit.screen.text()[3]).toBe('VOR+1 |                ');
    });

    it('calls the button with ENT once and moves on to the next button', async () => {
        const {unit, props} = await poweredUnit();
        const page = new FieldsTestPage(props);
        const entered: number[] = [];
        page.onEnter = button => entered.push(button);
        await showTestPage(unit, page);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(entered).toEqual([1]);
        expect(cursorRows(unit)).toEqual([3]);
        expect(unit.errors).toEqual([]);
    });

    it('shows an error of ENT on the error page', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit();
        const page = new FieldsTestPage(props);
        const failure = new Error('the button failed');
        page.onEnter = () => {
            throw failure;
        };
        await showTestPage(unit, page);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.errors).toEqual([failure]);
        expect(consoleError.mock.calls).toEqual([[failure]]);
    });

    it('steps the cyclic field with CLR, and CLR does nothing on a button', async () => {
        const {unit, props} = await poweredUnit();
        const page = new FieldsTestPage(props);
        await showTestPage(unit, page);
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe('--.-nm|>Two            ');
        expect(page.choice).toBe(1);
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe('--.-nm|>Two            ');
        expect(unit.screen.text()[2]).toBe(`${ENT_PROMPT} Leg|Button 1        `);
    });
});

describe('the cursor\'s look by the kind of field (spec 5, the trainer)', () => {
    it('darkens a button as a whole on the page area: the underline goes dark too', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new FieldsTestPage(props));
        unit.panel.crsr();
        unit.panel.outer(1);
        const reads = await flashCycle(unit);
        expect(reads.map(read => read.mask[2]).sort()).toEqual([
            '.......UUUUUUUU........', '.......UUUUUUUU........', '.......UUUUUUUU........', 'BB.....BBBBBBBB........',
        ].sort());
    });

    it('keeps the underline of a data field lit on a full-screen page, and darkens a button there as a whole', async () => {
        const {unit, props} = await poweredUnit();
        await showOverlayTestPage(unit, new FullScreenFieldsTestPage(props));
        unit.panel.crsr();
        const onCyclic = await flashCycle(unit);
        expect(onCyclic.map(read => read.mask[0]).sort()).toEqual([
            '.UUU...................', '.UUU...................', '.UUU...................', '.uuu...................',
        ]);
        unit.panel.outer(1);
        const onButton = await flashCycle(unit);
        expect(onButton.map(read => read.mask[1]).sort()).toEqual([
            'BBBBBBBB...............', 'UUUUUUUU...............', 'UUUUUUUU...............', 'UUUUUUUU...............',
        ]);
    });

    it('underlines a cyclic field that has the cursor when its page is first rendered, before any display tick', async () => {
        // The first overlay of the main page renders at once, outside a tick (spec of session 2, section 4)
        const {unit, props} = await poweredUnit();
        unit.core.pageManager.startMainPage(props, p => new CursorOnCyclicTestPage(p));
        expect(unit.screen.text()[0]).toBe('>One' + ' '.repeat(19));
        expect(unit.screen.mask()[0]).toBe('.UUU' + '.'.repeat(19));
    });
});

describe('a field that turns readonly while the cursor is on (#217 of the KLN 90B)', () => {
    /** A unit with the fields test page and the cursor on the field of this row; the page records the buttons ENT calls */
    async function cursorOnRow(row: number): Promise<{ unit: HeadlessUnit, page: FieldsTestPage, entered: number[] }> {
        const {unit, props} = await poweredUnit();
        const page = new FieldsTestPage(props);
        const entered: number[] = [];
        page.onEnter = button => entered.push(button);
        await showTestPage(unit, page);
        unit.panel.crsr();
        unit.panel.outer({0: 0, 2: 1, 3: 2}[row]!);
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([row]);
        return {unit, page, entered};
    }

    it('keeps the cursor on its field when a field before it turns readonly', async () => {
        const {unit, page, entered} = await cursorOnRow(2);
        page.children.get('cyclic').isReadonly = true;
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([2]);
        unit.panel.ent();
        await unit.ticks();
        expect(entered).toEqual([1]);
    });

    it('moves the cursor to the field at its position when the field under it turns readonly, which loses the cursor', async () => {
        const {unit, page, entered} = await cursorOnRow(2);
        page.children.get('button1').isReadonly = true;
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([3]);
        expect(page.children.get('button1').isFocused).toBe(false);
        unit.panel.ent();
        await unit.ticks();
        expect(entered).toEqual([2]);
    });

    it('moves the cursor to the last field left when the last field turns readonly', async () => {
        const {unit, page, entered} = await cursorOnRow(3);
        page.children.get('button2').isReadonly = true;
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([2]);
        expect(page.children.get('button2').isFocused).toBe(false);
        unit.panel.ent();
        await unit.ticks();
        expect(entered).toEqual([1]);
    });

    it('turns the cursor off when no field is left', async () => {
        const {unit, page} = await cursorOnRow(0);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        for (const field of ['cyclic', 'button1', 'button2'] as const) {
            page.children.get(field).isReadonly = true;
        }
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([]);
        expect(page.cursorController.cursorActive).toBe(false);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('OTH 1 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('a page without a field', () => {
    it('takes no cursor', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new NoFieldTestPage(props));
        const text = unit.screen.text();
        expect(text[3]).toBe('CAL 1 |                ');
        unit.panel.crsr();
        for (const read of await flashCycle(unit)) {
            expect(read.text).toEqual(text);
            expect(read.mask).toEqual(ALL_NORMAL);
        }
    });
});

describe('the page stack', () => {
    it('shows a pushed page with its id and bar from the next tick, and the base page again when it is popped', async () => {
        const {unit, props} = await poweredUnit();
        const main = mainPage(unit);
        const nav1 = unit.screen.text();
        main.pushPage(new ScreensTestPage(props));
        expect(unit.screen.text()).toEqual(nav1);
        await unit.ticks();
        expect(unit.screen.text()).toEqual([
            '--.-nm|Screens         ',
            '------|                ',
            '   Leg|                ',
            'APT+4 |                ',
        ]);
        expect(unit.screen.pageBarColumn()).toBe(1);

        main.popPage();
        expect(unit.screen.text()[3]).toBe('APT+4 |                ');
        await unit.ticks();
        expect(unit.screen.text()).toEqual(nav1);
        expect(unit.screen.pageBarColumn()).toBe(91);
    });

    it('destroys a popped page', async () => {
        const {unit, props} = await poweredUnit();
        const page = new ScreensTestPage(props);
        const destroy = vi.spyOn(page, 'destroy');
        await showTestPage(unit, page);
        mainPage(unit).popPage();
        expect(destroy).toHaveBeenCalledOnce();
    });

    it('destroys the base page that a knob replaces, as the KLN 90B does (#96)', async () => {
        const {unit} = await poweredUnit();
        const nav1 = mainPage(unit).getPage();
        const nav1Destroy = vi.spyOn(nav1, 'destroy');
        unit.panel.outer(1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('FPL 0 |                ');
        expect(nav1Destroy).toHaveBeenCalledOnce();

        const fpl0 = mainPage(unit).getPage();
        const fpl0Destroy = vi.spyOn(fpl0, 'destroy');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('FPL 1 |                ');
        expect(fpl0Destroy).toHaveBeenCalledOnce();
    });

    it('closes the pushed pages when the base page is set, and the knobs step the tree from the new base page', async () => {
        const {unit, props} = await poweredUnit();
        const pushed = [new ScreensTestPage(props), new NoFieldTestPage(props)];
        const destroys = pushed.map(page => vi.spyOn(page, 'destroy'));
        await showTestPage(unit, pushed[0]);
        await showTestPage(unit, pushed[1]);
        mainPage(unit).setPage(new (PAGE_TREE[PAGE_TYPES.indexOf('OTH')][3])(props));
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('OTH 4 |                ');
        expect(unit.screen.pageBarColumn()).toBe(151);
        for (const destroy of destroys) {
            expect(destroy).toHaveBeenCalledOnce();
        }
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('OTH 5 |                ');
    });

    it('destroys the pushed pages and the base page at a power-off', async () => {
        const {unit, props} = await poweredUnit();
        const base = mainPage(unit).getPage();
        const pushed = new ScreensTestPage(props);
        const destroys = [vi.spyOn(base, 'destroy'), vi.spyOn(pushed, 'destroy')];
        await showTestPage(unit, pushed);
        unit.panel.power();
        for (const destroy of destroys) {
            expect(destroy).toHaveBeenCalledOnce();
        }
    });
});

describe('the keyboard on a cyclic field and on a button', () => {
    it('takes no key on either: nothing changes and the cursor stays', async () => {
        const {unit, props} = await poweredUnit();
        const page = new FieldsTestPage(props);
        const entered: number[] = [];
        page.onEnter = button => entered.push(button);
        await showTestPage(unit, page);
        unit.panel.crsr();
        await unit.ticks();
        const keys = ['O', 'T', 'A', 'B', '1', '2', ' '];
        for (const row of [0, 2]) {
            const text = unit.screen.text();
            for (const key of keys) {
                expect(page.cursorController.keyboard(key)).toBe(false);
            }
            await unit.ticks();
            expect(unit.screen.text()).toEqual(text);
            expect(cursorRows(unit)).toEqual([row]);
            unit.panel.outer(1);
            await unit.ticks();
        }
        expect(page.choice).toBe(0);
        expect(entered).toEqual([]);
    });
});
