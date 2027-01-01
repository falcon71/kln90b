import {afterEach, describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {OneTimeMessage} from '@klncore/data/MessageHandler';
import {HeadlessUnit} from '../harness/boot';
import {FlashLooks, HOME, mainPage, poweredUnit, poweredUnitWithoutFix, startedUnit} from '../harness/pages';
import {clearMessages, directTo} from '../harness/navigation';
import {destination, fromTo, Position} from '../harness/geo';
import {CALC_TICK} from '../harness/nearest';
import {testDatabase} from '../harness/navdata';
import {pageRows, showPage, testFacility} from '../harness/waypointPages';
import {addUserWaypoint} from '../harness/userWaypoints';
import {setFlightplan} from '../harness/flightplan';
import {SET5_KEY, typeIdent} from '../harness/identEntry';
import {icaoV2} from '../harness/GatedFacilityClient';
import {PageProps} from '../../src/pages/Page';
import {SCRATCHPAD_TICKS} from '../../src/controls/StatusColumn';
import {DirectToPage} from '../../src/pages/DirectToPage';
import {NearestMenuPage} from '../../src/pages/NearestMenuPage';
import {MessagePage} from '../../src/pages/MessagePage';
import {Nav1Page} from '../../src/pages/Nav1Page';
import {Set1Page} from '../../src/pages/Set1Page';
import {WaypointConfirmPage} from '../../src/pages/WaypointConfirmPage';
import {DuplicateWaypointPage} from '../../src/pages/DuplicateWaypointPage';
import {FplMakeRoomPage} from '../../src/pages/FplMakeRoomPage';
import {Fpl0Page} from '../../src/pages/FplPage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {UserWaypointCreationPage} from '../../src/pages/UserWaypointCreationPage';

afterEach(() => {
    coreSimEnv().magvar = () => 0;
    coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
});

/*
 * The OBS button (KLN 89 4-35 to 4-37, ORS 02; design of session 13, sections 7.1, 8 and 3a; the KLN 89 trainer,
 * 2026-12-08, report-session-13-obs.md, sections 1 to 5 and 12): it toggles Leg and OBS mode over any page of the frame,
 * and into OBS mode puts the cursor on the course in the mode field, status row 2 cells 3 to 5
 */

const BLANK_AREA = '.'.repeat(16);
const LAST_VOR = 'KLN89.TEST.profile_1.lastVor';

/** Cells 3 to 5 of status row 2: the mode field */
function mode(unit: HeadlessUnit): string {
    return unit.screen.text()[2].substring(3, 6);
}

/** The six cells of status row 3: the page id, `*CRSR*` */
function row3(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/** The cell looks of the mode field */
function modeMask(mask: string[]): string {
    return mask[2].substring(3, 6);
}

/** The cell looks of the page area, cells 7 to 22 */
function areaMask(mask: string[]): string[] {
    return mask.map(row => row.substring(7));
}

/**
 * One flash cycle of four display ticks, as flashLooks reads it, but without its check that the text stays: SET 2's
 * clock runs. The dark tick is the one with a dark cell or a lone underline; the text is the first tick's
 */
async function looksOf(unit: HeadlessUnit): Promise<FlashLooks> {
    const reads: { text: string[], mask: string[] }[] = [];
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        reads.push({text: unit.screen.text(), mask: unit.screen.mask()});
    }
    const isDark = (mask: string[]) => mask.some(row => /[Bu]/.test(row));
    const lit = reads.find(read => !isDark(read.mask))!;
    const dark = reads.find(read => isDark(read.mask)) ?? lit;
    return {text: reads[0].text, lit: lit.mask, dark: dark.mask};
}

/** The cursor on the mode field: its underline lit on both ticks, its characters dark on the dark one, `*CRSR*` */
function expectCursorOnMode(unit: HeadlessUnit, looks: FlashLooks): void {
    expect(modeMask(looks.lit)).toBe('UUU');
    expect(modeMask(looks.dark)).toBe('uuu');
    expect(areaMask(looks.lit).some(row => row.includes('U'))).toBe(false);
    expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
}

/** The course the unit lays at the target of a Direct To from `from`: the great circle's course at the target, magnetic with no variation */
function courseText(from: Position, target: Position): string {
    const course = Math.round((fromTo(target, from).bearing + 180) % 360) % 360;
    return String(course).padStart(3, '0');
}

/**
 * A Direct To from the aircraft to a user waypoint `OBSWP` that lies `nm` NM away in the given true bearing, two
 * calculation ticks, and no message listed. Returns the course OBS mode will show for it, computed here. The variation is
 * 0 everywhere
 */
async function activate(unit: HeadlessUnit, props: PageProps, bearing: number = 9, nm: number = 30): Promise<string> {
    coreSimEnv().magvar = () => 0;
    const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
    const target = destination(here, bearing, nm);
    directTo(props, here, addUserWaypoint(props, 'OBSWP', target.lat, target.lon));
    await unit.ticks(2 * CALC_TICK);
    clearMessages(props);
    return courseText(here, target);
}

/** OBS pressed, one display tick, and no message listed (the course laid is a Direct To, whose course message, B-3, would put its prompt in row 2) */
async function obs(unit: HeadlessUnit, props: PageProps): Promise<void> {
    unit.panel.obs();
    await unit.ticks();
    clearMessages(props);
}

/** A powered unit on the test database with a Direct To active to a waypoint 30 NM away in bearing 9 */
async function activeUnit(): Promise<{ unit: HeadlessUnit, props: PageProps, course: string }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    const course = await activate(unit, props);
    return {unit, props, course};
}

