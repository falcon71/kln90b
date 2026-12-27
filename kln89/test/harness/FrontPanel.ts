import {
    EVT_ALT,
    EVT_APPR_ARM,
    EVT_CLR,
    EVT_CURSOR,
    EVT_DCT,
    EVT_ENT,
    EVT_INNER_LEFT,
    EVT_INNER_RIGHT,
    EVT_KEYBOARD,
    EVT_MSG,
    EVT_NRST,
    EVT_OBS,
    EVT_OUTER_LEFT,
    EVT_OUTER_RIGHT,
    EVT_POWER,
    EVT_SCAN,
} from '../../src/HEvents';
import {CELL_HEIGHT_PX, CELL_WIDTH_PX, SCREEN_LEFT_PX, SCREEN_TOP_PX} from '../../src/Screen';

/** The keys of the PC keyboard that are no letter or digit, with their key codes */
const KEY_CODES = {
    Enter: 13, Delete: 46, PageUp: 33, PageDown: 34, Home: 36, End: 35, Backspace: 8, Escape: 27,
} as const;
export type KeyName = keyof typeof KEY_CODES;

/**
 * The unit's controls, driven through the H events of HEvents.ts as the sim and the aircraft's hardware send them. Every
 * method sends at once and advances no time: the screen shows the result after the next display tick (HeadlessUnit.ticks).
 *
 * Keyboard mode's keys and clicks go to the hidden input of PageContainer as DOM events, as the sim delivers a pilot's
 * key presses and clicks, so that the whole path from the input to the field is tested. Enter and Escape come as keydown
 * and keypress (the sim sends only keypress for them; PageContainer takes them from keypress alone), every other key as
 * keydown.
 */
export class FrontPanel {

    /**
     * @param sendEvent hands an event to the unit
     * @param isScanPulled whether the unit has the inner knob pulled out
     */
    constructor(private readonly sendEvent: (evt: string) => void, private readonly isScanPulled: () => boolean) {
    }

    /** A raw event string, also one no control of the KLN 89B sends */
    public send(event: string): void {
        this.sendEvent(event);
    }

    /** Turns the power knob to the other position */
    public power(): void {
        this.send(EVT_POWER);
    }

    public msg(): void {
        this.send(EVT_MSG);
    }

    public obs(): void {
        this.send(EVT_OBS);
    }

    public alt(): void {
        this.send(EVT_ALT);
    }

    public nrst(): void {
        this.send(EVT_NRST);
    }

    public directTo(): void {
        this.send(EVT_DCT);
    }

    public clr(): void {
        this.send(EVT_CLR);
    }

    public ent(): void {
        this.send(EVT_ENT);
    }

    public crsr(): void {
        this.send(EVT_CURSOR);
    }

    /** The GPS APR switch */
    public apprArm(): void {
        this.send(EVT_APPR_ARM);
    }

    /** The outer knob; positive clicks turn it clockwise */
    public outer(clicks: number): void {
        this.turn(clicks, EVT_OUTER_RIGHT, EVT_OUTER_LEFT);
    }

    /** The inner knob; positive clicks turn it clockwise */
    public inner(clicks: number): void {
        this.turn(clicks, EVT_INNER_RIGHT, EVT_INNER_LEFT);
    }

    /** Pulls the inner knob out; sends nothing when it is out already */
    public pullScan(): void {
        if (!this.isScanPulled()) {
            this.send(EVT_SCAN);
        }
    }

    /** Pushes the inner knob in; sends nothing when it is in already */
    public pushScan(): void {
        if (this.isScanPulled()) {
            this.send(EVT_SCAN);
        }
    }

    /** The H event of keyboard mode, which switches it on (the cursor first, if it is off) and off */
    public keyboard(): void {
        this.send(EVT_KEYBOARD);
    }

    /**
     * Types letters, digits and blanks on the PC keyboard, one key press each, into the hidden input of keyboard mode
     * @param text the keys; a letter in either case is the same key
     * @throws Error for any other character: its char code is not its key code (`.` is 46, the code of Delete)
     */
    public type(text: string): void {
        if (!/^[A-Za-z0-9 ]*$/.test(text)) {
            throw new Error(`FrontPanel.type: only letters, digits and blanks, not "${text}"; use keyCode()`);
        }
        for (const char of text) {
            const keyCode = char.toUpperCase().charCodeAt(0);
            this.input().dispatchEvent(new KeyboardEvent('keydown', {keyCode}));
            this.input().dispatchEvent(new KeyboardEvent('keypress', {keyCode: char.charCodeAt(0)}));
        }
    }

    /** Presses a key of the PC keyboard that is no letter or digit, into the hidden input of keyboard mode */
    public key(name: KeyName): void {
        const keyCode = KEY_CODES[name];
        this.input().dispatchEvent(new KeyboardEvent('keydown', {keyCode}));
        if (name === 'Enter' || name === 'Escape') {
            this.input().dispatchEvent(new KeyboardEvent('keypress', {keyCode}));
        }
    }

    /** Presses the key of a raw key code, as keydown, into the hidden input of keyboard mode (190: the period) */
    public keyCode(keyCode: number): void {
        this.input().dispatchEvent(new KeyboardEvent('keydown', {keyCode}));
    }

    /** Presses a digit of the numpad, into the hidden input of keyboard mode */
    public numpad(digit: number): void {
        this.input().dispatchEvent(new KeyboardEvent('keydown', {keyCode: 96 + digit}));
    }

    /**
     * Clicks the middle of a cell of the display, on the hidden input of keyboard mode that lies over the panel
     * @param row the text row, 0 to 3
     * @param column the cell, 0 to 22
     * @param button the left or the right button
     */
    public clickCell(row: number, column: number, button: 'left' | 'right' = 'left'): void {
        this.clickAt(SCREEN_LEFT_PX + (column + 0.5) * CELL_WIDTH_PX, SCREEN_TOP_PX + (row + 0.5) * CELL_HEIGHT_PX, button);
    }

    /**
     * Clicks a pixel of the panel, on the hidden input of keyboard mode that lies over it
     * @param x from the left edge of the panel
     * @param y from its top edge
     * @param button the left or the right button
     */
    public clickAt(x: number, y: number, button: 'left' | 'right' = 'left'): void {
        this.input().dispatchEvent(new MouseEvent('mousedown', {button: button === 'left' ? 0 : 2, screenX: x, screenY: y}));
    }

    /** Takes the focus from the hidden input, as a click elsewhere in the sim does */
    public blurKeyboard(): void {
        this.input().blur();
    }

    /** The hidden input of keyboard mode */
    private input(): HTMLInputElement {
        const input = document.querySelector<HTMLInputElement>('input.keyboard');
        if (input === null) {
            throw new Error('FrontPanel: the unit has no keyboard input');
        }
        return input;
    }

    private turn(clicks: number, clockwise: string, counterclockwise: string): void {
        for (let i = 0; i < Math.abs(clicks); i++) {
            this.send(clicks > 0 ? clockwise : counterclockwise);
        }
    }
}
