import {describe, expect, it} from 'vitest';
import {FSComponent, VNode} from '@microsoft/msfs-sdk';
import {HeadlessUnit} from '../harness/boot';
import {FullScreenTestPage, NoFieldTestPage, poweredUnit, ScanTestPage, showOverlayTestPage, showTestPage} from '../harness/pages';
import {DirectToPage} from '../../src/pages/DirectToPage';
import {NearestMenuPage} from '../../src/pages/NearestMenuPage';
import {FourLinePage} from '../../src/pages/FourLinePage';
import {FullScreenPage} from '../../src/pages/FullScreenPage';
import {PAGE_TREE} from '../../src/pages/PageTrees';
import {PAGE_TYPES} from '../../src/Screen';
import {NO_CHILDREN, PageProps} from '../../src/pages/Page';
import {MainPage} from '../../src/pages/MainPage';
import {CursorController} from '../../src/pages/CursorController';

/** A class of the page tree: the main page takes only pages of the tree */
function treeClass(type: typeof PAGE_TYPES[number], index: number): new (props: PageProps) => FourLinePage {
    return PAGE_TREE[PAGE_TYPES.indexOf(type)][index];
}

/** A page of two screens on SET 3 with text in its first and its last cell. A subclass of SET 3, so that it is in the tree */
class TwoScreensTestPage extends treeClass('SET', 2) {
    readonly pageType = 'SET';
    readonly pageNumber = 3;
    readonly children = NO_CHILDREN;
    readonly cursorController = new CursorController(NO_CHILDREN);
    override numPages = 2;

    render(): VNode {
        return (<pre>{'A' + ' '.repeat(15) + '\n\n\n' + ' '.repeat(15) + 'Z'}</pre>);
    }
}

/** A page without a page type and so without a bar; a subclass of NAV 1, so that it is in the tree */
class NoTypeTestPage extends treeClass('NAV', 0) {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children = NO_CHILDREN;
    readonly cursorController = new CursorController(NO_CHILDREN);

    render(): VNode {
        return (<pre>{'no type'}</pre>);
    }
}

/** Boots a powered unit on the frame, and returns it with the props the core published and its main page */
async function poweredMainPage(): Promise<{ unit: HeadlessUnit, props: PageProps, main: MainPage }> {
    const {unit, props} = await poweredUnit();
    return {unit, props, main: unit.core.pageManager.getMainPage()!};
}