describe('OBS into OBS mode puts the cursor on the course (4-37, ORS 02; section 3a)', () => {
    it('on NAV 1 with the cursor off: the course zero padded, *CRSR*, the underline under cells 3 to 5', async () => {
        const {unit, props, course} = await activeUnit();
        expect(course).toBe('009');
        expect(mode(unit)).toBe('Leg');
        expect(row3(unit)).toBe('NAV 1 ');
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        const looks = await looksOf(unit);
        expect(looks.text[2].substring(3, 6)).toBe('009');
        expectCursorOnMode(unit, looks);
        expect(unit.errors).toEqual([]);
    });

    it('on NAV 1 with the cursor on line 4', async () => {
        const {unit, props, course} = await activeUnit();
        unit.panel.crsr();
        unit.panel.outer(1);
        const before = await looksOf(unit);
        expect(areaMask(before.lit)[3]).toMatch(/U/);
        await obs(unit, props);
        const looks = await looksOf(unit);
        expect(mode(unit)).toBe(course);
        expectCursorOnMode(unit, looks);
    });

    for (const [type, number] of [['NAV', 3], ['VOR', 1], ['SET', 2], ['FPL', 0]] as const) {
        it(`on ${type} ${number} with the cursor off`, async () => {
            const {unit, props, course} = await activeUnit();
            await showPage(unit, type, number);
            await obs(unit, props);
            const looks = await looksOf(unit);
            expect(mode(unit)).toBe(course);
            expectCursorOnMode(unit, looks);
            expect(mainPage(unit).getPage().pageType).toBe(type);
            expect(unit.errors).toEqual([]);
        });
    }

    it('on the Direct To page the course shows, not underlined, and the cursor stays on the Direct To field', async () => {
        const {unit, props, course} = await activeUnit();
        unit.panel.directTo();
        await unit.ticks();
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(DirectToPage);
        const before = await looksOf(unit);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        const looks = await looksOf(unit);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(looks.text[2].substring(3, 6)).toBe(course);
        expect(modeMask(looks.lit)).toBe('...');
        expect(modeMask(looks.dark)).toBe('...');
        expect(areaMask(looks.lit)).toEqual(areaMask(before.lit));
        expect(areaMask(looks.dark)).toEqual(areaMask(before.dark));
        expect(looks.text.map(row => row.substring(7))).toEqual(before.text.map(row => row.substring(7)));
        expect(unit.errors).toEqual([]);
    });

    it('on the NRST menu the course shows, not underlined, and the cursor stays on the choice', async () => {
        const {unit, props, course} = await activeUnit();
        unit.panel.nrst();
        await unit.ticks();
        unit.panel.outer(1);
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(NearestMenuPage);
        const before = await looksOf(unit);
        expect(areaMask(before.lit).some(row => row.includes('U'))).toBe(true);
        await obs(unit, props);
        const looks = await looksOf(unit);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(looks.text[2].substring(3, 6)).toBe(course);
        expect(modeMask(looks.lit)).toBe('...');
        expect(areaMask(looks.lit)).toEqual(areaMask(before.lit));
        expect(row3(unit)).toBe('*CRSR*');
    });

    it('on the message page the page closes and NAV 1 shows with the cursor on the course', async () => {
        const {unit, props, course} = await activeUnit();
        props.messageHandler.addMessage(new OneTimeMessage(['Test message']));
        unit.panel.msg();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage);
        await obs(unit, props);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(props.modeController.isObsModeActive()).toBe(true);
        const looks = await looksOf(unit);
        expect(mode(unit)).toBe(course);
        expectCursorOnMode(unit, looks);
    });

    it('with an ident typed on VOR 1 the cursor goes to the course; the typed ident stays, as CRSR leaves it (the trainer)', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[LAST_VOR]: icaoV2(testFacility('BAE', 'V'))}});
        const course = await activate(unit, props);
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' C       ---.-- ');
        await obs(unit, props);
        const looks = await looksOf(unit);
        expect(mode(unit)).toBe(course);
        expectCursorOnMode(unit, looks);
        expect(pageRows(unit)[0]).toBe(' C       ---.-- ');
    });

    it('with an entry open on SET 1 the entry ends with its old value and the cursor goes to the course', async () => {
        const {unit, props, course} = await activeUnit();
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
        const set1 = mainPage(unit).getPage() as Set1Page;
        const closedRows = pageRows(unit);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(set1.children.get('ident').isEntered).toBe(true);
        expect(pageRows(unit)).not.toEqual(closedRows);
        await obs(unit, props);
        expect(set1.children.get('ident').isEntered).toBe(false);
        const looks = await looksOf(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(closedRows);
        expect(mode(unit)).toBe(course);
        expectCursorOnMode(unit, looks);
        expect(unit.errors).toEqual([]);
    });
});

