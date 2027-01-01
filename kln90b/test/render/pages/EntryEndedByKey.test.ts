import {describe, expect, it, vi} from 'vitest';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {bootUnit, HeadlessUnit, settle} from '../../harness/boot';
import {Screen} from '../../harness/render/screen';
import {savedFlightplan, savedUserWaypoints} from '../../harness/storage';
import {activeIdent, fplIdents} from '../../harness/readers';
import {showSuperNav5} from '../../harness/render/superNav5';
import {EVT_ALT, EVT_DCT, EVT_ENT, EVT_L_CURSOR, EVT_L_INNER_RIGHT, EVT_MSG} from '../../../src/HEvents';
import {MainPage} from '../../../src/pages/MainPage';
import {DuplicateWaypointPage} from '../../../src/pages/left/DuplicateWaypointPage';
import {AltPage} from '../../../src/pages/left/AltPage';
import {DirectToPage} from '../../../src/pages/left/DirectToPage';

/**
 * MSG, ALT and D-> end an entry whose approval or Duplicate Waypoint page shows: the waypoint page stays as a normal page
 * of its type, the field gets its old value back, the Duplicate Waypoint page goes. The guide is silent; this is the KLN 89
 * trainer (2026-12-29, #694), which the KLN 90B follows (the maintainer, 2026-12-29). The cursor of the left page stays on its
 * field, as MSG leaves it on this unit
 */

const right = () => Screen.read().status().right;
const rows = (side: 'L' | 'R') => Screen.read().rows(side);
const mainPageOf = (unit: HeadlessUnit) => unit.props.pageManager.getCurrentPage() as MainPage;

const KAAA = airport('KAAA', 47.2, 10.5);
const KBBB = airport('KBBB', 47.3, 10.6);

async function boot(): Promise<HeadlessUnit> {
    return bootUnit({
        facilities: [KAAA, KBBB, vor('ABC', 47.0, 10.6), vor('DUP', 47.1, 10.7), ndb('DUP', 47.2, 10.8), intersection('INTAA', 47.3, 10.5)],
        position: {lat: 46.8, lon: 10.5},
    });
}

/** TRI 3 on the left with the cursor on its first waypoint and NAV 1 on the right; the ident typed there and ENT */
async function tri3Entry(ident: string): Promise<HeadlessUnit> {
    const unit = await boot();
    await unit.panel.selectPage('R', 'NAV 1');
    await unit.panel.selectPage('L', 'TRI 3');
    await vi.advanceTimersByTimeAsync(6000);
    await unit.panel.cursor('L');
    await unit.panel.enterIdent('L', ident);
    await unit.panel.ent();
    return unit;
}

/** The approval of KBBB for TRI 3, turned to APT 2 */
async function approval(): Promise<HeadlessUnit> {
    const unit = await tri3Entry('KBBB');
    await unit.panel.inner('R', 1);
    expect(right()).toBe('APT 2'); // Precondition
    expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true); // Precondition
    return unit;
}

async function readMessages(unit: HeadlessUnit): Promise<void> {
    await unit.panel.msg();
    for (let presses = 0; mainPageOf(unit).isMessagePageShown(); presses++) {
        expect(presses).toBeLessThan(5);
        await unit.panel.msg();
    }
}

/** APT 2 of KBBB as a page of the tree on the right, and the entry on TRI 3 gone */
async function expectNormalPage(unit: HeadlessUnit): Promise<void> {
    expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
    expect(right()).toBe('APT 2');
    expect(rows('R')[0]).toBe(' KBBB      ');
    expect(Screen.read().status().mode).not.toContain('ent');
    expect(rows('L')[0]).toBe('     -     ');
    //The type's own airport now, on the page of the approval
    await unit.panel.outer('R', 1);
    await unit.panel.outer('R', -1);
    expect(right()).toBe('APT 2');
    expect(rows('R')[0]).toBe(' KBBB      ');
    await unit.panel.inner('R', -1);
    expect(right()).toBe('APT 1');
    expect(unit.errors).toEqual([]);
}

