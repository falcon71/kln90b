import {describe, expect, it} from 'vitest';
import {AirportFacility, ICAO, IcaoValue} from '@microsoft/msfs-sdk';
import {mainPage, powerCycleToFrame, poweredUnit} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {GatedFacilityClient, icaoV2} from '../../harness/GatedFacilityClient';
import {airport} from '@klncore/testing/navdata/builders';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {PageProps} from '../../../src/pages/Page';
import {Apt5Page, Apt6Page} from '../../../src/pages/AptPage';
import {REMARK_LINE_LENGTH} from '../../../src/settings/KLN89BUserRemarkSettings';

const LAST_APT = 'KLN89B.TEST.profile_1.lastApt';
const BLANK = ' '.repeat(16);
/** Row 1 of APT 6 for an airport without a remark: `[Remarks]` in cells 9 to 17 (the KLN 89 trainer, 2026-12-05) */
const REMARKS_ROW = '  [Remarks]     ';
/** A row of the page area that the cursor underlines over all its cells, 7 to 22 */
const UNDERLINED_ROW = 'U'.repeat(16);
const PLAIN_ROW = '.'.repeat(16);

/** A remark line as the store keeps it, padded to the line length */
const pad = (text: string) => text.padEnd(REMARK_LINE_LENGTH, ' ');

/** The ICAO of an airport of the test database */
const aptIcao = (ident: string): IcaoValue => (testFacility(ident, 'A') as AirportFacility).icaoStruct;

/** A powered unit on the test database that shows APT 6 with the airport given saved as the last one */
async function apt6Unit(last: string, options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({
        facilities: testDatabase(), ...options,
        storage: {[LAST_APT]: icaoV2(testFacility(last, 'A')), ...options.storage},
    });
    await showPage(booted.unit, 'APT', 6);
    await booted.unit.ticks();
    expect(pageRows(booted.unit)[0].substring(1, 5)).toBe(last);
    return booted;
}

/** Turns the cursor on and moves it from the first ident cell to the remark line given, 1 to 3 */
async function toLine(unit: HeadlessUnit, line: number): Promise<void> {
    unit.panel.crsr();
    unit.panel.outer(3 + line);
    await unit.ticks();
}

/** Cells 0 to 5 of rows 2 and 3 of the status column: the scratchpad */
function scratchpad(unit: HeadlessUnit): string[] {
    return unit.screen.text().slice(2).map(row => row.substring(0, 6));
}

