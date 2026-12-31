import {describe, expect, it} from 'vitest';
import {AirportFacility, FacilityFrequency, FacilityFrequencyType, ICAO} from '@microsoft/msfs-sdk';
import {airport} from '@klncore/testing/navdata/builders';
import {flashLooks, HOME, poweredUnit, pageId} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {pageRows, showPage} from '../../harness/waypointPages';
import {CALC_TICK, moveAircraft, NM} from '../../harness/nearest';

// The FSS page of the NRST menu (KLN 89 3-31, figures 3-96 and 3-97; spec of session 7b, sections 7.3 and 7.4; the KLN 89
// trainer, 2026-12-06)

const BLANK = ' '.repeat(16);
/** The nearest list searches every 16 s: 64 display ticks of 250 ms, and a calculation tick for the answer */
const SEARCH_PERIOD = 64;

function fss(name: string, freqMHz: number): FacilityFrequency {
    return {name, icao: '', icaoStruct: ICAO.emptyValue(), freqMHz, freqBCD16: 0, type: FacilityFrequencyType.FSS};
}

/** A US airport (region K1) with FSS frequencies, north of HOME */
function apt(ident: string, nm: number, ...frequencies: FacilityFrequency[]): AirportFacility {
    return airport(ident, HOME.lat + NM(nm), HOME.lon, {region: 'K1', frequencies});
}

const GREEN_BAY = [fss('GREEN BAY', 118.7), fss('GREEN BAY', 122.2), fss('GREEN BAY', 122.55), fss('GREEN BAY', 122.4)];

async function unitWith(...airports: AirportFacility[]): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit({facilities: airports});
    await unit.ticks(CALC_TICK);
    return unit;
}

/** NRST, the choice FSS? (the seventh), ENT, and a display tick */
async function openFss(unit: HeadlessUnit): Promise<void> {
    unit.panel.nrst();
    await unit.ticks();
    unit.panel.outer(6);
    unit.panel.ent();
    await unit.ticks();
}