describe('a key that ends the approval of a waypoint (#694)', () => {
    it('MSG: the waypoint page shows after the messages', async () => {
        const unit = await approval();
        await readMessages(unit);
        await expectNormalPage(unit);
    });

    it('MSG ends the entry of a left page also while its ident is still looked up (#697, #747)', async () => {
        const unit = await boot();
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.cursor('L');
        await unit.panel.enterIdent('L', 'KBBB');
        unit.send(EVT_ENT);
        unit.send(EVT_MSG);
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.msg();
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
    });

    it.fails('D-> ends the entry also while its ident is still looked up (#697)', async () => {
        const unit = await boot();
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.cursor('L');
        await unit.panel.enterIdent('L', 'KBBB');
        unit.send(EVT_ENT);
        unit.send(EVT_DCT);
        await vi.advanceTimersByTimeAsync(1000);
        expect(rows('R')[0]).not.toContain('KBBB');
    });

    it.fails('MSG ends the entry of the right page also while its ident is still looked up (#697)', async () => {
        const unit = await boot();
        await unit.panel.selectPage('L', 'NAV 2');
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', '_____'); // the REF field, still dashed
        await unit.panel.enterIdent('R', 'KBBB');
        unit.send(EVT_ENT);
        unit.send(EVT_MSG);
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.msg();
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
    });

    it('MSG: the waypoint page stays on its sub-page, and the knob goes on from there', async () => {
        const unit = await approval();
        await unit.panel.inner('R', 2); // the runway diagram, then the runway list of APT 3
        expect([right(), rows('R')[0]]).toEqual(['APT+3', ' KBBB      ']); // Precondition: the list, the diagram has no ident
        await readMessages(unit);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
        expect([right(), rows('R')[0]]).toEqual(['APT+3', ' KBBB      ']);
        await unit.panel.inner('R', 1);
        expect(right()).toBe('APT 4');
        expect(unit.errors).toEqual([]);
    });

    // 5-20: no entry waits there, the page only shows what would be deleted
    it('MSG leaves the question of a deletion on OTH 3, whose ENT still deletes', async () => {
        const unit = await bootUnit({
            facilities: [KAAA], position: {lat: 46.8, lon: 10.5},
            storage: savedUserWaypoints([{kind: 'sup', ident: 'USUP', lat: 47.4, lon: 10.5}]),
        });
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', 'OTH 3');
        await unit.panel.cursor('L');
        await unit.panel.clr();
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true); // Precondition
        await readMessages(unit);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true);
        await unit.panel.ent();
        expect(rows('L').join()).not.toContain('USUP');
        expect(right()).toBe('NAV 1');
        expect(unit.errors).toEqual([]);
    });

    it('ALT: the waypoint page shows after the ALT page', async () => {
        const unit = await approval();
        await unit.panel.alt();
        expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(AltPage);
        await unit.panel.alt();
        await expectNormalPage(unit);
    });

    it('D->: the Direct To page offers the waypoint, with the waypoint page still on the right after it', async () => {
        const unit = await approval();
        await unit.panel.dct();
        expect(rows('L')[0]).toBe('DIRECT TO: ');
        expect(rows('L')[2]).toBe('   KBBB    ');
        await unit.panel.clr();
        await unit.panel.clr();
        await expectNormalPage(unit);
    });

    // The waypoint field of NAV 4 beside the ALT page (3-39): the pages of the entry close, as those of the trainer do
    it.each(['alt', 'msg', 'dct'] as const)('%s for the waypoint of NAV 4 beside the ALT page: both pages close, the waypoint page stays', async key => {
        const unit = await bootUnit({
            facilities: [KAAA, KBBB], position: {lat: 46.8, lon: 10.5}, storage: savedFlightplan(0, [KAAA, KBBB]),
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.alt();
        for (let clicks = 0; unit.panel.focused('R')?.row !== 4; clicks++) { // the waypoint is the first field of its row
            expect(clicks).toBeLessThan(6);
            await unit.panel.outer('R', 1);
        }
        await unit.panel.enterIdent('R', 'KAAA');
        await unit.panel.ent();
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true); // Precondition
        if (key === 'msg') {
            await readMessages(unit);
        } else {
            await unit.panel[key]();
        }
        if (key === 'dct') {
            expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(DirectToPage);
            expect(rows('L')[2]).toBe('   KAAA    ');
            await unit.panel.clr();
            await unit.panel.clr();
        }
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
        expect([right(), rows('R')[0]]).toEqual(['APT 1', ' KAAA      ']);
        expect(Screen.read().status().left).toBe('TRI 3');
        expect(unit.props.vnav.getVnavWaypoint()?.icaoStruct.ident).not.toBe('KAAA');
        expect(unit.errors).toEqual([]);
    });

    // The page's own key: ACTIVATE in OBS mode (5-37), nothing in Leg mode
    it('D-> on the Direct To page itself leaves its approval', async () => {
        const unit = await boot();
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'KBBB');
        await unit.panel.ent();
        await unit.panel.dct();
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true);
        expect(rows('L')[2]).toBe('   KBBB    ');
    });

    it('MSG for an entry on the Direct To page: the page is gone, the waypoint page stays on the right (#751)', async () => {
        const unit = await boot();
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', 'NAV 2');
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'KBBB');
        await unit.panel.ent();
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true); // Precondition
        await readMessages(unit);
        expect(Screen.read().status().left).toBe('NAV 2');
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
        expect(right()).toBe('APT 1');
        expect(rows('R')[0]).toBe(' KBBB      ');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveWpt()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('MSG ends the approval of the waypoint offered once its ident was typed', async () => {
        const unit = await boot();
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.dct();
        expect(rows('L')[2]).toBe('   KAAA    '); // Precondition: offered
        await unit.panel.enterIdent('L', 'KAAA');
        await unit.panel.ent();
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true); // Precondition
        await readMessages(unit);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
        expect([right(), rows('R')[0]]).toEqual(['APT 1', ' KAAA      ']);
        expect(unit.errors).toEqual([]);
    });

    // In place of "leaves an open entry on the left" (#694): MSG closes that one too, as an entry of its own (#747)
    it('MSG for the REF of INT on the right ends it, and the open entry on the left closes as well', async () => {
        const unit = await boot();
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', '_____'); // the REF field, still dashed
        await unit.panel.cursor('L');
        await unit.panel.enterIdent('L', 'KBB'); // still open
        await unit.panel.enterIdent('R', 'ABC');
        expect(mainPageOf(unit).getLeftPage().hasOpenEntry()).toBe(true); // Precondition
        // ENT belongs to the left side while its entry is open, so the right field gets it directly
        await mainPageOf(unit).getRightPage().enter();
        await vi.advanceTimersByTimeAsync(1000);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true); // Precondition
        await readMessages(unit);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
        expect(mainPageOf(unit).getLeftPage().hasOpenEntry()).toBe(false);
        expect(rows('L')[0]).toBe('     -     ');
        expect(unit.errors).toEqual([]);
    });

    it('MSG for the REF of a new user waypoint: the creation ends too, and the page of the reference stays', async () => {
        const unit = await boot();
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(rows('R')[4]).toBe('USER POS?  '); // Precondition: the creation page
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        await unit.panel.outer('R', -3); // the REF field
        await unit.panel.enterIdent('R', 'ABC');
        await unit.panel.ent();
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true); // Precondition
        await readMessages(unit);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
        expect(right().trim()).toBe('VOR');
        expect(rows('R')[0]).toContain('ABC');
        expect(mainPageOf(unit).getLeftPage()).not.toBeInstanceOf(DirectToPage); // #751
        expect(unit.errors).toEqual([]);
    });

    it('MSG for the REF of INT on the right: the waypoint page takes the place of the INT page', async () => {
        const unit = await boot();
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', '_____'); // the REF field, still dashed
        await unit.panel.enterIdent('R', 'ABC');
        await unit.panel.ent();
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true); // Precondition
        await readMessages(unit);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
        expect(right().trim()).toBe('VOR');
        expect(rows('R')[0]).toContain('ABC');
        expect(Screen.read().status().mode).not.toContain('ent');
        expect(unit.errors).toEqual([]);
    });
});