describe('APT 6', () => {
    it('shows [Remarks] without a remark', async () => {
        const {unit} = await apt6Unit('KLIT');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt6Page);
        expect(pageRows(unit)).toEqual([' KLIT           ', REMARKS_ROW, BLANK, BLANK]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('APT 6 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows the three lines of a stored remark from cell 7', async () => {
        const {unit, props} = await apt6Unit('ZBAA');
        props.remarks.saveRemarks(aptIcao('ZBAA'), [pad('FIRST'), pad(''), pad('THIRD LINE')]);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' ZBAA           ', 'FIRST           ', BLANK, 'THIRD LINE      ']);
    });

    it('shows No Matching Waypoint for an ident without a match, and the lines are no cursor stops then', async () => {
        const {unit} = await apt6Unit('ZBAA');
        unit.panel.crsr();
        unit.panel.inner(-24); //Z to B: no airport
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' B              ', '  No Matching   ', '   Waypoint     ', BLANK]);
        unit.panel.outer(10);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('....U...........');
        expect(pageMask(unit).slice(1)).toEqual([PLAIN_ROW, PLAIN_ROW, PLAIN_ROW]);
        expect(unit.errors).toEqual([]);
    });

    it('stops the cursor on the ident cells, then on each line as a whole, also while [Remarks] shows; the outer knob stops at line 3', async () => {
        const {unit} = await apt6Unit('KLIT');
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.U..............');
        unit.panel.outer(3);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['....U...........', PLAIN_ROW, PLAIN_ROW, PLAIN_ROW]);
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['.'.repeat(16), UNDERLINED_ROW, PLAIN_ROW, PLAIN_ROW]);
        expect(pageRows(unit)[1]).toBe(REMARKS_ROW);
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['.'.repeat(16), PLAIN_ROW, UNDERLINED_ROW, PLAIN_ROW]);
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['.'.repeat(16), PLAIN_ROW, PLAIN_ROW, UNDERLINED_ROW]);
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['.'.repeat(16), PLAIN_ROW, PLAIN_ROW, UNDERLINED_ROW]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the remark editor', () => {
    it('steps A to Z, 0 to 9, -, blank and back to A clockwise, from A at the first click', async () => {
        const {unit} = await apt6Unit('KLIT');
        await toLine(unit, 1);
        const cell = async (clicks: number) => {
            unit.panel.inner(clicks);
            await unit.ticks();
            return pageRows(unit)[1][0];
        };
        expect(await cell(1)).toBe('A');
        expect(pageRows(unit)[1]).toBe('A' + ' '.repeat(15));
        expect(await cell(25)).toBe('Z');
        expect(await cell(1)).toBe('0');
        expect(await cell(9)).toBe('9');
        expect(await cell(1)).toBe('-');
        expect(await cell(1)).toBe(' ');
        expect(await cell(1)).toBe('A');
        expect(unit.errors).toEqual([]);
    });

    it('steps the other way from - at the first counter-clockwise click: 9, Z, and from A to the blank', async () => {
        const {unit} = await apt6Unit('KLIT');
        await toLine(unit, 1);
        const cell = async (clicks: number) => {
            unit.panel.inner(clicks);
            await unit.ticks();
            return pageRows(unit)[1][0];
        };
        expect(await cell(-1)).toBe('-');
        expect(pageRows(unit)[1]).toBe('-' + ' '.repeat(15));
        expect(await cell(-1)).toBe('9');
        expect(await cell(-10)).toBe('Z');
        expect(await cell(-25)).toBe('A');
        expect(await cell(-1)).toBe(' ');
        expect(await cell(-1)).toBe('-');
    });

    it('clears a line with text at the first click, to A clockwise and to - counter-clockwise', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        props.remarks.saveRemarks(aptIcao('KLIT'), [pad('CA'), pad('LINE TWO'), pad('')]);
        await toLine(unit, 2);
        expect(pageRows(unit)[2]).toBe('LINE TWO        ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('A' + ' '.repeat(15));
        unit.panel.clr();
        unit.panel.outer(-1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('-' + ' '.repeat(15));
        expect(unit.errors).toEqual([]);
    });

    it('shows the cell under the cursor in reverse and the other cells of the line underlined', async () => {
        const {unit} = await apt6Unit('KLIT');
        await toLine(unit, 1);
        unit.panel.inner(1);
        unit.panel.outer(2);
        unit.panel.inner(2);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('A B' + ' '.repeat(13));
        expect(pageMask(unit)[1]).toBe('UUI' + 'U'.repeat(13));
    });

    it('stops the outer knob at the first and the last cell of an open line: the ident is not reached', async () => {
        const {unit} = await apt6Unit('KLIT');
        await toLine(unit, 1);
        unit.panel.inner(1);
        unit.panel.outer(-5);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.'.repeat(16));
        expect(pageMask(unit)[1]).toBe('I' + 'U'.repeat(15));
        unit.panel.outer(30);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('A' + ' '.repeat(14) + 'A');
        expect(pageMask(unit)[1]).toBe('U'.repeat(15) + 'I');
    });

    it('a remark entered by knob is shown and kept over a power cycle', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        await toLine(unit, 1);
        unit.panel.inner(1); //A
        unit.panel.outer(1);
        unit.panel.inner(-2); //- then 9
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' KLIT           ', 'A9              ', BLANK, BLANK]);
        expect(props.remarks.getRemarks(aptIcao('KLIT'))).toEqual([pad('A9'), pad(''), pad('')]);
        await powerCycleToFrame(unit);
        await showPage(unit, 'APT', 6);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' KLIT           ', 'A9              ', BLANK, BLANK]);
        expect(unit.errors).toEqual([]);
    });

    it('ENT moves the cursor to the next line; on line 3 it stays on line 3', async () => {
        const {unit, props} = await apt6Unit('ZSSS');
        await toLine(unit, 1);
        unit.panel.inner(1);
        unit.panel.ent();
        await unit.ticks();
        expect(pageMask(unit).slice(1)).toEqual([PLAIN_ROW, UNDERLINED_ROW, PLAIN_ROW]);
        unit.panel.inner(2);
        unit.panel.ent();
        await unit.ticks();
        expect(pageMask(unit).slice(1)).toEqual([PLAIN_ROW, PLAIN_ROW, UNDERLINED_ROW]);
        unit.panel.inner(3);
        unit.panel.ent();
        await unit.ticks();
        expect(pageMask(unit).slice(1)).toEqual([PLAIN_ROW, PLAIN_ROW, UNDERLINED_ROW]);
        expect(props.remarks.getRemarks(aptIcao('ZSSS'))).toEqual([pad('A'), pad('B'), pad('C')]);
        expect(unit.errors).toEqual([]);
    });

    it('CLR closes the edit with the old line, the cursor on the whole line; CRSR does so too', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        props.remarks.saveRemarks(aptIcao('KLIT'), [pad('OLD'), pad(''), pad('')]);
        await toLine(unit, 1);
        unit.panel.inner(3);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('C' + ' '.repeat(15));
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('OLD             ');
        expect(pageMask(unit)[1]).toBe(UNDERLINED_ROW);
        unit.panel.inner(3);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('OLD             ');
        expect(pageMask(unit)[1]).toBe(PLAIN_ROW);
        expect(props.remarks.getRemarks(aptIcao('KLIT'))).toEqual([pad('OLD'), pad(''), pad('')]);
        expect(unit.errors).toEqual([]);
    });

    it('a remark typed with the keyboard, with a blank from the space bar', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        unit.panel.keyboard();
        for (let i = 0; i < 5; i++) {
            unit.panel.key('Home');
        }
        await unit.ticks();
        expect(pageMask(unit)[2]).toBe(UNDERLINED_ROW);
        unit.panel.type('no fuel');
        unit.panel.keyCode(189); //The minus key of the main block
        unit.panel.type('9');
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('NO FUEL-9       ');
        //The cursor moved on to the cell after the last key
        expect(pageMask(unit)[2]).toBe('U'.repeat(9) + 'I' + 'U'.repeat(6));
        unit.panel.key('Enter');
        await unit.ticks();
        expect(props.remarks.getRemarks(aptIcao('KLIT'))).toEqual([pad(''), pad('NO FUEL-9'), pad('')]);
        expect(pageRows(unit)).toEqual([' KLIT           ', BLANK, 'NO FUEL-9       ', BLANK]);
        expect(pageMask(unit)[3]).toBe(UNDERLINED_ROW);
        expect(unit.errors).toEqual([]);
    });

    it('takes 16 characters in a line, cells 7 to 22, and stores them all', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        unit.panel.keyboard();
        for (let i = 0; i < 4; i++) {
            unit.panel.key('Home');
        }
        unit.panel.type('ABCDEFGHIJKLMNOP');
        unit.panel.key('Enter');
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('ABCDEFGHIJKLMNOP');
        expect(props.remarks.getRemarks(aptIcao('KLIT'))[0]).toBe('ABCDEFGHIJKLMNOP');
        expect(props.remarks.getRemarks(aptIcao('KLIT'))[0].length).toBe(16);
    });

    it('a remark cleared to three blank lines stays, shows blank lines and no [Remarks] (#567)', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        props.remarks.saveRemarks(aptIcao('KLIT'), [pad('X'), pad(''), pad('')]);
        await toLine(unit, 1);
        unit.panel.inner(-1); //-
        unit.panel.inner(1); //the blank
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' KLIT           ', BLANK, BLANK, BLANK]);
        expect(props.remarks.getWaypointsWithRemarks().map(icao => icao.ident)).toEqual(['KLIT']);
        //Also after the page was left
        unit.panel.crsr();
        await showPage(unit, 'APT', 1);
        await showPage(unit, 'APT', 6);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' KLIT           ', BLANK, BLANK, BLANK]);
        expect(unit.errors).toEqual([]);
    });
});

