import {afterEach, describe, expect, it, vi} from 'vitest';
import {flashLooks, mainPage, poweredUnitWithoutFix, scratchpad, START_UP_MS, pageId} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {PageProps} from '../../../src/pages/Page';
import {Set1Page} from '../../../src/pages/Set1Page';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {Vor1Page} from '../../../src/pages/VorPage';
import {Usr1Page} from '../../../src/pages/UsrPage';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {poweredUnit} from '../../harness/pages';
import {Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page} from '../../../src/pages/AptPage';
import {Apt7Page} from '../../../src/pages/Apt7Page';
import {Apt8Page} from '../../../src/pages/Apt8Page';
import {sidStarWorld} from '../../harness/sidStars';

const D = '\u00B0';
const ENT_PROMPT = '\uE010\uE011';
const LAST_VOR = 'KLN89.TEST.profile_1.lastVor';
const panelXml = (inner: string) => `<PlaneHTMLConfig><Instrument><Name>KLN89</Name>${inner}</Instrument></PlaneHTMLConfig>`;
/** A NAVDATA date range that ended before the harness's date */
const EXPIRED_RANGE = 'MAR19APR16/26';
const LAST_APT = 'KLN89.TEST.profile_1.lastApt';
/** The dot column of the page bar over VOR */
const VOR_BAR = 16;
/** SET 1's ident field: row 0, cells 16 to 20 */
const ROW = 0;
const FIELD = 16;

const BAE_VOR1 = [' BAE     116.40 ', 'BADGER          ', `   N 43${D}07.01'  `, `   W 88${D}17.06'  `];

afterEach(() => {
    vi.restoreAllMocks();
});

/**
 * A unit without a fix on the test database whose VOR page was last on VOR 2 with KLO, then at SET 1 with the cursor on
 * the ident; SET 5 at A
 */
async function set1Unit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnitWithoutFix({
        facilities: testDatabase(),
        storage: {[SET5_KEY]: 'A', [LAST_VOR]: icaoV2(testFacility('KLO', 'V'))},
        ...options,
    });
    const unit = booted.unit;
    await showPage(unit, 'VOR', 2);
    await unit.ticks();
    expect(pageRows(unit)[0]).toBe(' KLO            ');
    await showPage(unit, 'SET', 1);
    unit.panel.crsr();
    await unit.ticks();
    return booted;
}

/** Types the ident into SET 1's field and presses ENT */
async function enterIdent(unit: HeadlessUnit, ident: string): Promise<void> {
    await typeIdent(unit, ident, ROW, FIELD);
    unit.panel.ent();
    await unit.ticks();
}

/** The cells the cursor underlines on the lit tick: `r<row> <first>-<last>` */
async function cursorCells(unit: HeadlessUnit): Promise<string[]> {
    const lit = (await flashLooks(unit)).lit;
    const runs: string[] = [];
    lit.forEach((row, index) => {
        for (const match of row.matchAll(/U+/g)) {
            runs.push(`r${index} ${match.index}-${match.index! + match[0].length - 1}`);
        }
    });
    return runs;
}

/** Runs the start-up after a power-on by the knob and closes its pages with ENT */
async function toFrame(unit: HeadlessUnit): Promise<void> {
    await unit.advance(START_UP_MS);
    for (let page = 0; page < 3; page++) {
        unit.panel.ent();
        await unit.ticks();
    }
}

