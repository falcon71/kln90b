import {describe, expect, it} from 'vitest';
import {CursorController, EnterResult, Field} from '../../../src/pages/CursorController';
import {NO_CHILDREN, UIElementChildren} from '../../../src/pages/Page';

/*
 * The leading field of the cursor controller: the frame's mode field, a stop in front of every page's own fields (design
 * of session 13, section 8.2; the KLN 89 trainer, 2026-12-08, section 3a)
 */

/** A field that records nothing but its focus; read-only when the test says so */
class FakeField implements Field {
    readonly children = NO_CHILDREN;
    readonly isEntered = false;
    public isFocused = false;
    public isReadonly = false;

    constructor(readonly name: string) {
    }

    setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    render(): null {
        return null;
    }

    tick(): void {
    }

    isEnterAccepted(): boolean {
        return false;
    }

    isClearAccepted(): boolean {
        return false;
    }

    enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    clear(): boolean {
        return false;
    }

    keyboard(): boolean {
        return false;
    }

    innerLeft(): boolean {
        return false;
    }

    innerRight(): boolean {
        return false;
    }

    outerLeft(): boolean {
        return false;
    }

    outerRight(): boolean {
        return false;
    }
}

/** A controller over two own fields `a` and `b` with the leading field `mode` */
function controller(leadingIsStart: () => boolean = () => false) {
    const mode = new FakeField('mode');
    const a = new FakeField('a');
    const b = new FakeField('b');
    const cursor = new CursorController(new UIElementChildren({a, b}));
    cursor.setLeadingField(mode, leadingIsStart);
    return {cursor, mode, a, b};
}

/** The name of the field under the cursor, or null */
function at(cursor: CursorController): string | null {
    return (cursor.getCurrentFocusedField() as FakeField | null)?.name ?? null;
}

/** The names of the fields that are focused */
function focused(...fields: FakeField[]): string[] {
    return fields.filter(field => field.isFocused).map(field => field.name);
}

