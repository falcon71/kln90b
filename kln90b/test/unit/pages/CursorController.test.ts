import {describe, expect, it} from 'vitest';
import {VNode} from '@microsoft/msfs-sdk';
import {CursorController, EnterResult, Field} from '../../../src/pages/CursorController';
import {NO_CHILDREN, UiElement, UIElementChildren} from '../../../src/pages/Page';

/** A field that records the knob events it gets; enter() answers with the given result */
class FakeField implements Field {
    public isFocused = false;
    public isEntered = false;
    public readonly events: string[] = [];
    public enterResult = EnterResult.Not_Handled;

    constructor(public readonly id: string, public isReadonly = false, public readonly children: UIElementChildren<any> = NO_CHILDREN) {
    }

    setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    outerLeft(): boolean {
        this.events.push('outerLeft');
        return true;
    }

    outerRight(): boolean {
        this.events.push('outerRight');
        return true;
    }

    innerLeft(): boolean {
        this.events.push('innerLeft');
        return true;
    }

    innerRight(): boolean {
        this.events.push('innerRight');
        return true;
    }

    enter(): Promise<EnterResult> {
        this.events.push('enter');
        return Promise.resolve(this.enterResult);
    }

    clear(): boolean {
        return false;
    }

    keyboard(key: string): boolean {
        this.events.push(`keyboard ${key}`);
        return true;
    }

    isEnterAccepted(): boolean {
        return true;
    }

    isClearAccepted(): boolean {
        return false;
    }

    tick(): void {
    }

    render(): VNode | null {
        return null;
    }
}

class KeepingField extends FakeField {
    public keepsCursorWhenReadonly = true;
}

/** A text or container element without isReadonly: not a field */
class Box implements UiElement {
    constructor(public readonly children: UIElementChildren<any> = NO_CHILDREN) {
    }

    tick(): void {
    }

    render(): VNode | null {
        return null;
    }
}

const children = (map: Record<string, UiElement>) => new UIElementChildren<any>(map);

/** The id of the focused field, '-' with the cursor off; also checks that exactly one field shows focus */
function focused(cc: CursorController, all: FakeField[]): string {
    const shown = all.filter(f => f.isFocused).map(f => f.id);
    const current = cc.getCurrentFocusedField() as FakeField | null;
    expect(shown).toEqual(current === null ? [] : [current.id]);
    return current?.id ?? '-';
}

/** The ids the outer knob visits clockwise from the cursor-on position, n steps */
function walk(cc: CursorController, all: FakeField[], n: number, dir: 1 | -1 = 1): string[] {
    const seen = [focused(cc, all)];
    for (let i = 0; i < n; i++) {
        if (dir === 1) cc.outerRight(); else cc.outerLeft();
        seen.push(focused(cc, all));
    }
    return seen;
}

// CLAUDE.md and docs/architecture.md (UI 2): the cursor finds the fields in the order the children are declared, depth
// first, and an element is a field when it has an isReadonly property (duck typing). The manual cannot say how the code
// orders its children, so these are characterization tests of the controller on a page built for the test.
describe('CursorController field order (characterization)', () => {
    it('visits the fields in declaration order, depth first, and skips elements that are not fields', () => {
        const a = new FakeField('a');
        const b = new FakeField('b');
        const c = new FakeField('c');
        const d = new FakeField('d');
        const e = new FakeField('e', false, children({d}));
        const all = [a, b, c, d, e];
        const cc = new CursorController(children({a, text: new Box(), box: new Box(children({b, c})), e}));

        cc.setCursorActive(true);

        // e is a field with a field inside: the container comes first, then its children
        expect(walk(cc, all, 4)).toEqual(['a', 'b', 'c', 'e', 'd']);
    });

    it('skips read-only fields, also a field that turns read-only after the controller is built', () => {
        const a = new FakeField('a');
        const b = new FakeField('b', true);
        const c = new FakeField('c');
        const d = new FakeField('d');
        const all = [a, b, c, d];
        const cc = new CursorController(children({a, b, c, d}));
        c.isReadonly = true;

        cc.setCursorActive(true);

        expect(walk(cc, all, 1)).toEqual(['a', 'd']);
    });

});

// 3-11: on a page without data entry the cursor button has no effect
describe('CursorController on a page without data entry (3-11)', () => {
    it('turns on only on a page with a field', () => {
        const cc = new CursorController(children({text: new Box(), ro: new FakeField('ro', true)}));

        expect(cc.toggleCursor()).toBe(false);
        expect(cc.cursorActive).toBe(false);
    });
});

