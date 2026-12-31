import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, NEAREST_SEARCH_WAIT_MS} from '../../../harness/boot';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {Screen} from '../../../harness/render/screen';
import {savedUserWaypoints} from '../../../harness/storage';
import type {MainPage} from '../../../../src/pages/MainPage';
import {DirectToPage} from '../../../../src/pages/left/DirectToPage';
import {MessagePage} from '../../../../src/controls/MessagePage';

/** REAL GPS acquisition: an engine-running boot with no stored position posts POSITION DIFFERS, which a FAST one no longer does (#468) */
const REAL = {fastGpsAcquisition: false};

/*
 * WaypointPage is the base of the APT, VOR, NDB, INT and SUP pages. These tests drive it through the NDB page, which
 * has a nearest list without filters, and keep the facilities of the other pages away. The flow between the nearest
 * list and the complete list is held by test/render/data/navdata/NearestList.test.ts, the scan after an entry dropped
 * off the nearest list (#39) by Apt1Page.test.ts, and the SUP page's scan without a nearest list by SupPage.test.ts.
 */

const identRow = () => Screen.read().rows('R')[0];

/** One slow click of the right inner knob: more than 350 ms after the last one, so the scan does not speed up */
async function slowStep(unit: HeadlessUnit, clicks: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(400);
    await unit.panel.inner('R', clicks);
    await vi.advanceTimersByTimeAsync(400);
}

// 26 invented NDBs NAA, NBA, ..., NZA, 0.01 degrees apart, all more than 60 NM north of the aircraft. ZZN, the default
// NDB, sorts after them.
const alphabet = () => Array.from({length: 26}, (_, i) => ndb(`N${String.fromCharCode(65 + i)}A`, 47.0 + i * 0.01, 10.5));

async function ndbPageOnNaa(): Promise<HeadlessUnit> {
    const unit = await bootUnit({facilities: alphabet(), position: {lat: 46.0, lon: 10.5}});
    await unit.panel.selectPage('R', 'NDB  ');
    expect(identRow()).toBe(' NAA       '); // precondition: the first NDB of the complete list
    await unit.panel.scan();
    return unit;
}

// The frequency is on a half kHz: a whole kHz shows .0 (#287)
describe('waypoint page, shown by the NDB page (characterization)', () => {
    it('shows a waypoint with its name, frequency and position', async () => {
        const unit = await bootUnit({
            storage: REAL,
            facilities: [ndb('NAA', 47.2, 10.5, {frequencyKHz: 251.5, name: 'ALPHA'})], position: {lat: 47.0, lon: 10.5},
        });
        await unit.panel.selectPage('R', 'NDB  ');
        await vi.advanceTimersByTimeAsync(500);

        const screen = Screen.read();
        expect({rows: screen.rows('R'), status: screen.status()}).toMatchInlineSnapshot(`
          {
            "rows": [
              " NAA       ",
              "ALPHA      ",
              "           ",
              "FREQ  251.5",
              "N 47°12.00'",
              "E 10°30.00'",
            ],
            "status": {
              "left": "NAV 2",
              "mode": "enr-leg msg",
              "right": "NDB",
            },
          }
        `);
    });
});

describe('waypoint page scanning (3-21)', () => {
    // 3-21: turned slowly, the knob steps through the waypoints one at a time
    it('steps one waypoint per click when the knob is turned slowly (3-21)', async () => {
        const unit = await ndbPageOnNaa();

        await slowStep(unit, 1);
        expect(identRow()).toBe(' NBA       ');
        await slowStep(unit, 1);
        expect(identRow()).toBe(' NCA       ');
        await slowStep(unit, -1);
        expect(identRow()).toBe(' NBA       ');
    });
});

// The guide gives no rate for the faster scan; the code multiplies the step by 1.5 for every click within 350 ms of
// the last one in the same direction (WaypointPage ScanHandler), rounding down.
describe('waypoint page scanning speed (characterization)', () => {
    it('passes twelve NDBs with five clicks a display tick apart, and one with a fast click back', async () => {
        const unit = await ndbPageOnNaa();
        await vi.advanceTimersByTimeAsync(400);

        await unit.panel.inner('R', 5); // one click per display tick (250 ms): steps of 1, 1, 2, 3 and 5
        expect(identRow()).toBe(' NMA       ');

        await unit.panel.inner('R', -1); // 250 ms later, but the other way: the speed starts again at one
        expect(identRow()).toBe(' NLA       ');
    });

    /** `clicks` clicks of the right inner knob, `gapMs` apart (a click takes one display tick, 250 ms, itself) */
    async function clickEvery(unit: HeadlessUnit, clicks: number, gapMs: number): Promise<void> {
        for (let i = 0; i < clicks; i++) {
            await unit.panel.inner('R', 1);
            await vi.advanceTimersByTimeAsync(gapMs - 250);
        }
    }

    it('passes one NDB per click when the clicks are 400 ms apart', async () => {
        const unit = await ndbPageOnNaa();
        await vi.advanceTimersByTimeAsync(400);

        await clickEvery(unit, 4, 400);

        expect(identRow()).toBe(' NEA       ');
    });

    it('speeds up when the clicks are 325 ms apart', async () => {
        const unit = await ndbPageOnNaa();
        await vi.advanceTimersByTimeAsync(400);

        await clickEvery(unit, 5, 325); // steps of 1, 1, 2, 3 and 5

        expect(identRow()).toBe(' NMA       ');
    });

    // The speed stops at 250 waypoints per click, where the scan jumps to the first ident of the next letter in the list
    it('jumps to the last NDB of the list with sixteen fast clicks and no error', async () => {
        const unit = await ndbPageOnNaa();
        await vi.advanceTimersByTimeAsync(400);

        await clickEvery(unit, 16, 250);

        expect(identRow()).toBe(' ZZN       ');
        expect(unit.errors).toEqual([]);
    });
});