describe('an open remark edit that loses its airport (review focus 3)', () => {
    it('is dropped when a click\'s answer changes the airport: the old line stays stored, nothing is saved for either airport', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        props.remarks.saveRemarks(aptIcao('KLIT'), [pad('OLD'), pad(''), pad('')]);
        unit.panel.crsr();
        unit.panel.inner(1); //K to L: the click's search runs
        unit.panel.outer(4); //line 1, before the answer
        unit.panel.inner(2); //B: the edit is open
        await unit.ticks();
        expect(pageRows(unit)[0].substring(1, 5)).toBe('LWSK');
        unit.panel.ent();
        await unit.ticks();
        expect(props.remarks.getRemarks(aptIcao('KLIT'))).toEqual([pad('OLD'), pad(''), pad('')]);
        expect(props.remarks.getWaypointsWithRemarks().map(icao => icao.ident)).toEqual(['KLIT']);
        expect(pageRows(unit)[1]).toBe(REMARKS_ROW);
        expect(unit.errors).toEqual([]);
    });

    it('moves the cursor to the first ident cell when a click\'s answer finds no airport', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        unit.panel.crsr();
        unit.panel.inner(-1); //K to J: the click's search runs, and finds no airport
        unit.panel.outer(4); //line 1, before the answer
        unit.panel.inner(2); //B: the edit is open
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' J              ', '  No Matching   ', '   Waypoint     ', BLANK]);
        expect(pageMask(unit)).toEqual(['.U..............', PLAIN_ROW, PLAIN_ROW, PLAIN_ROW]);
        //The next click steps the first cell: J to K, KAIG
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(1, 5)).toBe('KAIG');
        expect(pageMask(unit)[0]).toBe('.U..............');
        expect(props.remarks.getWaypointsWithRemarks()).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('is dropped when a scan step\'s answer changes the airport', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        props.remarks.saveRemarks(aptIcao('KLIT'), [pad('OLD'), pad(''), pad('')]);
        unit.panel.pullScan();
        unit.panel.inner(1); //KLIT to KPRV: the step runs
        unit.panel.pushScan();
        await toLine(unit, 1);
        expect(pageRows(unit)[0].substring(1, 5)).toBe('KPRV');
        //The step answered with the cursor on: nothing open yet; open it now and let a step answer again
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.inner(-1); //KPRV back to KLIT
        unit.panel.pushScan();
        unit.panel.crsr();
        unit.panel.outer(4);
        unit.panel.inner(3); //C, open, before the step's answer
        await unit.ticks();
        expect(pageRows(unit)[0].substring(1, 5)).toBe('KLIT');
        expect(pageRows(unit)[1]).toBe('OLD             ');
        unit.panel.ent();
        await unit.ticks();
        expect(props.remarks.getRemarks(aptIcao('KLIT'))).toEqual([pad('OLD'), pad(''), pad('')]);
        expect(props.remarks.getWaypointsWithRemarks().map(icao => icao.ident)).toEqual(['KLIT']);
        expect(unit.errors).toEqual([]);
    });

    it('is dropped when the power goes: the old line stays stored, no exception', async () => {
        const {unit, props} = await apt6Unit('KLIT');
        props.remarks.saveRemarks(aptIcao('KLIT'), [pad('OLD'), pad(''), pad('')]);
        await toLine(unit, 1);
        unit.panel.inner(5);
        unit.panel.outer(1);
        unit.panel.inner(5);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('EE              ');
        await powerCycleToFrame(unit);
        await showPage(unit, 'APT', 6);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('OLD             ');
        expect(props.remarks.getRemarks(aptIcao('KLIT'))).toEqual([pad('OLD'), pad(''), pad('')]);
        unit.panel.ent();
        await unit.ticks();
        expect(props.remarks.getRemarks(aptIcao('KLIT'))).toEqual([pad('OLD'), pad(''), pad('')]);
        expect(unit.errors).toEqual([]);
    });
});

