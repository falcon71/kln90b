import {describe, expect, it} from 'vitest';
import {FSComponent, VNode} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {FourLinePage} from '../../src/pages/FourLinePage';
import {PAGE_TREE} from '../../src/pages/PageTrees';
import {PAGE_TYPES} from '../../src/Screen';
import {NO_CHILDREN, PageProps} from '../../src/pages/Page';
import {MainPage} from '../../src/pages/MainPage';
import {NO_CURSOR_CONTROLLER} from '../../src/pages/CursorController';
import {KLN89BCore, PropsReadyEvent} from '../../src/KLN89BCore';

/** A class of the page tree: the main page takes only pages of the tree */
function treeClass(type: typeof PAGE_TYPES[number], index: number): new (props: PageProps) => FourLinePage {
    return PAGE_TREE[PAGE_TYPES.indexOf(type)][index];
}

/** A page of two screens on SET 3 with text in its first and its last cell. A subclass of SET 3, so that it is in the tree */
class TwoScreensTestPage extends treeClass('SET', 2) {
    readonly pageType = 'SET';
    readonly pageNumber = 3;
    readonly children = NO_CHILDREN;
    readonly cursorController = NO_CURSOR_CONTROLLER;
    numPages = 2;

    render(): VNode {
        return (<pre>{'A' + ' '.repeat(15) + '\n\n\n' + ' '.repeat(15) + 'Z'}</pre>);
    }
}

/** A page without a page type and so without a bar; a subclass of NAV 1, so that it is in the tree */
class NoTypeTestPage extends treeClass('NAV', 0) {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children = NO_CHILDREN;
    readonly cursorController = NO_CURSOR_CONTROLLER;

    render(): VNode {
        return (<pre>{'no type'}</pre>);
    }
}

/** Boots and powers on a unit, and returns it with the props the core published */
async function poweredUnit(): Promise<{ unit: HeadlessUnit, props: PageProps, main: MainPage }> {
    let props: PageProps | undefined;
    const unit = await bootUnit({
        beforeInit: (core: KLN89BCore) => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
    });
    unit.panel.power();
    await unit.ticks();
    return {unit, props: props!, main: unit.core.pageManager.getMainPage()!};
}

describe('MainPage', () => {
    it('shows another page, its id and its bar only from the next display tick', async () => {
        const {unit, props, main} = await poweredUnit();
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
        const {unit, props, main} = await poweredUnit();
        main.setPage(new NoTypeTestPage(props));
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe('--.-nm|no type         ');
        expect(unit.screen.text()[3]).toBe('      |                ');
        expect(unit.screen.pageBarColumn()).toBeNull();
    });

    it('starts the knobs from the page that was set', async () => {
        const {unit, props, main} = await poweredUnit();
        main.setPage(new (treeClass('OTH', 1))(props));
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('OTH 2 |                ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('OTH 3 |                ');
        expect(unit.screen.pageBarColumn()).toBe(151);
    });
});
