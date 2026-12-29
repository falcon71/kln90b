import {describe, expect, it, vi} from 'vitest';
import {bootUnit, settle} from '../../harness/boot';
import {Screen} from '../../harness/render/screen';
import {showSuperNav5} from '../../harness/render/superNav5';
import {fplIdents} from '../../harness/readers';
import {savedFlightplan} from '../../harness/storage';
import {airport} from '@klncore/testing/navdata/builders';
import {MainPage} from '../../../src/pages/MainPage';
import {MessagePage} from '../../../src/controls/MessagePage';
import {Set0Page} from '../../../src/pages/left/Set0Page';
import {SuperNav5Page} from '../../../src/pages/left/SuperNav5Page';

describe('keyboard mode (characterization, #75)', () => {
    // The test calls the key handler on the input element. It does not test how Coherent delivers the key.
    it('leaves keyboard mode when Escape is pressed', async () => {
        const unit = await bootUnit();
        await unit.panel.cursor('R');
        const input = document.querySelector('input.keyboard') as HTMLInputElement;

        // A left click on the CRSR field of the right status line enters keyboard mode
        input.dispatchEvent(new MouseEvent('mousedown', {button: 0, screenX: 700, screenY: 350}));
        input.focus(); // Coherent focuses the input through FOCUS_INPUT_FIELD; happy-dom needs it here
        await vi.advanceTimersByTimeAsync(250);
        expect(unit.props.pageManager.isRightKeyboardActive()).toBe(true);
        expect(Screen.read().status().right).toBe('KYBD');

        input.dispatchEvent(new KeyboardEvent('keypress', {keyCode: 27}));
        await vi.advanceTimersByTimeAsync(250);

        expect(unit.errors).toEqual([]);
        expect(unit.props.pageManager.isRightKeyboardActive()).toBe(false);
        expect(Screen.read().status().right).toBe('CRSR');
    });
});

// Keyboard mode is the sim's PC keyboard, which the real unit does not have: no manual page describes it, so these
// tests are characterizations. A left click on the CRSR field of a status line (cells 1 to 5 on the left, 18 to 22 on
// the right) focuses the hidden input; its keys are published on the bus and KLN90BCore turns them into the unit's
// events. The tests deliver the events to the input element, as the test above does
describe('keyboard mode, the click and the keys (characterization)', () => {
    /** Screen coordinates of the status row: cell 3 of the left CRSR field, and cell 10, outside both fields */
    const LEFT_CRSR = {screenX: (4 + 3 * 9) * 4, screenY: (3 + 6.5 * 13) * 4};
    const OUTSIDE = {screenX: (4 + 10 * 9) * 4, screenY: (3 + 6.5 * 13) * 4};

    const input = () => document.querySelector('input.keyboard') as HTMLInputElement;
    const tick = () => vi.advanceTimersByTimeAsync(250);

    async function click(at: {screenX: number, screenY: number}) {
        input().dispatchEvent(new MouseEvent('mousedown', {button: 0, ...at}));
        input().focus(); // Coherent focuses the input through FOCUS_INPUT_FIELD; happy-dom needs it here
        await tick();
    }

    async function key(keyCode: number) {
        input().dispatchEvent(new KeyboardEvent('keydown', {keyCode}));
        await tick();
    }

    /** FPL 0 on the left, empty, with the cursor on the blank first waypoint */
    async function emptyFpl0() {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        expect(unit.panel.focused('L').text).toBe('     '); // Precondition
        return unit;
    }

    it('characterization: a left click on the left CRSR field enters keyboard mode, and a letter key types into ' +
        'the field',
        async () => {
            const unit = await emptyFpl0();

            await click(LEFT_CRSR);
            expect(Screen.read().status().left).toBe('KYBD');

            await key(75); // K
            expect(unit.panel.focused('L').text[0]).toBe('K');
        });

    // Both cursors are on, so that a key that reached either side would show
    it('characterization: a click outside the CRSR fields does not enter keyboard mode, and keys then do nothing',
        async () => {
            const unit = await emptyFpl0();
            await unit.panel.cursor('R');
            const right = unit.panel.focused('R');

            await click(OUTSIDE);
            await key(75);

            expect(Screen.read().status()).toMatchObject({left: 'CRSR', right: 'CRSR'});
            expect(unit.panel.focused('L').text).toBe('     ');
            expect(unit.panel.focused('R')).toEqual(right);
        });

    it('characterization: turning the cursor off leaves keyboard mode', async () => {
        const unit = await emptyFpl0();
        await click(LEFT_CRSR);
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(true); // Precondition

        await unit.panel.cursor('L');
        await tick();

        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(Screen.read().status().left).toBe('FPL 0');
    });

    it('characterization: a right click leaves keyboard mode', async () => {
        const unit = await emptyFpl0();
        await click(LEFT_CRSR);
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(true); // Precondition

        input().dispatchEvent(new MouseEvent('mousedown', {button: 2, ...LEFT_CRSR}));
        await tick();

        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(Screen.read().status().left).toBe('CRSR');
    });

    // The input keeps the sim's keyboard while it has the focus, so a unit switched off in keyboard mode must let it
    // go. PageContainer leaves keyboard mode on the power event; no display tick runs while the unit is off
    it('characterization: switching the unit off leaves keyboard mode at once', async () => {
        const unit = await emptyFpl0();
        await click(LEFT_CRSR);
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(true); // Precondition
        expect(document.activeElement).toBe(input()); // Precondition

        await unit.panel.powerOff();

        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(input());
    });

    // Super NAV 5 hides the status line (MainPage.hasStatusline), so there is no CRSR field to click: the click on its
    // cells, with the left cursor of Super NAV 5 on, does not enter keyboard mode
    it('characterization: a click on the CRSR cells does not enter keyboard mode on Super NAV 5', async () => {
        const unit = await bootUnit();
        await showSuperNav5(unit, {waitMs: 0}); // Precondition: Super NAV 5 is the overlay
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        await unit.panel.cursor('L');
        expect(main.isLeftCursorActive()).toBe(true); // Precondition

        await click(LEFT_CRSR);

        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
    });

    // The keys of KLN90BCore.handleKeyboardEvent: Home and End turn the outer knob, Delete is CLR, Enter is ENT
    it('characterization: Home moves the cursor down, End up, Delete asks DEL and Enter deletes, on a plan of two',
        async () => {
            const kaaa = airport('KAAA', 47.0, 8.0);
            const kbbb = airport('KBBB', 47.5, 8.0);
            const unit = await bootUnit({facilities: [kaaa, kbbb], storage: savedFlightplan(3, [kaaa, kbbb])});
            await unit.panel.selectPage('L', 'FPL 3');
            await unit.panel.cursor('L');
            await click(LEFT_CRSR);
            expect(unit.panel.focused('L').text).toBe('USE?'); // Precondition

            await key(36); // Home
            expect(unit.panel.focused('L').text).toBe('USE? INVRT?');
            await key(36);
            expect(unit.panel.focused('L').text).toBe('KAAA ');
            await key(35); // End
            expect(unit.panel.focused('L').text).toBe('USE? INVRT?');
            await key(36);
            await key(46); // Delete
            expect(unit.panel.focused('L').text).toBe('DEL KAAA  ?');
            input().dispatchEvent(new KeyboardEvent('keypress', {keyCode: 13})); // Enter arrives as a keypress
            await tick();
            expect(fplIdents(unit, 3)).toEqual(['KBBB']);
        });
});

