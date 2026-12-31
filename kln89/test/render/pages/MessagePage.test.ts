import {afterEach, describe, expect, it, vi} from 'vitest';
import {BoundaryType, FacilityFrequencyType, ICAO} from '@microsoft/msfs-sdk';
import {airport} from '@klncore/testing/navdata/builders';
import {circularAirspace} from '@klncore/testing/navdata/airspaces';
import {Message, OneTimeMessage} from '@klncore/data/MessageHandler';
import {COVERS, flashLooks, HOME, mainPage, NAV1_EMPTY, pageId, poweredUnit, press, pressKeys, startedUnit} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {SET5_KEY} from '../../harness/identEntry';
import {CALC_TICK} from '../../harness/nearest';
import {clearMessages, directTo} from '../../harness/navigation';
import {idents, setFlightplan} from '../../harness/flightplan';
import {showApt7, sidStarWorld} from '../../harness/sidStars';
import {SidStarAirportPage} from '../../../src/pages/SidStarQuestions';
import {FplMakeRoomPage} from '../../../src/pages/FplMakeRoomPage';
import {FplPage} from '../../../src/pages/FplPage';
import {PageProps} from '../../../src/pages/Page';
import {Alt1Page} from '../../../src/pages/AltPage';
import {MessagePage} from '../../../src/pages/MessagePage';
import {DirectToPage} from '../../../src/pages/DirectToPage';
import {NearestMenuPage} from '../../../src/pages/NearestMenuPage';
import {Nav1Page} from '../../../src/pages/Nav1Page';
import {Vor1Page} from '../../../src/pages/VorPage';
import {Cal1Page} from '../../../src/pages/CalTripPage';
import {SelfTestPage} from '../../../src/pages/startup/SelfTestPage';
import {EVT_SCAN_RIGHT} from '../../../src/HEvents';

/*
 * The message page (KLN 89 3-17 and 3-18; design of session 8b, sections 7.3 and 7.4). The trainer evidence is the
 * design's section 3: the course message of 2026-12-06, `No Message` of 2026-12-04 and 2026-12-06, the keys of
 * 2026-10-09 (T1 to T4), the second page of 2026-10-08 (T29), MSG on the Direct To page of 2026-12-06.
 */

const MESSAGE_PROMPT = '\uE014\uE015';
const BLANK_ROW = ' '.repeat(23);
const NO_MESSAGE = [BLANK_ROW, '     No Message        ', BLANK_ROW, BLANK_ROW];
const COURSE = 'GPS Course is 174\u00B0';
const COURSE_ROWS = ['*GPS Course is 174\u00B0    ', BLANK_ROW, BLANK_ROW, BLANK_ROW];
/** The dot columns of the page bars over NAV and VOR (1 + 15 per type before it, docs/font.md) */
const NAV_BAR = 91;
const VOR_BAR = 16;

afterEach(() => {
    vi.restoreAllMocks();
});

/** A message that stays while its condition holds, as a persistent message of the KLN 90B does */
function lasting(lines: string[], seen: boolean = false): Message {
    return {seen, message: lines, isConditionValid: () => true};
}

function post(props: PageProps, message: Message): Message {
    props.messageHandler.addMessage(message);
    return message;
}

/** MSG and one display tick */
async function msg(unit: HeadlessUnit): Promise<void> {
    unit.panel.msg();
    await unit.ticks();
}

function overlay(unit: HeadlessUnit): unknown {
    return mainPage(unit).getOverlayPage();
}

/** The prompt cells and the mode: row 2 of the status column */
function statusRow2(unit: HeadlessUnit): string {
    return unit.screen.text()[2].substring(0, 6);
}

function statusRow3(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/** A powered unit on the test database with KLO on the VOR page, SET 5 at A */
async function vorUnit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    return poweredUnit({
        facilities: testDatabase(),
        storage: {[SET5_KEY]: 'A', 'KLN89.TEST.profile_1.lastVor': icaoV2(testFacility('KLO', 'V'))},
        ...options,
    });
}