describe('the approval of a waypoint', () => {
    it('shows VOR 1 of the waypoint, its ident in reverse video flashing as a block, and Ent, though VOR was on VOR 2', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BAE');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(BAE_VOR1);
        expect(looks.text[3].substring(0, 6)).toBe('VOR 1 ');
        expect(looks.lit[0].substring(7, 12)).toBe('.III.');
        expect(looks.dark[0].substring(7, 12)).toBe('.BBB.');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect([looks.lit[2].substring(0, 2), looks.dark[2].substring(0, 2)]).toEqual(['..', 'BB']);
        //Nothing else flashes or is underlined
        expect(looks.lit.map(row => row.replace(/I/g, '.'))).toEqual(Array(4).fill('.'.repeat(23)));
        expect(unit.screen.pageBarColumn()).toBe(VOR_BAR);
        expect(unit.errors).toEqual([]);
    });

    it('gives the waypoint to SET 1 at ENT, and Ok? gives its position to the receiver; the VOR page keeps KLO', async () => {
        const {unit, props} = await set1Unit();
        const initialize = vi.spyOn(props.gps, 'initializePosition');
        await enterIdent(unit, 'BAE');
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(pageRows(unit)).toEqual(['INIT POS:BAE    ', BAE_VOR1[2], BAE_VOR1[3], '           Ok?  ']);
        expect(await cursorCells(unit)).toEqual(['r3 18-20']);
        expect(initialize).not.toHaveBeenCalled();
        unit.panel.ent();
        await unit.ticks();
        const bae = testFacility('BAE', 'V');
        expect(initialize).toHaveBeenCalledWith(bae.lat, bae.lon);
        expect(pageRows(unit)[0]).toBe('INIT POS:       ');
        expect(pageId(unit)).toBe('SET 1 ');
        unit.panel.outer(-8); // SET to VOR
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLO            ');
        expect(pageId(unit)).toBe('VOR 2 ');
        expect(unit.errors).toEqual([]);
    });

    it('returns to SET 1 with the old ident and the cursor on it at CLR', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BAE');
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(pageRows(unit)[0]).toBe('INIT POS:       ');
        expect(await cursorCells(unit)).toEqual(['r0 16-20']);
        //With an approved ident, CLR on the next approval brings that one back
        await enterIdent(unit, 'BAE');
        unit.panel.ent();
        await unit.ticks();
        unit.panel.outer(-3);
        await enterIdent(unit, 'ADAME');
        expect(pageId(unit)).toBe('INT 1 ');
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit).slice(0, 3)).toEqual(['INIT POS:BAE    ', BAE_VOR1[2], BAE_VOR1[3]]);
        expect(await cursorCells(unit)).toEqual(['r0 16-20']);
    });

    it('turns to VOR 2 of the waypoint with the inner knob, and the approval stays', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BAE');
        unit.panel.inner(1);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual([
            ' BAE            ', `Mag Var  E  2${D}  `, '                ', expect.stringMatching(/^>/)]);
        expect(looks.text[3].substring(0, 6)).toBe('VOR 2 ');
        expect(looks.dark[0].substring(7, 12)).toBe('.BBB.');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('VOR 1 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('VOR 2 ');
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('INIT POS:BAE    ');
        expect(unit.errors).toEqual([]);
    });

    it('ends the approval with the outer knob on the next page type, and the waypoint becomes VOR\'s', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BAE');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('NDB 1 ');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.storage()[LAST_VOR]).toBe(icaoV2(testFacility('BAE', 'V')));
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('VOR 2 ');
        expect(pageRows(unit)[0]).toBe(' BAE            ');
        //SET 1 forgot the entry
        await showPage(unit, 'SET', 1);
        expect(pageRows(unit)[0]).toBe('INIT POS:       ');
        expect(unit.errors).toEqual([]);
    });

    //The KLN 89 trainer, 2026-12-29: however the approval ends. The tests around it pin the VOR 2 of today
    it.fails('leaves the type on the page the approval was on, not on the one it was left on before (#692)', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BAE');
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('VOR 1 ');
    });

    it('counts the outer knob counter-clockwise from the approval\'s type too', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ADAME');
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('NDB 1 ');
    });

    it('leaves the unit on the page shown as a page of the tree with the cursor on its ident at CRSR', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BAE');
        unit.panel.crsr();
        await unit.ticks();
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(Vor1Page);
        expect((page as Vor1Page).isApproval()).toBe(false);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(BAE_VOR1);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(looks.lit[0].substring(7, 12)).toBe('.U...');
        expect(looks.dark[0].substring(7, 12)).toBe('.u...');
        unit.panel.crsr();
        unit.panel.inner(1); //to VOR 2, the type's page of the tree
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE            ');
        expect(unit.errors).toEqual([]);
    });

    it('leaves the unit on APT 1 at CRSR during the approval of an airport, the airport current', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'KLIT');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.crsr();
        await unit.ticks();
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(Apt1Page);
        expect((page as Apt1Page).isApproval()).toBe(false);
        expect(pageRows(unit)[0]).toBe(' KLIT      260ft');
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        const looks = await flashLooks(unit);
        expect(looks.lit[0].substring(7, 13)).toBe('.U....');
        expect(unit.storage()[LAST_APT]).toBe(icaoV2(testFacility('KLIT', 'A')));
        expect(unit.errors).toEqual([]);
    });

    it('leaves the unit on VOR 2 at CRSR when the inner knob turned the approval there', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BAE');
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(WaypointConfirmPage);
        expect(pageRows(unit)[0]).toBe(' BAE            ');
        expect(pageRows(unit)[1]).toBe(`Mag Var  E  2${D}  `);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        expect((await flashLooks(unit)).lit[0].substring(7, 12)).toBe('.U...');
    });

    it('does nothing with the pulled inner knob: the approval and its waypoint stay', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BAE');
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        unit.panel.pushScan();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(pageRows(unit)).toEqual(BAE_VOR1);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('INIT POS:BAE    ');
        expect(unit.errors).toEqual([]);
    });

    it('approves an NDB on NDB 1 and an intersection on INT 1', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'AIG');
        expect(pageRows(unit)[0]).toBe(' AIG        347 ');
        expect(pageId(unit)).toBe('NDB 1 ');
        expect(unit.screen.mask()[0].substring(7, 12)).toMatch(/^\.(III|BBB)\.$/);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('INIT POS:AIG    ');
        unit.panel.outer(-3);
        await enterIdent(unit, 'ADAME');
        expect(pageRows(unit).slice(0, 3)).toEqual([' ADAME          ', `   N 47${D}43.20'  `, `   E  8${D}24.00'  `]);
        expect(pageId(unit)).toBe('INT 1 ');
        expect(unit.screen.mask()[0].substring(7, 14)).toMatch(/^\.(IIIII|BBBBB)\.$/);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit).slice(0, 3)).toEqual(['INIT POS:ADAME  ', `   N 47${D}43.20'  `, `   E  8${D}24.00'  `]);
        expect(unit.errors).toEqual([]);
    });

    it('approves an airport on APT 1, its ident in the four cells of the field, and turns to APT 2', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'KAIG');
        const looks = await flashLooks(unit);
        expect(looks.text[0].substring(7)).toBe(' KAIG        0ft');
        expect(looks.text[3].substring(0, 6)).toBe('APT 1 ');
        expect(looks.lit[0].substring(7, 13)).toBe('.IIII.');
        expect(looks.dark[0].substring(7, 13)).toBe('.BBBB.');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 2 ');
        expect(pageRows(unit)[0]).toBe(' KAIG           ');
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit).slice(0, 3)).toEqual(['INIT POS:KAIG   ', `   N 45${D}09.00'  `, `   W 89${D}06.60'  `]);
        expect(unit.errors).toEqual([]);
    });

    it('shows the waypoint of the first row of the Duplicate Waypoint page, the nearest, at ENT there', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BZ');
        unit.panel.ent(); //Row 1 of the Duplicate Waypoint page
        await unit.ticks();
        //The NDB BZ of LS is nearer to HOME than the one of ED and the VOR BZ
        expect(pageRows(unit)[0]).toBe(' BZ         330 ');
        expect(pageId(unit)).toBe('NDB 1 ');
        unit.panel.clr();
        await unit.ticks();
        //Near the NDB BZ of ED
        const near = await set1Unit({position: {lat: 48.5, lon: 10.1}});
        await enterIdent(near.unit, 'BZ');
        near.unit.panel.ent();
        await near.unit.ticks();
        expect(pageRows(near.unit)[0]).toBe(' BZ         392 ');
    });

    it('leaves nothing of an approval after a power cycle (review focus 2)', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'BAE');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.power();
        unit.panel.power();
        await toFrame(unit);
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(WaypointConfirmPage);
        expect(pageId(unit)).toBe('NAV 1 ');
        await showPage(unit, 'SET', 1);
        expect(pageRows(unit)[0]).toBe('INIT POS:       ');
        await showPage(unit, 'VOR', 2);
        expect(pageRows(unit)[0]).toBe(' KLO            ');
        expect(unit.errors).toEqual([]);
    });

    it('leaves the type\'s own page alone at CLR and at ENT after the inner knob', async () => {
        const klo = icaoV2(testFacility('KLO', 'V'));
        for (const exit of ['CLR', 'ENT']) {
            const {unit} = await set1Unit();
            await enterIdent(unit, 'BAE');
            if (exit === 'CLR') {
                unit.panel.clr();
            } else {
                unit.panel.inner(1);
                await unit.ticks();
                unit.panel.ent();
            }
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
            expect(unit.storage()[LAST_VOR]).toBe(klo);
            unit.panel.crsr();
            unit.panel.outer(-8); // SET to VOR
            await unit.ticks();
            expect(pageId(unit)).toBe('VOR 2 ');
            expect(pageRows(unit)[0]).toBe(' KLO            ');
        }
    });
});