describe('a key that ends the entry on the Duplicate Waypoint page (#694)', () => {
    it.each(['msg', 'alt', 'dct'] as const)('%s: TRI 3 shows afterwards without the entry', async key => {
        const unit = await tri3Entry('DUP');
        expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(DuplicateWaypointPage); // Precondition
        if (key === 'msg') {
            await readMessages(unit);
        } else if (key === 'alt') {
            await unit.panel.alt();
            await unit.panel.alt();
        } else {
            await unit.panel.dct();
            await unit.panel.clr();
        }
        expect(mainPageOf(unit).getLeftPage()).not.toBeInstanceOf(DuplicateWaypointPage);
        expect(rows('L')[0]).toBe('     -     ');
        expect(right()).toBe('NAV 1');
        //A new entry works
        await unit.panel.enterIdent('L', 'KAAA');
        await unit.panel.ent();
        await unit.panel.ent();
        expect(rows('L')[0]).toBe('KAAA -     ');
        expect(unit.errors).toEqual([]);
    });

    // A new page offers its default by the usual rules (3-28), the active waypoint here; the old one would show it without
    // asking for its approval
    it.each([['Leg', false], ['OBS', true]])('dct for an entry on the Direct To page, %s mode: a new page offers the active waypoint', async (_, obs) => {
        const unit = await bootUnit({
            facilities: [KAAA, KBBB, vor('DUP', 47.1, 10.7), ndb('DUP', 47.2, 10.8)], position: {lat: 46.8, lon: 10.5},
            storage: savedFlightplan(0, [KAAA, KBBB]),
        });
        await settle(unit);
        const active = unit.props.memory.navPage.activeWaypoint.getActiveWpt()!.icaoStruct.ident;
        await unit.panel.selectPage('R', 'NAV 1');
        if (obs) {
            unit.props.modeController.switchToEnrObsMode();
        }
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'DUP');
        await unit.panel.ent();
        expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(DuplicateWaypointPage); // Precondition
        await unit.panel.dct();
        expect(rows('L')[0]).toBe('DIRECT TO: ');
        expect(rows('L')[2]).toBe(`   ${active}    `);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true);
        await unit.panel.ent();
        expect(mainPageOf(unit).getLeftPage()).not.toBeInstanceOf(DirectToPage);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe(active);
        expect(unit.errors).toEqual([]);
    });
});

