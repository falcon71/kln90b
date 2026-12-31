import {describe, expect, it} from 'vitest';
import {ICAO, VorFacility} from '@microsoft/msfs-sdk';
import {COVERS, flashLooks, powerCycleToFrame, poweredUnit, showTestPage, pageId} from '../../harness/pages';
import {Vor1Page} from '../../../src/pages/VorPage';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {GatedFacilityClient, icaoV2} from '../../harness/GatedFacilityClient';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';

const D = '\u00B0';
const LAST_VOR = 'KLN89.TEST.profile_1.lastVor';

/** VOR 1 without a waypoint, after the ident's cells: the frequency, the name and the position dashed */
const DASHED_VOR1 = ['---.-- ', '-'.repeat(14) + '  ', `   - --${D}--.--'  `, `   ----${D}--.--'  `];

/** A powered unit on the test database that shows VOR 1, or the page given, with the VOR given saved as the last one */
async function vorUnit(last: string | null = null, number: 1 | 2 = 1, options: BootOptions = {}): Promise<HeadlessUnit> {
    const storage = last === null ? {} : {[LAST_VOR]: icaoV2(testFacility(last, 'V'))};
    const {unit} = await poweredUnit({facilities: testDatabase(), storage, ...options});
    await showPage(unit, 'VOR', number);
    await unit.ticks();
    return unit;
}

/** The ident in cells 8 to 10 */
function ident(unit: HeadlessUnit): string {
    return pageRows(unit)[0].substring(1, 4);
}

/**
 * Turns the inner knob, pulled or not as it is, by single clicks with two display ticks between: slower than the scan's
 * speed-up
 */
async function slowClicks(unit: HeadlessUnit, clicks: number): Promise<void> {
    for (let i = 0; i < Math.abs(clicks); i++) {
        unit.panel.inner(Math.sign(clicks));
        await unit.ticks(2);
    }
}

describe('VOR 1', () => {
    it('shows the first entry of the list on empty settings', async () => {
        const unit = await vorUnit();
        expect(pageRows(unit)).toEqual([
            ' BAE     116.40 ',
            'BADGER          ',
            `   N 43${D}07.01'  `,
            `   W 88${D}17.06'  `,
        ]);
        expect(pageId(unit)).toBe('VOR 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows a VOR east of Greenwich with its frequency', async () => {
        const unit = await vorUnit('KLO');
        expect(pageRows(unit)).toEqual([
            ' KLO     114.85 ',
            'KLOTEN          ',
            `   N 47${D}27.42'  `,
            `   E  8${D}32.73'  `,
        ]);
    });

    it('puts the cursor on cell 8 and stops on the three cells of the ident and on Leg before them', async () => {
        const unit = await vorUnit();
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.lit[0]).toBe('.......' + '.U..............');
        expect(looks.dark[0]).toBe('.......' + '.u..............');
        expect(pageId(unit)).toBe('*CRSR*');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('..U.............');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('...U............');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('...U............');
        expect(pageMask(unit).slice(1)).toEqual(['.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
        unit.panel.outer(-2);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.U..............');
        // Counter-clockwise from the first cell to Leg, the mode field of the frame, which stops it (session 13, 8.3)
        unit.panel.outer(-2);
        const onLeg = await flashLooks(unit);
        expect(onLeg.lit[0]).toBe('.'.repeat(23));
        expect(onLeg.lit[2].substring(3, 6)).toBe('UUU');
    });

    it('does nothing on ENT and shows no Ent prompt', async () => {
        const unit = await vorUnit();
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.ent();
        const looks = await flashLooks(unit);
        expect(looks.text[2].substring(0, 2)).toBe('  ');
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        expect(looks.lit[0]).toBe('.......' + '.U..............');
        expect(unit.errors).toEqual([]);
    });

    it('steps the first cell from the character shown, dashes the page without a match and comes back', async () => {
        const unit = await vorUnit();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' C       ' + DASHED_VOR1[0], ...DASHED_VOR1.slice(1)]);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        expect(pageRows(unit)[1]).toBe('BADGER          ');
        expect(unit.errors).toEqual([]);
    });

    it('fills the cells after the cursor from the next character with a match, and searches nothing on the blank', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await showPage(unit, 'VOR', 1);
        const searched: string[] = [];
        const search = props.facilityLoader.searchByIdentWithIcaoStructs.bind(props.facilityLoader);
        props.facilityLoader.searchByIdentWithIcaoStructs = (filter, prefix, max) => {
            searched.push(prefix);
            return search(filter, prefix, max);
        };
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(ident(unit)).toBe('BB ');
        expect(pageRows(unit)[1]).toBe('-'.repeat(14) + '  ');
        unit.panel.inner(24); //C to Z
        await unit.ticks();
        expect(pageRows(unit)).toEqual([
            ' BZ      112.50 ',
            'BOLZANO         ',
            `   N 46${D}27.60'  `,
            `   E 11${D}19.80'  `,
        ]);
        unit.panel.inner(10); //0 to 9
        await unit.ticks();
        expect(ident(unit)).toBe('B9 ');
        searched.length = 0;
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' B       ' + DASHED_VOR1[0], ...DASHED_VOR1.slice(1)]);
        expect(searched).toEqual([]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        expect(searched).toEqual(['BA', 'BAE']); //the prefix, then the look-up of BAE's duplicates
        expect(unit.errors).toEqual([]);
    });

    it('never fills in the localizer or the TACAN', async () => {
        const unit = await vorUnit();
        unit.panel.crsr();
        unit.panel.inner(7); //B to I: only the localizer ILS starts with it
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' I       ---.-- ');
        unit.panel.inner(11); //I to T: the TACAN TAC sorts before TRA
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' TRA     114.30 ');
    });

    it('keeps an ident without a match after CRSR, and shows the last VOR again after the other page', async () => {
        const unit = await vorUnit();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' C       ---.-- ');
        expect(pageId(unit)).toBe('VOR 1 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE            ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
    });
});

