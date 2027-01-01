import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, NEAREST_SEARCH_WAIT_MS, settle} from '../../../harness/boot';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {readRows, Screen} from '../../../harness/render/screen';
import {savedIcao, savedUserWaypoints, storedSetting} from '../../../harness/storage';
import type {MainPage} from '../../../../src/pages/MainPage';
import {userWaypoints} from '../../../harness/readers';
import {collectStatusMessages} from '../../../harness/statusLine';
import {APR_ARM_SWITCH, panelXml} from '../../../harness/panelXml';
import {EVT_R_CURSOR, EVT_R_INNER_LEFT, EVT_R_INNER_RIGHT, EVT_R_OUTER_RIGHT} from '../../../../src/HEvents';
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

// #720. The KLN 89 trainer, 2026-12-31 (docs/kln89-trainer-data/2026-12-31 of the repository root, report-overlay-pages.md, 1.1): its APT, VOR,
// NDB and INT pages come back on the last waypoint matched after the outer and the inner knob. The nearest rank it saw come back under a
// covering page, which its report puts on a level with the knobs. The Pilot's Guide is silent, and the maintainer ruled on 2026-12-31 that
// every page of the KLN 90B follows that trainer, SUP included. What else takes the page's place (ENT on the message page, the end of an
// approval, NAV 1 after a Direct To), the creation form, an approval over the page and a type without a last match are our own decision
describe('waypoint page left on an ident without a match (#720)', () => {
    const POSITION = {lat: 47.0, lon: 10.5};
    const PROMPT = ['CREATE NEW ', 'WPT AT:    '];
    const rows = () => Screen.read().rows('R');

    const FACILITIES = [airport('NAA', 47.2, 10.5), airport('ZULU', 49.0, 10.5), vor('NAA', 47.2, 10.5), ndb('NAA', 47.2, 10.5), intersection('NAA', 47.2, 10.5)];

    /** The page with the first character of its ident clicked once, which no waypoint matches, and the cursor off again */
    async function clickedOnce(unit: HeadlessUnit, name: string, shown: string, typed: string): Promise<void> {
        await unit.panel.selectPage('R', name);
        expect(identRow()).toBe(shown); // Precondition
        await unit.panel.cursor('R');
        await unit.panel.inner('R', 1);
        await unit.panel.cursor('R');
        expect(identRow()).toBe(typed); // Precondition
        expect(Screen.read().status().right).toBe(name.trim()); // Precondition: the cursor is off
    }

    const boot = (user = true) => bootUnit({
        facilities: FACILITIES, position: POSITION,
        storage: user ? savedUserWaypoints([{kind: 'sup', ident: 'NAA', lat: 47.2, lon: 10.5}]) : {},
    });

    it.each([
        {name: 'APT 1', shown: ' NAA       '},
        {name: 'VOR  ', shown: ' NAA D     '},
        {name: 'NDB  ', shown: ' NAA       '},
        {name: 'INT  ', shown: ' NAA       '},
        {name: 'SUP  ', shown: ' NAA       '},
    ].flatMap(page => [1, -1].map(clicks => ({...page, clicks}))))(
        'comes back on the last waypoint matched on $name after the outer knob ($clicks)', async ({name, shown, clicks}) => {
            const unit = await boot();
            await unit.panel.selectPage('R', name);
            await vi.advanceTimersByTimeAsync(1000); // SUP looks its reference up
            const before = rows();
            await clickedOnce(unit, name, shown, ' O         ');

            await unit.panel.outer('R', clicks);
            expect(Screen.read().status().right).not.toBe(name.trim()); // Precondition
            await unit.panel.outer('R', -clicks);
            await vi.advanceTimersByTimeAsync(1000);

            expect(rows()).toEqual(before);
            expect(Screen.read().status().right).toBe(name.trim());
            expect(unit.errors).toEqual([]);
        });

    it('gives back the waypoint matched while typing, not the one shown before the entry, and saves it', async () => {
        const unit = await bootUnit({facilities: [ndb('ABC', 47.2, 10.5), ndb('ABD', 47.3, 10.5)], position: POSITION});
        await unit.panel.selectPage('R', 'NDB  ');
        expect(identRow()).toBe(' ABC       '); // Precondition
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 2);
        await unit.panel.inner('R', 1);
        expect(rows()[4]).toBe("N 47\u00B018.00'"); // Precondition: ABD matched
        await unit.panel.inner('R', 1);
        await unit.panel.cursor('R');
        expect(identRow()).toBe(' ABE       '); // Precondition
        expect(rows()[3]).toBe('FREQ ____._');

        await unit.panel.outer('R', 1);
        await unit.panel.outer('R', -1);

        expect([rows()[0], rows()[4]]).toEqual([' ABD       ', "N 47\u00B018.00'"]);
        expect(storedSetting(unit, 'ndbPageWpt')).toBe(savedIcao('N', 'K1', 'ABD'));
    });

    it('gives a nearest waypoint back with its rank, and the scan goes on in the nearest list', async () => {
        const unit = await bootUnit({
            facilities: [vor('NAA', 47.1, 10.5), vor('NBB', 47.2, 10.5), vor('NCC', 47.3, 10.5)], position: POSITION,
        });
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.scan();
        await slowStep(unit, -2);
        await unit.panel.scan();
        await clickedOnce(unit, 'VOR  ', ' NBB D nr 2', ' O         ');

        await unit.panel.outer('R', 1);
        await unit.panel.outer('R', -1);
        expect(identRow()).toBe(' NBB D nr 2');

        await unit.panel.scan();
        await slowStep(unit, 1);
        expect(identRow()).toBe(' NCC D nr 3');
    });

    it.each([1, -1])('shows the last airport matched on the next APT page after the inner knob (%i), and on APT 1 after the knob back', async clicks => {
        const unit = await boot();
        await unit.panel.selectPage('R', 'APT 1');
        const before = rows();
        await clickedOnce(unit, 'APT 1', ' NAA       ', ' O         ');

        await unit.panel.inner('R', clicks);
        expect(Screen.read().status().right).toBe(clicks === 1 ? 'APT 2' : 'APT 7');
        expect(identRow()).toBe(' NAA       ');
        expect(rows()[2]).not.toBe(PROMPT[0]);

        await unit.panel.inner('R', -clicks);
        expect(Screen.read().status().right).toBe('APT 1');
        expect(rows()).toEqual(before);
    });

    // The nested pages of APT 2 and APT 3 share the memory of the page: building them must not give anything back
    it.each([{name: 'APT 2', pages: 0}, {name: 'APT 3', pages: 1}, {name: 'APT 7', pages: 0}])('keeps the ident typed on $name until the page is left', async ({name, pages}) => {
        const unit = await boot();
        await unit.panel.selectPage('R', name.replace('APT 3', 'APT+3'));
        await unit.panel.inner('R', pages); // The diagram of APT 3 has no ident
        await unit.panel.cursor('R');
        await unit.panel.cursorToTop('R');
        await unit.panel.inner('R', 1);
        await unit.panel.cursor('R');
        expect([rows()[0], rows()[2]]).toEqual([' O         ', PROMPT[0]]);
        expect(unit.props.memory.aptPage.facility).toBeNull();

        await unit.panel.outer('R', 1);
        await unit.panel.outer('R', -1);
        expect(Screen.read().status().right.replace('+', ' ')).toBe(name);
        await unit.panel.inner('R', pages);
        expect(identRow()).toBe(' NAA       ');
    });

    it('stays on the typed ident while the inner knob has no other page to go to (VOR)', async () => {
        const unit = await boot();
        await clickedOnce(unit, 'VOR  ', ' NAA D     ', ' O         ');

        await unit.panel.inner('R', 1);
        await unit.panel.inner('R', -1);

        expect(identRow()).toBe(' O         ');
        expect(unit.props.memory.vorPage.facility).toBeNull();
    });

    it('comes back on the empty ident and the prompt on SUP without a user waypoint', async () => {
        const unit = await boot(false);
        await clickedOnce(unit, 'SUP  ', ' 0         ', ' 1         ');

        await unit.panel.outer('R', -1);
        await unit.panel.outer('R', 1);

        expect([rows()[0], rows()[2], rows()[3]]).toEqual([' 0         ', ...PROMPT]);
    });

    it('gives the VOR back when ENT on the message page puts the nearest airport in its place', async () => {
        const unit = await boot();
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await clickedOnce(unit, 'VOR  ', ' NAA D     ', ' O         ');

        await unit.panel.msg();
        await unit.panel.ent();
        expect(identRow()).toBe(' NAA   nr 1'); // Precondition: APT 1
        await unit.panel.outer('R', 1);

        expect(Screen.read().status().right).toBe('VOR');
        expect(identRow()).toBe(' NAA D     ');
    });

    it('gives the VOR back also when NAV 4 beside the ALT page covered it at that ENT', async () => {
        const unit = await boot();
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await clickedOnce(unit, 'VOR  ', ' NAA D     ', ' O         ');

        await unit.panel.alt();
        await unit.panel.msg();
        await unit.panel.ent();
        expect(identRow()).toBe(' NAA   nr 1'); // Precondition: APT 1
        await unit.panel.outer('R', 1);

        expect(Screen.read().status().right).toBe('VOR');
        expect(identRow()).toBe(' NAA D     ');
    });

    it('shows the nearest airport after that ENT also over an APT page left on an ident without a match', async () => {
        const unit = await bootUnit({facilities: [airport('KAAA', 48.5, 10.5), airport('KBBB', 47.01, 10.5)], position: POSITION});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await clickedOnce(unit, 'APT 1', ' KAAA      ', ' L         ');

        await unit.panel.msg();
        await unit.panel.ent();
        expect(identRow()).toBe(' KBBB  nr 1');
        await unit.panel.outer('R', 1);
        await unit.panel.outer('R', -1);

        expect(identRow()).toBe(' KBBB  nr 1');
    });

    it('gives that nearest airport back with its rank when an ident without a match is typed over it', async () => {
        const unit = await boot();
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.msg();
        await unit.panel.ent();
        await clickedOnce(unit, 'APT 1', ' NAA   nr 1', ' O         ');

        await unit.panel.outer('R', 1);
        await unit.panel.outer('R', -1);

        expect(identRow()).toBe(' NAA   nr 1');
    });

    // #694: the page of an approval that MSG, ALT or D-> ends takes the place of the page beneath
    it.each(['msg', 'alt', 'dct'] as const)('gives the VOR back when %s ends the approval of an airport over it', async key => {
        const unit = await boot();
        await clickedOnce(unit, 'VOR  ', ' NAA D     ', ' O         ');
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.cursor('L');
        await unit.panel.enterIdent('L', 'ZULU');
        await unit.panel.ent();
        const mainPage = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(mainPage.isWaypointConfirmationShown()).toBe(true); // Precondition

        await unit.panel[key]();
        if (key === 'msg') {
            await unit.panel.readMessages();
        } else if (key === 'alt') {
            await unit.panel.alt();
        } else {
            for (let i = 0; i < 3 && mainPage.getLeftPage() instanceof DirectToPage; i++) {
                await unit.panel.clr();
            }
        }
        expect([Screen.read().status().right, identRow()]).toEqual(['APT 1', ' ZULU      ']); // Precondition: a page of the tree now
        expect(mainPage.isWaypointConfirmationShown()).toBe(false);
        await unit.panel.outer('R', 1);

        expect(Screen.read().status().right).toBe('VOR');
        expect(identRow()).toBe(' NAA D     ');
    });

    it('gives the VOR back when an approved Direct To puts NAV 1 in its place', async () => {
        const unit = await boot();
        await clickedOnce(unit, 'VOR  ', ' NAA D     ', ' O         ');
        await unit.panel.directTo('ZULU');
        expect(Screen.read().status().right).toBe('NAV 1'); // Precondition

        await unit.panel.selectPage('R', 'VOR  ');

        expect(identRow()).toBe(' NAA D     ');
    });

    // 3-14: the approval of a Direct To shows APT 1 of the waypoint on the right, whose inner knob turns to APT 2 of it
    it.each([
        {name: 'VOR  ', shown: ' NAA D     ', memory: 'vorPage' as const},
        {name: 'APT 1', shown: ' NAA       ', memory: 'aptPage' as const},
    ])('stays on the typed ident of $name under an approval whose pages are turned', async ({name, shown, memory}) => {
        const unit = await boot();
        await clickedOnce(unit, name, shown, ' O         ');
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'ZULU');
        await unit.panel.ent();
        expect(identRow()).toBe(' ZULU      '); // Precondition
        const mainPage = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(mainPage.isWaypointConfirmationShown()).toBe(true); // Precondition

        await unit.panel.inner('R', 1);
        expect(Screen.read().status().right).toBe('APT 2'); // Precondition
        await unit.panel.clr();

        expect(mainPage.isWaypointConfirmationShown()).toBe(false); // Precondition
        expect(identRow()).toBe(' O         ');
        expect(unit.props.memory[memory].facility).toBeNull();
        await unit.panel.outer('R', 1);
        await unit.panel.outer('R', -1);
        expect(identRow()).toBe(shown);
    });

    // APT 1 in its creation form takes the place of the page that offers the creation: the entry goes on there
    it('goes on with the ident in the creation form of APT 1, from where the scan starts at the last match', async () => {
        const unit = await bootUnit({facilities: ['KAAA', 'KBBB', 'KCCC'].map((ident, i) => airport(ident, 48 + i / 10, 10.5)), position: POSITION});
        await clickedOnce(unit, 'APT 1', ' KAAA      ', ' L         ');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        expect(identRow()).toBe(' L         ');
        expect(rows()[4]).toBe("_ __\u00B0__.__'"); // Precondition: the form
        await unit.panel.cursor('R');

        await unit.panel.scan();
        await slowStep(unit, 1);

        expect(identRow()).toBe(' KBBB      ');
    });

    it('drops the creation form of APT 1 for the last match once it is left', async () => {
        const unit = await boot();
        await clickedOnce(unit, 'APT 1', ' NAA       ', ' O         ');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        await unit.panel.cursor('R');

        await unit.panel.outer('R', 1);
        await unit.panel.outer('R', -1);

        expect(identRow()).toBe(' NAA       ');
    });
});