/** VOR 1 with KLO, the cursor on or off */
async function onVor1(unit: HeadlessUnit, cursor: boolean): Promise<void> {
    await showPage(unit, 'VOR', 1);
    await unit.ticks();
    if (cursor) {
        unit.panel.crsr();
        await unit.ticks();
        expect(statusRow3(unit)).toBe('*CRSR*');
    }
    expect(pageRows(unit)[0].substring(0, 5)).toBe(' KLO ');
}

describe('MSG with no message', () => {
    it('shows No Message in row 1, cells 5 to 14, with no page bar and no status column; the second MSG returns', async () => {
        // The trainer, 2026-12-04 and 2026-12-06
        const {unit} = await poweredUnit();
        expect(unit.screen.pageBarColumn()).toBe(NAV_BAR);
        await msg(unit);
        expect(overlay(unit)).toBeInstanceOf(MessagePage);
        expect(unit.screen.text()).toEqual(NO_MESSAGE);
        expect(unit.screen.mask()).toEqual(Array(4).fill('.'.repeat(23)));
        expect(unit.screen.pageBarColumn()).toBeNull();
        await msg(unit);
        expect(overlay(unit)).toBeNull();
        expect(unit.screen.text().map(row => row.substring(7))).toEqual(NAV1_EMPTY);
        expect(unit.screen.pageBarColumn()).toBe(NAV_BAR);
        expect(unit.errors).toEqual([]);
    });

    it('leaves a cursor that is on beneath on, as NRST does; the second MSG returns to the page with it', async () => {
        // The KLN 89 trainer, 2026-12-31, #668 (and 2026-12-28)
        const {unit} = await vorUnit();
        await onVor1(unit, true);
        await msg(unit);
        expect(unit.screen.text()).toEqual(NO_MESSAGE);
        await msg(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(statusRow3(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "The cursor under covering
// pages", 3: CAL 1 with the cursor on its second stop, under MSG MSG and under NRST NRST
describe('the cursor of a page of the page tree under MSG and NRST (#668)', () => {
    /** CAL 1 with the cursor on its second stop, covered and uncovered: the cursor's cells before and after */
    async function coverCal1(name: string): Promise<{ unit: HeadlessUnit, start: string[], before: string[], after: string[] }> {
        const {unit} = await poweredUnit();
        await showPage(unit, 'CAL', 1);
        unit.panel.crsr();
        const start = (await flashLooks(unit)).lit;
        unit.panel.outer(1);
        const before = (await flashLooks(unit)).lit;
        await COVERS.find(c => c.name === name)!.cover(unit);
        return {unit, start, before, after: (await flashLooks(unit)).lit};
    }

    // What the pins below rest on
    it.each(['MSG MSG', 'NRST NRST'])('%s shows CAL 1 again, whose cursor was on its second stop', async name => {
        const {unit, start, before} = await coverCal1(name);
        expect(start.join('')).toMatch(/U/);
        expect(before.join('')).toMatch(/U/);
        expect(before).not.toEqual(start);
        expect(overlay(unit)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal1Page);
        expect(unit.errors).toEqual([]);
    });

    it.each(['MSG MSG', 'NRST NRST'])('%s leaves the cursor on its field (#668)', async name => {
        const {before, after} = await coverCal1(name);
        expect(after).toEqual(before);
    });

    it('CRSR on the message page over a cursor that is on turns it off', async () => {
        // The KLN 89 trainer, 2026-12-31, #668: CRSR toggles the cursor of the page beneath
        const {unit} = await poweredUnit();
        await showPage(unit, 'CAL', 1);
        unit.panel.crsr();
        await unit.ticks();
        await msg(unit);
        unit.panel.crsr();
        await unit.ticks();
        expect(overlay(unit)).toBeNull();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(statusRow3(unit)).toBe('CAL 1 ');
        expect(unit.errors).toEqual([]);
    });

    /** CAL 1 with the cursor on its first ident field and keyboard mode on */
    async function cal1Keyboard(): Promise<HeadlessUnit> {
        const {unit} = await poweredUnit();
        await showPage(unit, 'CAL', 1);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.keyboard();
        await unit.ticks();
        expect(statusRow3(unit)).toBe('*KYBD*');
        return unit;
    }

    //So that the case below types a key the field takes
    it('a letter of keyboard mode changes the field of CAL 1', async () => {
        const unit = await cal1Keyboard();
        const before = pageRows(unit);
        unit.panel.type('K');
        await unit.ticks();
        expect(pageRows(unit)).not.toEqual(before);
    });

    it('a key of keyboard mode on the message page changes nothing beneath', async () => {
        // Our own rule: only the keys of the unit act from the message page (the design of the covered pages)
        const unit = await cal1Keyboard();
        const before = pageRows(unit);
        unit.panel.msg();
        unit.panel.type('K'); //Before the display tick that ends keyboard mode
        await unit.ticks();
        unit.panel.type('K');
        await unit.ticks();
        expect(unit.screen.text()).toEqual(NO_MESSAGE);
        await msg(unit);
        expect(pageRows(unit)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });
});

/**
 * The page as it stands, over a whole cycle of the flash and both grids (NAV 4's menu is on the map's): the distinct
 * looks, so that the phase of the flash does not matter
 */
async function bothGrids(unit: HeadlessUnit): Promise<string[]> {
    const reads: string[] = [];
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        const screen = unit.screen;
        reads.push(JSON.stringify([screen.text(), screen.mask(), screen.mapText(), screen.mapMask()]));
    }
    return Array.from(new Set(reads)).sort();
}

/** A full plan of FPL 1, as FplMakeRoomPage.test.ts builds it */
const TWENTY = ['ZCD12', 'ZNAMD', 'ZNEAR', 'ZZAA', 'ZZTF', 'ZZSH', 'KLO', 'BADAN', 'TRA', 'ADAME', 'ZUE',
    'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'ADAME'];

/** A Direct To, so that the Direct To page has a default, which one CLR blanks and a second one leaves the page with */
async function withActiveWaypoint(unit: HeadlessUnit, props: PageProps): Promise<void> {
    directTo(props, HOME, testFacility('KLO', 'V'));
    await unit.ticks(CALC_TICK);
    clearMessages(props);
}

// The KLN 89 trainer, 2026-12-31 (report-overlay-pages.md, 1.5): every one of these keeps its page and its cursor under
// all four covering keys, #668. But the make-room question, which was not raised there (see its test)
describe('a covered page keeps its step and its cursor (#668)', () => {
    async function coverBy(name: { cover: (unit: HeadlessUnit) => Promise<void> }, unit: HeadlessUnit): Promise<void> {
        await name.cover(unit);
        expect(overlay(unit)).toBeNull();
    }

    it.each(COVERS)('$name closes an entry open in SET 1, the cursor on the whole latitude', async c => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await withActiveWaypoint(unit, props);
        await showPage(unit, 'SET', 1);
        unit.panel.crsr();
        unit.panel.outer(1);
        const before = await bothGrids(unit);
        unit.panel.inner(1); //The latitude's hemisphere: the entry starts
        expect(await bothGrids(unit)).not.toEqual(before);

        await coverBy(c, unit);
        expect(await bothGrids(unit)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it.each(COVERS)('$name leaves the menu of NAV 4 open, the cursor on its second field', async c => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await withActiveWaypoint(unit, props);
        await showPage(unit, 'NAV', 4);
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        const first = await bothGrids(unit);
        unit.panel.outer(1);
        const before = await bothGrids(unit);
        expect(before).not.toEqual(first);
        expect(unit.screen.mapText().join('\n')).toContain('SUA:');

        await coverBy(c, unit);
        expect(await bothGrids(unit)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it.each(COVERS)('$name leaves APT 7 at its APPROVE? step, and ENT loads the STAR', async c => {
        const world = sidStarWorld();
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities]});
        await withActiveWaypoint(unit, props);
        await showApt7(unit, world.kmke, 1);
        await press(unit, 'crsr');
        unit.panel.outer(1); //TRUDO1, the second STAR of the list
        await press(unit, 'ent');
        await press(unit, 'ent'); //RW01L
        await press(unit, 'ent'); //ADD TO FPL 0?
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarAirportPage);
        const before = await bothGrids(unit);

        await coverBy(c, unit);
        expect(await bothGrids(unit)).toEqual(before);
        await press(unit, 'ent');
        expect(idents(props, 0)).toContain('TRUDO');
        expect(unit.errors).toEqual([]);
    });

    // A call, by analogy with the steps of a procedure's load: the trainer's report lists the question under "Not covered"
    it.each(COVERS)('$name leaves the make-room question, which CLR then cancels', async c => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const plan = () => idents(props, 1);
        setFlightplan(props, 1, TWENTY.map(ident => testFacility(ident)));
        await withActiveWaypoint(unit, props);
        await showPage(unit, 'FPL', 1);
        unit.panel.crsr();
        unit.panel.outer(2);
        await unit.ticks();
        unit.panel.inner(1);
        const before = await bothGrids(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);

        await coverBy(c, unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        expect(await bothGrids(unit)).toEqual(before);
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(plan()).toEqual(TWENTY);
        expect(unit.errors).toEqual([]);
    });
});

describe('MSG with messages', () => {
    it('shows the message, keeps the page bar of the page beneath, and the second MSG returns with the prompt off', async () => {
        // The trainer, 2026-12-06: the course in row 0, the page bar of NAV 1 kept, the M gone after the second MSG
        const {unit, props} = await poweredUnit();
        post(props, new OneTimeMessage([COURSE]));
        await unit.ticks();
        expect(statusRow2(unit)).toBe(`${MESSAGE_PROMPT} Leg`);
        await msg(unit);
        expect(unit.screen.text()).toEqual(COURSE_ROWS);
        expect(unit.screen.pageBarColumn()).toBe(NAV_BAR);
        await msg(unit);
        expect(overlay(unit)).toBeNull();
        expect(unit.screen.text().map(row => row.substring(7))).toEqual(NAV1_EMPTY);
        expect(statusRow2(unit)).toBe('   Leg');
        await unit.ticks(CALC_TICK);
        expect(props.messageHandler.hasMessages()).toBe(false);
        expect(statusRow2(unit)).toBe('   Leg');
        expect(unit.errors).toEqual([]);
    });

    it('keeps the bar of the page beneath at its left edge: VOR', async () => {
        const {unit, props} = await vorUnit();
        await onVor1(unit, false);
        expect(unit.screen.pageBarColumn()).toBe(VOR_BAR);
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        expect(unit.screen.text()).toEqual(COURSE_ROWS);
        expect(unit.screen.pageBarColumn()).toBe(VOR_BAR);
    });

    it('counts the messages of a page as read in the display tick that shows the page, not at the press', async () => {
        // As the KLN 90B's markSeen (3-16 of its guide); the display tick is a call of the design
        const {unit, props} = await poweredUnit();
        const message = post(props, new OneTimeMessage([COURSE]));
        unit.panel.msg();
        expect(message.seen).toBe(false);
        await unit.ticks();
        expect(message.seen).toBe(true);
    });

    it('packs the messages newest first on one page', async () => {
        // The videos (design, section 3): two deleted-waypoint messages on one page; the order is the design's
        const {unit, props} = await poweredUnit();
        post(props, new OneTimeMessage(['WPT OLDER Deleted']));
        post(props, new OneTimeMessage(['WPT NEWER Deleted']));
        await msg(unit);
        expect(unit.screen.text()).toEqual([
            '*WPT NEWER Deleted     ',
            '*WPT OLDER Deleted     ',
            BLANK_ROW,
            BLANK_ROW,
        ]);
    });

    it('moves a message that does not fit whole to the next page; MSG walks the pages and returns after the last', async () => {
        // The videos (design, section 3): the course alone, then the four lines of Inside SUA
        const {unit, props} = await poweredUnit();
        const sua = post(props, new OneTimeMessage(['Inside SUA', 'line 2', 'line 3', 'line 4']));
        const course = post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        expect(unit.screen.text()).toEqual(COURSE_ROWS);
        expect([course.seen, sua.seen]).toEqual([true, false]);
        await msg(unit);
        expect(unit.screen.text()).toEqual([
            '*Inside SUA            ',
            ' line 2                ',
            ' line 3                ',
            ' line 4                ',
        ]);
        expect(sua.seen).toBe(true);
        expect(unit.screen.pageBarColumn()).toBe(NAV_BAR);
        await msg(unit);
        expect(overlay(unit)).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('keeps the prompt flashing when the second page was not shown (T29)', async () => {
        // The trainer, 2026-10-08 (T29)
        const {unit, props} = await poweredUnit();
        const sua = post(props, new OneTimeMessage(['Inside SUA', 'line 2', 'line 3', 'line 4']));
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        unit.panel.crsr(); //Leaves the page: NAV 1 has no field the cursor takes
        await unit.ticks(CALC_TICK);
        expect(overlay(unit)).toBeNull();
        expect(props.messageHandler.getMessages()).toEqual([sua]);
        const looks = await flashLooks(unit);
        expect(looks.text[2].substring(0, 6)).toBe(`${MESSAGE_PROMPT} Leg`);
        expect([looks.lit[2].substring(0, 2), looks.dark[2].substring(0, 2)]).toEqual(['II', 'BB']);
    });

    it('shows a steady prompt after a lasting message was read', async () => {
        // The videos (design, section 3): Inside SUA keeps a steady M after it is read
        const {unit, props} = await poweredUnit();
        post(props, lasting(['Inside SUA']));
        await msg(unit);
        await msg(unit);
        await unit.ticks(CALC_TICK);
        const looks = await flashLooks(unit);
        expect(looks.text[2].substring(0, 6)).toBe(`${MESSAGE_PROMPT} Leg`);
        expect([looks.lit[2].substring(0, 2), looks.dark[2].substring(0, 2)]).toEqual(['II', 'II']);
    });

    it('does not mark a message read that left the handler before its page showed', async () => {
        // As the KLN 90B's markSeen: a lasting message marked read while gone would come back read
        const {unit, props} = await poweredUnit();
        let holds = true;
        const sua: Message = {seen: false, message: ['Inside SUA', 'line 2', 'line 3', 'line 4'], isConditionValid: () => holds};
        post(props, sua);
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        holds = false;
        await unit.ticks(CALC_TICK);
        expect(props.messageHandler.getMessages()).not.toContain(sua);
        await msg(unit);
        expect(unit.screen.text()[0]).toBe('*Inside SUA            ');
        expect(sua.seen).toBe(false);
    });

    it('lists the messages of the moment it opened: one posted while it shows waits for the next MSG', async () => {
        // A characterization of the snapshot, as the KLN 90B's message page takes one
        const {unit, props} = await poweredUnit();
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        const later = post(props, new OneTimeMessage(['WPT LATER Deleted']));
        await unit.ticks();
        expect(unit.screen.text()).toEqual(COURSE_ROWS);
        await msg(unit);
        expect(overlay(unit)).toBeNull();
        expect(later.seen).toBe(false);
        expect(statusRow2(unit)).toBe(`${MESSAGE_PROMPT} Leg`);
    });
});

describe('the keys on the message page (the trainer, 2026-10-09, T1 to T4)', () => {
    it('the outer knob closes it and changes the page type beneath', async () => {
        const {unit, props} = await poweredUnit();
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        unit.panel.outer(1);
        await unit.ticks();
        expect(overlay(unit)).toBeNull();
        expect(mainPage(unit).getPage().pageType).toBe('FPL');
        expect(unit.errors).toEqual([]);
    });

    it('the inner knob closes it and changes the page beneath', async () => {
        const {unit, props} = await poweredUnit();
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(overlay(unit)).toBeNull();
        expect(mainPage(unit).getPage().pageType).toBe('NAV');
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(Nav1Page);
        expect(unit.errors).toEqual([]);
    });

    it('the pulled inner knob closes it and goes on to the page beneath', async () => {
        // A call of the brief of session 8b, task 8: the trainer turned the pushed knobs only
        const {unit, props} = await poweredUnit();
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        unit.panel.send(EVT_SCAN_RIGHT);
        await unit.ticks();
        expect(overlay(unit)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR closes it and turns the cursor on beneath', async () => {
        const {unit, props} = await vorUnit();
        await onVor1(unit, false);
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        unit.panel.crsr();
        await unit.ticks();
        expect(overlay(unit)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(statusRow3(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    it('CLR and ENT change nothing', async () => {
        const {unit, props} = await vorUnit();
        await onVor1(unit, false);
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        unit.panel.clr();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(overlay(unit)).toBeInstanceOf(MessagePage);
        expect(unit.screen.text()).toEqual(COURSE_ROWS);
        await msg(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(pageRows(unit)[0].substring(0, 5)).toBe(' KLO ');
        expect(unit.errors).toEqual([]);
    });

    it('D-> closes it and shows the Direct To page over the page beneath', async () => {
        const {unit, props} = await vorUnit();
        await onVor1(unit, false);
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        unit.panel.directTo();
        await unit.ticks();
        expect(overlay(unit)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2]).toBe('    KLO         ');
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(unit.errors).toEqual([]);
    });

    it('NRST closes it and shows the NRST menu over the page beneath', async () => {
        // A call of the design (section 7.3)
        const {unit, props} = await vorUnit();
        await onVor1(unit, false);
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        unit.panel.nrst();
        await unit.ticks();
        expect(overlay(unit)).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(unit.errors).toEqual([]);
    });
});

describe('MSG over a pushed page (design, section 7.4)', () => {
    it('drops the Direct To page: the second MSG returns to the page beneath it', async () => {
        // The trainer, 2026-12-06
        const {unit} = await vorUnit();
        await onVor1(unit, false);
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        await msg(unit);
        expect(unit.screen.text()).toEqual(NO_MESSAGE);
        await msg(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(unit.screen.pageBarColumn()).toBe(VOR_BAR);
        expect(unit.errors).toEqual([]);
    });

    //MSG covers the page beneath the Direct To page it drops: a waypoint page and FPL 0 come back as they were, the cursor
    //too (the trainer, 2026-12-31, report-overlay-pages.md, 1.4)
    for (const [name, show] of [
        ['VOR 1 with the cursor on', (unit: HeadlessUnit) => onVor1(unit, true)],
        ['FPL 0 with the cursor on a row', async (unit: HeadlessUnit, props: PageProps) => {
            setFlightplan(props, 0, [testFacility('KLO', 'V'), testFacility('TRA', 'V')]);
            await showPage(unit, 'FPL', 1);
            unit.panel.crsr();
            unit.panel.outer(1);
            await unit.ticks();
        }],
    ] as const) {
        it(`D-> MSG MSG leaves ${name} as it was`, async () => {
            const {unit, props} = await vorUnit();
            await show(unit, props);
            const look = () => [pageRows(unit), unit.screen.mask().map(row => row.replace(/B/g, 'U'))];
            await unit.ticks();
            const before = look();
            expect(pageId(unit)).toBe('*CRSR*');
            unit.panel.directTo();
            await unit.ticks();
            await msg(unit);
            await msg(unit);
            await unit.ticks();
            expect(look()).toEqual(before);
            expect(unit.errors).toEqual([]);
        });
    }

    it('shows no page bar over ALT 1, which has none, and the second MSG returns to it', async () => {
        // A call of the design: the bar kept is the bar of the page beneath, so none where that page has none
        const {unit, props} = await vorUnit();
        await showPage(unit, 'SET', 1);
        unit.panel.alt();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        expect(unit.screen.pageBarColumn()).toBeNull();
        post(props, new OneTimeMessage([COURSE]));
        await msg(unit);
        expect(unit.screen.text()).toEqual(COURSE_ROWS);
        expect(unit.screen.pageBarColumn()).toBeNull();
        await msg(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-31: the menu, and each page it opened on the screen it was left on, show again
describe('MSG over the NRST menu and its pages (#718)', () => {
    /** The unit with something for every choice, the menu opened from CAL 2 and the outer knob turned to the choice */
    async function onMenu(choice: number): Promise<HeadlessUnit> {
        const frequencies = ['ONE', 'TWO'].map((name, i) => ({
            name, icao: '', icaoStruct: ICAO.emptyValue(), freqMHz: 122 + i, freqBCD16: 0, type: FacilityFrequencyType.FSS,
        }));
        const {unit} = await poweredUnit({
            facilities: [airport('AAA', HOME.lat + 0.1, HOME.lon, {region: 'K1', frequencies})],
            airspaces: [
                circularAirspace('AREA', BoundaryType.Restricted, [HOME.lat, HOME.lon + 0.3], 3),
                circularAirspace('MEMPHIS', BoundaryType.Center, [HOME.lat, HOME.lon], 5, {frequencyMHz: 118.55, frequencyName: 'MEMPHIS'}),
            ],
        });
        await unit.ticks(4 * CALC_TICK);
        await showPage(unit, 'CAL', 2);
        unit.panel.nrst();
        await unit.ticks();
        unit.panel.outer(choice);
        await unit.ticks();
        return unit;
    }

    async function msgMsg(unit: HeadlessUnit): Promise<void> {
        await msg(unit);
        expect(unit.screen.text()).toEqual(NO_MESSAGE);
        await msg(unit);
    }

    /** The screen's text and its looks on the lit tick */
    async function menuLooks(unit: HeadlessUnit): Promise<{ text: string[], lit: string[] }> {
        const {text, lit} = await flashLooks(unit);
        return {text, lit};
    }

    /** The lit cells of the screen's row, as `first-last` of each underlined run */
    function underlined(lit: string[], row: number): string[] {
        return Array.from(lit[row].matchAll(/U+/g)).map(run => `${run.index}-${run.index! + run[0].length - 1}`);
    }

    it('shows the menu again, the cursor on the same choice', async () => {
        const unit = await onMenu(2);
        const before = await menuLooks(unit);
        expect(before.text[0].substring(7)).toBe('   NEAREST      ');
        expect(before.text[1].substring(17, 21)).toBe('NDB?');
        expect(underlined(before.lit, 1)).toEqual(['17-20']);
        await msgMsg(unit);
        expect(await menuLooks(unit)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it('D-> and CLR show the menu again, the cursor on the same choice', async () => {
        const unit = await onMenu(2);
        const before = await menuLooks(unit);
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        unit.panel.clr();
        expect(await menuLooks(unit)).toEqual(before);
    });

    it('CRSR on the message page over the menu shows the menu, whose cursor it leaves on', async () => {
        const unit = await onMenu(2);
        const before = await menuLooks(unit);
        await msg(unit);
        unit.panel.crsr();
        expect(await menuLooks(unit)).toEqual(before);
        expect(overlay(unit)).toBeNull();
    });

    it('the outer knob on the message page over the menu moves the cursor on from its choice', async () => {
        const unit = await onMenu(5);
        await msg(unit);
        unit.panel.outer(1);
        const {text, lit} = await menuLooks(unit);
        expect(overlay(unit)).toBeNull();
        expect(text[3].substring(7, 11)).toBe('FSS?');
        expect([1, 2, 3].map(row => underlined(lit, row))).toEqual([[], [], ['7-10']]);
    });

    it('NRST on the message page over the menu closes both', async () => {
        const unit = await onMenu(2);
        await msg(unit);
        unit.panel.nrst();
        await unit.ticks();
        expect(overlay(unit)).toBeNull();
        expect(pageId(unit)).toBe('CAL 2 ');
    });

    it('ALT drops the menu: the third ALT shows the page beneath it', async () => {
        const unit = await onMenu(2);
        await pressKeys('msg', 'alt')(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        await pressKeys('alt', 'alt')(unit);
        expect(pageId(unit)).toBe('CAL 2 ');
    });

    it('NRST, MSG, MSG and CLR over a page with its cursor on a later field leave the cursor there', async () => {
        const {unit} = await vorUnit();
        await onVor1(unit, true);
        const start = (await flashLooks(unit)).lit;
        unit.panel.outer(2);
        const before = await flashLooks(unit);
        expect(before.lit).not.toEqual(start);
        await pressKeys('nrst', 'msg', 'msg')(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect((await flashLooks(unit)).lit).toEqual(before.lit);
        expect(unit.errors).toEqual([]);
    });

    const PAGES: [string, number, number, string][] = [
        ['SUA 1', 5, 0, 'AREA            '], ['SUA 2', 5, 1, 'AREA            '],
        ['FSS, contact 1', 6, 0, 'ONE FSS         '], ['FSS, contact 2', 6, 1, 'TWO FSS         '], ['CTR', 7, 0, 'MEMPHIS CTR     '],
    ];

    async function openPage(choice: number, screen: number): Promise<HeadlessUnit> {
        const unit = await onMenu(choice);
        unit.panel.ent();
        unit.panel.inner(screen);
        await unit.ticks();
        return unit;
    }

    //So that a pin below fails for the missing page and not for a page that never opened
    it.each(PAGES)('%s is open before MSG', async (_, choice, screen, row0) => {
        expect(pageRows(await openPage(choice, screen))[0]).toBe(row0);
    });

    it.each(PAGES)('MSG shows %s again', async (_, choice, screen, row0) => {
        const unit = await openPage(choice, screen);
        const before = unit.screen.text();
        await msgMsg(unit);
        expect(pageRows(unit)[0]).toBe(row0);
        expect(unit.screen.text()).toEqual(before);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it.each(PAGES)('MSG shows %s again with the cursor on Leg', async (_, choice, screen, row0) => {
        const unit = await openPage(choice, screen);
        await press(unit, 'crsr');
        const before = await menuLooks(unit);
        expect(before.text[0].substring(7)).toBe(row0);
        expect(underlined(before.lit, 2)).toEqual(['3-5']);
        await msgMsg(unit);
        expect(await menuLooks(unit)).toEqual(before);
        //The page the menu was opened over is still beneath it
        await press(unit, 'crsr');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('CAL 2 ');
        expect(unit.errors).toEqual([]);
    });

    //Without an active waypoint the Direct To page is blank, so that one CLR leaves it
    it.each(PAGES.flatMap(page => [false, true].map(cursor => ({page, name: page[0], cursor}))))('D-> and CLR show $name again, the cursor on Leg: $cursor', async ({page, cursor}) => {
        const [, choice, screen, row0] = page;
        const unit = await openPage(choice, screen);
        if (cursor) {
            await press(unit, 'crsr');
        }
        const before = await menuLooks(unit);
        expect(before.text[0].substring(7)).toBe(row0);
        expect(underlined(before.lit, 2)).toEqual(cursor ? ['3-5'] : []);
        await pressKeys('directTo')(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        await press(unit, 'clr');
        expect(await menuLooks(unit)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it.each(PAGES)('ALT drops %s: the third ALT shows the page the menu was opened over', async (_, choice, screen) => {
        const unit = await openPage(choice, screen);
        await pressKeys('alt')(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        await pressKeys('alt', 'alt')(unit);
        expect(pageId(unit)).toBe('CAL 2 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('MSG during the start-up pages', () => {
    it('does nothing on the Self Test page', async () => {
        // As before (PowerOn.test.ts); the design, section 7.3
        const {unit, props} = await startedUnit();
        post(props, new OneTimeMessage([COURSE]));
        await unit.ticks();
        expect(overlay(unit)).toBeInstanceOf(SelfTestPage);
        const text = unit.screen.text();
        await msg(unit);
        expect(overlay(unit)).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()).toEqual(text);
        expect(unit.errors).toEqual([]);
    });
});
