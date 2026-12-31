import {describe, expect, it} from 'vitest';
import {BitFlags, BoundaryFacility, BoundaryType} from '@microsoft/msfs-sdk';
import {circularAirspace} from '@klncore/testing/navdata/airspaces';
import {flashLooks, HOME, powerCycleToFrame, poweredUnit} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {pageRows, showPage} from '../../harness/waypointPages';
import {CALC_TICK, failingBoundaryClient, moveAircraft, NM} from '../../harness/nearest';

// Sectors of one Center are airspaces of different shapes here: the core's areas() keeps one representative of airspaces that are copies of one another (AirspaceAreas)
// The CTR page of the NRST menu (KLN 89 3-32, figure 3-98; spec of session 7b, sections 7.3 and 7.5; the KLN 89
// trainer, 2026-12-06)

const HOME_AT: [number, number] = [HOME.lat, HOME.lon];
/** The Center is searched every 16 s: 64 display ticks of 250 ms, a calculation tick for the answer and a display tick for the page */
const SEARCH_PERIOD = 64;
const NEXT_SEARCH = SEARCH_PERIOD + CALC_TICK + 2;
/** A place no Center of a test covers */
const OUTSIDE: [number, number] = [HOME.lat + 5, HOME.lon];
const MENU_ROWS = ['   NEAREST      ', 'APT? VOR? NDB?  ', 'INT? USR? SUA?  ', 'FSS? CTR?       '];
const BLANK = ' '.repeat(16);

function center(name: string, mhz: number, at: [number, number] = HOME_AT, radiusNm = 5): BoundaryFacility {
    return circularAirspace(name, BoundaryType.Center, at, radiusNm, {frequencyMHz: mhz, frequencyName: name});
}

async function unitWith(airspaces: BoundaryFacility[]): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit({airspaces});
    await unit.ticks(CALC_TICK);
    return unit;
}

/** NRST, the choice CTR? (the eighth), ENT, and no display tick since */
async function chooseCtr(unit: HeadlessUnit): Promise<void> {
    unit.panel.nrst();
    await unit.ticks();
    unit.panel.outer(7);
    unit.panel.ent();
}

/** chooseCtr, and a display tick */
async function openCtr(unit: HeadlessUnit): Promise<void> {
    await chooseCtr(unit);
    await unit.ticks();
}

const CENTER_MASK = BitFlags.createFlag(BoundaryType.Center);
const centerSearches = (unit: HeadlessUnit) => unit.navdata.boundarySearches.filter(s => s.mask === CENTER_MASK).length;
const scratchpadRows = (unit: HeadlessUnit) => unit.screen.text().map(row => row.substring(0, 6)).slice(2);

