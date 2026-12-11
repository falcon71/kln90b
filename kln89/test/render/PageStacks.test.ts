import {afterEach, describe, expect, it, vi} from 'vitest';
import {Nav4Page} from '../../src/pages/Nav4Page';
import {HeadlessUnit} from '../harness/boot';
import {
    FULL_SCREEN_ROWS,
    FullScreenFieldsTestPage,
    FullScreenTestPage,
    InnerKnobTestPage,
    mainPage,
    NAV1_EMPTY,
    NoBarTestPage,
    PlaceholderTestPage,
    poweredUnit,
    ScanTestPage,
    ScreensTestPage,
    showOverlayTestPage,
    showTestPage,
} from '../harness/pages';
import {PageProps} from '../../src/pages/Page';

afterEach(() => {
    vi.restoreAllMocks();
});

/** The screen after each of four display ticks: one cycle of the flash */
async function flashCycle(unit: HeadlessUnit): Promise<{ text: string[], mask: string[] }[]> {
    const reads = [];
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        reads.push({text: unit.screen.text(), mask: unit.screen.mask()});
    }
    return reads;
}

/** A powered unit with the placeholder test page pushed over NAV 1, with the cursor on its field */
async function onPlaceholderWithCursor(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit();
    await showTestPage(unit, new PlaceholderTestPage(props));
    unit.panel.crsr();
    await unit.ticks();
    expect(unit.screen.text()[3]).toBe('*CRSR*|                ');
    return {unit, props};
}

describe('the overlay stack', () => {
    it('shows a full-screen page over the whole screen from the next tick, without a bar', async () => {
        const {unit, props} = await poweredUnit();
        const nav1 = unit.screen.text();
        const page = new FullScreenTestPage(props);
        mainPage(unit).pushOverlayPage(page);
        expect(unit.screen.text()).toEqual(nav1);
        expect(mainPage(unit).getOverlayPage()).toBe(page);
        await unit.ticks();
        expect(unit.screen.text()).toEqual(FULL_SCREEN_ROWS);
        expect(unit.screen.mask()).toEqual(Array(4).fill('.'.repeat(23)));
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('shows the frame again when it is popped, with the same page and the cursor still on', async () => {
        const {unit, props} = await onPlaceholderWithCursor();
        const placeholder = unit.screen.text();
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        expect(unit.screen.text()).toEqual(FULL_SCREEN_ROWS);

        mainPage(unit).popOverlayPage();
        expect(unit.screen.text()).toEqual(FULL_SCREEN_ROWS);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text).toEqual(placeholder);
        }
        expect(reads.map(read => read.mask[2]).sort()).toEqual([
            '........UUUUUUUUUUUUU..', '........UUUUUUUUUUUUU..', '........UUUUUUUUUUUUU..', '........uuuuuuuuuuuuu..',
        ]);
        //The bar over APT, the first type on the bezel
        expect(unit.screen.pageBarColumn()).toBe(1);
    });

    it('shows the full-screen page beneath when the top one is popped', async () => {
        const {unit, props} = await poweredUnit();
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        await showOverlayTestPage(unit, new FullScreenFieldsTestPage(props));
        expect(unit.screen.text()[1]).toBe('Button 1' + ' '.repeat(15));
        mainPage(unit).popOverlayPage();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(FULL_SCREEN_ROWS);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(FullScreenTestPage);
    });

    it('destroys a popped full-screen page, and the overlay at a power-off', async () => {
        const {unit, props} = await poweredUnit();
        const popped = new FullScreenTestPage(props);
        const poppedDestroy = vi.spyOn(popped, 'destroy');
        await showOverlayTestPage(unit, popped);
        mainPage(unit).popOverlayPage();
        expect(poppedDestroy).toHaveBeenCalledOnce();

        const shown = new FullScreenTestPage(props);
        const shownDestroy = vi.spyOn(shown, 'destroy');
        await showOverlayTestPage(unit, shown);
        unit.panel.power();
        expect(shownDestroy).toHaveBeenCalledOnce();
    });

    it('takes the cursor: CRSR turns it on on the overlay, and the button goes dark as a whole on the dark tick', async () => {
        // A prompt goes dark as a whole, its underline too (spec of session 2, section 5; the trainer's start-up pages)
        const {unit, props} = await poweredUnit();
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        unit.panel.crsr();
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text).toEqual(FULL_SCREEN_ROWS);
            expect(read.mask[0]).toBe('.'.repeat(23));
        }
        expect(reads.map(read => read.mask[2]).sort()).toEqual([
            '......BBBBBB...........', '......UUUUUU...........', '......UUUUUU...........', '......UUUUUU...........',
        ]);
    });

    it('keeps the knobs from the page tree while it shows with its cursor off', async () => {
        const {unit, props} = await poweredUnit();
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()).toEqual(FULL_SCREEN_ROWS);
        mainPage(unit).popOverlayPage();
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
    });
});

