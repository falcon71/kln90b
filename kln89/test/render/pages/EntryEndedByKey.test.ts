import {describe, expect, it} from 'vitest';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {flashLooks, HOME, mainPage, pageId, poweredUnit} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {pageRows, showPage} from '../../harness/waypointPages';
import {CALC_TICK, NM} from '../../harness/nearest';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {DuplicateWaypointPage} from '../../../src/pages/DuplicateWaypointPage';
import {NearestMenuPage} from '../../../src/pages/NearestMenuPage';
import {DirectToPage} from '../../../src/pages/DirectToPage';
import {MessagePage} from '../../../src/pages/MessagePage';

/**
 * NRST, MSG, ALT and D-> pressed on a page of an entry that waits for the pilot end the entry (the KLN 89 trainer,
 * 2026-12-29, #694): the approval of a waypoint stays as a normal page of its type, the Duplicate Waypoint page goes
 */

type Key = 'ent' | 'clr' | 'crsr' | 'nrst' | 'msg' | 'alt' | 'directTo' | 'obs';

async function press(unit: HeadlessUnit, ...keys: Key[]): Promise<void> {
    for (const key of keys) {
        unit.panel[key]();
        await unit.ticks();
    }
}

async function turn(unit: HeadlessUnit, knob: 'inner' | 'outer', clicks: number): Promise<void> {
    unit.panel[knob](clicks);
    await unit.ticks();
}

/** NAV 1 with nothing active; AAA is the APT type's airport, CCC a VOR and a user waypoint. The message page is empty */
async function bootedUnit(): Promise<HeadlessUnit> {
    const {unit, props} = await poweredUnit({
        facilities: [
            airport('AAA', HOME.lat + NM(3), HOME.lon), airport('BBB', HOME.lat + NM(6), HOME.lon),
            vor('VVV', HOME.lat + NM(4), HOME.lon), vor('CCC', HOME.lat + NM(9), HOME.lon),
        ],
        storage: {[SET5_KEY]: 'A'},
    });
    addUserWaypoint(props, 'CCC', HOME.lat + NM(2), HOME.lon);
    await unit.ticks(CALC_TICK);
    await showPage(unit, 'APT', 1);
    expect(pageRows(unit)[0].substring(1, 4)).toBe('AAA');
    await showPage(unit, 'NAV', 1);
    return unit;
}

/** Types an ident on the Direct To page and presses ENT */
async function directTo(unit: HeadlessUnit, ident: string): Promise<void> {
    await press(unit, 'directTo');
    await typeIdent(unit, ident, 2, 11);
    await press(unit, 'ent');
}

/** The approval of BBB over NAV 1 and the Direct To page, turned to APT 2 */
async function approval(): Promise<HeadlessUnit> {
    const unit = await bootedUnit();
    await directTo(unit, 'BBB');
    expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    await turn(unit, 'inner', 1);
    expect(pageId(unit)).toBe('APT 2 ');
    return unit;
}

/** Closes the message page with MSG */
async function readMessages(unit: HeadlessUnit): Promise<void> {
    for (let presses = 0; mainPage(unit).getOverlayPage() instanceof MessagePage; presses++) {
        expect(presses).toBeLessThan(5);
        await press(unit, 'msg');
    }
}

/** APT 2 of BBB as a page of the tree: no reverse video, no cursor, no Ent, and ENT and CLR do nothing */
async function expectNormalPage(unit: HeadlessUnit): Promise<void> {
    const page = mainPage(unit).getPage();
    expect(page).not.toBeInstanceOf(WaypointConfirmPage);
    for (const key of [null, 'ent', 'clr'] as const) {
        if (key !== null) {
            await press(unit, key);
        }
        expect(mainPage(unit).getPage()).toBe(page);
        expect(pageId(unit)).toBe('APT 2 ');
        expect(pageRows(unit)[0].substring(1, 4)).toBe('BBB');
        expect(unit.screen.mask()[0].substring(7)).toBe('.'.repeat(16));
    }
    expect((await flashLooks(unit)).text[2].substring(0, 2)).not.toBe('\uE010\uE011');
    //The type's own airport now, and the entry left nothing to fly
    await turn(unit, 'outer', 1);
    await turn(unit, 'outer', -1);
    expect(pageId(unit)).toBe('APT 2 ');
    expect(pageRows(unit)[0].substring(1, 4)).toBe('BBB');
    await turn(unit, 'inner', -1);
    expect(pageId(unit)).toBe('APT 1 ');
    expect(unit.errors).toEqual([]);
}