describe('the approval of an airport shows its APT pages', () => {
    const PAGES = [Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page];
    const BLANK = ' '.repeat(16);
    /** The sub-pages of ZBAA's APT 4 and APT 5, as the APT pages show them (AptPage.test.ts) */
    const ZBAA_RUNWAYS = [
        [' ZBAA    18L/36R', '13000ft  HRD LPC', '         18 /36 ', '12467ft  HRD L  '],
        [' ZBAA    09R/27L', '10141ft  HRD LPT', '         04 /22 ', ' 8000ft  TRF    '],
        [' ZBAA    14 /32 ', ' 7500ft  GRV L  ', '         10 /28 ', ' 2500ft         '],
        [' ZBAA    12 /30 ', '  600ft  DRT    ', BLANK, BLANK],
    ];
    const ZBAA_FREQUENCIES = [
        [' ZBAA           ', 'ATIS   127.60   ', 'AFIS   122.80   ', 'GRND   121.70   '],
        [' ZBAA           ', 'TWR    118.50   ', 'CLR    121.95   ', 'APR    120.30   '],
        [' ZBAA           ', 'RDO    8867     ', BLANK, BLANK],
    ];

    /** Turns the inner knob clockwise until the page id shows the page's number, on its first sub-page */
    async function turnTo(unit: HeadlessUnit, number: number): Promise<void> {
        for (let clicks = 0; pageId(unit)[4] !== String(number); clicks++) {
            expect(clicks).toBeLessThan(12);
            unit.panel.inner(1);
            await unit.ticks();
        }
    }

    it('approves an airport typed on SET 1 on APT 1 with its ident in reverse video', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ZBAA');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        const looks = await flashLooks(unit);
        expect(looks.text[0].substring(7, 13)).toBe(' ZBAA ');
        expect(looks.text[3].substring(0, 6)).toBe('APT 1 ');
        expect(looks.lit[0].substring(7, 13)).toBe('.IIII.');
        expect(looks.dark[0].substring(7, 13)).toBe('.BBBB.');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(unit.errors).toEqual([]);
    });

    //The KLN 89 trainer, 2026-12-29 (#638, #691)
    it('walks APT 1 to 8 with all their sub-pages and back to APT 1 with the inner knob, each showing the approved airport', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ZBAA');
        const ids: string[] = [];
        for (let i = 0; i < 13; i++) {
            ids.push(pageId(unit));
            expect(pageRows(unit)[0].substring(1, 5)).toBe('ZBAA');
            expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
            unit.panel.inner(1);
            await unit.ticks();
        }
        expect(ids).toEqual([
            'APT 1 ', 'APT 2 ', 'APT 3 ', 'APT+4 ', 'APT+4 ', 'APT+4 ', 'APT+4 ', 'APT+5 ', 'APT+5 ', 'APT+5 ', 'APT 6 ',
            'APT 7 ', 'APT 8 ',
        ]);
        expect(pageId(unit)).toBe('APT 1 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 8 ');
        expect(unit.errors).toEqual([]);
    });

    it('steps through the sub-pages of APT 4 and APT 5 in their order clockwise, and from the last to the first counter-clockwise (the KLN 89 trainer, 2026-12-29, #638)', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ZBAA');
        await turnTo(unit, 4);
        const subPages = [...ZBAA_RUNWAYS, ...ZBAA_FREQUENCIES];
        const clockwise: string[][] = [];
        for (let i = 0; i < subPages.length; i++) {
            clockwise.push(pageRows(unit));
            unit.panel.inner(1);
            await unit.ticks();
        }
        expect(clockwise).toEqual(subPages);
        expect(pageId(unit)).toBe('APT 6 ');
        const back: string[][] = [];
        for (let i = 0; i < subPages.length; i++) {
            unit.panel.inner(-1);
            await unit.ticks();
            back.push(pageRows(unit));
        }
        expect(back).toEqual([...subPages].reverse());
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 3 ');
        expect(unit.errors).toEqual([]);
    });

    it('takes every click of a fast turn, also between two display ticks', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ZBAA');
        unit.panel.inner(8); // APT 2, APT 3, the four of APT 4, the first two of APT 5
        await unit.ticks();
        expect(pageId(unit)).toBe('APT+5 ');
        expect(pageRows(unit)).toEqual(ZBAA_FREQUENCIES[1]);
        unit.panel.inner(-2);
        await unit.ticks();
        expect(pageId(unit)).toBe('APT+4 ');
        expect(pageRows(unit)).toEqual(ZBAA_RUNWAYS[3]);
        expect(unit.errors).toEqual([]);
    });

    it('shows an airport with one sub-page on APT 4 without +', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ZSSS');
        for (let i = 0; i < 3; i++) {
            unit.panel.inner(1);
            await unit.ticks();
        }
        expect(pageId(unit)).toBe('APT 4 ');
        expect(pageRows(unit)[0]).toBe(' ZSSS    14 /32 ');
    });

    it.each([4, 5, 6])('leaves the unit on the APT %i of the tree, first sub-page, with the airport current at CRSR', async number => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ZBAA');
        await turnTo(unit, number);
        unit.panel.crsr();
        await unit.ticks();
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(PAGES[number - 1]);
        expect(page).not.toBeInstanceOf(WaypointConfirmPage);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        expect(pageRows(unit)[0].substring(1, 5)).toBe('ZBAA');
        if (number === 4) {
            expect(pageRows(unit)).toEqual(ZBAA_RUNWAYS[0]);
        } else if (number === 5) {
            expect(pageRows(unit)).toEqual(ZBAA_FREQUENCIES[0]);
        }
        expect((await flashLooks(unit)).lit[0].substring(7, 13)).toBe('.U....');
        expect(unit.storage()[LAST_APT]).toBe(icaoV2(testFacility('ZBAA', 'A')));
        expect(unit.errors).toEqual([]);
    });

    it.each([
        [4, 1, ZBAA_RUNWAYS[1], ZBAA_RUNWAYS[2]],
        [5, 2, ZBAA_FREQUENCIES[2], [' ZBAA           ', '  [Remarks]     ', BLANK, BLANK]],
    ])('stays on the sub-page of APT %i shown at CRSR, and the inner knob goes on from there (the KLN 89 trainer, 2026-12-29, #638)', async (number, clicks, shown, next) => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ZBAA');
        await turnTo(unit, number);
        unit.panel.inner(clicks);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(shown);
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(PAGES[number - 1]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        expect(pageRows(unit)).toEqual(shown);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe(`APT+${number} `);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(next);
        expect(unit.errors).toEqual([]);
    });

    it('takes no input on a remark line of APT 6 in the approval: the cursor is off, and CRSR ends the approval with the cursor on the ident', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ZBAA');
        await turnTo(unit, 6);
        expect(pageId(unit)).toBe('APT 6 ');
        const before = pageRows(unit);
        unit.panel.keyboard();
        unit.panel.type('no fuel');
        await unit.ticks();
        expect(pageRows(unit)).toEqual(before);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(Object.keys(unit.storage()).filter(key => /remark/i.test(key))).toEqual([]);
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt6Page);
        expect(pageRows(unit)[0].substring(1, 5)).toBe('ZBAA');
        expect(pageRows(unit).slice(1)).toEqual(before.slice(1));
        expect((await flashLooks(unit)).lit[0].substring(7, 13)).toBe('.U....');
        expect(unit.errors).toEqual([]);
    });

    it('gives ZSSS to SET 1 at ENT from APT 5, and CLR from APT 3 drops it', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'ZSSS');
        for (let i = 0; i < 4; i++) {
            unit.panel.inner(1);
            await unit.ticks();
        }
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(pageRows(unit)[0]).toBe('INIT POS:ZSSS   ');
        const second = await set1Unit();
        await enterIdent(second.unit, 'ZBAA');
        second.unit.panel.inner(2);
        await second.unit.ticks();
        second.unit.panel.clr();
        await second.unit.ticks();
        expect(mainPage(second.unit).getPage()).toBeInstanceOf(Set1Page);
        expect(pageRows(second.unit)[0]).toBe('INIT POS:       ');
        expect(second.unit.errors).toEqual([]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the approval of a user waypoint shows its USR pages', () => {
    const ZQA = {lat: 47 + 10 / 60, lon: 8 + 20 / 60};
    const REF_ROW = 1;
    const REF_COLUMN = 16;

    /** INT 2 of BADAN with the cursor on Ref, and the user waypoint ZQA stored */
    async function refUnit(): Promise<HeadlessUnit> {
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            storage: {'KLN89.TEST.profile_1.lastInt': icaoV2(testFacility('BADAN', 'W')), [SET5_KEY]: 'A'},
        });
        addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
        await showPage(unit, 'INT', 2);
        await unit.ticks(2);
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        await typeIdent(unit, 'ZQA', REF_ROW, REF_COLUMN);
        unit.panel.ent();
        await unit.ticks(2);
        return unit;
    }

    it('a user waypoint is approved on USR 1 to 3', async () => {
        const unit = await refUnit();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        const looks = await flashLooks(unit);
        expect(looks.text[0].substring(7, 12)).toBe(' ZQA ');
        expect(looks.text[3].substring(0, 6)).toBe('USR 1 ');
        expect(looks.lit[0].substring(7, 13)).toBe('.IIIII');
        expect(looks.dark[0].substring(7, 13)).toBe('.BBBBB');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        for (const id of ['USR 2 ', 'USR 3 ', 'USR 1 ']) {
            unit.panel.inner(1);
            await unit.ticks(2);
            expect(pageId(unit)).toBe(id);
            expect(pageRows(unit)[0]).toBe(' ZQA            ');
        }
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(pageId(unit)).toBe('USR 3 ');
        unit.panel.ent();
        await unit.ticks(2);
        expect(pageRows(unit)[1]).toBe(' Ref:    ZQA    ');
        expect(unit.errors).toEqual([]);
    });

    it("the approval's USR 2 shows the nearest VOR", async () => {
        const unit = await refUnit();
        unit.panel.inner(1);
        await unit.ticks(3);
        expect(pageId(unit)).toBe('USR 2 ');
        expect(pageRows(unit)).toEqual([' ZQA            ', ' Ref:    KLO    ', ` Rad:   203.4${D}  `, ' Dis:   19.5nm  ']);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR on the approval leaves the unit on the USR page of the waypoint with the cursor on its ident', async () => {
        const unit = await refUnit();
        unit.panel.crsr();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit)[0]).toBe(' ZQA            ');
        expect(await cursorCells(unit)).toEqual(['r0 8-8']);
        expect(unit.errors).toEqual([]);
    });
});