describe('the events on a full-screen page', () => {
    /** The rows of the full-screen page with a cursor on them */
    function cursorRows(unit: HeadlessUnit): number[] {
        return unit.screen.mask().map((row, index) => /[UB]/.test(row) ? index : -1).filter(index => index !== -1);
    }

    it('steps the cyclic field under its cursor with CLR, and the page beneath keeps its choice', async () => {
        const {unit, props} = await poweredUnit();
        await showOverlayTestPage(unit, new FullScreenFieldsTestPage(props));
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe('>Two' + ' '.repeat(19));
        mainPage(unit).popOverlayPage();
        await unit.ticks();
        // NAV 1's line 2 keeps its first choice
        expect(unit.screen.text()[1].substring(7)).toBe(NAV1_EMPTY[1]);
    });

    it('moves its cursor with the outer knob and gives ENT to the button under it', async () => {
        const {unit, props} = await poweredUnit();
        const page = new FullScreenFieldsTestPage(props);
        await showOverlayTestPage(unit, page);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([0]);
        unit.panel.outer(1);
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([1]);
        unit.panel.ent();
        await unit.ticks();
        expect(page.entered).toEqual([1]);
        expect(cursorRows(unit)).toEqual([2]);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(cursorRows(unit)).toEqual([1]);
        expect(unit.screen.text()[3]).toBe(' '.repeat(23));
        expect(unit.errors).toEqual([]);
    });

    it('gives the pulled knob with the cursor off to its scan handler, in both directions', async () => {
        const {unit, props} = await poweredUnit();
        const page = new FullScreenFieldsTestPage(props);
        await showOverlayTestPage(unit, page);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page.scans).toEqual([1, -1]);
        expect(unit.screen.text()[0]).toBe('>One' + ' '.repeat(19));
    });
});

describe('a pushed page', () => {
    it('is popped by the outer knob it does not handle, and the base page changes its type in the same tick', async () => {
        const {unit, props} = await poweredUnit();
        const pushed = new ScreensTestPage(props);
        const destroy = vi.spyOn(pushed, 'destroy');
        await showTestPage(unit, pushed);
        expect(unit.screen.text()[3]).toBe('APT+4 |                ');
        unit.panel.outer(1);
        expect(destroy).toHaveBeenCalledOnce();
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('FPL 0 |                ');
        expect(unit.screen.pageBarColumn()).toBe(106);
        expect(unit.errors).toEqual([]);
    });

    it('is popped by the inner knob it does not handle, and the base page steps within its type', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new ScreensTestPage(props));
        unit.panel.inner(-1);
        await unit.ticks();
        // NAV 4, which has no page id: its row 3 is its field, the groundspeed (design of session 12, section 8.6)
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(unit.screen.text()[3]).toBe('>  0kt|                ');
    });

    it('keeps the inner knob it handles, and the base page stays', async () => {
        const {unit, props} = await poweredUnit();
        const page = new InnerKnobTestPage(props);
        await showTestPage(unit, page);
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page.turns).toEqual([1, -1]);
        expect(unit.screen.text()[0]).toBe('--.-nm|Inner knob      ');
        mainPage(unit).popPage();
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
    });

    it('is not popped by the pulled inner knob it does not handle, in either direction', async () => {
        // The pulled knob goes only to the page's scan handler and never pops a page: the KLN 90B's behavior, taken as
        // the working assumption, since the trainer evidence of the rule covers the outer and the inner knob only
        const {unit, props} = await poweredUnit();
        const beneath = new ScanTestPage(props);
        const pushed = new ScreensTestPage(props);
        const destroy = vi.spyOn(pushed, 'destroy');
        await showTestPage(unit, beneath);
        await showTestPage(unit, pushed);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(destroy).not.toHaveBeenCalled();
        expect(beneath.scans).toEqual([]);
        expect(unit.screen.text()[3]).toBe('APT+4 |                ');
        expect(unit.errors).toEqual([]);
    });

    it('takes the outer knob to its fields with the cursor on, and is not popped', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new ScanTestPage(props));
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('*CRSR*|                ');
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('VOR+1 |                ');
    });
});

describe('the page bar', () => {
    it('is not shown over a page that has none', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new NoBarTestPage(props));
        expect(unit.screen.text()[0]).toBe('--.-nm|No bar          ');
        expect(unit.screen.pageBarColumn()).toBeNull();
        mainPage(unit).popPage();
        await unit.ticks();
        expect(unit.screen.pageBarColumn()).toBe(91);
    });
});