// Older bugs met beside #720. Every setup is a function whose preconditions the green test before the pin holds as well, so that a broken
// setup fails there and the pin fails for the bug alone
describe('known bugs beside an ident without a match', () => {
    const POSITION = {lat: 47.0, lon: 10.5};
    const CREATION = ['           ', 'CREATE NEW ', 'WPT AT:    ', 'USER POS?  ', 'PRES POS?  '];
    const rows = () => Screen.read().rows('R');
    const right = () => Screen.read().status().right;

    async function bootOnNaa(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [airport('NAA', 47.01, 10.5), vor('NAA', 47.2, 10.5)], position: POSITION});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        return unit;
    }

    /** MSG and ENT show the nearest airport NAA on APT 1, QQ typed over it, and the cursor on the choice */
    async function creationOverNearest(choice: string): Promise<HeadlessUnit> {
        const unit = await bootOnNaa();
        await unit.panel.msg();
        await unit.panel.ent();
        expect([right(), identRow()]).toEqual(['APT 1', ' NAA   nr 1']);
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'QQ');
        expect(rows()).toEqual([' QQ        ', ...CREATION]);
        expect(userWaypoints(unit)).toEqual([]);
        await unit.panel.cursorTo('R', choice);
        return unit;
    }

    it.each(['USER POS?', 'PRES POS?'])('offers %s for an ident typed over the nearest airport of the message page', async choice => {
        const unit = await creationOverNearest(choice);
        expect(unit.panel.focused('R').text).toBe(choice);
        expect(unit.errors).toEqual([]);
    });

    // 5-17
    it.fails('USER POS? shows the form for the ident typed over the nearest airport of the message page (#723)', async () => {
        const unit = await creationOverNearest('USER POS?');
        await unit.panel.ent();
        expect([rows()[0], rows()[4], rows()[5]]).toEqual([' QQ        ', "_ __\u00B0__.__'", "____\u00B0__.__'"]);
    });

    // 5-16
    it.fails('PRES POS? creates the airport typed over the nearest airport of the message page (#723)', async () => {
        const unit = await creationOverNearest('PRES POS?');
        await unit.panel.ent();
        expect(userWaypoints(unit).map(wpt => wpt.icaoStruct.ident)).toEqual(['QQ']);
    });

    /** Every row of the right half, also those past the sixth, at which Screen.read throws */
    const allRightRows = () => readRows(document.querySelector('#pageContainer .right-page')!).map(row => row.map(cell => cell.ch).join(''));

    /** The APT page with QQ typed on it, after ALT and ALT; every row of the right half before */
    async function coveredByAlt(name: string): Promise<string[]> {
        const unit = await bootOnNaa();
        const mainPage = unit.props.pageManager.getCurrentPage() as MainPage;
        await unit.panel.selectPage('R', name);
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'QQ');
        await unit.panel.cursor('R');
        expect(rows()).toEqual([' QQ        ', ...CREATION]);
        const before = allRightRows();
        const page = mainPage.getRightPage();
        await unit.panel.alt();
        expect(mainPage.getRightPage()).not.toBe(page);
        await unit.panel.alt();
        expect(mainPage.getRightPage()).toBe(page);
        expect(unit.props.memory.aptPage.ident).toBe('QQ');
        expect(unit.errors).toEqual([]);
        return before;
    }

    it.each(['APT 4', 'APT 5', 'APT 6'])('comes back on %s with its ident after ALT and ALT', async name => {
        await coveredByAlt(name);
    });

    it.fails.each(['APT 4', 'APT 5', 'APT 6'])('shows %s with the choices of a creation as before after ALT and ALT (#724)', async name => {
        const before = await coveredByAlt(name);
        expect(allRightRows()).toEqual(before);
    });

    /** The VOR page with its cursor on, and APT 1 of the nearest airport by ENT on the message page, over the ALT page or not */
    async function nearestOverVor(alt: boolean): Promise<HeadlessUnit> {
        const unit = await bootOnNaa();
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.cursor('R');
        if (alt) {
            await unit.panel.alt();
        }
        await unit.panel.msg();
        await unit.panel.ent();
        expect([right(), identRow()]).toEqual(['APT 1', ' NAA   nr 1']);
        return unit;
    }

    it('shows the nearest airport by ENT on the message page over the ALT page', async () => {
        const unit = await nearestOverVor(true);
        expect(unit.errors).toEqual([]);
    });

    it('turns from the nearest airport of the message page to NAV, the type before APT', async () => {
        const unit = await nearestOverVor(false);
        await unit.panel.outer('R', -1);
        expect(right()).toBe('NAV 1');
    });

    it.fails('turns to NAV also when the message page was over the ALT page, with the cursor on in the VOR page beneath (#725)', async () => {
        const unit = await nearestOverVor(true);
        await unit.panel.outer('R', -1);
        expect(right()).toBe('NAV 1');
    });

    /** The VOR page left by the knob after one click on its ident, which no VOR matches, and shown again; the look-up has answered at the knob or not */
    async function leftAfterClick(answered: boolean): Promise<void> {
        const unit = await bootOnNaa();
        await unit.panel.selectPage('R', 'VOR  ');
        expect(identRow()).toBe(' NAA D     ');
        await unit.panel.cursor('R');
        unit.send(EVT_R_INNER_RIGHT);
        if (answered) {
            await vi.advanceTimersByTimeAsync(500);
            expect(identRow()).toBe(' O         ');
        }
        unit.send(EVT_R_CURSOR);
        expect(unit.props.memory.vorPage.facility === null).toBe(answered);
        unit.send(EVT_R_OUTER_RIGHT);
        await vi.advanceTimersByTimeAsync(1000);
        expect(right()).toBe('NDB');
        await unit.panel.outer('R', -1);
        expect(right()).toBe('VOR');
    }

    it('comes back on the VOR page left before the look-up has answered', async () => {
        await leftAfterClick(false);
    });

    it('comes back on the last VOR matched when the look-up of the ident has answered before the page is left', async () => {
        await leftAfterClick(true);
        expect(identRow()).toBe(' NAA D     ');
    });

    it('comes back on the last VOR matched also when the look-up answers after the page was left (#726)', async () => {
        await leftAfterClick(false);
        expect(identRow()).toBe(' NAA D     ');
    });

    // The ident selector sits on the page itself, on a page within it (APT 7, APT 8) or on one of several (the runway list of APT 3)
    it.each(['APT 1', 'APT 2', 'APT 3', 'APT 4', 'APT 5', 'APT 6', 'APT 7', 'APT 8', 'VOR  ', 'NDB  ', 'INT  ', 'SUP  '])('%s left before the look-up has answered: the answer changes nothing (#726)', async name => {
        const unit = await bootUnit({
            facilities: [airport('NAA', 47.01, 10.5), vor('NAA', 47.2, 10.5), ndb('NAA', 47.2, 10.6), intersection('NAA', 47.3, 10.5)], position: POSITION,
            storage: savedUserWaypoints([{kind: 'sup', ident: 'NAA', lat: 47.4, lon: 10.5}]), panelXml: panelXml(APR_ARM_SWITCH), // APT 8 needs it
        });
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.selectPage('R', name);
        if (name === 'APT 3') {
            await unit.panel.inner('R', 1); // from the runway diagram to the list, which has the ident
        }
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'N');
        const all = unit.props.memory;
        const memory = {APT: all.aptPage, VOR: all.vorPage, NDB: all.ndbPage, INT: all.intPage, SUP: all.supPage}[name.substring(0, 3)]!;
        const before = [memory.facility, memory.ident];
        expect(before[1]).toBe('NAA'); // Precondition
        unit.send(EVT_R_INNER_RIGHT); // O, which matches nothing
        unit.send(EVT_R_CURSOR);
        unit.send(EVT_R_OUTER_RIGHT);
        await vi.advanceTimersByTimeAsync(1000);
        expect(right()).not.toBe(name.trim()); // Precondition: left
        expect([memory.facility, memory.ident]).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    // The selector is then on no page that shows
    it('the runway list of APT 3 left by way of the diagram before the look-up has answered (#726)', async () => {
        const unit = await bootOnNaa();
        await unit.panel.selectPage('R', 'APT 3');
        await unit.panel.inner('R', 1);
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'N');
        unit.send(EVT_R_INNER_RIGHT); // O, which matches nothing
        unit.send(EVT_R_CURSOR);
        unit.send(EVT_R_INNER_LEFT);
        expect((unit.props.pageManager.getCurrentPage() as MainPage).getRightPage().currentPage).toBe(0); // Precondition: the diagram
        unit.send(EVT_R_OUTER_RIGHT);
        await vi.advanceTimersByTimeAsync(1000);
        expect(right()).toBe('VOR');
        expect(unit.props.memory.aptPage.ident).toBe('NAA');
        expect(unit.props.memory.aptPage.facility).not.toBeNull();
        expect(unit.errors).toEqual([]);
    });

    // The look-up is a search for the ident and then the waypoint itself
    it('the page left between the two answers of the look-up (#726)', async () => {
        const unit = await bootUnit({facilities: [vor('NAA', 47.2, 10.5), vor('OAA', 47.3, 10.5)], position: POSITION});
        await settle(unit);
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'N');
        const loader = unit.props.facilityLoader;
        const load = loader.getFacility.bind(loader) as (...args: unknown[]) => Promise<unknown>;
        let answer: () => void = () => undefined;
        const late = new Promise<void>(resolve => answer = resolve);
        const asked = vi.spyOn(loader, 'getFacility').mockImplementation((async (...args: unknown[]) => {
            const facility = await load(...args);
            await late;
            return facility;
        }) as never);
        unit.send(EVT_R_INNER_RIGHT); // O, which finds OAA
        await vi.advanceTimersByTimeAsync(300);
        expect(asked).toHaveBeenCalled(); // Precondition: the search has answered
        asked.mockRestore();
        unit.send(EVT_R_CURSOR);
        unit.send(EVT_R_OUTER_RIGHT);
        answer();
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.memory.vorPage.ident).toBe('NAA');
        expect(unit.errors).toEqual([]);
    });

    it('no DUP IDENT comes from a page that was left (#726)', async () => {
        const unit = await bootUnit({
            facilities: [vor('NAA', 47.2, 10.5), vor('O1', 46.0, 8.0, {region: 'LS'}), vor('O1', 49.0, 8.0, {region: 'ED'})], position: POSITION,
        });
        await settle(unit);
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'N');
        const seen = collectStatusMessages(unit);
        unit.send(EVT_R_INNER_RIGHT);
        unit.send(EVT_R_CURSOR);
        unit.send(EVT_R_OUTER_RIGHT);
        await vi.advanceTimersByTimeAsync(1000);
        expect(seen).not.toContain('DUP IDENT');
        expect(unit.props.memory.vorPage.ident).toBe('NAA');
    });

    it('the look-up of a page that is still shown counts, also with the cursor off', async () => {
        const unit = await bootOnNaa();
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.cursor('R');
        unit.send(EVT_R_INNER_RIGHT);
        unit.send(EVT_R_CURSOR);
        await vi.advanceTimersByTimeAsync(1000);
        expect(identRow()).toBe(' O         ');
    });
});