describe('OBS over a pushed page without the mode stop: the mode changes, the page and its cursor stay (Review Focus 2)', () => {
    /** A unit without a fix at SET 1 with the cursor on its ident, SET 5 at A, a Direct To active */
    async function set1Unit(): Promise<{ unit: HeadlessUnit, props: PageProps, course: string }> {
        const {unit, props} = await poweredUnitWithoutFix({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        const course = await activate(unit, props);
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
        return {unit, props, course};
    }

    async function enterIdent(unit: HeadlessUnit, ident: string): Promise<void> {
        await typeIdent(unit, ident, 0, 16);
        unit.panel.ent();
        await unit.ticks();
    }

    it('the approval of a waypoint', async () => {
        const {unit, props, course} = await set1Unit();
        await enterIdent(unit, 'BAE');
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(WaypointConfirmPage);
        const before = await looksOf(unit);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        const looks = await looksOf(unit);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(looks.text[2].substring(3, 6)).toBe(course);
        expect(modeMask(looks.lit)).toBe('...');
        expect(areaMask(looks.lit)).toEqual(areaMask(before.lit));
        expect(areaMask(looks.dark)).toEqual(areaMask(before.dark));
        expect(row3(unit)).toBe(before.text[3].substring(0, 6));
        expect(unit.errors).toEqual([]);
    });

    it('the Duplicate Waypoint page, and back to Leg', async () => {
        const {unit, props, course} = await set1Unit();
        await enterIdent(unit, 'KLO');
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(DuplicateWaypointPage);
        unit.panel.outer(1);
        const before = await looksOf(unit);
        expect(areaMask(before.lit)[2]).toMatch(/U/);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        let looks = await looksOf(unit);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(looks.text[2].substring(3, 6)).toBe(course);
        expect(modeMask(looks.lit)).toBe('...');
        expect(areaMask(looks.lit)).toEqual(areaMask(before.lit));
        expect(row3(unit)).toBe('*CRSR*');
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        looks = await looksOf(unit);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(mode(unit)).toBe('Leg');
        expect(areaMask(looks.lit)).toEqual(areaMask(before.lit));
        expect(unit.errors).toEqual([]);
    });

    it('the make-room question of a full plan', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const course = await activate(unit, props);
        const twenty = ['ZCD12', 'ZNAMD', 'ZNEAR', 'ZZAA', 'ZZTF', 'ZZSH', 'KLO', 'BADAN', 'TRA', 'ADAME', 'ZUE',
            'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'ADAME'];
        setFlightplan(props, 1, twenty.map(ident => testFacility(ident)));
        await showPage(unit, 'FPL', 1);
        unit.panel.crsr();
        unit.panel.outer(2);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks();
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(FplMakeRoomPage);
        const before = await looksOf(unit);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        const looks = await looksOf(unit);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(looks.text[2].substring(3, 6)).toBe(course);
        expect(modeMask(looks.lit)).toBe('...');
        expect(areaMask(looks.lit)).toEqual(areaMask(before.lit));
        expect(areaMask(looks.dark)).toEqual(areaMask(before.dark));
        expect(unit.errors).toEqual([]);
    });
});

describe('the course in the mode field (section 3a)', () => {
    it('the inner knob, pushed and pulled, steps one degree a click; CLR and ENT change nothing', async () => {
        const {unit, props, course} = await activeUnit();
        expect(course).toBe('009');
        await obs(unit, props);
        unit.panel.inner(1);
        await unit.ticks();
        expect(mode(unit)).toBe('010');
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.pushScan();
        await unit.ticks();
        expect(mode(unit)).toBe('011');
        unit.panel.pullScan();
        unit.panel.inner(-2);
        unit.panel.pushScan();
        await unit.ticks();
        expect(mode(unit)).toBe('009');
        clearMessages(props);
        const before = await looksOf(unit);
        unit.panel.clr();
        unit.panel.ent();
        const after = await looksOf(unit);
        //The masks whole, the text but NAV 1's deviation indicator in row 1, which settles on the course stepped back
        expect([after.lit, after.dark]).toEqual([before.lit, before.dark]);
        expect([0, 2, 3].map(row => after.text[row])).toEqual([0, 2, 3].map(row => before.text[row]));
        expectCursorOnMode(unit, after);
        expect(props.modeController.getObsTrue()).toBe(9);
        expect(unit.errors).toEqual([]);
    });

    it('359 plus one gives 000', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const course = await activate(unit, props, 359);
        expect(course).toBe('359');
        await obs(unit, props);
        expect(mode(unit)).toBe('359');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mode(unit)).toBe('000');
    });
});