// #83: hardware such as a Stream Deck enters and leaves keyboard mode with an H event per side. The event does what
// CRSR and then the left click on the CRSR field do, under their rules; pressed again it leaves keyboard mode and the
// cursor stays on. The names are public, so the tests spell them out. The tests do not focus the input themselves:
// the event has to
describe('keyboard mode H events (#83)', () => {
    const L_KEYBOARD = 'KLN90B_LeftKeyboard_Toggle';
    const R_KEYBOARD = 'KLN90B_RightKeyboard_Toggle';

    const input = () => document.querySelector('input.keyboard') as HTMLInputElement;
    const tick = () => vi.advanceTimersByTimeAsync(250);

    async function key(keyCode: number) {
        input().dispatchEvent(new KeyboardEvent('keydown', {keyCode}));
        await tick();
    }

    /** FPL 0 on the left, empty, with the cursor on the blank first waypoint */
    async function emptyFpl0() {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        expect(unit.panel.focused('L').text).toBe('     '); // Precondition
        return unit;
    }

    it('characterization: with the cursor off, the H event turns the cursor on and enters keyboard mode (#83)',
        async () => {
            const unit = await bootUnit();
            await unit.panel.selectPage('L', 'FPL 0');
            expect(Screen.read().status().left).toBe('FPL 0'); // Precondition: the cursor is off

            await unit.panel.press(L_KEYBOARD);

            expect(unit.errors).toEqual([]);
            expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(true);
            expect(Screen.read().status().left).toBe('KYBD');
            expect(document.activeElement).toBe(input());
            await key(75); // K
            expect(unit.panel.focused('L').text[0]).toBe('K');
        });

    it('characterization: with the cursor on, the H event enters keyboard mode and keeps the cursor on (#83)',
        async () => {
            const unit = await emptyFpl0();

            await unit.panel.press(L_KEYBOARD);

            expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(true);
            expect(Screen.read().status().left).toBe('KYBD');
        });

    it('characterization: pressed again, the H event leaves keyboard mode and the cursor stays on (#83)', async () => {
        const unit = await emptyFpl0();
        await unit.panel.press(L_KEYBOARD);
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(true); // Precondition

        await unit.panel.press(L_KEYBOARD);

        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(Screen.read().status().left).toBe('CRSR');
        expect(document.activeElement).not.toBe(input());
    });

    it('characterization: the other side\'s H event moves keyboard mode across, both cursors stay on (#83)',
        async () => {
            const unit = await emptyFpl0();
            await unit.panel.press(L_KEYBOARD);
            expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(true); // Precondition

            await unit.panel.press(R_KEYBOARD);

            expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
            expect(unit.props.pageManager.isRightKeyboardActive()).toBe(true);
            expect(Screen.read().status()).toMatchObject({left: 'CRSR', right: 'KYBD'});
            expect(document.activeElement).toBe(input());
        });

    /** The message page over APT 1 on the right */
    async function messagePageOverApt1(cursor: boolean) {
        const unit = await bootUnit({position: {lat: 74.5, lon: 8.0}}); // MAGNETIC VAR INVALID
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 1');
        if (cursor) await unit.panel.cursor('R');
        await unit.panel.msg();
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(main.isMessagePageShown()).toBe(true); // Precondition
        return {unit, main};
    }

    // No CRSR field shows there, so the mouse cannot start the mode either (the maintainer, 2026-12-29, #636)
    it.each([
        {cursor: false, evt: L_KEYBOARD}, {cursor: false, evt: R_KEYBOARD}, {cursor: true, evt: R_KEYBOARD},
    ])('the H event $evt does nothing on the MSG page, the cursor beneath on: $cursor (#636)', async ({cursor, evt}) => {
        const {unit, main} = await messagePageOverApt1(cursor);

        await unit.panel.press(evt);

        expect(main.isMessagePageShown()).toBe(true);
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(unit.props.pageManager.isRightKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(input());
        await unit.panel.msg(); // closes the MSG page
        expect(main.isMessagePageShown()).toBe(false);
        expect(Screen.read().status()).toMatchObject({left: 'NAV 2', right: cursor ? 'CRSR' : 'APT 1'});
        expect(unit.errors).toEqual([]);
    });

    // Super NAV 5 has no status line, so no CRSR field either
    it.each([L_KEYBOARD, R_KEYBOARD])('the H event %s does nothing on Super NAV 5, not even turn the cursor on (#636)', async evt => {
        const unit = await bootUnit();
        await showSuperNav5(unit, {waitMs: 0});
        const main = unit.props.pageManager.getCurrentPage() as MainPage;

        await unit.panel.press(evt);

        expect([main.isLeftCursorActive(), main.isRightCursorActive()]).toEqual([false, false]);
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(unit.props.pageManager.isRightKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(input());
        expect(unit.errors).toEqual([]);
    });

    // SET 0 covers both halves but keeps its status line, so its CRSR field shows
    it('the H event enters keyboard mode on SET 0, which shows KYBD (#636)', async () => {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'SET 0');
        expect(unit.overlay()).toBeInstanceOf(Set0Page); // Precondition

        await unit.panel.press(L_KEYBOARD);

        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(true);
        expect(Screen.read().status().left).toBe('KYBD');
        expect(unit.errors).toEqual([]);
    });

    it('keyboard mode ends when the MSG page covers the page, and stays off (#636)', async () => {
        const unit = await emptyFpl0();
        await unit.panel.press(L_KEYBOARD);
        expect(document.activeElement).toBe(input()); // Precondition

        await unit.panel.msg();

        expect(unit.overlay()).toBeInstanceOf(MessagePage); // Precondition
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(input());
        await unit.panel.msg();
        expect(Screen.read().status().left).toBe('CRSR');
    });

    // Super NAV 5 comes with its cursors off, which ends the mode. A CRSR in the same display tick, as from hardware with
    // two inputs at once, turns one on before the tick looks: without a status line the mode ends all the same
    it.each([
        {side: 'L', evt: L_KEYBOARD, knob: 'KLN90B_RightSmallKnob_Right', crsr: 'KLN90B_LeftCursor_Toggle'},
        {side: 'R', evt: R_KEYBOARD, knob: 'KLN90B_LeftSmallKnob_Right', crsr: 'KLN90B_RightCursor_Toggle'},
    ] as const)('keyboard mode on side $side ends on Super NAV 5 also with its cursor on (#636)', async ({side, evt, knob, crsr}) => {
        const unit = await bootUnit();
        await unit.panel.selectPage(side === 'L' ? 'R' : 'L', 'NAV 4');
        await unit.panel.selectPage(side, 'NAV 5');
        await unit.panel.press(evt);
        const pageManager = unit.props.pageManager;
        const active = () => side === 'L' ? pageManager.isLeftKeyboardActive() : pageManager.isRightKeyboardActive();
        expect(active()).toBe(true); // Precondition

        unit.send(knob);
        unit.send(crsr);
        await tick();

        expect(unit.overlay()).toBeInstanceOf(SuperNav5Page); // Precondition
        const page = pageManager.getCurrentPage();
        expect(side === 'L' ? page.isLeftCursorActive() : page.isRightCursorActive()).toBe(true); // Precondition
        expect(active()).toBe(false);
        expect(document.activeElement).not.toBe(input());
        expect(unit.errors).toEqual([]);
    });

    // The input keeps the sim's keyboard while it has the focus, and no display tick runs while the unit is off to
    // give it back
    it('characterization: the H event does nothing while the unit is off (#83)', async () => {
        const unit = await bootUnit();
        await unit.panel.powerOff();

        await unit.panel.press(L_KEYBOARD);

        expect(unit.errors).toEqual([]);
        expect(unit.props.pageManager.isLeftKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(input());
    });
});