// 4-3 tells the pilot to turn the left outer knob all the way counterclockwise to reach USE? on the FPL page, which only
// makes sense when the cursor stops at the first field. Checked in the KLN 89 trainer (2026-10-07) on FPL 0 and SET 2:
// turned further, the cursor stays on the first field counterclockwise and on the last field clockwise, and never wraps
// (#218). The trainer's first field is its mode field in the status column, which the 90B does not have, so only the
// ends of the page's own fields are asserted.
describe('CursorController outer knob at the ends of the page (4-3, checked in the KLN 89 trainer, 2026-10-07)', () => {
    // The sibling of the pins: inside the list the knob steps one field at a time in both directions
    it('steps from field to field clockwise and counterclockwise inside the list', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setCursorActive(true);

        expect(walk(cc, all, 2)).toEqual(['a', 'b', 'c']);
        expect(walk(cc, all, 2, -1)).toEqual(['c', 'b', 'a']);
    });

    it('stays on the last field when turned further clockwise (4-3, #218)', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setCursorActive(true);
        cc.outerRight();
        cc.outerRight();
        expect(focused(cc, all)).toBe('c'); // Precondition: the last field

        cc.outerRight();

        expect(focused(cc, all)).toBe('c');
    });

    it('stays on the first field when turned further counterclockwise (4-3, #218)', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setCursorActive(true);
        expect(focused(cc, all)).toBe('a'); // Precondition: the first field

        cc.outerLeft();

        expect(focused(cc, all)).toBe('a');
    });
});

describe('CursorController default field', () => {
    // 3-36: on Super NAV 5 the cursor first lands on the map scale, the last field, however many fields the lines above
    // it hold by then
    it('starts on the last field when the page asks for it, counted when the cursor comes on', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        all[2].isReadonly = true;
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setDefaultCursorFieldToLast();
        all[2].isReadonly = false;

        cc.setCursorActive(true);

        expect(focused(cc, all)).toBe('c');
    });
});

describe('CursorController outer knob (characterization)', () => {
    it('hands the outer knob to a field that is being entered, and the cursor stays on it', () => {
        const a = new FakeField('a');
        const b = new FakeField('b');
        const cc = new CursorController(children({a, b}));
        cc.setCursorActive(true);
        a.isEntered = true;

        cc.outerRight();
        cc.outerLeft();

        expect(a.events).toEqual(['outerRight', 'outerLeft']);
        expect(focused(cc, [a, b])).toBe('a');
    });

    it('hands the inner knob to the focused field, and nothing when the cursor is off', () => {
        const a = new FakeField('a');
        const b = new FakeField('b');
        const cc = new CursorController(children({a, b}));

        expect(cc.innerRight()).toBe(false);
        cc.setCursorActive(true);
        cc.outerRight();
        cc.innerRight();
        cc.innerLeft();

        expect(a.events).toEqual([]);
        expect(b.events).toEqual(['innerRight', 'innerLeft']);
    });

    // The real unit has no keyboard; the code takes key presses from the sim's keyboard (KeyboardService) and hands them
    // to the field under the cursor
    it('hands a key press to the focused field, and nothing when the cursor is off', () => {
        const a = new FakeField('a');
        const b = new FakeField('b');
        const cc = new CursorController(children({a, b}));

        expect(cc.keyboard('X')).toBe(false);
        cc.setCursorActive(true);
        cc.outerRight();
        expect(cc.keyboard('Y')).toBe(true);

        expect(a.events).toEqual([]);
        expect(b.events).toEqual(['keyboard Y']);
    });
});

