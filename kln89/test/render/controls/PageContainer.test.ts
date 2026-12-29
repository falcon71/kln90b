import {describe, expect, it} from 'vitest';
import {
    flashLooks, FullScreenTestPage, mainPage, NoFieldTestPage, powerCycleToFrame, poweredUnit, poweredUnitWithoutFix,
    showOverlayTestPage, showTestPage, startedUnit,
} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {showPage} from '../../harness/waypointPages';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {InitializationPage} from '../../../src/pages/startup/InitializationPage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';

// Keyboard mode, a feature of the KLN 90B the real unit does not have (spec of session 4, section 9): its switches on
// and off. The keys themselves are in test/render/services/KeyboardService.test.ts

/** Cells 0 to 5 of row 3 of the status column: the page id, `*CRSR*` or `*KYBD*` */
function row3(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/** A powered unit on the test database at VOR 1, which shows BAE, with the cursor off */
async function vorUnit(): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit({facilities: testDatabase()});
    await showPage(unit, 'VOR', 1);
    await unit.ticks();
    expect(row3(unit)).toBe('VOR 1 ');
    return unit;
}

/** VOR 1 in keyboard mode, by the H event */
async function vorInKeyboardMode(): Promise<HeadlessUnit> {
    const unit = await vorUnit();
    unit.panel.keyboard();
    await unit.ticks();
    expect(row3(unit)).toBe('*KYBD*');
    return unit;
}

/** Whether a key reaches the field: K on the first cell of the VOR ident would show KLO */
async function keyReachesField(unit: HeadlessUnit): Promise<boolean> {
    unit.panel.type('K');
    await unit.ticks();
    return unit.screen.text()[0].substring(8, 11) === 'KLO';
}