describe('an entry on NAV 4 beside the ALT page (#694)', () => {
    /** ALT over the pages given, the ident entered into the waypoint field of NAV 4, and ENT */
    async function nav4Entry(ident: string, before: (unit: HeadlessUnit) => Promise<void>): Promise<HeadlessUnit> {
        const unit = await bootUnit({
            facilities: [KAAA, KBBB, vor('ABC', 47.0, 10.6), vor('DUP', 47.1, 10.7), ndb('DUP', 47.2, 10.8)], position: {lat: 46.8, lon: 10.5},
        });
        await before(unit);
        await nav4Ident(unit, ident);
        return unit;
    }

    async function nav4Ident(unit: HeadlessUnit, ident: string): Promise<void> {
        await unit.panel.alt();
        for (let clicks = 0; unit.panel.focused('R')?.row !== 4; clicks++) {
            expect(clicks).toBeLessThan(6);
            await unit.panel.outer('R', 1);
        }
        await unit.panel.enterIdent('R', ident);
        await unit.panel.ent();
    }

    async function endByKey(unit: HeadlessUnit, key: 'msg' | 'alt'): Promise<void> {
        if (key === 'msg') {
            await readMessages(unit);
        } else {
            await unit.panel.alt();
        }
    }

    it.each(['alt', 'msg', 'dct'] as const)('%s on the list of duplicates ends the entry, then acts on the ALT page', async key => {
        const unit = await nav4Entry('DUP', async u => {
            await u.panel.selectPage('R', 'NAV 1');
            await u.panel.selectPage('L', 'TRI 3');
        });
        expect(mainPageOf(unit).getRightPage()).toBeInstanceOf(DuplicateWaypointPage); // Precondition
        if (key === 'msg') {
            await readMessages(unit);
            expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(AltPage);
            expect(rows('R')[4].substring(0, 5).trim()).not.toBe('DUP');
            await unit.panel.alt();
        } else if (key === 'dct') {
            await unit.panel.dct();
            expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(DirectToPage);
            expect(mainPageOf(unit).getRightPage()).not.toBeInstanceOf(DuplicateWaypointPage);
            await unit.panel.clr();
            await unit.panel.alt();
        } else {
            await unit.panel.alt();
        }
        expect(Screen.read().status()).toMatchObject({left: 'TRI 3', right: 'NAV 1'});
        expect(unit.errors).toEqual([]);
    });

    // The question of a deletion and a reference waypoint stay under MSG and ALT, so they stay beneath the ALT page too: the
    // page on the right shows what the pending ENT on the left acts on
    it.each(['msg', 'alt'] as const)('%s leaves the question of a deletion beneath the ALT page, with its page on the right', async key => {
        const unit = await bootUnit({
            facilities: [KAAA, KBBB], position: {lat: 46.8, lon: 10.5},
            storage: savedUserWaypoints([{kind: 'sup', ident: 'USUP', lat: 47.4, lon: 10.5}]),
        });
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', 'OTH 3');
        await unit.panel.cursor('L');
        await unit.panel.clr();
        const question = rows('L');
        expect(question.join()).toContain('DEL USUP'); // Precondition
        await nav4Ident(unit, 'KBBB');
        await endByKey(unit, key);
        expect(rows('L')).toEqual(question);
        expect(right()).toBe('SUP');
        expect(rows('R')[0]).toContain('USUP');
        // The waypoint dropped with the entry on NAV 4 did not become the type's own
        expect(unit.props.memory.aptPage.facility).not.toBe(KBBB);
        await unit.panel.ent();
        expect(rows('L').join()).not.toContain('USUP');
        expect(unit.errors).toEqual([]);
    });

    it.each(['msg', 'alt'] as const)('%s leaves a reference waypoint beneath the ALT page, and ENT inserts it', async key => {
        const unit = await bootUnit({
            facilities: [KAAA, KBBB, vor('ABC', 47.25, 10.7)], position: {lat: 46.8, lon: 10.5}, storage: savedFlightplan(2, [KAAA, KBBB]),
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('R', 'REF');
        await unit.panel.cursor('R');
        await unit.panel.type('R', 'ABC');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true); // Precondition
        const reference = rows('R')[0];
        await nav4Ident(unit, 'KBBB');
        await endByKey(unit, key);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true);
        expect(rows('R')[0]).toBe(reference);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(unit.props.memory.fplPage.flightplans[2].getLegs()).toHaveLength(3);
        expect(unit.errors).toEqual([]);
    });

});