describe('a full remark store (review focus 4)', () => {
    /** 100 slots of other airports, in the saved format: the V2 ICAO, then the three lines */
    function fullStorage(): Record<string, string> {
        const storage: Record<string, string> = {};
        for (let i = 0; i < 100; i++) {
            const icao = ICAO.valueToStringV2(ICAO.value('A', '', '', `Q${i}`));
            storage[`KLN89B.TEST.profile_1.rmk${i}`] = icao + pad(`OTHER ${i}`) + pad('') + pad('');
        }
        return storage;
    }

    //The boot drops the remark of an airport the data base lacks (#563), so the data base holds the 100 airports
    const fullFacilities = () => [...testDatabase(), ...Array.from({length: 100}, (_, i) => airport(`Q${i}`, 40 + i / 100, -90))];

    it('the 101st remark is refused with Remrks Full: the line goes back to blank, the other 100 untouched', async () => {
        const {unit, props} = await apt6Unit('KLIT', {storage: fullStorage(), facilities: fullFacilities()});
        expect(props.remarks.getWaypointsWithRemarks().length).toBe(100);
        await toLine(unit, 2);
        unit.panel.inner(1);
        unit.panel.ent();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Remrks', ' Full ']);
        expect(pageRows(unit)).toEqual([' KLIT           ', REMARKS_ROW, BLANK, BLANK]);
        //The cursor stays on the line
        expect(pageMask(unit)[2]).toBe(UNDERLINED_ROW);
        expect(props.remarks.getRemarks(aptIcao('KLIT'))).toEqual([pad(''), pad(''), pad('')]);
        const stored = props.remarks.getWaypointsWithRemarks();
        expect(stored.length).toBe(100);
        for (let i = 0; i < 100; i++) {
            expect(props.remarks.getRemarks(ICAO.value('A', '', '', `Q${i}`))).toEqual([pad(`OTHER ${i}`), pad(''), pad('')]);
        }
        expect(unit.errors).toEqual([]);
    });

    /** The texts of the listed messages */
    const listed = (props: PageProps) => props.messageHandler.getMessages().map(m => m.message);

    it('the refusal also lists the message of a full remark store, once while it is unread (the trainer program, the maintainer decision)', async () => {
        const {unit, props} = await apt6Unit('KLIT', {storage: fullStorage(), facilities: fullFacilities()});
        expect(listed(props)).toEqual([]);
        await toLine(unit, 2);
        unit.panel.inner(1);
        unit.panel.ent();
        await unit.ticks();
        expect(listed(props)).toEqual([['All Wpt Remarks Used', 'Delete on OTH 5 Page']]);
        expect(props.messageHandler.hasUnreadMessages()).toBe(true);
        //A second refusal before MSG keeps the one message
        unit.panel.inner(1);
        unit.panel.ent();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Remrks', ' Full ']);
        expect(listed(props)).toEqual([['All Wpt Remarks Used', 'Delete on OTH 5 Page']]);
        //A message that is read but not yet dropped by a tick does not count: the refusal lists a second, unread one
        const first = props.messageHandler.getMessages()[0];
        first.seen = true;
        unit.panel.inner(1);
        unit.panel.ent();
        expect(props.messageHandler.getMessages().map(m => m.seen)).toEqual([true, false]);
        await unit.ticks();
        expect(listed(props)).toEqual([['All Wpt Remarks Used', 'Delete on OTH 5 Page']]);
        expect(unit.errors).toEqual([]);
    });

    it('a change of a stored airport\'s remark still fits a full store', async () => {
        const storage = fullStorage();
        storage['KLN89B.TEST.profile_1.rmk99'] = icaoV2(testFacility('KLIT', 'A')) + pad('MINE') + pad('') + pad('');
        const {unit, props} = await apt6Unit('KLIT', {storage, facilities: fullFacilities()});
        await toLine(unit, 3);
        unit.panel.inner(2);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' KLIT           ', 'MINE            ', BLANK, 'B               ']);
        expect(scratchpad(unit)).not.toEqual(['Remrks', ' Full ']);
        expect(unit.errors).toEqual([]);
    });
});