// The unit does not remember where the cursor was: turned off and on, it starts on the page's start field again.
// Checked in the KLN 89 trainer, 2026-10-08 (T7) and 2026-10-11 (#355)
describe('CursorController cursor on and off (#355)', () => {
    it('starts on the first field again after it was turned off and on (checked in the KLN 89 trainer, 2026-10-11, #355)', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setCursorActive(true);
        cc.outerRight();
        cc.outerRight();

        cc.toggleCursor();
        expect(focused(cc, all)).toBe('-');
        cc.toggleCursor();

        expect(focused(cc, all)).toBe('a');
    });

    // A page's start field (NAV 5's range scale, 3-34) holds for every time the cursor comes on, not only the first
    it('starts on the start field of the page every time it comes on (#355)', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setDefaultCursorField(1);
        cc.setCursorActive(true);
        expect(focused(cc, all)).toBe('b');
        cc.outerRight();

        cc.setCursorActive(false);
        cc.setCursorActive(true);

        expect(focused(cc, all)).toBe('b');
    });

    // 3-36: Super NAV 5 starts on the map scale, the last field, every time
    it('starts on the last field every time it comes on when the page asks for it (3-36, #355)', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setDefaultCursorFieldToLast();
        cc.setCursorActive(true);
        cc.outerLeft();
        cc.outerLeft();
        expect(focused(cc, all)).toBe('a'); // Precondition

        cc.setCursorActive(false);
        cc.setCursorActive(true);

        expect(focused(cc, all)).toBe('c');
    });

    // T23 of 2026-10-08 (the KLN 89 trainer): a scrolled list comes back with the cursor on its top visible entry. The
    // page names that field when the cursor comes on; without one, the start field holds
    it('starts on the field the page names when the cursor comes on, and on the start field without one (#355)', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        let topVisible: Field | null = all[2];
        cc.setStartFieldProvider(() => topVisible);

        cc.setCursorActive(true);
        expect(focused(cc, all)).toBe('c');
        cc.setCursorActive(false);
        topVisible = null;
        cc.setCursorActive(true);

        expect(focused(cc, all)).toBe('a');
    });
});

// 3-53: the date and time cannot be set while satellites provide them, so on SET 2 they turn read-only at the first fix.
// A cursor turned on afterwards lands on a field that is still there, and a cursor that is on moves off a field that
// turns read-only under it. The siblings are the cursor on and off tests above (the same flows without a field turning
// read-only); the render tests on SET 2 are in Set2Page.test.ts.
describe('CursorController when fields turn read-only (3-53, #217)', () => {
    it('comes back on the last field when the field it was on has turned read-only (#217)', () => {
        const all = [new FakeField('date'), new FakeField('time'), new FakeField('zone')];
        const cc = new CursorController(children({date: all[0], time: all[1], zone: all[2]}));
        cc.setCursorActive(true);
        cc.outerRight();
        cc.setCursorActive(false);
        all[0].isReadonly = true;
        all[1].isReadonly = true;

        cc.setCursorActive(true);

        expect(focused(cc, all)).toBe('zone');
    });

    // With the cursor on the first field, which turns read-only: the next field moves up to its position and takes the
    // cursor; the field that turned read-only no longer shows it
    it('moves the cursor to the field that takes the position of a field turned read-only (#217)', () => {
        const all = [new FakeField('date'), new FakeField('time'), new FakeField('zone')];
        const cc = new CursorController(children({date: all[0], time: all[1], zone: all[2]}));
        cc.setCursorActive(true);
        all[0].isReadonly = true;

        cc.isEnterAccepted(); // what the status line asks on every display tick (StatusLine.tick)

        expect(focused(cc, all)).toBe('time');
    });

    // A field before the cursor turns read-only: the cursor stays on its own field, which is now one position up
    it('keeps the cursor on its field when a field before it turns read-only (#217)', () => {
        const all = [new FakeField('date'), new FakeField('time'), new FakeField('zone')];
        const cc = new CursorController(children({date: all[0], time: all[1], zone: all[2]}));
        cc.setCursorActive(true);
        cc.outerRight();
        all[0].isReadonly = true;

        cc.isEnterAccepted(); // what the status line asks on every display tick (StatusLine.tick)

        expect(focused(cc, all)).toBe('time');
        cc.outerRight();
        expect(focused(cc, all)).toBe('zone');
    });

    // The same, but the cursor is turned off before anything asks for the focused field: only the field the cursor was on
    // loses the focus
    it('takes the cursor off its own field when a field before it has turned read-only (#217)', () => {
        const all = [new FakeField('date'), new FakeField('time'), new FakeField('zone')];
        const cc = new CursorController(children({date: all[0], time: all[1], zone: all[2]}));
        cc.setCursorActive(true);
        cc.outerRight();
        cc.outerRight();
        all[0].isReadonly = true;

        cc.setCursorActive(false);
        expect(focused(cc, all)).toBe('-');
        cc.setCursorActive(true);

        expect(focused(cc, all)).toBe('time'); // the first field left, and the only one that shows the cursor (#355)
    });

    // The field under the cursor turns read-only and the cursor is turned off before anything asks for the focused field:
    // the field no longer shows the cursor
    it('takes the cursor off a field that has turned read-only when the cursor is turned off (#217)', () => {
        const all = [new FakeField('date'), new FakeField('time'), new FakeField('zone')];
        const cc = new CursorController(children({date: all[0], time: all[1], zone: all[2]}));
        cc.setCursorActive(true);
        cc.outerRight();
        all[1].isReadonly = true;

        cc.setCursorActive(false);

        expect(all.filter(f => f.isFocused)).toEqual([]);
    });

    // A list replaces its items (refreshChildren). The replaced item is not told that it lost the focus: a replaced
    // flight plan item would abort the insert it holds (FlightplanListItem.setFocused). The new item at the position
    // takes the cursor
    it('does not unfocus an item that a list has replaced, and focuses the new one (#217)', () => {
        const old = new FakeField('old');
        const cc = new CursorController(children({old}));
        cc.setCursorActive(true);
        const fresh = new FakeField('new');

        cc.refreshChildren(children({fresh}));
        cc.isEnterAccepted(); // what the status line asks on every display tick (StatusLine.tick)

        expect(old.isFocused).toBe(true);
        expect(fresh.isFocused).toBe(true);
        expect(cc.getCurrentFocusedField()).toBe(fresh);
    });

    // Every field turns read-only: the cursor turns off, once, and nothing throws
    it('turns the cursor off when every field has turned read-only (#217)', () => {
        const all = [new FakeField('date'), new FakeField('time')];
        const changes: boolean[] = [];
        const cc = new CursorController(children({date: all[0], time: all[1]}), active => changes.push(active));
        cc.setCursorActive(true);
        all[0].isReadonly = true;
        all[1].isReadonly = true;

        expect(cc.isEnterAccepted()).toBe(false);

        expect(cc.cursorActive).toBe(false);
        expect(changes).toEqual([true, false]);
        expect(all.filter(f => f.isFocused)).toEqual([]);
    });

    // The same, with the cursor on: the focused field turns read-only under it, and the cursor moves to the last field
    // that is left
    it('moves on to a field that is still there when the focused field turns read-only (#217)', () => {
        const all = [new FakeField('date'), new FakeField('time'), new FakeField('zone')];
        const cc = new CursorController(children({date: all[0], time: all[1], zone: all[2]}));
        cc.setCursorActive(true);
        cc.outerRight();
        all[0].isReadonly = true;
        all[1].isReadonly = true;

        expect(cc.isEnterAccepted()).toBe(true);
        expect(cc.innerRight()).toBe(true);
        expect(all[2].events).toEqual(['innerRight']);
    });
});