describe('waypoint page memory over a page change', () => {
    // Checked in the KLN 89 trainer, 2026-10-07: the page of a waypoint type keeps its waypoint over a change of type
    it('shows the waypoint selected before when the page comes back (the KLN 89 trainer)', async () => {
        const unit = await ndbPageOnNaa();
        await slowStep(unit, 2);
        await unit.panel.scan();
        expect(identRow()).toBe(' NCA       '); // precondition

        await unit.panel.outer('R', 1); // INT
        await unit.panel.outer('R', -1); // NDB

        expect(identRow()).toBe(' NCA       ');
    });
});

describe('waypoint page memory over a page change (characterization)', () => {
    // NAA, NBB and NCC lie 6, 12 and 18 NM north of the aircraft. The page keeps the nearest entry it showed, and its
    // nr follows the aircraft, also after the page was left in between.
    it('keeps a nearest entry, with its nr following the aircraft, when the page comes back', async () => {
        const unit = await bootUnit({
            facilities: [ndb('NAA', 47.1, 10.5), ndb('NBB', 47.2, 10.5), ndb('NCC', 47.3, 10.5)], position: {lat: 47.0, lon: 10.5},
        });
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.selectPage('R', 'NDB  ');
        await unit.panel.scan();
        await slowStep(unit, -2);
        await unit.panel.scan();
        expect(identRow()).toBe(' NBB   nr 2'); // precondition

        await unit.panel.outer('R', 1); // INT
        await unit.panel.outer('R', -1); // NDB
        unit.env.sim.set('PLANE LATITUDE', 'degrees', 47.21); // NBB is 0.6 NM away now, the nearest
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(identRow()).toBe(' NBB   nr 1');
    });

    // An ident typed with no waypoint stays as typed: the page offers to create it again
    it('shows the creation prompt for an ident typed without a waypoint when the page comes back', async () => {
        const unit = await bootUnit({facilities: alphabet(), position: {lat: 46.0, lon: 10.5}});
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'QQ');
        await unit.panel.cursor('R');

        await unit.panel.outer('R', -1); // NDB
        await unit.panel.outer('R', 1); // INT

        const rows = Screen.read().rows('R');
        expect([rows[0], rows[2], rows[3]]).toEqual([' QQ        ', 'CREATE NEW ', 'WPT AT:    ']);
    });
});