describe('OBS on NAV 4 (design of session 13, section 7.1)', () => {
    /** NAV 4, counter-clockwise from NAV 1, with a Direct To active */
    async function nav4Unit(): Promise<{ unit: HeadlessUnit, props: PageProps, course: string }> {
        const {unit, props, course} = await activeUnit();
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(mainPage(unit).getPage().pageNumber).toBe(4);
        return {unit, props, course};
    }

    it('with the menu open the mode changes and the cursor stays in the menu: the mode field is no stop there', async () => {
        const {unit, props, course} = await nav4Unit();
        unit.panel.crsr();
        unit.panel.outer(-1); // Menu?
        unit.panel.ent();
        await unit.ticks(2);
        const menuCursor = unit.screen.mapMask()[0];
        expect(menuCursor).toMatch(/U/);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        const looks = await looksOf(unit);
        expect(mode(unit)).toBe(course);
        expect(modeMask(looks.lit)).toBe('...');
        expect(modeMask(looks.dark)).toBe('...');
        await unit.ticks(3);
        expect(unit.screen.mapMask()[0]).toBe(menuCursor);
        expect(unit.errors).toEqual([]);
    });

    it('from status row 3 the cursor goes to the course', async () => {
        const {unit, props, course} = await nav4Unit();
        unit.panel.crsr();
        unit.panel.outer(-2); // status row 3
        const before = await looksOf(unit);
        expect(before.lit[3].substring(0, 6)).toBe('.UUUUU');
        await obs(unit, props);
        const looks = await looksOf(unit);
        expect(mode(unit)).toBe(course);
        expect(modeMask(looks.lit)).toBe('UUU');
        expect(modeMask(looks.dark)).toBe('uuu');
        expect(looks.lit[3].substring(0, 6)).toBe('......');
        expect(unit.screen.mapMask().join('|')).not.toMatch(/U/);
    });
});