// The OBS course under the cursor, once the unit reads it from the indicator (the KLN 89 trainer, 2026-12-28; the maintainer,
// 2026-12-28): the cursor stays, and leaves the field as if it were still one, but does not come back
describe('CursorController with a field that keeps the cursor when it turns read-only (#675)', () => {
    /** Three fields, the cursor on the one at `at`, which has turned read-only and keeps it */
    function onKeptField(at: number) {
        const all = [new KeepingField('a'), new KeepingField('b'), new KeepingField('c')];
        const changes: boolean[] = [];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}), active => changes.push(active));
        cc.setCursorActive(true);
        for (let i = 0; i < at; i++) {
            cc.outerRight();
        }
        all[at].isReadonly = true;
        cc.isEnterAccepted(); // what the status line asks on every display tick (StatusLine.tick)
        return {all, cc, changes};
    }

    it('keeps the cursor on the field, which gets the inner knob', () => {
        const {all, cc, changes} = onKeptField(1);

        expect(focused(cc, all)).toBe('b');
        expect(cc.cursorField).toBe(1);
        expect(cc.innerLeft()).toBe(true);
        expect(cc.innerRight()).toBe(true);
        expect(all[1].events).toEqual(['innerLeft', 'innerRight']);
        expect(changes).toEqual([true]);
    });

    it.each([
        ['right', 'c', 'a'],
        ['left', 'a', 'c'],
    ] as const)('moves to the neighbor with the outer knob %s and passes the field on the way back', (dir, neighbor, opposite) => {
        const {all, cc} = onKeptField(1);
        const turn = (d: 'left' | 'right') => d === 'right' ? cc.outerRight() : cc.outerLeft();

        expect(turn(dir)).toBe(true);
        expect(focused(cc, all)).toBe(neighbor);
        expect(turn(dir === 'right' ? 'left' : 'right')).toBe(true);
        expect(focused(cc, all)).toBe(opposite);
    });

    it.each([
        ['the first', 0, 'left', 'right', 'b'],
        ['the last', 2, 'right', 'left', 'b'],
    ] as const)('stops on it at the end of the page when it is %s field (#218)', (_name, at, outward, inward, next) => {
        const {all, cc} = onKeptField(at);
        const turn = (d: 'left' | 'right') => d === 'right' ? cc.outerRight() : cc.outerLeft();

        expect(turn(outward)).toBe(true);
        expect(focused(cc, all)).toBe(['a', 'b', 'c'][at]);
        turn(inward);
        expect(focused(cc, all)).toBe(next);
        turn(outward);
        expect(focused(cc, all)).toBe(next); // The page ends here now
    });

    it('keeps the cursor on it as the only field, until CRSR turns it off, and has no cursor then', () => {
        const only = new KeepingField('only');
        const cc = new CursorController(children({only}));
        cc.toggleCursor();
        only.isReadonly = true;

        cc.outerRight();
        cc.outerLeft();
        expect(focused(cc, [only])).toBe('only');
        expect(cc.toggleCursor()).toBe(true);
        expect(cc.cursorActive).toBe(false);
        expect(only.isFocused).toBe(false);
        expect(cc.toggleCursor()).toBe(false);
        expect(cc.cursorActive).toBe(false);
    });

    it('does not start the cursor on it', () => {
        const {all, cc} = onKeptField(0);
        cc.setCursorActive(false);

        cc.setCursorActive(true);

        expect(focused(cc, all)).toBe('b');
    });

    it('moves the cursor on once the field no longer keeps it', () => {
        const {all, cc} = onKeptField(1);
        all[1].keepsCursorWhenReadonly = false;

        cc.isEnterAccepted();

        expect(focused(cc, all)).toBe('c');
    });

    it('stays on the field when it can be edited again, and it is a stop again for a cursor that left it', () => {
        const {all, cc} = onKeptField(1);
        all[1].isReadonly = false;
        expect(focused(cc, all)).toBe('b');

        all[1].isReadonly = true;
        cc.outerRight();
        all[1].isReadonly = false;
        cc.outerLeft();
        expect(focused(cc, all)).toBe('b');
    });

    // The index of a page (focusIndex, the kept cursorField) counts the fields as before
    it('keeps the positions of the other fields while the cursor is on it', () => {
        const {all, cc} = onKeptField(1);
        cc.refocus();
        expect(focused(cc, all)).toBe('b');

        cc.focusIndex(2);
        expect(focused(cc, all)).toBe('c');
    });

    it('leaves the cursor on it when a field in front of it turns read-only', () => {
        const {all, cc} = onKeptField(1);
        all[0].keepsCursorWhenReadonly = false;
        all[0].isReadonly = true;

        cc.isEnterAccepted();

        expect(focused(cc, all)).toBe('b');
        cc.outerRight();
        expect(focused(cc, all)).toBe('c');
    });
});