// The maintainer, 2026-12-31, after the third-party KLN 90B trainer of that day (docs/kln89-trainer-data/2026-12-31 of the
// repository root, report-overlay-pages.md, Part 2; the guide is silent): a page over the right page changes nothing on it, unlike
// on the KLN 89, whose page gives the last waypoint matched back there (#715). In that trainer ALT turns the cursors off, and
// D-> moves the left page on; ours do neither (characterization)
describe('waypoint page with an ident without a match under another page (characterization)', () => {
    const POSITION = {lat: 47.0, lon: 10.5};

    const mainPage = (unit: HeadlessUnit) => unit.props.pageManager.getCurrentPage() as MainPage;

    /** The place of the first highlighted cell of the right side within one flash cycle; null with the cursor off */
    async function cursorCell(unit: HeadlessUnit): Promise<string | null> {
        for (let i = 0; i < 4; i++) {
            const screen = Screen.read();
            for (let row = 0; row < 6; row++) {
                for (let col = 12; col < 23; col++) {
                    if (['I', 'F'].includes(screen.cell(row, col).attr)) {
                        return `${row}/${col}`;
                    }
                }
            }
            await vi.advanceTimersByTimeAsync(250);
        }
        return null;
    }

    const COVERS = [
        {
            cover: 'MSG MSG',
            through: async (unit: HeadlessUnit) => {
                await unit.panel.msg();
                expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage); // Precondition
                for (let i = 0; i < 6 && mainPage(unit).getOverlayPage() !== null; i++) {
                    await unit.panel.msg();
                }
                expect(mainPage(unit).getOverlayPage()).toBeNull();
            },
        },
        {
            cover: 'ALT ALT',
            through: async (unit: HeadlessUnit) => {
                const right = mainPage(unit).getRightPage();
                await unit.panel.alt();
                expect(mainPage(unit).getRightPage()).not.toBe(right); // Precondition: NAV 4 covers the right page
                await unit.panel.alt();
            },
        },
        {
            cover: 'D-> CLR',
            through: async (unit: HeadlessUnit) => {
                await unit.panel.dct();
                expect(mainPage(unit).getLeftPage()).toBeInstanceOf(DirectToPage); // Precondition
                // A Direct To page with an ident is blanked by the first CLR (3-29)
                for (let i = 0; i < 3 && mainPage(unit).getLeftPage() instanceof DirectToPage; i++) {
                    await unit.panel.clr();
                }
                expect(mainPage(unit).getLeftPage()).not.toBeInstanceOf(DirectToPage);
            },
        },
    ];

    const PROMPT = ['CREATE NEW ', 'WPT AT:    '];
    /** Rows 2 and 3 of a page for an ident without a match: the prompt of a creation, or the empty form of a VOR or an NDB */
    const PAGES = [
        {name: 'APT 1', shown: ' NAA       ', empty: PROMPT, facility: airport('NAA', 47.2, 10.5)},
        {name: 'VOR  ', shown: ' NAA D     ', empty: ['          U', '___.__ __\u00B0_'], facility: vor('NAA', 47.2, 10.5)},
        {name: 'NDB  ', shown: ' NAA       ', empty: ['           ', 'FREQ ____._'], facility: ndb('NAA', 47.2, 10.5)},
        {name: 'INT  ', shown: ' NAA       ', empty: PROMPT, facility: intersection('NAA', 47.2, 10.5)},
        {name: 'SUP  ', shown: ' NAA       ', empty: PROMPT, facility: null},
    ];

    /** The page on NAA with its first character clicked once: O, which no waypoint has */
    async function typedO(page: typeof PAGES[number], cursor: boolean): Promise<HeadlessUnit> {
        const unit = await bootUnit({
            facilities: page.facility === null ? [] : [page.facility], position: POSITION,
            storage: page.facility === null ? savedUserWaypoints([{kind: 'sup', ident: 'NAA', lat: 47.2, lon: 10.5}]) : {},
        });
        await unit.panel.selectPage('R', page.name);
        expect(identRow()).toBe(page.shown); // Precondition
        await unit.panel.cursor('R');
        await unit.panel.inner('R', 1);
        if (!cursor) {
            await unit.panel.cursor('R');
        }
        await vi.advanceTimersByTimeAsync(500);
        expect(Screen.read().rows('R').slice(0, 4)).toEqual([' O         ', '           ', ...page.empty]); // Precondition
        return unit;
    }

    it.each(COVERS.flatMap(c => PAGES.flatMap(page => [true, false].map(cursor => ({...c, page, cursor})))))(
        '$cover leaves the ident and the page of $page.name (cursor on: $cursor)', async ({through, page, cursor}) => {
            const unit = await typedO(page, cursor);
            const rows = Screen.read().rows('R');
            expect(await cursorCell(unit)).toBe(cursor ? '0/13' : null); // Precondition
            await through(unit);
            expect(Screen.read().rows('R')).toEqual(rows);
            expect(await cursorCell(unit)).toBe(cursor ? '0/13' : null);
            expect(Screen.read().status().right).toBe(cursor ? 'CRSR' : page.name.trim());
            // The next click goes on from the character typed
            if (!cursor) {
                await unit.panel.cursor('R');
            }
            await unit.panel.inner('R', 1);
            expect(identRow()).toBe(' P         ');
            expect(unit.errors).toEqual([]);
        });

    it('MSG MSG leaves the form of USER POS? on the SUP page with its latitude, and the longitude then creates the waypoint', async () => {
        const unit = await typedO(PAGES[4], true);
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        await unit.panel.type('R', 'N471200');
        await unit.panel.ent();
        const rows = Screen.read().rows('R');
        expect([rows[0], rows[4]]).toEqual([' O         ', "N 47\u00B012.00'"]); // Precondition
        const cursor = await cursorCell(unit);
        expect(cursor?.substring(0, 2)).toBe('5/'); // Precondition: on the longitude

        await COVERS[0].through(unit);

        expect(Screen.read().rows('R')).toEqual(rows);
        expect(await cursorCell(unit)).toBe(cursor);
        await unit.panel.type('R', 'W1003000');
        await unit.panel.ent();
        const created = Screen.read().rows('R');
        expect([created[0], created[4], created[5]]).toEqual([' O         ', "N 47\u00B012.00'", "W100\u00B030.00'"]);
        expect(unit.errors).toEqual([]);
    });
});