describe('OBS over the creation of a user waypoint (the controller ruling: the design over Review Focus 2)', () => {
    it('moves the cursor to the course and the page stays; back to Leg the cursor goes off and the page stays', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        const course = await activate(unit, props);
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        await unit.ticks();
        await typeIdent(unit, 'ZQE', 0, 16);
        unit.panel.ent();
        await unit.ticks(2);
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(UserWaypointCreationPage);
        expect(page.isCursorActive()).toBe(true);
        const rows = pageRows(unit);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        let looks = await looksOf(unit);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(mode(unit)).toBe(course);
        expectCursorOnMode(unit, looks);
        expect(pageRows(unit)).toEqual(rows);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        looks = await looksOf(unit);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(page.isCursorActive()).toBe(false);
        expect(modeMask(looks.lit)).toBe('...');
        expect(mode(unit)).toBe('Leg');
        expect(unit.errors).toEqual([]);
    });
});

describe('CRSR in OBS mode lands on the course (section 3a)', () => {
    /** OBS mode with the cursor off on the page */
    async function obsOnPage(type: 'NAV' | 'SET' | 'OTH' | 'ACT', number: number | null): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await activeUnit();
        addUserWaypoint(props, 'USRA', 46, 7);
        await obs(unit, props);
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        await showPage(unit, type, number);
        unit.panel.crsr();
        expectCursorOnMode(unit, await looksOf(unit));
        return {unit, props};
    }

    for (const [type, number] of [['NAV', 1], ['NAV', 2], ['SET', 2], ['OTH', 4]] as const) {
        it(`on ${type} ${number}; clockwise goes to the page's first field`, async () => {
            const {unit} = await obsOnPage(type, number);
            unit.panel.outer(1);
            const looks = await looksOf(unit);
            expect(modeMask(looks.lit)).toBe('...');
            expect(areaMask(looks.lit).some(row => row.includes('U'))).toBe(true);
            expect(row3(unit)).toBe('*CRSR*');
            unit.panel.outer(-1);
            expectCursorOnMode(unit, await looksOf(unit));
        });
    }

    it('on OTH 1, where clockwise stays on the course', async () => {
        const {unit} = await obsOnPage('OTH', 1);
        unit.panel.outer(1);
        expectCursorOnMode(unit, await looksOf(unit));
    });

    it('on ACT 1', async () => {
        const {unit} = await obsOnPage('ACT', 1);
        expect(mainPage(unit).getPage().pageType).toBe('ACT');
    });
});