// The KLN 89 trainer, 2026-12-31 (report-overlay-pages.md, 1.1 and 1.6), #715: a page over a waypoint page ends an ident without
// a match, as leaving the page does; the page, the cursor and its cell stay
describe('an ident without a match under another page (#715)', () => {
    const NUMBERS = [1, 2] as const;
    const KLO_ROW = {1: ' KLO     114.85 ', 2: ' KLO            '};
    const TRA_ROW = {1: ' TRA     114.30 ', 2: ' TRA            '};

    /** The unit's screen in the lit and the dark tick of the flash */
    type Looks = Awaited<ReturnType<typeof flashLooks>>;

    /**
     * VOR 1 or 2 with KLO and KM typed over it, which no VOR has: the second cell clicked once
     * @returns the unit, and what the screen showed with KLO and the cursor in the same place
     */
    async function kmUnit(number: 1 | 2, cursor: boolean): Promise<{ unit: HeadlessUnit, before: Looks }> {
        const unit = await vorUnit('KLO', number);
        const off = await flashLooks(unit);
        unit.panel.crsr();
        unit.panel.outer(1);
        const on = await flashLooks(unit);
        unit.panel.inner(1);
        await unit.ticks();
        if (!cursor) {
            unit.panel.crsr();
            await unit.ticks();
        }
        expect(ident(unit)).toBe('KM ');
        return {unit, before: cursor ? on : off};
    }

    it.each(COVERS.flatMap(c => NUMBERS.flatMap(number => [true, false].map(cursor => ({...c, number, cursor})))))(
        '$name brings back KLO on VOR $number (cursor on: $cursor)', async ({cover, number, cursor}) => {
            const {unit, before} = await kmUnit(number, cursor);
            await cover(unit);
            expect(pageRows(unit)[0]).toBe(KLO_ROW[number]);
            expect(pageMask(unit)[0]).toBe(cursor ? '..U.............' : '.'.repeat(16));
            expect(await flashLooks(unit)).toEqual(before);
            expect(unit.errors).toEqual([]);
        });

    it.each(COVERS.flatMap(c => NUMBERS.map(number => ({...c, number}))))(
        '$name brings back the last VOR matched while typing, not the one before the entry (VOR $number)', async ({cover, number}) => {
            const unit = await vorUnit('KLO', number);
            unit.panel.crsr();
            unit.panel.inner(9); //K to T
            await unit.ticks();
            expect(pageRows(unit)[0]).toBe(TRA_ROW[number]);
            const before = await flashLooks(unit);
            unit.panel.inner(1); //U, no VOR
            await unit.ticks();
            expect(ident(unit)).toBe('U  ');
            await cover(unit);
            expect(pageRows(unit)[0]).toBe(TRA_ROW[number]);
            expect(await flashLooks(unit)).toEqual(before);
            expect(unit.storage()[LAST_VOR]).toBe(icaoV2(testFacility('TRA', 'V')));
            expect(unit.errors).toEqual([]);
        });

    it('D-> offers the VOR brought back', async () => {
        const {unit} = await kmUnit(1, false);
        unit.panel.directTo();
        await unit.ticks();
        expect(unit.screen.text()[2].substring(11, 16)).toBe('KLO  ');
    });

    it('the inner knob on the message page changes the character of the ident brought back', async () => {
        const {unit} = await kmUnit(1, true);
        unit.panel.msg();
        await unit.ticks();
        unit.panel.inner(-1); //L to K; from the M typed it would be L, and KLO
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KK      ---.-- ');
        expect(pageMask(unit)[0]).toBe('..U.............');
    });

    it.each([true, false])('CRSR on the message page toggles the cursor over the ident brought back (it was on: %s)', async cursor => {
        const {unit} = await kmUnit(1, cursor);
        unit.panel.msg();
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLO     114.85 ');
        expect(pageMask(unit)[0]).toBe(cursor ? '.'.repeat(16) : '.U..............');
    });

    it('OBS covers nothing and leaves the ident', async () => {
        const {unit} = await kmUnit(1, true);
        unit.panel.obs();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KM      ---.-- ');
        unit.panel.obs();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KM      ---.-- ');
    });

    it.each(COVERS)('$name leaves an ident typed before any VOR was shown: there is nothing to bring back', async ({cover}) => {
        const {unit} = await poweredUnit({facilities: testDatabase().filter(f => f.icaoStruct.type !== 'V')});
        await showPage(unit, 'VOR', 1);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(ident(unit)).toBe('A  ');
        await cover(unit);
        expect(ident(unit)).toBe('A  ');
        expect(unit.errors).toEqual([]);
    });

    /** VOR 1 with KLO shown, over a facility client that holds its answers from then on */
    async function gatedUnit(): Promise<{ unit: HeadlessUnit, gate: GatedFacilityClient }> {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const unit = await vorUnit('KLO', 1, {facilities: undefined, facilityClient: gate.asClient()});
        expect(ident(unit)).toBe('KLO');
        return {unit, gate};
    }

    // The unit's look-ups take time, the trainer's do not (calls of the design, review focus 1)
    it.each(COVERS.flatMap(c => [
        {...c, name: `${c.name} over KLO`, typed: false},
        {...c, name: `${c.name} over KM`, typed: true},
    ]))('$name: the answer of a click still to come changes nothing on the page brought back', async ({cover, typed}) => {
        const {unit, gate} = await gatedUnit();
        unit.panel.crsr();
        if (typed) {
            unit.panel.outer(1);
            unit.panel.inner(1);
            await unit.ticks();
            unit.panel.outer(-1);
            await unit.ticks();
        }
        gate.close();
        unit.panel.inner(9); //K to T, which TRA matches
        await unit.ticks();
        expect(ident(unit)).toBe('T  ');
        await cover(unit);
        expect(pageRows(unit)[0]).toBe(' KLO     114.85 ');
        await gate.drain(() => unit.ticks(0));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLO     114.85 ');
        expect(unit.errors).toEqual([]);
    });

    it.each(COVERS)('$name: a step of the scan still to come changes nothing either', async ({cover}) => {
        const {unit, gate} = await gatedUnit();
        unit.panel.pullScan();
        gate.close();
        unit.panel.inner(1);
        await unit.ticks();
        await cover(unit);
        unit.panel.pushScan();
        await gate.drain(() => unit.ticks(0));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLO     114.85 ');
        expect(unit.errors).toEqual([]);
    });

    // A type whose load at the power-on has not answered: the page loads the waypoint itself (WaypointPage.restoreIfFresh)
    it.each(COVERS)('$name: a page still without its first waypoint shows it all the same', async ({cover}) => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit, props} = await poweredUnit({facilityClient: gate.asClient(), storage: {[LAST_VOR]: icaoV2(testFacility('KLO', 'V'))}});
        await unit.ticks();
        gate.close();
        Object.assign(props.memory.vorPage, {facility: null, ident: '', lastMatch: null});
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        expect(gate.descriptions()).toContain('get KLO');
        expect(ident(unit)).toBe('   ');
        await cover(unit);
        await gate.drain(() => unit.ticks(0));
        await unit.ticks(2);
        await gate.drain(() => unit.ticks(0));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLO     114.85 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('VOR 2', () => {
    it('shows the published variation east and the bearing line', async () => {
        const unit = await vorUnit(null, 2);
        const rows = pageRows(unit);
        expect(rows[0]).toBe(' BAE            ');
        expect(rows[1]).toBe(`Mag Var  E  2${D}  `);
        expect(rows[2]).toBe(' '.repeat(16));
        expect(rows[3]).toMatch(new RegExp(`^>[ \\d]{3}${D}To [ \\d.]{4}nm  $`));
        expect(rows[3]).not.toContain('-');
        expect(pageId(unit)).toBe('VOR 2 ');
    });

    it('shows a variation west', async () => {
        const unit = await vorUnit('TRA', 2);
        expect(pageRows(unit)[1]).toBe(`Mag Var  W  2${D}  `);
    });

    it('dashes the variation and the bearing line without a match', async () => {
        const unit = await vorUnit(null, 2);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' C              ', `Mag Var  ----${D}  `, ' '.repeat(16), `>---${D}To ----nm  `]);
    });

    it('stops the cursor on the three cells of the ident and then on the bearing field', async () => {
        const unit = await vorUnit(null, 2);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.U..............');
        unit.panel.outer(2);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('...U............');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.'.repeat(16));
        expect(pageMask(unit)[3]).toBe('.UUUUUU.........');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[3]).toBe('.UUUUUU.........');
    });
});