describe('keyboard mode, on and off', () => {
    it('turns the cursor on and shows *KYBD* at the H event; the event again shows *CRSR*, the cursor staying on', async () => {
        const unit = await vorUnit();
        unit.panel.keyboard();
        await unit.ticks();
        expect(row3(unit)).toBe('*KYBD*');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(unit.core.pageManager.isKeyboardActive()).toBe(true);
        // *KYBD* flashes, dark on the dark tick, as the KLN 90B's KYBD does (the maintainer, 2026-12-09)
        const looks = await flashLooks(unit);
        expect(looks.text[3].substring(0, 6)).toBe('*KYBD*');
        expect(looks.lit[3].substring(0, 6)).toBe('......');
        expect(looks.dark[3].substring(0, 6)).toBe('BBBBBB');

        unit.panel.keyboard();
        await unit.ticks();
        expect(row3(unit)).toBe('*CRSR*');
        // *CRSR* is steady
        const crsrLooks = await flashLooks(unit);
        expect([crsrLooks.lit[3].substring(0, 6), crsrLooks.dark[3].substring(0, 6)]).toEqual(['......', '......']);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(await keyReachesField(unit)).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('starts with the cursor that is on already, where it is', async () => {
        const unit = await vorUnit();
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.keyboard();
        await unit.ticks();
        expect(row3(unit)).toBe('*KYBD*');
        expect(unit.screen.mask()[0].search(/[Uu]/)).toBe(9);
    });

    it('turns on by a left click on cells 0 to 5 of row 3, the cursor first; a click elsewhere does nothing', async () => {
        for (const column of [0, 5]) {
            const unit = await vorUnit();
            unit.panel.clickCell(3, column);
            await unit.ticks();
            expect(row3(unit)).toBe('*KYBD*');
            expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
            expect(await keyReachesField(unit)).toBe(true);
        }
        const unit = await vorUnit();
        for (const [row, column] of [[3, 6], [2, 0], [3, 12]]) {
            unit.panel.clickCell(row, column);
            await unit.ticks();
            expect(row3(unit)).toBe('VOR 1 ');
        }
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
    });

    it('turns on by a left click up to the edges of those cells, and not one pixel beyond them', async () => {
        // The display starts at pixel 27, 94 of the panel and a cell is 35 by 45 pixels (test/unit/Screen.test.ts), so
        // cells 0 to 5 of row 3 are the pixels 27 to 236 by 229 to 273
        for (const [x, y] of [[27, 229], [236, 273]]) {
            const unit = await vorUnit();
            unit.panel.clickAt(x, y);
            await unit.ticks();
            expect(row3(unit), `${x}, ${y}`).toBe('*KYBD*');
        }
        const unit = await vorUnit();
        for (const [x, y] of [[26, 250], [237, 250], [100, 228], [100, 274]]) {
            unit.panel.clickAt(x, y);
            await unit.ticks();
            expect(row3(unit), `${x}, ${y}`).toBe('VOR 1 ');
        }
    });

    it('stays on at a left click while on: the sim turns repeated Enter keys into left clicks (the KLN 90B)', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.clickCell(3, 2);
        await unit.ticks();
        expect(row3(unit)).toBe('*KYBD*');
        expect(await keyReachesField(unit)).toBe(true);
    });

    // The Direct To page has its own row 3 while the cursor is off, but gives it to *CRSR* and *KYBD* (NAV 4 does not, #636)
    it('starts on the Direct To page with its cursor off', async () => {
        const unit = await vorUnit();
        unit.panel.directTo();
        unit.panel.crsr();
        await unit.ticks();
        expect(row3(unit)).toBe('DIR   '); // Precondition
        unit.panel.keyboard();
        await unit.ticks();
        expect(row3(unit)).toBe('*KYBD*');
        expect(unit.core.pageManager.isKeyboardActive()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('ends 100 ms after Escape', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.key('Escape');
        await unit.advance(50);
        expect(unit.core.pageManager.isKeyboardActive()).toBe(true);
        await unit.advance(50);
        await unit.ticks();
        expect(row3(unit)).toBe('*CRSR*');
        expect(await keyReachesField(unit)).toBe(false);
    });

    it('ends at a right click anywhere', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.clickCell(1, 15, 'right');
        await unit.ticks();
        expect(row3(unit)).toBe('*CRSR*');
        expect(await keyReachesField(unit)).toBe(false);
    });

    it('ends when the input loses the focus', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.blurKeyboard();
        await unit.ticks();
        expect(row3(unit)).toBe('*CRSR*');
        expect(await keyReachesField(unit)).toBe(false);
    });

    it('ends when CRSR turns the cursor off, and stays off when the cursor comes on again', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.crsr();
        await unit.ticks();
        expect(row3(unit)).toBe('VOR 1 ');
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        unit.panel.crsr();
        await unit.ticks();
        expect(row3(unit)).toBe('*CRSR*');
        expect(await keyReachesField(unit)).toBe(false);
    });

    it('ends when the approval of a waypoint is left by the outer knob, which turns the cursor off', async () => {
        const {unit} = await poweredUnitWithoutFix({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        await showPage(unit, 'SET', 1);
        unit.panel.keyboard();
        unit.panel.type('BAE');
        await unit.ticks();
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(row3(unit)).toBe('*KYBD*');
        unit.panel.key('Home'); // the outer knob: the next page type, the cursor off
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(WaypointConfirmPage);
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(row3(unit)).toBe('NDB 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('ends when a full-screen page shows over the frame, and stays off when it is gone', async () => {
        const unit = await vorInKeyboardMode();
        await showOverlayTestPage(unit, new FullScreenTestPage(mainPage(unit).props));
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        mainPage(unit).popOverlayPage();
        await unit.ticks();
        expect(row3(unit)).toBe('*CRSR*');
        expect(await keyReachesField(unit)).toBe(false);
    });

    it('cannot start on the approval of a waypoint, which has no cursor: the event and the click do nothing', async () => {
        const {unit} = await poweredUnitWithoutFix({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
        await typeIdent(unit, 'BAE', 0, 16);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(row3(unit)).toBe('VOR 1 ');
        unit.panel.keyboard();
        unit.panel.clickCell(3, 3);
        await unit.ticks();
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(row3(unit)).toBe('VOR 1 ');
        // The container's own rule, under the core's: the mode does not start without a cursor
        unit.core.pageManager.toggleKeyboard();
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('continues on the approval when it was on: *KYBD* shows there and Enter approves', async () => {
        const {unit} = await poweredUnitWithoutFix({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        await showPage(unit, 'SET', 1);
        unit.panel.keyboard();
        unit.panel.type('BAE');
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect([row3(unit), unit.core.pageManager.isKeyboardActive()]).toEqual(['*KYBD*', true]);
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(WaypointConfirmPage);
        expect(row3(unit)).toBe('*KYBD*');
    });

    it('ends at a power-off and is off after the next power-on', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.power();
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(document.querySelector('input.keyboard'));
        unit.panel.power();
        await powerCycleToFrame(unit);
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        await showPage(unit, 'VOR', 1);
        unit.panel.crsr();
        await unit.ticks();
        expect(row3(unit)).toBe('*CRSR*');
        expect(await keyReachesField(unit)).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('does not start on a page without a field', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new NoFieldTestPage(props));
        const before = row3(unit);
        unit.panel.keyboard();
        unit.panel.clickCell(3, 3);
        await unit.ticks();
        expect(row3(unit)).toBe(before);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
    });

    it('does nothing on a full-screen page, the Initialization page: no *KYBD*, the cursor and the screen unchanged', async () => {
        const {unit} = await startedUnit();
        unit.panel.ent(); // the Self Test page to the Initialization page
        await unit.ticks(2);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(InitializationPage);
        const text = unit.screen.text();
        const mask = unit.screen.mask();
        unit.panel.keyboard();
        unit.panel.clickCell(3, 3);
        await unit.ticks(4); // a whole flash cycle: the same phase as before
        expect(unit.screen.text()).toEqual(text);
        expect(unit.screen.mask()).toEqual(mask);
        expect(unit.screen.text().join('\n')).not.toContain('*KYBD*');
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(InitializationPage);
        expect(unit.errors).toEqual([]);
    });
});