describe('OBS back to Leg (section 3a)', () => {
    it('from the course the cursor goes off', async () => {
        const {unit, props} = await activeUnit();
        await obs(unit, props);
        expectCursorOnMode(unit, await looksOf(unit));
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        const looks = await looksOf(unit);
        expect(mode(unit)).toBe('Leg');
        expect(modeMask(looks.lit)).toBe('...');
        expect(areaMask(looks.lit).every(row => row === BLANK_AREA)).toBe(true);
        expect(row3(unit)).toBe('NAV 1 ');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
    });

    it('from NAV 1 line 4 the cursor stays', async () => {
        const {unit, props} = await activeUnit();
        await obs(unit, props);
        unit.panel.outer(2);
        const before = await looksOf(unit);
        expect(areaMask(before.lit)[3]).toMatch(/U/);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        const looks = await looksOf(unit);
        expect(mode(unit)).toBe('Leg');
        expect(areaMask(looks.lit)).toEqual(areaMask(before.lit));
        expect(row3(unit)).toBe('*CRSR*');
    });

    it('from the NRST menu the cursor stays on the choice', async () => {
        const {unit, props} = await activeUnit();
        await obs(unit, props);
        unit.panel.nrst();
        await unit.ticks();
        const before = await looksOf(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        expect(areaMask(before.lit).some(row => row.includes('U'))).toBe(true);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        const looks = await looksOf(unit);
        expect(mode(unit)).toBe('Leg');
        expect(areaMask(looks.lit)).toEqual(areaMask(before.lit));
        expect(row3(unit)).toBe('*CRSR*');
    });

    it('on FPL 0 from row 1 the cursor goes off', async () => {
        const {unit, props} = await activeUnit();
        await showPage(unit, 'FPL', 0);
        await obs(unit, props);
        unit.panel.outer(1);
        const before = await looksOf(unit);
        expect(modeMask(before.lit)).toBe('...');
        expect(areaMask(before.lit)[0]).toMatch(/U/);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        await looksOf(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(row3(unit)).toBe('FPL 0 ');
    });

    it('on FPL 0 with the cursor off it stays off (the trainer, q2-fpl0-off-obsleg)', async () => {
        const {unit, props} = await activeUnit();
        await showPage(unit, 'FPL', 0);
        await obs(unit, props);
        expectCursorOnMode(unit, await looksOf(unit));
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        const looks = await looksOf(unit);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(modeMask(looks.lit)).toBe('...');
        expect(areaMask(looks.lit).join('|')).not.toMatch(/U/);
        expect(row3(unit)).toBe('FPL 0 ');
    });

    it('on FPL 0 from the column label the cursor goes off', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        setFlightplan(props, 0, ['ZCD12', 'ZNAMD', 'ZNEAR'].map(ident => testFacility(ident)));
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        await showPage(unit, 'FPL', 0);
        unit.panel.crsr();
        await unit.ticks();
        const fpl0 = mainPage(unit).getPage() as Fpl0Page;
        const label = fpl0.children.get('list');
        expect(fpl0.cursorController.getCurrentFocusedField()).toBe(label);
        const labelLooks = await looksOf(unit);
        expect(areaMask(labelLooks.lit).join('|')).toMatch(/U/);
        //Into OBS mode the cursor goes to the course; back on the label by the outer knob
        await obs(unit, props);
        expectCursorOnMode(unit, await looksOf(unit));
        for (let i = 0; i < 10 && areaMask((await looksOf(unit)).lit).join('|') !== areaMask(labelLooks.lit).join('|'); i++) {
            unit.panel.outer(1);
        }
        expect(areaMask((await looksOf(unit)).lit)).toEqual(areaMask(labelLooks.lit));
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        await looksOf(unit);
        expect(fpl0.isCursorActive()).toBe(false);
        expect(row3(unit)).toBe('FPL 0 ');
    });

    it('on a numbered plan the cursor goes off, as on FPL 0 (the trainer, 2027-01-01)', async () => {
        const {unit, props} = await activeUnit();
        setFlightplan(props, 1, ['ZCD12', 'ZNAMD'].map(ident => testFacility(ident)));
        await showPage(unit, 'FPL', 1);
        await obs(unit, props);
        unit.panel.outer(1);
        const before = await looksOf(unit);
        expect(modeMask(before.lit)).toBe('...');
        expect(areaMask(before.lit).join('|')).toMatch(/U/);
        await obs(unit, props);
        await looksOf(unit);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(row3(unit)).toBe('FPL 1 ');
    });
});

describe('OBS with nothing active: the hidden OBS mode (#537; section 3a, C-1)', () => {
    it('shows No Act / Wpt in reverse video over status rows 2 and 3 for the scratchpad time; Leg stays', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(true);
        const status = unit.screen.text().slice(2).map(row => row.substring(0, 6));
        expect(status).toEqual(['No Act', ' Wpt  ']);
        expect(unit.screen.mask().slice(2).map(row => row.substring(0, 6))).toEqual(['IIIIII', 'IIIIII']);
        await unit.ticks(SCRATCHPAD_TICKS - 1);
        expect(unit.screen.text()[2].substring(0, 6)).toBe('No Act');
        await unit.ticks();
        expect(mode(unit)).toBe('Leg');
        expect(row3(unit)).toBe('NAV 1 ');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
    });

    it('a Direct To then shows the course in the mode field', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        unit.panel.obs();
        await unit.ticks(SCRATCHPAD_TICKS + 1);
        expect(mode(unit)).toBe('Leg');
        const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
        const target = destination(here, 40, 20);
        //The engine's Direct To with the course laid at the waypoint (the Direct To page's is in DirectToPage.test.ts)
        directTo(props, here, addUserWaypoint(props, 'OBSWP', target.lat, target.lon));
        props.modeController.layObsCourseOnActiveLeg();
        await unit.ticks(CALC_TICK);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(mode(unit)).toBe(courseText(here, target));
        //The mode field went from Leg to the course: the cursor goes to it, as at OBS (the controller's ruling: one rule
        //for the transition, whatever caused it)
        expectCursorOnMode(unit, await looksOf(unit));
    });

    it('a waypoint active before the next display tick after OBS still moves the cursor to the course', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        coreSimEnv().magvar = () => 0;
        const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
        const target = destination(here, 40, 20);
        unit.panel.obs();
        //No display tick between: the engine's Direct To with the course laid at the waypoint
        directTo(props, here, addUserWaypoint(props, 'OBSWP', target.lat, target.lon));
        props.modeController.layObsCourseOnActiveLeg();
        await unit.ticks(SCRATCHPAD_TICKS + 1);
        clearMessages(props);
        expect(mode(unit)).toBe(courseText(here, target));
        expectCursorOnMode(unit, await looksOf(unit));
    });

    it('a second OBS before a Direct To switches back without a message', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        unit.panel.obs();
        await unit.ticks(SCRATCHPAD_TICKS + 1);
        expect(unit.screen.text()[2].substring(0, 6)).toBe('   Leg');
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(unit.screen.text().slice(2).map(row => row.substring(0, 6))).toEqual(['   Leg', 'NAV 1 ']);
        expect(unit.screen.mask()[2].substring(0, 6)).toBe('......');
    });

    it('leaving the hidden mode changes no cursor, also one on Leg (a call: the second press is silent)', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        unit.panel.obs();
        await unit.ticks(SCRATCHPAD_TICKS + 1);
        unit.panel.crsr();
        unit.panel.outer(-1);
        const before = await looksOf(unit);
        expect(modeMask(before.lit)).toBe('UUU');
        expect(mode(unit)).toBe('Leg');
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(false);
        const looks = await looksOf(unit);
        expect([looks.lit, looks.dark]).toEqual([before.lit, before.dark]);
        expect(row3(unit)).toBe('*CRSR*');
    });

    it('Use? of a numbered plan then makes the nearest leg active in OBS mode with the leg\'s course (Review Focus 5)', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        coreSimEnv().magvar = () => 0;
        const first = destination(HOME, 60, 5);
        const second = destination(first, 60, 30);
        const a = addUserWaypoint(props, 'LEGA', first.lat, first.lon);
        const b = addUserWaypoint(props, 'LEGB', second.lat, second.lon);
        unit.panel.obs();
        await unit.ticks(SCRATCHPAD_TICKS + 1);
        setFlightplan(props, 1, [a, b]);
        await showPage(unit, 'FPL', 1);
        unit.panel.crsr();
        unit.panel.ent(); // Use?
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('LEGB');
        await unit.ticks();
        expect(mode(unit)).toBe(courseText(first, second));
        //FPL 0 shows, the cursor on the course (the trainer record, 2026-11-25, #537: the cursor on it)
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expectCursorOnMode(unit, await looksOf(unit));
    });

    it('a second waypoint inserted into FPL 0 makes the nearest leg active in OBS mode, the cursor on its course (#537)', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        coreSimEnv().magvar = () => 0;
        unit.panel.obs();
        await unit.ticks(SCRATCHPAD_TICKS + 1);
        await showPage(unit, 'FPL', 0);
        unit.panel.crsr();
        await unit.ticks();
        //Row 1 of the empty plan, then the blank row 2
        await typeIdent(unit, 'ZNEAR', 0, 11);
        unit.panel.ent();
        await unit.ticks(2);
        unit.panel.ent();
        await unit.ticks(2);
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['ZNEAR']);
        await unit.ticks(CALC_TICK);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        expect(mode(unit)).toBe('Leg');
        //The cursor on the blank row 2 of the list, where the entry goes
        expect(areaMask((await looksOf(unit)).lit)[1]).toMatch(/U/);
        await typeIdent(unit, 'ZZAA', 1, 11);
        unit.panel.ent();
        await unit.ticks(2);
        unit.panel.ent();
        await unit.ticks(2);
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['ZNEAR', 'ZZAA']);
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('ZZAA');
        const near = testFacility('ZNEAR');
        const aa = testFacility('ZZAA');
        expect(mode(unit)).toBe(courseText({lat: near.lat, lon: near.lon}, {lat: aa.lat, lon: aa.lon}));
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expectCursorOnMode(unit, await looksOf(unit));
    });
});