describe('leaving on an ident without a match after a page turn', () => {
    it('brings back the airport APT 6 showed, though APT 6 was built while APT 5 showed no match', async () => {
        const {unit} = await apt6Unit('ZBAA');
        await showPage(unit, 'APT', 5);
        unit.panel.crsr();
        unit.panel.inner(-24); //Z to B: no airport
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(1); //APT 6, built before APT 5 gives ZBAA back
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt6Page);
        expect(pageRows(unit)[0].substring(1, 5)).toBe('ZBAA');
        unit.panel.crsr();
        unit.panel.inner(-24); //Z to B: no airport
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(-1); //back to APT 5: APT 6 gives back the airport it showed
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt5Page);
        expect(pageRows(unit)[0].substring(1, 5)).toBe('ZBAA');
        expect(pageRows(unit)[1]).not.toBe('  No Matching   ');
        expect(unit.errors).toEqual([]);
    });
});

describe('APT 5 entered from APT 6', () => {
    it('shows its first sub-page for an airport that comes later than the next draw', async () => {
        //The first airport's load is held, so APT 6 and then APT 5 show no airport; APT 5 is entered backwards, which asks
        //for its last sub-page at the next draw only. The power-on loaded the airport already (LastWaypoints): the
        //state is made fresh again, as for a type whose load at the power-on has not answered, so that the page loads
        //it
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(), facilityClient: gate.asClient(),
            storage: {[LAST_APT]: icaoV2(testFacility('ZBAA', 'A'))},
        });
        Object.assign(props.memory.aptPage, {facility: null, ident: '', lastMatch: null, nearest: false});
        gate.close();
        await showPage(unit, 'APT', 6);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' '.repeat(16));
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt5Page);
        expect(gate.descriptions()).toContain('get ZBAA');
        await gate.drain(() => unit.ticks(0));
        await unit.ticks();
        expect(pageRows(unit)[0].substring(1, 5)).toBe('ZBAA');
        //The first sub-page, not the last
        expect(pageRows(unit)[1]).toBe('ATIS   127.60   ');
        expect(unit.errors).toEqual([]);
    });
});

// #563: at the boot a remark whose airport the data base lacks is dropped (KLN 89 3-57, 3-66; the KLN 89 trainer, 2026-12-05)
describe('the remark of an airport the data base lacks (#563)', () => {
    it('is dropped at the boot, while the remark of a present airport shows on APT 6', async () => {
        const storage: Record<string, string> = {
            'KLN89B.TEST.profile_1.rmk0': ICAO.valueToStringV2(ICAO.value('A', 'K1', '', 'QGONE')) + pad('GONE') + pad('') + pad(''),
            'KLN89B.TEST.profile_1.rmk1': icaoV2(testFacility('KLIT', 'A')) + pad('HERE') + pad('') + pad(''),
        };
        const {unit, props} = await apt6Unit('KLIT', {storage});
        await unit.ticks(4);

        expect(pageRows(unit)[1]).toBe(pad('HERE'));
        expect(props.remarks.getWaypointsWithRemarks()).toEqual([aptIcao('KLIT')]);
        expect(unit.errors).toEqual([]);
    });
});
