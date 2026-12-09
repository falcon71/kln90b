import {describe, expect, it} from 'vitest';
import {mainPage, poweredUnit, poweredUnitWithoutFix} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {duplicateWaypoints, testDatabase} from '../../harness/navdata';
import {pageRows, showPage} from '../../harness/waypointPages';
import {SET5_KEY} from '../../harness/identEntry';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {DuplicateWaypointPage} from '../../../src/pages/DuplicateWaypointPage';
import {Set1Page} from '../../../src/pages/Set1Page';
import {EVT_KEY} from '../../../src/HEvents';
import {routeKeyboardEvent} from '../../../src/services/KeyboardService';
import {CursorController} from '../../../src/pages/CursorController';

// The keys of keyboard mode, a feature of the KLN 90B the real unit does not have (spec of session 4, section 9). The
// keys go through the hidden input's DOM events (FrontPanel.type and key), PageContainer, KLN89BCore and MainPage to
// the field

/** Cells 0 to 5 of row 3 of the status column */
function row3(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/** The cell of the screen the cursor underlines in row 0, or -1 */
function cursorCell(unit: HeadlessUnit): number {
    return unit.screen.mask()[0].search(/[Uu]/);
}

/** A powered unit on the test database at VOR 1, which shows BAE, in keyboard mode: the cursor on cell 8 */
async function vorInKeyboardMode(): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit({facilities: testDatabase()});
    await showPage(unit, 'VOR', 1);
    unit.panel.keyboard();
    await unit.ticks();
    expect([row3(unit), cursorCell(unit)]).toEqual(['*KYBD*', 8]);
    return unit;
}

/** A unit without a fix on the test database (and the DUP waypoints) at SET 1 in keyboard mode, the cursor on the ident */
async function set1InKeyboardMode(): Promise<HeadlessUnit> {
    const {unit} = await poweredUnitWithoutFix({facilities: [...testDatabase(), ...duplicateWaypoints()], storage: {[SET5_KEY]: 'A'}});
    await showPage(unit, 'SET', 1);
    unit.panel.keyboard();
    await unit.ticks();
    expect(row3(unit)).toBe('*KYBD*');
    return unit;
}

/** SET 1's ident field: row 0, cells 16 to 20 */
function set1Field(unit: HeadlessUnit): string {
    return unit.screen.text()[0].substring(16, 21);
}