describe('CursorController, the leading field', () => {
    it('CRSR lands on the first own field; the outer knob counter-clockwise reaches the leading field and stops there', () => {
        const {cursor, mode, a, b} = controller();
        cursor.setCursorActive(true);
        expect(at(cursor)).toBe('a');
        cursor.outerLeft();
        expect(at(cursor)).toBe('mode');
        expect(focused(mode, a, b)).toEqual(['mode']);
        cursor.outerLeft();
        expect(at(cursor)).toBe('mode');
        expect(focused(mode, a, b)).toEqual(['mode']);
        expect(cursor.hasCursorOnLeadingField()).toBe(true);
    });

    it('the outer knob clockwise from the leading field returns to the first own field, and on to the last', () => {
        const {cursor, mode, a, b} = controller();
        cursor.setCursorActive(true);
        cursor.outerLeft();
        cursor.outerRight();
        expect(at(cursor)).toBe('a');
        expect(focused(mode, a, b)).toEqual(['a']);
        expect(cursor.hasCursorOnLeadingField()).toBe(false);
        cursor.outerRight();
        cursor.outerRight();
        expect(at(cursor)).toBe('b');
    });

    it('setDefaultCursorField(1) lands on the second own field, setDefaultCursorFieldToLast on the last own one', () => {
        const {cursor} = controller();
        cursor.setDefaultCursorField(1);
        cursor.setCursorActive(true);
        expect(at(cursor)).toBe('b');
        cursor.setCursorActive(false);
        cursor.setDefaultCursorField(0);
        cursor.setDefaultCursorFieldToLast();
        cursor.setCursorActive(true);
        expect(at(cursor)).toBe('b');
    });

    it('focusIndex and the start field provider count the own fields', () => {
        const {cursor, b} = controller();
        cursor.setCursorActive(true);
        cursor.focusIndex(1);
        expect(at(cursor)).toBe('b');
        cursor.setCursorActive(false);
        cursor.setStartFieldProvider(() => b);
        cursor.setCursorActive(true);
        expect(at(cursor)).toBe('b');
    });

    it('with leadingIsStart true CRSR lands on the leading field, also over a start field provider', () => {
        let obs = true;
        const {cursor, mode, a, b} = controller(() => obs);
        cursor.setStartFieldProvider(() => b);
        cursor.setCursorActive(true);
        expect(at(cursor)).toBe('mode');
        expect(focused(mode, a, b)).toEqual(['mode']);
        cursor.outerRight();
        expect(at(cursor)).toBe('a');
        cursor.setCursorActive(false);
        expect(focused(mode, a, b)).toEqual([]);
        obs = false;
        cursor.setCursorActive(true);
        expect(at(cursor)).toBe('b');
    });

    it('a read-only leading field is no stop: the outer knob stops at the first own field, CRSR lands there', () => {
        const {cursor, mode, a, b} = controller(() => true);
        mode.isReadonly = true;
        cursor.setCursorActive(true);
        expect(at(cursor)).toBe('a');
        cursor.outerLeft();
        expect(at(cursor)).toBe('a');
        expect(focused(mode, a, b)).toEqual(['a']);
    });

    it('a cursor on the leading field moves to own field 0 when the field turns read-only', () => {
        const {cursor, mode, a, b} = controller();
        cursor.setDefaultCursorField(1);
        cursor.setCursorActive(true);
        cursor.outerLeft();
        cursor.outerLeft();
        expect(at(cursor)).toBe('mode');
        mode.isReadonly = true;
        expect(cursor.hasCursorOnLeadingField()).toBe(false);
        expect(at(cursor)).toBe('a');
        expect(focused(mode, a, b)).toEqual(['a']);
        expect(cursor.cursorActive).toBe(true);
    });

    it('a page without own fields lands on the leading field, which is its one stop', () => {
        const mode = new FakeField('mode');
        const cursor = new CursorController(NO_CHILDREN);
        expect(cursor.toggleCursor()).toBe(false);
        cursor.setLeadingField(mode, () => false);
        expect(cursor.toggleCursor()).toBe(true);
        expect(at(cursor)).toBe('mode');
        cursor.outerRight();
        expect(at(cursor)).toBe('mode');
        cursor.outerLeft();
        expect(at(cursor)).toBe('mode');
        expect(mode.isFocused).toBe(true);
        expect(cursor.toggleCursor()).toBe(true);
        expect(cursor.cursorActive).toBe(false);
        expect(mode.isFocused).toBe(false);
    });

    it('a page without own fields turns its cursor off when the leading field turns read-only under it', () => {
        const mode = new FakeField('mode');
        let active: boolean | null = null;
        const cursor = new CursorController(NO_CHILDREN, isActive => active = isActive);
        cursor.setLeadingField(mode, () => true);
        cursor.setCursorActive(true);
        expect(active).toBe(true);
        mode.isReadonly = true;
        expect(cursor.getCurrentFocusedField()).toBeNull();
        expect(cursor.cursorActive).toBe(false);
        expect(active).toBe(false);
        expect(mode.isFocused).toBe(false);
        expect(cursor.toggleCursor()).toBe(false);
    });

    it('ENT on the leading field that keeps the focus leaves the cursor there', async () => {
        const {cursor, mode} = controller(() => true);
        mode.enter = () => Promise.resolve(EnterResult.Handled_Keep_Focus);
        cursor.setCursorActive(true);
        await cursor.enter();
        expect(at(cursor)).toBe('mode');
    });

    it('the shared controller of a page without a cursor takes no leading field', async () => {
        const {NO_CURSOR_CONTROLLER} = await import('../../../src/pages/CursorController');
        expect(() => NO_CURSOR_CONTROLLER.setLeadingField(new FakeField('mode'), () => false)).toThrow();
        expect(NO_CURSOR_CONTROLLER.toggleCursor()).toBe(false);
    });
});