describe('the scan of the VOR pages', () => {
    it('steps clockwise through the list with the knob pulled and the cursor off, and stops at the last VOR', async () => {
        const unit = await vorUnit();
        unit.panel.pullScan();
        const idents: string[] = [];
        for (let i = 0; i < 6; i++) {
            await slowClicks(unit, 1);
            idents.push(ident(unit));
        }
        expect(idents).toEqual(['BAL', 'BZ ', 'KLO', 'TRA', 'ZUE', 'ZUE']);
        expect(pageRows(unit)[1]).toBe('ZURICH EAST     ');
        expect(unit.errors).toEqual([]);
    });

    // Counter-clockwise at the first VOR the scan goes on into the nearest list (NearestPages.test.ts, KLN 89 3-27): far
    // from every VOR that list is empty, and the scan stops
    it('stops counter-clockwise at the first VOR with no VOR within 200 NM', async () => {
        const unit = await vorUnit(null, 1, {position: {lat: 0, lon: 0}});
        unit.panel.pullScan();
        await slowClicks(unit, -1);
        expect(ident(unit)).toBe('BAE');
        expect(unit.errors).toEqual([]);
    });

    it('starts from the last match when the ident has none (#202)', async () => {
        //The typed idents sort far from KLO, so that a scan from the typed ident would reach other VORs
        const unit = await vorUnit('KLO');
        unit.panel.crsr();
        unit.panel.inner(-10); //J to A, the last without a VOR
        await unit.ticks();
        expect(ident(unit)).toBe('A  ');
        unit.panel.crsr();
        unit.panel.pullScan();
        await slowClicks(unit, 1);
        expect(ident(unit)).toBe('TRA');

        unit.panel.pushScan();
        unit.panel.crsr();
        unit.panel.inner(-29); //S to 0, the last without a VOR, which sorts before every letter
        await unit.ticks();
        expect(ident(unit)).toBe('0  ');
        unit.panel.crsr();
        unit.panel.pullScan();
        await slowClicks(unit, -1);
        expect(ident(unit)).toBe('KLO');
    });

    // The KLN 89 trainer, 2026-12-31 (#642): a step without a neighbor arrives at the last match, which is not on the page
    // yet, so that the step shows it. Position 0 N 0 E: no nearest VOR in front of the list
    it.each([
        {end: 'last', last: 'ZUE', click: 1, typed: '0  ', direction: 1, back: 'TRA'},
        {end: 'first', last: 'BAE', click: -1, typed: 'A  ', direction: -1, back: 'BAL'},
    ])('shows the last match when it is the $end VOR and the scan steps outward from an ident without a match (#642)', async o => {
        const unit = await vorUnit(o.last, 1, {position: {lat: 0, lon: 0}});
        const shown = pageRows(unit);
        unit.panel.crsr();
        unit.panel.inner(o.click);
        await unit.ticks();
        expect(ident(unit)).toBe(o.typed);
        unit.panel.crsr();
        unit.panel.pullScan();
        await slowClicks(unit, o.direction);
        expect(pageRows(unit)).toEqual(shown);

        await slowClicks(unit, o.direction); //the end of the list
        expect(ident(unit)).toBe(o.last);
        await slowClicks(unit, -o.direction);
        expect(ident(unit)).toBe(o.back);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-31 (#642): C typed over BAE, the cursor on the second cell, the knob pulled: BJB
    // clockwise and BAE counter-clockwise, so the prefix is the last match's B and not the typed C
    it.each([
        {last: 'BAE', direction: 1, shows: 'BAL'},
        {last: 'BZ', direction: -1, shows: 'BAL'},
        {last: 'BAE', direction: -1, shows: 'BAE'},
        {last: 'BZ', direction: 1, shows: 'BZ '},
    ])('scans within the cells of the last match $last with the cursor on a later cell ($direction, #642)', async o => {
        const unit = await vorUnit(o.last);
        unit.panel.crsr();
        unit.panel.inner(1); //C, no VOR
        await unit.ticks();
        expect(ident(unit)).toBe('C  ');
        unit.panel.outer(1);
        unit.panel.pullScan();
        await slowClicks(unit, o.direction);
        expect(ident(unit)).toBe(o.shows);
        expect(unit.errors).toEqual([]);
    });

    it('speeds up when the knob turns fast', async () => {
        const unit = await vorUnit();
        unit.panel.pullScan();
        //Steps of 1, 1 (1.5) and 2 (2.25): three quick events step four VORs
        unit.panel.inner(3);
        await unit.ticks();
        expect(ident(unit)).toBe('TRA');
    });
});

describe('the last VOR', () => {
    it('is kept over a power cycle, saved as its ICAO in the V2 format', async () => {
        const unit = await vorUnit();
        unit.panel.pullScan();
        await slowClicks(unit, 3);
        expect(ident(unit)).toBe('KLO');
        unit.panel.pushScan();
        expect(unit.storage()[LAST_VOR]).toBe(ICAO.valueToStringV2(ICAO.value('V', 'LS', '', 'KLO')));
        await powerCycleToFrame(unit);
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLO     114.85 ');
        expect(unit.errors).toEqual([]);
    });

    it('gives way to the first entry when it names no facility', async () => {
        const {unit} = await poweredUnit({
            facilities: testDatabase(),
            storage: {[LAST_VOR]: ICAO.valueToStringV2(ICAO.value('V', 'LS', '', 'XYZ'))},
        });
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        expect(unit.errors).toEqual([]);
    });

    it('gives way to the first entry when it is no VOR', async () => {
        const unit = await vorUnit(null, 1, {storage: {[LAST_VOR]: icaoV2(testFacility('AIG', 'N'))}});
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        expect(unit.errors).toEqual([]);
    });

    it.each(['garbage', 'X', ' ', '__'])('gives way to the first entry when it is "%s", no ICAO', async saved => {
        const unit = await vorUnit(null, 1, {storage: {[LAST_VOR]: saved}});
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        expect(unit.storage()[LAST_VOR]).toBe(icaoV2(testFacility('BAE', 'V')));
        expect(unit.errors).toEqual([]);
    });
});

/** VOR 1 with a way to show a waypoint as a later page of a type may (the INT 2 reference, the approval) */
class ShowingVor1Page extends Vor1Page {
    public show(facility: VorFacility): void {
        this.changeFacility(facility, facility.icaoStruct.ident);
    }
}

describe('the scan after a change of the waypoint from elsewhere', () => {
    it('starts from the waypoint shown, not from where the last scan step arrived', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        const page = new ShowingVor1Page(props);
        await showTestPage(unit, page);
        unit.panel.pullScan();
        await slowClicks(unit, 1);
        expect(ident(unit)).toBe('BAL');
        page.show(testFacility('KLO', 'V') as VorFacility);
        await unit.ticks();
        expect(ident(unit)).toBe('KLO');
        await slowClicks(unit, 1);
        expect(ident(unit)).toBe('TRA');
        expect(unit.errors).toEqual([]);
    });
});

describe('leaving on an ident without a match after a page turn', () => {
    it('brings back the VOR the page showed, though the page was built while the other page showed no match', async () => {
        const unit = await vorUnit('BAE', 1);
        unit.panel.crsr();
        unit.panel.inner(1); //B to C: no VOR
        await unit.ticks();
        expect(ident(unit)).toBe('C  ');
        unit.panel.crsr();
        unit.panel.inner(1); //VOR 2, built before VOR 1 gives BAE back
        await unit.ticks();
        expect([pageId(unit), ident(unit)]).toEqual(['VOR 2 ', 'BAE']);
        unit.panel.crsr();
        unit.panel.inner(1); //B to C: no VOR
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(-1); //back to VOR 1: VOR 2 gives back the VOR it showed
        await unit.ticks();
        expect([pageId(unit), ident(unit)]).toEqual(['VOR 1 ', 'BAE']);
        expect(pageRows(unit)[1]).toBe('BADGER          ');
        expect(unit.errors).toEqual([]);
    });
});

describe('a click on a later cell of an empty ident', () => {
    it('steps that cell from its blank, shows it with the dashes and searches nothing', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase().filter(f => f.icaoStruct.type !== 'V')});
        props.userSettings.getSetting('defaultFirstCharacter').set('K');
        await showPage(unit, 'VOR', 1);
        const searched: string[] = [];
        const search = props.facilityLoader.searchByIdentWithIcaoStructs.bind(props.facilityLoader);
        props.facilityLoader.searchByIdentWithIcaoStructs = (filter, prefix, max) => {
            searched.push(prefix);
            return search(filter, prefix, max);
        };
        unit.panel.crsr();
        unit.panel.outer(2);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('   9     ---.-- ');
        expect(pageRows(unit)[1]).toBe('-'.repeat(14) + '  ');
        unit.panel.outer(-1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('  A      ---.-- ');
        expect(searched).toEqual([]);
        unit.panel.outer(-1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' K       ---.-- ');
        expect(searched).toEqual(['K']);
        expect(unit.errors).toEqual([]);
    });
});