//The KLN 89 trainer, 2026-12-29: KAUW of a modified data base with a SID and STARs, KMSN and KORD without
describe('the approval of an airport shows its procedures on APT 7 and APT 8 (#691)', () => {
    const BLANK = ' '.repeat(16);
    const KUGN_SIDS = [' KUGN      SID  ', ' 1 KENOS3       ', ' 2 UGN7         ', BLANK];
    const KUGN_STARS = [' KUGN      STAR ', ' 1 UGN2         ', BLANK, BLANK];
    const KUGN_APPROACHES = [' KUGN      IAP  ', ' 1 NDB   23     ', ' 2 RNAV  05     ', BLANK];
    const NO_MARK = '.'.repeat(16);

    /** SET 1 with the airport's approval shown; KUGN has SIDs, a STAR and approaches, KNOA nothing */
    async function approval(ident: string, options: BootOptions = {}): Promise<HeadlessUnit> {
        const world = sidStarWorld();
        const {unit} = await set1Unit({facilities: [...testDatabase(), world.kugn, world.knoa], ...options});
        await enterIdent(unit, ident);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        return unit;
    }

    async function inner(unit: HeadlessUnit, clicks: number): Promise<void> {
        unit.panel.inner(clicks);
        await unit.ticks();
    }

    /** The marks of the page area on the lit tick: I reverse video, U the cursor's underline */
    async function marks(unit: HeadlessUnit): Promise<string[]> {
        return (await flashLooks(unit)).lit.map(row => row.substring(7));
    }

    it('counter-clockwise from APT 1: the approaches, the STARs, the SIDs and APT 6, and back the same way', async () => {
        const unit = await approval('KUGN');
        const pages: [string, string[]][] = [['APT 8 ', KUGN_APPROACHES], ['APT+7 ', KUGN_STARS], ['APT+7 ', KUGN_SIDS]];
        for (const [id, rows] of pages) {
            await inner(unit, -1);
            expect(pageId(unit)).toBe(id);
            expect(pageRows(unit)).toEqual(rows);
            //The approval's look: the ident in reverse video, no cursor
            expect(await marks(unit)).toEqual(['.IIII...........', NO_MARK, NO_MARK, NO_MARK]);
        }
        await inner(unit, -1);
        expect(pageId(unit)).toBe('APT 6 ');
        for (const [id, rows] of [...pages].reverse()) {
            await inner(unit, 1);
            expect(pageId(unit)).toBe(id);
            expect(pageRows(unit)).toEqual(rows);
        }
        await inner(unit, 1);
        expect(pageId(unit)).toBe('APT 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('says that an airport has no procedures', async () => {
        const unit = await approval('KNOA');
        await inner(unit, -1);
        expect(pageRows(unit)).toEqual([' KNOA      IAP  ', '   No Approach  ', '  In Data Base  ', 'For This Airport']);
        await inner(unit, -1);
        expect(pageId(unit)).toBe('APT 7 ');
        expect(pageRows(unit)).toEqual([' KNOA           ', '   No SID/STAR  ', '  In Data Base  ', 'For This Airport']);
    });

    it.each(['EnRoute', 'VFR'])('has no APT 8 on a unit approved for %s, as the APT pages', async approvalLevel => {
        const world = sidStarWorld();
        const unit = await approval('KUGN', {
            facilities: [...testDatabase(), world.kugn], panelXml: panelXml(`<Approval>${approvalLevel}</Approval>`),
        });
        await inner(unit, -1);
        expect(pageId(unit)).toBe('APT+7 ');
        expect(pageRows(unit)).toEqual(KUGN_STARS);
        await inner(unit, 1);
        expect(pageId(unit)).toBe('APT 1 ');
    });

    it.each([['APT 8', -1], ['the STARs of APT 7', -2], ['the SIDs of APT 7', -3]])('approves the airport with ENT on %s and starts no selection', async (_, clicks) => {
        const unit = await approval('KUGN');
        await inner(unit, clicks);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(pageRows(unit)[0]).toBe('INIT POS:KUGN   ');
        expect(unit.errors).toEqual([]);
    });

    it.each([['APT 8', -1], ['APT 7', -2]])('drops the airport with CLR on %s', async (_, clicks) => {
        const unit = await approval('KUGN');
        await inner(unit, clicks);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set1Page);
        expect(pageRows(unit)[0]).toBe('INIT POS:       ');
        expect(unit.errors).toEqual([]);
    });

    it.each([
        ['APT 8', -1, KUGN_APPROACHES, '...UUUUUUUUU....', Apt8Page],
        ['the STARs of APT 7', -2, KUGN_STARS, '...UUUUUU.......', Apt7Page],
        ['the SIDs of APT 7', -3, KUGN_SIDS, '...UUUUUU.......', Apt7Page],
    ])('ends the approval at CRSR on %s with the cursor on the first procedure, with D Base / Expire while the data base is not current', async (_, clicks, rows, cursor, type) => {
        for (const navdataRange of [EXPIRED_RANGE, undefined]) {
            const unit = await approval('KUGN', navdataRange === undefined ? {} : {navdataRange});
            await inner(unit, clicks);
            unit.panel.crsr();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(type);
            expect(pageRows(unit)).toEqual(rows);
            if (navdataRange === undefined) {
                expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
            } else {
                expect(scratchpad(unit)).toEqual(['D Base', 'Expire']);
            }
            expect(await marks(unit)).toEqual([NO_MARK, cursor, NO_MARK, NO_MARK]);
            expect(unit.errors).toEqual([]);
        }
    });

    it('puts the cursor on the ident at CRSR for an airport without procedures', async () => {
        const unit = await approval('KNOA', {navdataRange: EXPIRED_RANGE});
        await inner(unit, -2);
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        expect(scratchpad(unit)).toEqual(['D Base', 'Expire']);
        expect((await marks(unit))[0]).toBe('.U..............');
    });
});