describe('a key that covers the approval of a waypoint ends it (#694)', () => {
    it('NRST: CLR on the menu shows the waypoint page', async () => {
        const unit = await approval();
        await press(unit, 'nrst');
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        await press(unit, 'clr');
        await expectNormalPage(unit);
    });

    it('MSG: the last MSG shows the waypoint page', async () => {
        const unit = await approval();
        await press(unit, 'msg');
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage);
        await readMessages(unit);
        await expectNormalPage(unit);
    });

    it('MSG: a knob and CRSR close the message page and act on the waypoint page', async () => {
        const knob = await approval();
        await press(knob, 'msg');
        await turn(knob, 'inner', -1);
        expect(pageId(knob)).toBe('APT 1 ');
        expect(mainPage(knob).getPage()).not.toBeInstanceOf(WaypointConfirmPage);

        const crsr = await approval();
        await press(crsr, 'msg', 'crsr');
        expect(pageId(crsr)).toBe('*CRSR*');
        expect((await flashLooks(crsr)).lit[0].substring(7, 13)).toBe('.U....');
    });

    it('ALT: the third ALT shows the waypoint page', async () => {
        const unit = await approval();
        await press(unit, 'alt', 'alt', 'alt');
        await expectNormalPage(unit);
    });

    it('D->: the page offers the waypoint, and the waypoint page is beneath it', async () => {
        const unit = await approval();
        await press(unit, 'directTo');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2]).toBe('    BBB         ');
        await press(unit, 'clr', 'clr');
        await expectNormalPage(unit);
    });

    it('OBS does not end it: ENT still flies the Direct To', async () => {
        const unit = await approval();
        await press(unit, 'obs');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await press(unit, 'ent');
        expect(pageRows(unit)[0]).toContain('BBB');
        expect(unit.errors).toEqual([]);
    });

    it('SET 1: the entry is gone with its page', async () => {
        const unit = await bootedUnit();
        await showPage(unit, 'SET', 1);
        await press(unit, 'crsr');
        await typeIdent(unit, 'BBB', 0, 16);
        await press(unit, 'ent');
        await turn(unit, 'inner', 1);
        await press(unit, 'msg');
        await readMessages(unit);
        await expectNormalPage(unit);
        await showPage(unit, 'SET', 1);
        expect(pageRows(unit)[0]).toBe('INIT POS:       ');
    });
});

describe('a key that covers the Duplicate Waypoint page ends the entry (#694)', () => {
    async function duplicates(): Promise<HeadlessUnit> {
        const unit = await bootedUnit();
        await directTo(unit, 'CCC');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        return unit;
    }

    it.each(['nrst', 'msg', 'alt', 'directTo'] as const)('%s: the page before the Direct To shows afterwards', async key => {
        const unit = await duplicates();
        await press(unit, key);
        if (key === 'msg') {
            await readMessages(unit);
        } else if (key === 'alt') {
            await press(unit, 'alt', 'alt');
        } else {
            await press(unit, 'clr');
        }
        expect(pageId(unit)).toBe('NAV 1 ');
        await press(unit, 'ent');
        expect(pageId(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    // The Direct To page beneath the list goes too, and D-> opens a new one, which offers its default by the usual rules;
    // the old one's blank field would cancel the Direct To at ENT (3-35)
    it.each([['Leg', false], ['OBS', true]])('D-> with an active waypoint, %s mode: a new Direct To page offers it, and ENT keeps it active', async (_, obs) => {
        const unit = await bootedUnit();
        await directTo(unit, 'VVV');
        await press(unit, 'ent');
        if (obs) {
            await press(unit, 'obs', 'crsr');
        }
        await directTo(unit, 'CCC');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        await press(unit, 'directTo');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[0]).toBe('  DIRECT TO:    ');
        expect(pageRows(unit)[2]).toBe('    VVV         ');
        await press(unit, 'ent');
        expect(pageId(unit)).toBe('NAV 1 ');
        expect(pageRows(unit)[0]).toContain('VVV');
        expect(unit.errors).toEqual([]);
    });
});

describe('the new Direct To page after the Duplicate Waypoint page (the KLN 89 trainer, 2026-12-29, #694)', () => {
    it('offers the waypoint of the page beneath it before the active one', async () => {
        const unit = await bootedUnit();
        await directTo(unit, 'VVV');
        await press(unit, 'ent');
        await showPage(unit, 'APT', 1);
        await directTo(unit, 'CCC');
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        await press(unit, 'directTo');
        expect(pageRows(unit)[2]).toBe('    AAA         ');
        await press(unit, 'clr', 'clr');
        expect(pageId(unit)).toBe('APT 1 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('a key that covers the approval of the Ref of a new user waypoint ends the whole creation (#694)', () => {
    it.each(['nrst', 'msg', 'alt', 'directTo'] as const)('%s: the page of the reference stays as a normal page', async key => {
        const unit = await bootedUnit();
        await directTo(unit, 'ZZB');
        await turn(unit, 'outer', 1);
        await press(unit, 'ent'); // User Pos R/D?
        await typeIdent(unit, 'VVV', 1, 16);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await press(unit, key);
        if (key === 'msg') {
            await readMessages(unit);
        } else if (key === 'alt') {
            await press(unit, 'alt', 'alt');
        } else if (key === 'directTo') {
            expect(pageRows(unit)[2]).toBe('    VVV         ');
            await press(unit, 'clr', 'clr');
        } else {
            await press(unit, 'clr');
        }
        const page = mainPage(unit).getPage();
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBe(page);
        expect(pageId(unit)).toBe('VOR 1 ');
        expect(pageRows(unit)[0].substring(1, 4)).toBe('VVV');
        expect(unit.screen.mask()[0].substring(7)).toBe('.'.repeat(16));
        expect(unit.errors).toEqual([]);
    });
});