describe('the keys of keyboard mode', () => {
    it('types KLO into the ident of VOR 1', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.type('klo');
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLO     114.85 ');
        expect(cursorCell(unit)).toBe(10);
        expect(row3(unit)).toBe('*KYBD*');
        expect(unit.errors).toEqual([]);
    });

    it('turns the inner knob right and left with Page Up and Page Down', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.key('PageUp'); // B to C: no VOR
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' C       ---.-- ');
        unit.panel.key('PageDown'); // back to B: BAE
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
    });

    // A key of the inner knob is the knob: with the knob pulled out it scans, here within the prefix B of the cells
    // before the cursor (3-23, 3-24), and does not step the cell under the cursor (A to B, BB: no VOR)
    it('scans within the prefix with Page Up while the inner knob is pulled out', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.key('Home'); // cell 9, the prefix B
        unit.panel.pullScan();
        await unit.ticks();
        unit.panel.key('PageUp');
        await unit.ticks(2);
        expect(pageRows(unit)[0].substring(0, 5)).toBe(' BAL ');
        expect(row3(unit)).toBe('*KYBD*');
        expect(unit.errors).toEqual([]);
    });

    it('turns the outer knob right with Home, and left with End and with Backspace', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.key('Home');
        await unit.ticks();
        expect(cursorCell(unit)).toBe(9);
        unit.panel.key('End');
        await unit.ticks();
        expect(cursorCell(unit)).toBe(8);
        unit.panel.key('Home');
        unit.panel.key('Home');
        await unit.ticks();
        expect(cursorCell(unit)).toBe(10);
        unit.panel.key('Backspace');
        await unit.ticks();
        expect(cursorCell(unit)).toBe(9);
    });

    it('types a digit of the numpad as the digit', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.numpad(9);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' 9       ---.-- ');
        expect(cursorCell(unit)).toBe(9);
    });

    it('types the sign of the LCL offset with the plus and minus keys of the main block and of the numpad', async () => {
        const {unit, props} = await poweredUnitWithoutFix({storage: {['KLN89.TEST.profile_1.timezone']: 19}});
        await showPage(unit, 'SET', 2);
        unit.panel.keyboard();
        unit.panel.key('Home');
        unit.panel.key('Home');
        unit.panel.key('Home'); // date, time, zone, offset
        const offset = () => unit.screen.text()[2].substring(16, 22);
        const entered = async (sign: number, digits: string) => {
            unit.panel.keyCode(sign);
            unit.panel.type(digits);
            await unit.ticks();
            const shown = offset();
            unit.panel.key('Enter');
            await unit.ticks();
            // ENT moves the cursor on to Mag Var, the last field (design of session 13, section 10.3): End brings it back
            unit.panel.key('End');
            return [shown, offset(), props.timezones.localOffsetMinutes()];
        };
        expect(await entered(189, '0530')).toEqual(['-05:30', '-05:30', -330]); // the minus key of the main block
        expect(await entered(187, '0100')).toEqual(['+01:00', '+01:00', 60]); // the plus key of the main block
        expect(await entered(109, '1030')).toEqual(['-10:30', '-10:30', -630]); // the numpad's minus
        expect(await entered(107, '0200')).toEqual(['+02:00', '+02:00', 120]); // the numpad's plus
        expect(unit.errors).toEqual([]);
    });

    it('presses CLR with Delete and ENT with Enter', async () => {
        const unit = await set1InKeyboardMode();
        unit.panel.type('T');
        await unit.ticks();
        expect(set1Field(unit)).toBe('TRA  ');
        unit.panel.key('Delete'); // CLR closes the entry with the old value, blanks
        await unit.ticks();
        expect(set1Field(unit)).toBe('     ');
        unit.panel.type('TRA');
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(unit.errors).toEqual([]);
    });

    it('types both ends of the key ranges: A and Z, 0 and 9 of the number row, 0 and 9 of the numpad', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.type('Z');
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' ZUE     110.05 ');
        unit.panel.key('Backspace');
        unit.panel.type('0');
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' 0       ---.-- ');
        unit.panel.key('Backspace');
        unit.panel.type('A');
        unit.panel.key('Backspace');
        unit.panel.numpad(0);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' 0       ---.-- ');
        expect(cursorCell(unit)).toBe(9);
        // The other ends: A, the 9 of the number row and the 9 of the numpad
        unit.panel.key('Backspace');
        unit.panel.type('A');
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        unit.panel.key('Backspace');
        unit.panel.type('9');
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' 9       ---.-- ');
        unit.panel.key('Backspace');
        unit.panel.type('B');
        unit.panel.key('Backspace');
        unit.panel.numpad(9);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' 9       ---.-- ');
        expect(cursorCell(unit)).toBe(9);
    });

    it('ignores a key that is neither a letter, a digit nor a key of the knobs, a blank where the field has none, and every key with the mode off', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.type(' '); // the space bar: the first ident cell offers no blank
        unit.panel.keyCode(190); // the period
        unit.panel.keyCode(32); // the space bar
        unit.panel.keyCode(112); // F1
        await unit.ticks();
        expect([pageRows(unit)[0], cursorCell(unit)]).toEqual([' BAE     116.40 ', 8]);
        unit.panel.keyboard();
        unit.panel.type('K');
        unit.panel.key('PageUp');
        unit.panel.key('Home');
        await unit.ticks();
        expect([pageRows(unit)[0], cursorCell(unit), row3(unit)]).toEqual([' BAE     116.40 ', 8, '*CRSR*']);
    });

    it('types a blank with the space bar where the field offers one: a later cell of the ident, not the date of SET 2', async () => {
        const unit = await vorInKeyboardMode();
        unit.panel.type('KL ');
        await unit.ticks();
        // The blank on the last cell, 10, in place of the O of KLO's fill-in
        expect([pageRows(unit)[0].substring(0, 5), cursorCell(unit)]).toEqual([' KL  ', 10]);
        expect(unit.errors).toEqual([]);
        const set2 = (await poweredUnitWithoutFix()).unit;
        await showPage(set2, 'SET', 2);
        set2.panel.keyboard();
        await set2.ticks();
        const before = set2.screen.text();
        set2.panel.type(' ');
        await set2.ticks(4);
        expect(set2.screen.text()).toEqual(before);
        expect(set2.errors).toEqual([]);
    });

    it('sets the position to BAE by keys alone: SET 1, BAE, Enter, Enter, Enter; the mode ends with the cursor', async () => {
        const {unit, props} = await poweredUnitWithoutFix({facilities: testDatabase(), storage: {[SET5_KEY]: 'K'}});
        await showPage(unit, 'SET', 1);
        unit.panel.keyboard();
        unit.panel.type('BAE');
        unit.panel.key('Enter'); // looks BAE up: its approval
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(row3(unit)).toBe('*KYBD*');
        unit.panel.key('Enter'); // approves: the position of BAE, the cursor on Ok?
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(unit.screen.text()[3].substring(18, 21)).toBe('Ok?');
        expect(row3(unit)).toBe('*KYBD*');
        unit.panel.key('Enter'); // Ok?: the receiver takes the position and the cursor goes off
        await unit.ticks();
        expect([props.gps.coords.lat, props.gps.coords.lon]).toEqual([
            expect.closeTo(43 + 7.01 / 60, 9), expect.closeTo(-(88 + 17.06 / 60), 9),
        ]);
        expect(row3(unit)).toBe('SET 1 ');
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });
});

