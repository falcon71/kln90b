import {afterEach, describe, expect, it, vi} from 'vitest';
import {BoundaryType, FacilityFrequencyType, ICAO} from '@microsoft/msfs-sdk';
import {airport} from '@klncore/testing/navdata/builders';
import {circularAirspace} from '@klncore/testing/navdata/airspaces';
import {Message, OneTimeMessage} from '@klncore/data/MessageHandler';
import {COVERS, flashLooks, HOME, mainPage, NAV1_EMPTY, poweredUnit, startedUnit} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {SET5_KEY} from '../../harness/identEntry';
import {CALC_TICK} from '../../harness/nearest';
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

    it('turns a cursor that is on beneath off, as NRST does; the second MSG returns to the page with the cursor off', async () => {
        // A call of the design (the brief of session 8b, task 8). The trainer shows otherwise since 2026-12-28: the cursor
        // stays on its field, pinned below (#668)
        const {unit} = await vorUnit();
        await onVor1(unit, true);
        await msg(unit);
        expect(unit.screen.text()).toEqual(NO_MESSAGE);
        await msg(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(statusRow3(unit)).toBe('VOR 1 ');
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

    it.fails('MSG MSG leaves the cursor on its field (#668)', async () => {
        const {before, after} = await coverCal1('MSG MSG');
        expect(after).toEqual(before);
    });

    it.fails('NRST NRST leaves the cursor on its field (#668)', async () => {
        const {before, after} = await coverCal1('NRST NRST');
        expect(after).toEqual(before);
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

    it('drops the NRST menu: the second MSG returns to the page beneath it', async () => {
        // A call of the design
        const {unit} = await vorUnit();
        await onVor1(unit, false);
        unit.panel.nrst();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(NearestMenuPage);
        await msg(unit);
        expect(unit.screen.text()).toEqual(NO_MESSAGE);
        await msg(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Vor1Page);
        expect(unit.errors).toEqual([]);
    });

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

    it.fails('shows the menu again (#718)', async () => {
        const unit = await onMenu(2);
        await msgMsg(unit);
        expect(pageRows(unit)[0]).toBe('   NEAREST      ');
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

    it.fails.each(PAGES)('shows %s again (#718)', async (_, choice, screen, row0) => {
        const unit = await openPage(choice, screen);
        const before = unit.screen.text();
        await msgMsg(unit);
        expect(pageRows(unit)[0]).toBe(row0);
        expect(unit.screen.text()).toEqual(before);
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