describe('the VOR pages without VORs', () => {
    it('show a blank ident and the dashes, and neither the scan nor the knob on the ident throws (review focus 3)', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase().filter(f => f.icaoStruct.type !== 'V')});
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(['         ' + DASHED_VOR1[0], ...DASHED_VOR1.slice(1)]);
        unit.panel.pullScan();
        await slowClicks(unit, 1);
        await slowClicks(unit, -1);
        unit.panel.pushScan();
        expect(ident(unit)).toBe('   ');
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        unit.panel.crsr();
        unit.panel.pullScan();
        await slowClicks(unit, 1);
        await slowClicks(unit, -1);
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        expect(unit.errors).toEqual([]);
    });

    it('open the empty ident at the SET 5 character and keep an ident without a match when nothing was shown before', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase().filter(f => f.icaoStruct.type !== 'V')});
        props.userSettings.getSetting('defaultFirstCharacter').set('K');
        await showPage(unit, 'VOR', 1);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(ident(unit)).toBe('K  ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(ident(unit)).toBe('L  ');
        unit.panel.crsr();
        await showPage(unit, 'NDB', 1);
        await showPage(unit, 'VOR', 1);
        expect(ident(unit)).toBe('L  ');
    });

    it('open the empty ident counter-clockwise one before the SET 5 character', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase().filter(f => f.icaoStruct.type !== 'V')});
        props.userSettings.getSetting('defaultFirstCharacter').set('K');
        await showPage(unit, 'VOR', 1);
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(ident(unit)).toBe('J  ');
    });
});