// Lists (OTH 3, the FPL pages, APT 7 and 8) hand the controller a new set of children with refreshChildren, and set the
// field the cursor comes up on with setDefaultCursorField. Characterization: the manual describes the pages, not this.
describe('CursorController lists (characterization)', () => {
    it('keeps the cursor on the last field when the list shrinks under it', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setCursorActive(true);
        cc.outerRight();
        cc.outerRight(); // c
        all[2].setFocused(false); // the row is gone with its list item

        cc.refreshChildren(children({a: all[0], b: all[1]}));

        expect(focused(cc, all)).toBe('b');
    });

    it('turns the cursor off when the list loses its last field', () => {
        const a = new FakeField('a');
        const changes: boolean[] = [];
        const cc = new CursorController(children({a}), active => changes.push(active));
        cc.setCursorActive(true);

        cc.refreshChildren(children({text: new Box()}));

        expect(cc.cursorActive).toBe(false);
        expect(changes).toEqual([true, false]);
    });

    it('keeps the field under the cursor when a default field is set while the cursor is on, and uses it next time', () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setCursorActive(true);

        cc.setDefaultCursorField(2);
        expect(focused(cc, all)).toBe('a');
        cc.outerRight();
        expect(focused(cc, all)).toBe('b');

        cc.setCursorActive(false);
        cc.setDefaultCursorField(2);
        cc.setCursorActive(true);
        expect(focused(cc, all)).toBe('c');
    });

    it('hands CLR to the focused field only when the field accepts it', () => {
        const a = new FakeField('a');
        const cleared: string[] = [];
        a.clear = () => {
            cleared.push('a');
            return true;
        };
        const cc = new CursorController(children({a}));
        cc.setCursorActive(true);

        expect(cc.clear()).toBe(false);
        a.isClearAccepted = () => true;
        expect(cc.clear()).toBe(true);
        expect(cleared).toEqual(['a']);
    });
});