function statusRow4(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

describe('the CTR page', () => {
    it('shows the Center and its frequencies', async () => {
        const unit = await unitWith([center('MEMPHIS 2', 132.85, HOME_AT, 6), center('MEMPHIS', 118.55)]);
        await openCtr(unit);
        expect(pageRows(unit)).toEqual(['MEMPHIS CTR     ', '      118.55    ', '      132.85    ', BLANK]);
        expect(statusRow4(unit)).toBe('CTR   ');
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('shows three frequencies at most', async () => {
        const unit = await unitWith([center('MEMPHIS 4', 134.1, HOME_AT, 8), center('MEMPHIS', 118.55), center('MEMPHIS 3', 132.85, HOME_AT, 7), center('MEMPHIS 2', 120.3, HOME_AT, 6)]);
        await openCtr(unit);
        expect(pageRows(unit)).toEqual(['MEMPHIS CTR     ', '      118.55    ', '      120.30    ', '      132.85    ']);
    });

    it('cuts a long name so that CTR stays', async () => {
        const unit = await unitWith([center('ALBUQUERQUE CENTRAL', 125.9)]);
        await openCtr(unit);
        expect(pageRows(unit)[0]).toBe('ALBUQUERQUE CTR ');
    });

    // The KLN 89 trainer, 2026-12-31, #654
    it('gives No Nrst on CTR? outside every Center, and the menu stays with the cursor on CTR?', async () => {
        const unit = await unitWith([center('FAR', 125.9, OUTSIDE)]);
        await openCtr(unit);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        expect(scratchpadRows(unit)).toEqual(['  No  ', ' Nrst ']);
        //5 s later the message is gone and the cursor still on the choice: ENT asks again
        await unit.ticks(24);
        expect(statusRow4(unit)).toBe('*CRSR*');
        const looks = await flashLooks(unit);
        expect(looks.lit[3].substring(12, 16)).toBe('UUUU');
        unit.panel.ent();
        await unit.ticks();
        expect(scratchpadRows(unit)).toEqual(['  No  ', ' Nrst ']);
        expect(unit.errors).toEqual([]);
    });

    // The trainer: the answer comes from the list of the last search, not from one that ENT starts (2026-12-31)
    it('answers CTR? from the last search, before the next one', async () => {
        const unit = await unitWith([center('HERE', 118.55)]);
        moveAircraft(...OUTSIDE);
        await unit.ticks(CALC_TICK);
        await openCtr(unit);
        expect(pageRows(unit)[0]).toBe('HERE CTR        ');

        const away = await unitWith([center('FAR', 125.9, OUTSIDE)]);
        moveAircraft(...OUTSIDE);
        await away.ticks(CALC_TICK);
        await openCtr(away);
        expect(pageRows(away)).toEqual(MENU_ROWS);
        await away.ticks(NEXT_SEARCH);
        away.panel.ent();
        await away.ticks();
        expect(pageRows(away)[0]).toBe('FAR CTR         ');
    });

    // The trainer, 2026-12-31, #654: from CAL 2 and NAV 2, and with the cursor on Leg
    it.each([false, true])('closes to the page before NRST, cursor off, when the aircraft leaves every Center (cursor on Leg: %s)', async cursorOn => {
        const unit = await unitWith([center('HERE', 118.55)]);
        await showPage(unit, 'SET', 8);
        const set8 = unit.screen.text();
        await openCtr(unit);
        if (cursorOn) {
            unit.panel.crsr();
            await unit.ticks();
            expect(statusRow4(unit)).toBe('*CRSR*');
        }
        moveAircraft(...OUTSIDE);
        await unit.ticks(CALC_TICK);
        expect(pageRows(unit)[0]).toBe('HERE CTR        ');
        await unit.ticks(NEXT_SEARCH);
        expect(unit.screen.text()).toEqual(set8);
        expect(unit.errors).toEqual([]);
    });

    it('follows the Center of a new position, with a search every 16 s', async () => {
        const unit = await unitWith([center('HERE', 118.55), center('THERE', 121.5, [HOME.lat + NM(100), HOME.lon])]);
        expect(centerSearches(unit)).toBe(1);
        await openCtr(unit);
        expect(pageRows(unit)[0]).toBe('HERE CTR        ');
        moveAircraft(HOME.lat + NM(100), HOME.lon);
        await unit.ticks(SEARCH_PERIOD - 2 * CALC_TICK);
        expect(centerSearches(unit)).toBe(1);
        expect(pageRows(unit)[0]).toBe('HERE CTR        ');
        await unit.ticks(2 * CALC_TICK + 2);
        expect(centerSearches(unit)).toBe(2);
        expect(pageRows(unit)).toEqual(['THERE CTR       ', '      121.50    ', BLANK, BLANK]);
    });

    it('runs one search at a time, also when an answer is late', async () => {
        const {unit} = await poweredUnit({airspaces: [center('HERE', 118.55)], airspaceSearchDelayMs: 20000});
        await unit.ticks(CALC_TICK);
        expect(centerSearches(unit)).toBe(1);
        //The period passes after 16 s, the answer comes after 20 s
        await unit.ticks(17 * CALC_TICK);
        expect(centerSearches(unit)).toBe(1);
        await openCtr(unit);
        expect(pageRows(unit)).toEqual(MENU_ROWS);
        moveAircraft(HOME.lat + NM(2), HOME.lon);
        await unit.ticks(5 * CALC_TICK);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('HERE CTR        ');
        //The core queues its searches, so one asked for at 16 s would start only now, and at the position of then
        expect(centerSearches(unit)).toBe(2);
        const second = unit.navdata.boundarySearches.filter(s => s.mask === CENTER_MASK)[1];
        expect(second.lat).toBeCloseTo(HOME.lat + NM(2), 6);
        expect(unit.errors).toEqual([]);
    });

    it('keeps its Center and reports a rejected search, and searches again after the period', async () => {
        const {client, fail} = failingBoundaryClient(
            [center('HERE', 118.55), center('THERE', 121.5, [HOME.lat + NM(100), HOME.lon])], CENTER_MASK, 'the Center search failed');
        const {unit} = await poweredUnit({facilityClient: client});
        await unit.ticks(CALC_TICK);
        await openCtr(unit);
        fail(true);
        moveAircraft(HOME.lat + NM(100), HOME.lon);
        await unit.ticks(NEXT_SEARCH);
        expect(pageRows(unit)).toEqual(['HERE CTR        ', '      118.55    ', BLANK, BLANK]);
        expect(unit.errors.map(e => e.message)).toEqual(['the Center search failed']);
        fail(false);
        await unit.ticks(SEARCH_PERIOD);
        expect(pageRows(unit)).toEqual(['THERE CTR       ', '      121.50    ', BLANK, BLANK]);
        expect(unit.errors.map(e => e.message)).toEqual(['the Center search failed']);
    });

    it('searches at the first calculation tick after a power-on, whatever the period says', async () => {
        const unit = await unitWith([center('HERE', 118.55), center('THERE', 121.5, [HOME.lat + NM(100), HOME.lon])]);
        moveAircraft(HOME.lat + NM(100), HOME.lon);
        await powerCycleToFrame(unit);
        await unit.ticks(CALC_TICK);
        await openCtr(unit);
        expect(pageRows(unit)[0]).toBe('THERE CTR       ');
    });

    it('returns to the page before NRST on the outer knob either way, with its page number', async () => {
        for (const turn of [1, -1]) {
            const unit = await unitWith([center('MEMPHIS', 118.55)]);
            await showPage(unit, 'OTH', 2);
            const before = unit.screen.text();
            await openCtr(unit);
            unit.panel.outer(turn);
            await unit.ticks();
            expect(statusRow4(unit), `turn ${turn}`).toBe('OTH+2 ');
            expect(unit.screen.text()[0].substring(0, 6), `turn ${turn}`).toBe(before[0].substring(0, 6));
            expect(unit.screen.pageBarColumn()).not.toBeNull();
            expect(unit.errors, `turn ${turn}`).toEqual([]);
        }
        const unit = await unitWith([center('MEMPHIS', 118.55)]);
        await showPage(unit, 'NAV', 1);
        await openCtr(unit);
        unit.panel.outer(1);
        await unit.ticks();
        expect(statusRow4(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('does nothing on CLR, ENT and the inner knob pushed or pulled', async () => {
        const unit = await unitWith([center('MEMPHIS', 118.55)]);
        await openCtr(unit);
        const shown = unit.screen.text();
        unit.panel.clr();
        unit.panel.ent();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.pushScan();
        await unit.ticks(2);
        expect(unit.screen.text()).toEqual(shown);
        expect(statusRow4(unit)).toBe('CTR   ');
        expect(unit.errors).toEqual([]);
    });

    it('CRSR puts the cursor on Leg, its one stop, with *CRSR*; the outer knob keeps it there; CRSR again turns it off (the trainer, 2026-12-06)', async () => {
        const unit = await unitWith([center('MEMPHIS', 118.55)]);
        await openCtr(unit);
        const rows = pageRows(unit);
        unit.panel.crsr();
        let looks = await flashLooks(unit);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(looks.text[2].substring(3, 6)).toBe('Leg');
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        expect(looks.lit.map(row => row.substring(7))).toEqual(Array(4).fill('.'.repeat(16)));
        for (const clicks of [1, -1]) {
            unit.panel.outer(clicks);
            looks = await flashLooks(unit);
            expect(looks.lit[2].substring(3, 6)).toBe('UUU');
            expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
            expect(pageRows(unit)).toEqual(rows);
        }
        unit.panel.crsr();
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('...');
        expect(statusRow4(unit)).toBe('CTR   ');
        expect(unit.errors).toEqual([]);
    });

    it('opens the menu in its place on NRST, and CLR there returns to the page before the first NRST', async () => {
        const unit = await unitWith([center('MEMPHIS', 118.55)]);
        await showPage(unit, 'SET', 8);
        const set8 = unit.screen.text();
        await openCtr(unit);
        unit.panel.nrst();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('   NEAREST      ');
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(set8);
    });

    it('shows the name in the character set of the unit: upper case, no accent or apostrophe', async () => {
        const unit = await unitWith([center("M\u00e9mphis O'Hare", 118.55)]);
        await openCtr(unit);
        expect(pageRows(unit)[0]).toBe('MMPHIS OHARE CTR');
    });
});