describe('MainPage', () => {
    it('shows another page, its id and its bar only from the next display tick', async () => {
        const {unit, props, main} = await poweredMainPage();
        const before = unit.screen.text();
        main.setPage(new TwoScreensTestPage(props));
        expect(unit.screen.text()).toEqual(before);
        expect(unit.screen.pageBarColumn()).toBe(91);

        await unit.ticks();
        expect(unit.screen.text()).toEqual([
            '--.-nm|A               ',
            '------|                ',
            '   Leg|                ',
            'SET+3 |               Z',
        ]);
        expect(unit.screen.pageBarColumn()).toBe(136);
        expect(main.getPage()).toBeInstanceOf(TwoScreensTestPage);
    });

    it('shows no bar and no page id for a page outside the page types', async () => {
        const {unit, props, main} = await poweredMainPage();
        main.setPage(new NoTypeTestPage(props));
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe('--.-nm|no type         ');
        expect(unit.screen.text()[3]).toBe('      |                ');
        expect(unit.screen.pageBarColumn()).toBeNull();
    });

    it('starts the knobs from the page that was set', async () => {
        const {unit, props, main} = await poweredMainPage();
        main.setPage(new (treeClass('OTH', 3))(props));
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('OTH 4 |                ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('OTH 5 |                ');
        expect(unit.screen.pageBarColumn()).toBe(151);
    });
});

describe('MainPage and the inner knob pulled out', () => {
    it('tells the page of the pull and the push', async () => {
        // NAV 4 shows its scan field from the pull and removes it at the push (design of session 12, section 8.8)
        const {unit, props} = await poweredMainPage();
        const page = new ScanTestPage(props);
        await showTestPage(unit, page);
        unit.panel.pullScan();
        unit.panel.pushScan();
        // With the cursor on as well
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.pushScan();
        // After the core has set the knob's position
        expect(page.knob).toEqual(['pulled true', 'pushed false', 'pulled true', 'pushed false']);

        // Only the page shown is told: not the page beneath a pushed page, nor the one beneath a full-screen page
        const top = new ScanTestPage(props);
        await showTestPage(unit, top);
        unit.panel.pullScan();
        unit.panel.pushScan();
        expect(top.knob).toEqual(['pulled true', 'pushed false']);
        expect(page.knob).toHaveLength(4);
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        unit.panel.pullScan();
        unit.panel.pushScan();
        expect(top.knob).toHaveLength(2);
        expect(unit.errors).toEqual([]);
    });
});

/** A full-screen page that hides its second row in the redraw, while its render() shows it */
class HiddenRowTestPage extends FullScreenPage {
    readonly children = NO_CHILDREN;
    readonly cursorController = new CursorController(NO_CHILDREN);
    private readonly rowRef = FSComponent.createRef<HTMLSpanElement>();

    render(): VNode {
        return (<pre>{'First\n'}<span ref={this.rowRef}>Second</span></pre>);
    }

    protected override redraw(): void {
        this.rowRef.instance.classList.add('d-none');
    }
}

describe('MainPage and a full-screen page shown again (FullScreenPage.renderInto)', () => {
    it('redraws it when the full-screen page over it closes (#754)', async () => {
        const {unit, props, main} = await poweredMainPage();
        await showOverlayTestPage(unit, new HiddenRowTestPage(props));
        const before = unit.screen.text();
        expect(before.join()).toContain('First');
        expect(before.join()).not.toContain('Second');
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        expect(unit.screen.text()[0]).toBe('Full screen test page A');
        main.popOverlayPage();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(before);
        expect(unit.errors).toEqual([]);
    });
});

describe('MainPage and a page shown again (FourLinePage.shownAgain; design of session 12, section 8.8)', () => {
    it('tells the page a pop leaves on top, before the next event acts on it, and not when another page took its place (a call)', async () => {
        const {unit, props, main} = await poweredMainPage();
        const base = new ScanTestPage(props);
        await showTestPage(unit, base);

        // A pushed page under another removed: the page on top stays, nothing shows again
        const under = new NoFieldTestPage(props);
        const over = new NoFieldTestPage(props);
        await showTestPage(unit, under);
        await showTestPage(unit, over);
        main.popPage(under);
        await unit.ticks();
        expect(base.shownAgainAt).toEqual([]);
        // The page on top popped: the base shows again, told once, in the display tick that draws it
        main.popPage(over);
        expect(base.shownAgainAt).toEqual([]);
        await unit.ticks(2);
        expect(base.shownAgainAt).toEqual([0]);

        // NRST over the Direct To page drops it and pushes the menu at once: not told
        unit.panel.directTo();
        await unit.ticks();
        expect(main.getPage()).toBeInstanceOf(DirectToPage);
        unit.panel.nrst();
        await unit.ticks();
        expect(main.getPage()).toBeInstanceOf(NearestMenuPage);
        expect(base.shownAgainAt).toEqual([0]);
        // CLR on the menu pops it: the base shows again
        unit.panel.clr();
        await unit.ticks();
        expect(main.getPage()).toBe(base);
        expect(base.shownAgainAt).toEqual([0, 0]);

        // MSG over the Direct To page drops it and pushes the message page at once: not told, nor when the message page
        // closes (a call: the frame was only covered)
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.msg();
        await unit.ticks();
        expect(main.getOverlayPage()).not.toBe(null);
        for (let i = 0; i < 5 && main.getOverlayPage() !== null; i++) {
            unit.panel.msg();
            await unit.ticks();
        }
        expect(main.getOverlayPage()).toBe(null);
        expect(main.getPage()).toBe(base);
        expect(base.shownAgainAt).toEqual([0, 0]);

        // The pulled knob that closes the Direct To page with its cursor off: told before the knob acts on the base
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.inner(1);
        expect(main.getPage()).toBe(base);
        expect(base.scans).toEqual([1]);
        expect(base.shownAgainAt).toEqual([0, 0, 0]);
        await unit.ticks(2);
        expect(base.shownAgainAt).toEqual([0, 0, 0]);
        expect(unit.errors).toEqual([]);
    });

    it('tells it of every page that covered it by `uncovered`, a full-screen page too, once and before the next event acts on it (#665)', async () => {
        const {unit, props, main} = await poweredMainPage();
        const base = new ScanTestPage(props);
        await showTestPage(unit, base);
        expect(base.uncoveredAt).toEqual([]);

        // A full-screen page closed over another one uncovers nothing yet
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        main.popOverlayPage();
        await unit.ticks();
        expect(base.uncoveredAt).toEqual([]);
        main.popOverlayPage();
        await unit.ticks(2);
        expect(base.uncoveredAt).toEqual([0]);
        expect(base.shownAgainAt).toEqual([]);

        // MSG over the Direct To page: one covering, told once at its end
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.msg();
        await unit.ticks();
        expect(base.uncoveredAt).toEqual([0]);
        unit.panel.msg();
        await unit.ticks(2);
        expect(main.getPage()).toBe(base);
        expect(base.uncoveredAt).toEqual([0, 0]);
        expect(base.shownAgainAt).toEqual([]);

        // The knob that closes the message page: told before it acts on the base
        unit.panel.pullScan();
        unit.panel.msg();
        await unit.ticks();
        unit.panel.inner(1);
        expect(base.scans).toEqual([1]);
        expect(base.uncoveredAt).toEqual([0, 0, 0]);
        await unit.ticks(2);
        expect(base.uncoveredAt).toEqual([0, 0, 0]);
        expect(unit.errors).toEqual([]);
    });
});