// ENT that a field accepts moves the cursor to the next field, unless the field keeps the focus. ENT that no field
// handles leaves the cursor where it is: checked in the KLN 89 trainer, 2026-10-11 (#354). On a field whose value
// changes as the knob turns (CAL 1 GS, CAL 4 Ind, ALT 2) ENT has nothing to accept and nothing happens.
describe('CursorController ENT (#354)', () => {
    it.each([
        ['did not handle it', 'a', EnterResult.Not_Handled],
        ['handled it and is done', 'b', EnterResult.Handled_Move_Focus],
        ['handled it and keeps the focus', 'a', EnterResult.Handled_Keep_Focus],
    ])('after ENT on field a that %s, the cursor is on field %s', async (_what, expected, result) => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setCursorActive(true);
        all[0].enterResult = result;

        expect(await cc.enter()).toBe(result);

        expect(all[0].events).toEqual(['enter']);
        expect(focused(cc, all)).toBe(expected);
    });

    // A field that keeps the focus but lost it while handling ENT (the delete of OTH 3, where the next item moves into
    // the row) gets the focus back
    it('focuses the field at the cursor again when ENT keeps the focus but the field lost it', async () => {
        const all = [new FakeField('a'), new FakeField('b')];
        const cc = new CursorController(children({a: all[0], b: all[1]}));
        cc.setCursorActive(true);
        all[0].enterResult = EnterResult.Handled_Keep_Focus;
        all[0].enter = () => {
            all[0].isFocused = false;
            return Promise.resolve(EnterResult.Handled_Keep_Focus);
        };

        await cc.enter();

        expect(focused(cc, all)).toBe('a');
    });

    // 5-17 steps 9 and 10 and 3-47: after ENT on the last field of a page (the APT 3 runway surface, the third remark
    // line of APT 5) the pilot turns the cursor off with CRSR, so ENT leaves it on that field. It never wraps to the
    // first field (#218)
    it('keeps the cursor on the last field after ENT (5-17, 3-47, #218)', async () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setCursorActive(true);
        cc.focusIndex(2);
        all[2].enterResult = EnterResult.Handled_Move_Focus;

        expect(await cc.enter()).toBe(EnterResult.Handled_Move_Focus);

        expect(cc.cursorActive).toBe(true);
        expect(focused(cc, all)).toBe('c');
    });

    // Sibling of the test above: on the field before the last one ENT moves on and the cursor stays on
    it('moves to the last field after ENT on the field before it (#218)', async () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}));
        cc.setCursorActive(true);
        cc.focusIndex(1);
        all[1].enterResult = EnterResult.Handled_Move_Focus;

        await cc.enter();

        expect(cc.cursorActive).toBe(true);
        expect(focused(cc, all)).toBe('c');
    });

    // A page that turns the cursor off itself while it handles ENT (SET 1 CONFIRM?, a finished user waypoint) keeps it
    // off; the controller does not turn it on again or move it
    it('keeps the cursor off when the field turned it off while it handled ENT', async () => {
        const all = [new FakeField('a'), new FakeField('b')];
        const cc = new CursorController(children({a: all[0], b: all[1]}));
        cc.setCursorActive(true);
        all[0].enter = () => {
            cc.setCursorActive(false);
            return Promise.resolve(EnterResult.Handled_Move_Focus);
        };

        await cc.enter();

        expect(cc.cursorActive).toBe(false);
        expect(focused(cc, all)).toBe('-');
    });

    it('does nothing with ENT while the cursor is off', async () => {
        const a = new FakeField('a');
        const cc = new CursorController(children({a}));

        expect(await cc.enter()).toBe(EnterResult.Not_Handled);
        expect(a.events).toEqual([]);
    });

    // The self-test page is the exception: 3-6 step 9 has the pilot press ENT after the baro, whose digits change as the
    // knob turns, and 3-7 step 11 then finds the cursor on APPROVE? or before it. A controller built for such a page
    // moves on after every ENT that does not keep the focus
    it('moves the cursor on after an ENT that no field handled when the page asks for it (3-6, 3-7)', async () => {
        const all = [new FakeField('a'), new FakeField('b'), new FakeField('c')];
        const cc = new CursorController(children({a: all[0], b: all[1], c: all[2]}), undefined, true);
        cc.setCursorActive(true);

        expect(await cc.enter()).toBe(EnterResult.Not_Handled);

        expect(focused(cc, all)).toBe('b');
    });
});
