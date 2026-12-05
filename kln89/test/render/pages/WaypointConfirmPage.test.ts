import {afterEach, describe, expect, it, vi} from 'vitest';
import {flashLooks, mainPage, poweredUnitWithoutFix, START_UP_MS} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {PageProps} from '../../../src/pages/Page';
import {Set1Page} from '../../../src/pages/Set1Page';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {Vor1Page} from '../../../src/pages/VorPage';

const D = '\u00B0';
const ENT_PROMPT = '\uE010\uE011';
const LAST_VOR = 'KLN89B.TEST.profile_1.lastVor';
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

function pageId(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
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

    it('approves an airport on the placeholder of APT 1, its ident in the four cells of the field', async () => {
        const {unit} = await set1Unit();
        await enterIdent(unit, 'KAIG');
        const looks = await flashLooks(unit);
        expect(looks.text[0].substring(7)).toBe(' KAIG           ');
        expect(looks.text[3].substring(0, 6)).toBe('APT 1 ');
        expect(looks.lit[0].substring(7, 13)).toBe('.IIII.');
        expect(looks.dark[0].substring(7, 13)).toBe('.BBBB.');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        unit.panel.inner(1); //no other page
        await unit.ticks();
        expect(pageId(unit)).toBe('APT 1 ');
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