// The KLN 89 trainer, 2026-12-31: an open entry closes with its old value under each of these keys, the cursor on its field, which this
// unit follows (the maintainer, 2027-01-01, in place of the ruling of 2026-12-31). The FPL pages are in FplPage.test.ts
describe('MSG and ALT close a half-typed entry of the left page (#747)', () => {
    async function onLeft(page: string): Promise<HeadlessUnit> {
        const unit = await boot();
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', page);
        await unit.panel.cursor('L');
        return unit;
    }

    async function coverBy(unit: HeadlessUnit, key: 'msg' | 'alt'): Promise<void> {
        await unit.panel[key]();
        expect(mainPageOf(unit).isMessagePageShown() || mainPageOf(unit).getLeftPage() instanceof AltPage).toBe(true); // Precondition
        if (key === 'msg') {
            for (let presses = 0; mainPageOf(unit).isMessagePageShown(); presses++) {
                expect(presses).toBeLessThan(5);
                await unit.panel.msg();
            }
        } else {
            await unit.panel.alt();
        }
    }

    it.each(['msg', 'alt'] as const)('%s: a waypoint on TRI 3', async key => {
        const unit = await onLeft('TRI 3');
        const before = [rows('L')[0], unit.panel.focused('L')];
        await unit.panel.enterIdent('L', 'KB');
        expect(rows('L')[0]).not.toBe(before[0]); // Precondition
        await coverBy(unit, key);
        expect([rows('L')[0], unit.panel.focused('L')]).toEqual(before);
        expect(mainPageOf(unit).getLeftPage().hasOpenEntry()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it.each(['msg', 'alt'] as const)('%s: a latitude on SET 1', async key => {
        const unit = await onLeft('SET 1');
        const before = [rows('L'), unit.panel.focused('L')];
        await unit.panel.inner('L', 1);
        expect(mainPageOf(unit).getLeftPage().hasOpenEntry()).toBe(true); // Precondition
        expect(rows('L')).not.toEqual(before[0]); // Precondition
        await coverBy(unit, key);
        expect([rows('L'), unit.panel.focused('L')]).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    // The key comes before the look-up has answered
    it.each(['msg', 'alt'] as const)('%s right after ENT: the answer of the look-up is dropped with the entry', async key => {
        const unit = await bootUnit({
            facilities: [KAAA, KBBB, intersection('INTAA', 47.3, 10.5)], position: {lat: 47.1, lon: 10.5}, storage: savedFlightplan(0, [KAAA, KBBB]),
        });
        await settle(unit);
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KBBB');
        const before = rows('L').map(r => r.slice(2));
        await unit.panel.enterIdent('L', 'INTAA');
        mainPageOf(unit).onInteractionEvent(EVT_ENT);
        mainPageOf(unit).onInteractionEvent(key === 'msg' ? EVT_MSG : EVT_ALT);
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel[key]();
        await vi.advanceTimersByTimeAsync(500);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
        expect(right()).toBe('NAV 1');
        expect(rows('L').map(r => r.slice(2))).toEqual(before);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'KBBB']);
        expect(unit.errors).toEqual([]);
    });

    it.fails('the fill-in that arrives after CRSR has closed the entry leaves the field as it is (#749)', async () => {
        const unit = await onLeft('TRI 3');
        const before = rows('L')[0];
        unit.send(EVT_L_INNER_RIGHT);
        unit.send(EVT_L_CURSOR);
        expect(mainPageOf(unit).getLeftPage().hasOpenEntry()).toBe(false);
        await vi.advanceTimersByTimeAsync(1000);
        expect(rows('L')[0]).toBe(before);
    });

    it.fails('D-> closes a half-typed waypoint also when CRSR and the outer knob leave its page (#750)', async () => {
        const unit = await onLeft('TRI 3');
        await unit.panel.enterIdent('L', 'KB');
        await unit.panel.dct();
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1);
        expect(mainPageOf(unit).getLeftPage().name).toBe('TRI 3');
        expect(mainPageOf(unit).getLeftPage().hasOpenEntry()).toBe(false);
    });

    it('MSG leaves a half-typed entry on the right page open', async () => {
        const unit = await boot();
        await unit.panel.selectPage('L', 'NAV 2');
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', '_____'); // the REF field, still dashed
        await unit.panel.enterIdent('R', 'KBB');
        const typed = rows('R');
        expect(mainPageOf(unit).getRightPage().hasOpenEntry()).toBe(true); // Precondition
        await coverBy(unit, 'msg');
        expect(mainPageOf(unit).getRightPage().hasOpenEntry()).toBe(true);
        expect(rows('R')).toEqual(typed);
        expect(unit.errors).toEqual([]);
    });

    it.each(['msg', 'alt'] as const)('%s leaves an ident whose waypoint is being created on the right, with its page', async key => {
        const unit = await onLeft('FPL 0');
        await unit.panel.enterIdent('L', 'QQQ');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        const before = [rows('L'), rows('R'), right()];
        expect(rows('R').join()).toContain('CREATE NEW'); // Precondition
        await coverBy(unit, key);
        expect([rows('L'), rows('R'), right()]).toEqual(before);
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-06 and 2026-12-31 (report-overlay-pages.md, 1.4, and its Follow-up 3), which this unit follows (the
// maintainer, 2027-01-01, in place of the design of 2026-12-31); 3-28 is silent
describe('MSG and ALT drop the Direct To page (#751)', () => {
    /** FPL 0 KAAA KBBB ABC with a leg active, NAV 1 on the right and FPL 0 on the left with its cursor on KBBB */
    async function onFpl0(): Promise<HeadlessUnit> {
        const abc = vor('ABC', 47.0, 10.6);
        const unit = await bootUnit({
            facilities: [KAAA, KBBB, abc, airport('KCCC', 47.5, 10.9)], position: {lat: 47.1, lon: 10.5}, storage: savedFlightplan(0, [KAAA, KBBB, abc]),
        });
        await settle(unit);
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KBBB');
        return unit;
    }

    /** What the pilot did on the page before the key */
    const STATES: [string, (unit: HeadlessUnit) => Promise<void>][] = [
        ['its offer waiting for approval', async () => undefined],
        ['the offered waypoint page turned away', unit => unit.panel.outer('R', 1)],
        ['a half-typed ident', unit => unit.panel.enterIdent('L', 'KC')],
        ['the field cleared', unit => unit.panel.clr()],
        ['the cursor off', unit => unit.panel.cursor('L')],
    ];

    it.each((['msg', 'alt'] as const).flatMap(key => STATES.map(([state, act]) => ({key, state, act}))))('$key with $state: the page beneath comes back as it was, and ENT flies nothing', async ({key, act}) => {
        const unit = await onFpl0();
        const active = unit.props.memory.navPage.activeWaypoint;
        const plan = () => rows('L').map(r => r.slice(2)); // without the arrow, which a later tick draws
        const before = {plan: plan(), cursor: unit.panel.focused('L'), leg: active.getActiveFplIdx()};
        await unit.panel.dct();
        expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(DirectToPage); // Precondition
        await act(unit);
        if (key === 'msg') {
            await readMessages(unit);
        } else {
            await unit.panel.alt();
            expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(AltPage);
            await unit.panel.alt();
        }
        expect({plan: plan(), cursor: unit.panel.focused('L'), leg: active.getActiveFplIdx()}).toEqual(before);
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(false);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(active.isDctNavigation()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To that is flown stays', async () => {
        const unit = await onFpl0();
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await unit.panel.dct();
        await unit.panel.clr(); // 3-29: ENT would cancel it
        await readMessages(unit);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('KCCC');
        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);
    });

    it('ALT on a Direct To page over the ALT page opens the ALT page anew, and ALT then shows the page beneath both', async () => {
        const unit = await onFpl0();
        await unit.panel.alt();
        const first = mainPageOf(unit).getLeftPage();
        const alt = [rows('L'), rows('R')];
        await unit.panel.dct();
        await unit.panel.alt();
        expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(AltPage);
        expect(mainPageOf(unit).getLeftPage()).not.toBe(first);
        expect([rows('L'), rows('R')]).toEqual(alt);
        await unit.panel.alt();
        expect(Screen.read().status().right).toBe('NAV 1');
        expect(unit.panel.focused('L').text).toBe('KBBB ');
        expect(unit.errors).toEqual([]);
    });

    it('MSG on a Direct To page over the ALT page shows the ALT page after the messages', async () => {
        const unit = await onFpl0();
        await unit.panel.alt();
        const shown = () => [rows('L').slice(0, 3), rows('R')]; // without the WARN line (#753)
        const alt = shown();
        await unit.panel.dct();
        await readMessages(unit);
        expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(AltPage);
        expect(shown()).toEqual(alt);
        expect(unit.errors).toEqual([]);
    });

    it('D-> on the message page then opens a new page with its offer', async () => {
        const unit = await onFpl0();
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'KC');
        await unit.panel.msg();
        expect(mainPageOf(unit).isMessagePageShown()).toBe(true); // Precondition
        await unit.panel.dct();
        expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(DirectToPage);
        expect(rows('L')[2].trim()).toBe('KBBB');
        expect(mainPageOf(unit).isWaypointConfirmationShown()).toBe(true);
    });

    // An ident with one waypoint, with two and with none. The answer comes after the page is gone
    it.each((['msg', 'alt'] as const).flatMap(key => ['KCCC', 'DUP', 'QQQ'].map(ident => ({key, ident}))))('$key while $ident is still looked up: the answer is dropped with the page, and ENT does nothing', async ({key, ident}) => {
        const abc = vor('ABC', 47.0, 10.6);
        const unit = await bootUnit({
            facilities: [KAAA, KBBB, abc, airport('KCCC', 47.5, 10.9), vor('DUP', 47.1, 10.7), ndb('DUP', 47.2, 10.8)],
            position: {lat: 47.1, lon: 10.5}, storage: savedFlightplan(0, [KAAA, KBBB, abc]),
        });
        await settle(unit);
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.dct();
        await unit.panel.enterIdent('L', ident);
        unit.send(EVT_ENT);
        unit.send(key === 'msg' ? EVT_MSG : EVT_ALT);
        await vi.advanceTimersByTimeAsync(1000);
        if (key === 'msg') {
            await readMessages(unit);
        } else {
            expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(AltPage);
            await unit.panel.alt();
        }
        expect([Screen.read().status().left, right()]).toEqual(['FPL 0', 'NAV 1']);
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(false);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'KBBB', 'ABC']);
        expect(unit.errors).toEqual([]);
    });

    it.each(['msg', 'alt'] as const)('%s on a Direct To page over Super NAV 5: that page comes back with its left cursor', async key => {
        const unit = await onFpl0();
        await unit.panel.cursor('L');
        await showSuperNav5(unit);
        await unit.panel.cursor('L');
        const page = mainPageOf(unit).getOverlayPage()!;
        expect(page.lCursorController.cursorActive).toBe(true); // Precondition
        await unit.panel.dct();
        expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(DirectToPage);
        if (key === 'msg') {
            await readMessages(unit);
        } else {
            await unit.panel.alt();
            await unit.panel.alt();
        }
        expect(mainPageOf(unit).getLeftPage()).not.toBeInstanceOf(DirectToPage);
        expect(mainPageOf(unit).getOverlayPage()).toBe(page);
        expect(page.lCursorController.cursorActive).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    // Dropping the page would close the creation page and lose what was entered there
    it.each(['msg', 'alt'] as const)('%s leaves the page while its waypoint is being created', async key => {
        const unit = await onFpl0();
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'QQQ');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(rows('R').join()).toContain('CREATE NEW'); // Precondition
        const before = [rows('L'), rows('R')];
        if (key === 'msg') {
            await readMessages(unit);
        } else {
            await unit.panel.alt();
            await unit.panel.alt();
        }
        expect(mainPageOf(unit).getLeftPage()).toBeInstanceOf(DirectToPage);
        expect([rows('L'), rows('R')]).toEqual(before);
        expect(unit.errors).toEqual([]);
    });
});