describe('the course read from the indicator (4-37; the maintainer, 2026-12-08)', () => {
    /** A Direct To active, the indicator driven by the GPS at 123 degrees, one calculation tick */
    async function indicatorUnit(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await activeUnit();
        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('Nav OBS:1', 'degrees', 123);
        await unit.ticks(CALC_TICK);
        return {unit, props};
    }

    it('OBS shows the indicator\'s course, no underline, the cursor stays off; CRSR lands on NAV 1 line 2; the course follows the indicator', async () => {
        const {unit, props} = await indicatorUnit();
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        let looks = await looksOf(unit);
        expect(mode(unit)).toBe('123');
        expect(modeMask(looks.lit)).toBe('...');
        expect(row3(unit)).toBe('NAV 1 ');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        unit.panel.crsr();
        looks = await looksOf(unit);
        expect(modeMask(looks.lit)).toBe('...');
        expect(areaMask(looks.lit)[1]).toMatch(/U/);
        coreSimEnv().sim.set('Nav OBS:1', 'degrees', 130);
        await unit.ticks(CALC_TICK);
        expect(mode(unit)).toBe('130');
    });

    //The report of 2026-12-28, "Covering pages, and the course field", B. OBS back to Leg from there: the trainer,
    //2027-01-01, over FPL 0, FPL 1 and CAL 1
    it('with the cursor on the course, the indicator switched to the GPS leaves the cursor there; OBS back to Leg turns it off (#661)', async () => {
        const {unit, props} = await activeUnit();
        await obs(unit, props);
        expectCursorOnMode(unit, await looksOf(unit));
        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('Nav OBS:1', 'degrees', 123);
        await unit.ticks(CALC_TICK);
        expect(mode(unit)).toBe('123');
        expectCursorOnMode(unit, await looksOf(unit));
        await obs(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(mode(unit)).toBe('Leg');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });
});

describe('the course becomes readable under the cursor on a page with the course as its one stop (#661)', () => {
    //Not read in the trainer; the rule of the pages with fields of their own
    it('OTH 1 keeps the cursor on the course; CRSR turns it off, and the page has no cursor then (the maintainer, 2026-12-13)', async () => {
        const {unit, props} = await activeUnit();
        await showPage(unit, 'OTH', 1);
        await obs(unit, props);
        expectCursorOnMode(unit, await looksOf(unit));
        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('Nav OBS:1', 'degrees', 123);
        await unit.ticks(CALC_TICK);
        expect(mode(unit)).toBe('123');
        unit.panel.outer(1);
        expectCursorOnMode(unit, await looksOf(unit));
        for (let i = 0; i < 2; i++) {
            unit.panel.crsr();
            await unit.ticks();
            expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        }
        expect(unit.errors).toEqual([]);
    });
});

describe('OBS during the start-up', () => {
    it('does nothing: the mode stays Leg', async () => {
        const {unit, props} = await startedUnit();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        const before = unit.screen.text();
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()).toEqual(before);
        expect(unit.errors).toEqual([]);
    });
});