describe('keys nobody takes (review focus 5)', () => {
    /** Types a letter and a digit and checks that the screen of a whole flash cycle stays as it was, *KYBD* in it */
    async function expectUnchangedByKeys(unit: HeadlessUnit): Promise<void> {
        await unit.ticks(4);
        const text = unit.screen.text();
        const mask = unit.screen.mask();
        expect(row3(unit)).toBe('*KYBD*');
        unit.panel.type('Q7');
        await unit.ticks(4); // a whole flash cycle: the same phase as before
        expect(unit.screen.text()).toEqual(text);
        expect(unit.screen.mask()).toEqual(mask);
        expect(unit.core.pageManager.isKeyboardActive()).toBe(true);
        expect(unit.errors).toEqual([]);
    }

    it('changes nothing with the cursor on Ok? of SET 1', async () => {
        const unit = await set1InKeyboardMode();
        unit.panel.key('Backspace'); // the outer knob left from the ident: Leg, the mode field (session 13, 8.3)
        await unit.ticks();
        expect(unit.screen.mask()[2].substring(3, 6)).toMatch(/^[UuB]{3}$/);
        for (let i = 0; i < 4; i++) {
            unit.panel.key('Home');
        }
        await unit.ticks();
        expect(unit.screen.mask()[3].substring(18, 21)).toMatch(/^[UB]{3}$/);
        await expectUnchangedByKeys(unit);
    });

    it('changes nothing on the approval of a waypoint', async () => {
        const unit = await set1InKeyboardMode();
        unit.panel.type('BAE');
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await expectUnchangedByKeys(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    });

    it('changes nothing on the Duplicate Waypoint page', async () => {
        const unit = await set1InKeyboardMode();
        unit.panel.type('DUP');
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        await expectUnchangedByKeys(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
    });
});

describe('routeKeyboardEvent', () => {
    it('gives the key of a key event to the cursor and says it was one; any other event is not', () => {
        const keys: string[] = [];
        const cursor = {keyboard: (key: string) => (keys.push(key), false)} as unknown as CursorController;
        expect(routeKeyboardEvent(`${EVT_KEY}:K`, cursor)).toBe(true);
        expect(routeKeyboardEvent(`${EVT_KEY}:7`, cursor)).toBe(true);
        expect(routeKeyboardEvent(`${EVT_KEY}`, cursor)).toBe(false);
        expect(routeKeyboardEvent('KLN90B_ENT_Push', cursor)).toBe(false);
        expect(keys).toEqual(['K', '7']);
    });
});