describe('the FSS page', () => {
    it('shows the nearest contact with up to three frequencies', async () => {
        const unit = await unitWith(apt('AAA', 3, ...GREEN_BAY));
        await openFss(unit);
        expect(pageRows(unit)).toEqual(['GREEN BAY FSS    ', '      118.70    ', '      122.20    ', '      122.55    '].map(r => r.substring(0, 16)));
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('walks the two contacts with the inner knob, wrapping', async () => {
        const unit = await unitWith(apt('AAA', 3, fss('GREEN BAY', 118.7)), apt('BBB', 6, fss('PRINCETON', 122.0)));
        await openFss(unit);
        expect(pageRows(unit)).toEqual(['GREEN BAY FSS    '.substring(0, 16), '      118.70    ', BLANK, BLANK]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(['PRINCETON FSS    '.substring(0, 16), '      122.00    ', BLANK, BLANK]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('GREEN BAY FSS    '.substring(0, 16));
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('PRINCETON FSS    '.substring(0, 16));
    });

    it('shows FSS+1 on both pages, and FSS 1 with one contact', async () => {
        const two = await unitWith(apt('AAA', 3, fss('GREEN BAY', 118.7)), apt('BBB', 6, fss('PRINCETON', 122.0)));
        await openFss(two);
        expect(pageId(two)).toBe('FSS+1 ');
        two.panel.inner(1);
        await two.ticks();
        expect(pageId(two)).toBe('FSS+1 ');

        const one = await unitWith(apt('AAA', 3, fss('GREEN BAY', 118.7)));
        await openFss(one);
        expect(pageId(one)).toBe('FSS 1 ');
    });

    it('keeps the service when it cuts a long station name', async () => {
        const unit = await unitWith(apt('AAA', 3, fss('ALBUQUERQUE CENTRAL', 125.9)));
        await openFss(unit);
        expect(pageRows(unit)[0]).toBe('ALBUQUERQUE FSS ');
        const short = await unitWith(apt('AAA', 3, fss('ABCDEFGHIJKLMNOPQRS', 125.9)));
        await openFss(short);
        expect(pageRows(short)[0]).toBe('ABCDEFGHIJKL FSS');
    });

    it('follows the list while it shows, on its page number', async () => {
        const unit = await unitWith(
            apt('AAA', 3, fss('ONE', 118.1)), apt('BBB', 6, fss('TWO', 118.2)), apt('CCC', 40, fss('THREE', 118.3)));
        await openFss(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('TWO FSS         ');
        //Near CCC the order is CCC, BBB, AAA
        moveAircraft(HOME.lat + NM(40), HOME.lon);
        await unit.ticks(SEARCH_PERIOD + CALC_TICK + 2);
        expect(pageRows(unit)[0]).toBe('TWO FSS         ');
        expect(pageId(unit)).toBe('FSS+1 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('THREE FSS       ');
        expect(unit.errors).toEqual([]);
    });

    it('opens on page 1 every time', async () => {
        const unit = await unitWith(apt('AAA', 3, fss('GREEN BAY', 118.7)), apt('BBB', 6, fss('PRINCETON', 122.0)));
        await openFss(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('PRINCETON FSS    '.substring(0, 16));
        unit.panel.outer(1);
        await unit.ticks();
        await openFss(unit);
        expect(pageRows(unit)[0]).toBe('GREEN BAY FSS    '.substring(0, 16));
    });

    it('gives No Nrst on FSS? without a contact, and the menu stays', async () => {
        const unit = await unitWith(apt('AAA', 3));
        await openFss(unit);
        expect(pageRows(unit)).toEqual(['   NEAREST      ', 'APT? VOR? NDB?  ', 'INT? USR? SUA?  ', 'FSS? CTR?       ']);
        expect(unit.screen.text().map(row => row.substring(0, 6)).slice(2)).toEqual(['  No  ', ' Nrst ']);
    });

    // The KLN 89 trainer, 2026-12-31, #654: from page 1 and from page 2
    it.each([0, 1])('closes to the page before NRST when the contacts go while it shows page index %i', async index => {
        const unit = await unitWith(apt('AAA', 3, fss('GREEN BAY', 118.7)), apt('BBB', 60, fss('FAR', 122.0)));
        await showPage(unit, 'SET', 8);
        const set8 = unit.screen.text();
        await openFss(unit);
        unit.panel.inner(index);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(['GREEN BAY FSS   ', 'FAR FSS         '][index]);
        //Far away, no airport is within the search radius any more
        moveAircraft(HOME.lat - NM(3000), HOME.lon);
        await unit.ticks(CALC_TICK);
        expect(pageId(unit)).toBe('FSS+1 ');
        await unit.ticks(SEARCH_PERIOD + CALC_TICK + 2);
        expect(unit.screen.text()).toEqual(set8);
        expect(unit.errors).toEqual([]);
    });

    it('has two pages at most, with three contacts about', async () => {
        const unit = await unitWith(apt('AAA', 3, fss('ONE', 118.1)), apt('BBB', 6, fss('TWO', 118.2)), apt('CCC', 9, fss('THREE', 118.3)));
        await openFss(unit);
        expect(pageId(unit)).toBe('FSS+1 ');
        unit.panel.inner(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('ONE FSS         ');
    });

    it('shows page 1 when it stood on page 2 and one contact is left', async () => {
        const unit = await unitWith(apt('AAA', 3, fss('ONE', 118.1)), apt('BBB', 150, fss('TWO', 118.2)));
        await openFss(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('TWO FSS         ');
        //300 NM north AAA is 297 NM away, outside the search radius of 200 NM, BBB 150 NM
        moveAircraft(HOME.lat + NM(300), HOME.lon);
        await unit.ticks(SEARCH_PERIOD + CALC_TICK + 2);
        expect(pageId(unit)).toBe('FSS 1 ');
        expect(pageRows(unit)[0]).toBe('TWO FSS         ');
    });

    it('CRSR puts the cursor on Leg, its one stop, with *CRSR*; the outer knob keeps it there; CRSR again turns it off (the trainer, 2026-12-06)', async () => {
        const unit = await unitWith(apt('AAA', 3, ...GREEN_BAY));
        await openFss(unit);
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
        expect(pageId(unit)).toBe('FSS 1 ');
        expect(pageRows(unit)).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });

    it('opens the menu in its place on NRST, and CLR there returns to the page before the first NRST', async () => {
        const unit = await unitWith(apt('AAA', 3, fss('ONE', 118.1)));
        await showPage(unit, 'SET', 8);
        const set8 = unit.screen.text();
        await openFss(unit);
        unit.panel.nrst();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('   NEAREST      ');
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(set8);
    });
});
