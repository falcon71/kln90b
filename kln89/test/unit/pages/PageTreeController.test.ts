import {describe, expect, it} from 'vitest';
import {FSComponent, VNode} from '@microsoft/msfs-sdk';
import {FourLinePage} from '../../../src/pages/FourLinePage';
import {NO_CHILDREN, PageProps} from '../../../src/pages/Page';
import {NO_CURSOR_CONTROLLER} from '../../../src/pages/CursorController';
import {PageTree, PageTreeController} from '../../../src/pages/PageTreeController';

// The page tree of the unit has no page of several screens yet, and a page outside the tree never reaches the tree
// controller, so the inner knob's walk through the screens is held here, over a tree of the test's own

abstract class TestPage extends FourLinePage {
    readonly pageType = 'APT';
    readonly children = NO_CHILDREN;
    readonly cursorController = NO_CURSOR_CONTROLLER;

    render(): VNode {
        return FSComponent.buildComponent('pre', null)!;
    }
}

class FirstPage extends TestPage {
    readonly pageNumber = 1;
}

/** A page of three screens between two pages of one */
class ScreensPage extends TestPage {
    readonly pageNumber = 2;
    numPages = 3;
}

class LastPage extends TestPage {
    readonly pageNumber = 3;
}

/** A group of one page */
class OnlyPage extends TestPage {
    readonly pageNumber = 1;
}

const TREE: PageTree = [[FirstPage, ScreensPage, LastPage], [OnlyPage]];

const PROPS = {} as PageProps;

/** A controller on a new page of this class, and the pages it reported as changed */
function controllerOn(type: new (props: PageProps) => FourLinePage): { controller: PageTreeController, changed: FourLinePage[] } {
    const changed: FourLinePage[] = [];
    const controller = new PageTreeController(TREE, new type(PROPS), PROPS, page => changed.push(page));
    return {controller, changed};
}

/** The page shown as its class name and its screen */
function shown(controller: PageTreeController): string {
    return `${controller.currentPage.constructor.name} ${controller.currentPage.currentPage}`;
}

/** Turns the inner knob step by step and records the page shown after each step */
function walk(controller: PageTreeController, direction: number, steps: number): string[] {
    const pages: string[] = [];
    for (let i = 0; i < steps; i++) {
        controller.moveSubpage(direction);
        pages.push(shown(controller));
    }
    return pages;
}

describe('PageTreeController, the inner knob', () => {
    it('walks forward through the screens of a page, then to the next page at its first screen, and wraps in the group', () => {
        const {controller} = controllerOn(FirstPage);
        expect(walk(controller, 1, 5)).toEqual([
            'ScreensPage 0',
            'ScreensPage 1',
            'ScreensPage 2',
            'LastPage 0',
            'FirstPage 0',
        ]);
    });

    it('walks backward from the first screen into the last screen of the page before, and wraps in the group', () => {
        const {controller} = controllerOn(FirstPage);
        expect(walk(controller, -1, 5)).toEqual([
            'LastPage 0',
            'ScreensPage 2',
            'ScreensPage 1',
            'ScreensPage 0',
            'FirstPage 0',
        ]);
    });

    it('builds a new page only when it leaves a page, not for a step between screens', () => {
        const {controller, changed} = controllerOn(LastPage);
        const screens = walk(controller, -1, 3);
        expect(screens).toEqual(['ScreensPage 2', 'ScreensPage 1', 'ScreensPage 0']);
        expect(changed.map(page => page.constructor.name)).toEqual(['ScreensPage']);
    });

    it('stays on the page in a group of one page', () => {
        const {controller, changed} = controllerOn(OnlyPage);
        const page = controller.currentPage;
        controller.moveSubpage(1);
        controller.moveSubpage(-1);
        expect(controller.currentPage).toBe(page);
        expect(changed).toEqual([]);
    });
});

describe('FourLinePage.setCurrentPage', () => {
    it('keeps the screen inside the screens of the page', () => {
        const page = new ScreensPage(PROPS);
        page.setCurrentPage(5);
        expect(page.currentPage).toBe(2);
        page.setCurrentPage(-1);
        expect(page.currentPage).toBe(0);
        page.setCurrentPage(1);
        expect(page.currentPage).toBe(1);
    });
});
