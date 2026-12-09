import {describe, expect, it, vi} from 'vitest';
import {FacilityType, ICAO} from '@microsoft/msfs-sdk';
import {airport} from '@klncore/testing/navdata/builders';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {flashLooks, mainPage, poweredUnit} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask as areaMask, pageRows, showPage} from '../../harness/waypointPages';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {directTo, temporary} from '../../harness/navigation';
import {setFlightplan} from '../../harness/flightplan';
import {ACTIVE_ARROW} from '../../../src/data/Format';
import {REMARK_LINE_LENGTH} from '../../../src/settings/KLN89BUserRemarkSettings';
import {PageProps} from '../../../src/pages/Page';
import {Oth4Page} from '../../../src/pages/Oth4Page';
import {Usr0Page} from '../../../src/pages/UsrPage';

const ENT_PROMPT = '\uE010\uE011';
const BLANK = ' '.repeat(16);
const PLAIN = '.'.repeat(16);
/** The header in cells 7 to 20 (the KLN 89 trainer, 2026-12-05) */
const HEADER = 'User Waypoints  ';
/** The cursor's cells of a row, 8 to 20 */
const CURSOR = '.' + 'U'.repeat(13) + '..';
/** The dark tick of the delete question, which flashes as a prompt over 8 to 20 */
const DARK = '.' + 'B'.repeat(13) + '..';

/** A row of the list: the ident in cells 13 to 17 */
const row = (ident: string): string => `      ${ident.padEnd(5, ' ')}     `;
/** The delete question: `Del` 8-10, the ident 13-17, `?` 20 */
const question = (ident: string): string => ` Del  ${ident.padEnd(5, ' ')}  ?  `;

/**
 * The page area's mask at any tick: the cursor's cells read as underlined also on the dark tick of their flash, so that
 * the cursor's place reads the same at every tick; flashLooks tells the ticks apart
 */
function pageMask(unit: HeadlessUnit): string[] {
    return areaMask(unit).map(r => r.replace(/B/g, 'U'));
}

/** The mask of the page area with the cursor on the row given, 1 to 3 */
function onRow(r: number): string[] {
    const mask = [PLAIN, PLAIN, PLAIN, PLAIN];
    mask[r] = CURSOR;
    return mask;
}

/** A remark line as the store keeps it */
const pad = (text: string) => text.padEnd(REMARK_LINE_LENGTH, ' ');

/** A powered unit on the test database with the user waypoints given, in that order of creation, that shows OTH 4 */
async function oth4Unit(idents: string[]): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    idents.forEach((ident, i) => addUserWaypoint(props, ident, 46 + i / 10, 7 + i / 10));
    await showPage(unit, 'OTH', 4);
    await unit.ticks();
    return {unit, props};
}

/** The idents of the user waypoints in their saved slots */
function savedIdents(unit: HeadlessUnit): string[] {
    return Object.entries(unit.storage())
        .filter(([key, value]) => /\.usr\d+$/.test(key) && value !== '')
        .map(([, value]) => ICAO.stringV2ToValue((value as string).split(';')[0]).ident)
        .sort();
}

/** The idents in the repository */
function repositoryIdents(props: PageProps): string[] {
    const idents: string[] = [];
    props.facilityRepository.forEach(f => idents.push(f.icaoStruct.ident));
    return idents.sort();
}

describe('OTH 4', () => {
    it('OTH 4 lists the user waypoints by ident, digits first', async () => {
        const {unit} = await oth4Unit(['ZQA', '9B', 'AA', '9A']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth4Page);
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('9B'), row('AA')]);
        expect(pageMask(unit)).toEqual([PLAIN, PLAIN, PLAIN, PLAIN]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('OTH 4 ');
        expect(unit.errors).toEqual([]);
    });

    it('an empty OTH 4 shows its header alone; CRSR puts the cursor on row 2; ENT, CLR and the inner knob do nothing; the outer knob reaches rows 3 and 4, and Leg above row 2', async () => {
        const {unit, props} = await oth4Unit([]);
        expect(pageRows(unit)).toEqual([HEADER, BLANK, BLANK, BLANK]);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(1));
        const looks = await flashLooks(unit);
        expect(looks.text[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        unit.panel.clr();
        expect((await flashLooks(unit)).text[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        unit.panel.ent();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, BLANK, BLANK, BLANK]);
        expect((await flashLooks(unit)).text[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        expect(pageMask(unit)).toEqual(onRow(1));
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth4Page);
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(2));
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(3));
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(3));
        unit.panel.outer(-2);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(1));
        // Above the top row: Leg, the mode field of the frame (design of session 13, section 8.3)
        unit.panel.outer(-1);
        const onLeg = await flashLooks(unit);
        expect(pageMask(unit)).toEqual([PLAIN, PLAIN, PLAIN, PLAIN]);
        expect(onLeg.lit[2].substring(3, 6)).toBe('UUU');
        expect(repositoryIdents(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR lands on the top visible row; the outer knob moves to row 4, then scrolls and stops at the last entry; up it scrolls back to the top, then Leg', async () => {
        const {unit} = await oth4Unit(['9A', '9B', 'AA', 'AB', 'AC']);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(1));
        const seen: string[] = [];
        const read = async (direction: number) => {
            unit.panel.outer(direction);
            await unit.ticks();
            const mask = pageMask(unit);
            seen.push(pageRows(unit).slice(1).map(r => r.trim()).join(',') + ' @' + mask.indexOf(CURSOR));
        };
        for (const direction of [1, 1, 1, 1, 1, -1, -1, -1, -1, -1]) {
            await read(direction);
        }
        expect(seen).toEqual([
            '9A,9B,AA @2',
            '9A,9B,AA @3',
            '9B,AA,AB @3',
            'AA,AB,AC @3',
            'AA,AB,AC @3',
            'AA,AB,AC @2',
            'AA,AB,AC @1',
            '9B,AA,AB @1',
            '9A,9B,AA @1',
            // Above the top row once the list is at its top: Leg, the mode field (design of session 13, section 8.3)
            '9A,9B,AA @-1',
        ]);
        expect((await flashLooks(unit)).lit[2].substring(3, 6)).toBe('UUU');
        expect(unit.errors).toEqual([]);
    });

    it('the outer knob drops an open question also where it scrolls the list', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA', 'AB', 'AC']);
        unit.panel.crsr();
        unit.panel.outer(3);
        unit.panel.outer(-2);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, question('9B'), row('AA'), row('AB')]);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('9B'), row('AA')]);
        expect(pageMask(unit)).toEqual(onRow(1));
        unit.panel.outer(2);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('9B'), question('AA')]);
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9B'), row('AA'), row('AB')]);
        expect(pageMask(unit)).toEqual(onRow(3));
        unit.panel.ent();
        await unit.ticks();
        expect(repositoryIdents(props)).toEqual(['9A', '9B', 'AA', 'AB', 'AC']);
        expect(unit.errors).toEqual([]);
    });

    it('a scrolled list stays scrolled with the cursor off and the cursor comes back on the top visible row (T23)', async () => {
        const {unit} = await oth4Unit(['9A', '9B', 'AA', 'AB', 'AC']);
        unit.panel.crsr();
        unit.panel.outer(4);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('AA'), row('AB'), row('AC')]);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('AA'), row('AB'), row('AC')]);
        expect(pageMask(unit)).toEqual([PLAIN, PLAIN, PLAIN, PLAIN]);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('AA'), row('AB'), row('AC')]);
        expect(pageMask(unit)).toEqual(onRow(1));
        expect(unit.errors).toEqual([]);
    });

    it('CLR shows the delete question in cells 8 to 20, flashing as a prompt, with Ent', async () => {
        const {unit} = await oth4Unit(['9A', 'ZQD', 'AA']);
        unit.panel.crsr();
        await unit.ticks();
        let looks = await flashLooks(unit);
        expect(looks.text[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        unit.panel.outer(2);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('AA'), question('ZQD')]);
        looks = await flashLooks(unit);
        expect(looks.lit.map(r => r.substring(7))).toEqual(onRow(3));
        expect(looks.dark.map(r => r.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, DARK]);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(unit.errors).toEqual([]);
    });

    it('ENT deletes: the entries below move up and the cursor stays in the row; deleting the last leaves a blank row that keeps the cursor', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA', 'AB']);
        expect(savedIdents(unit)).toEqual(['9A', '9B', 'AA', 'AB']);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), question('9B'), row('AA')]);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('AA'), row('AB')]);
        expect(pageMask(unit)).toEqual(onRow(2));
        expect(repositoryIdents(props)).toEqual(['9A', 'AA', 'AB']);
        expect(savedIdents(unit)).toEqual(['9A', 'AA', 'AB']);
        unit.panel.outer(1);
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('AA'), BLANK]);
        expect(pageMask(unit)).toEqual(onRow(3));
        expect(repositoryIdents(props)).toEqual(['9A', 'AA']);
        expect(savedIdents(unit)).toEqual(['9A', 'AA']);
        //The blank row stays a stop: the knob leaves it and comes back
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(2));
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(3));
        expect(unit.errors).toEqual([]);
    });

    it('a second CLR drops the question; the outer knob drops it and moves the cursor to the entry above; the inner knob is ignored (T22)', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA']);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('9B'), row('AA')]);
        expect(pageMask(unit)).toEqual(onRow(2));
        unit.panel.clr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), question('9B'), row('AA')]);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), question('9B'), row('AA')]);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('9B'), row('AA')]);
        expect(pageMask(unit)).toEqual(onRow(1));
        //An ENT after the drop deletes nothing
        unit.panel.ent();
        await unit.ticks();
        expect(repositoryIdents(props)).toEqual(['9A', '9B', 'AA']);
        expect(unit.errors).toEqual([]);
    });

    it('deleting a user waypoint deletes its remark (#563)', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B']);
        const nineA = ICAO.value('U', USER_WAYPOINT, '', '9A');
        props.remarks.saveRemarks(nineA, [pad('REMARK'), pad(''), pad('')]);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(['Wpts w/Remarks  ', '      9A    U   ', BLANK, BLANK]);
        unit.panel.inner(-1);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9B'), BLANK, BLANK]);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(['Wpts w/Remarks  ', BLANK, BLANK, BLANK]);
        expect(props.remarks.hasRemarks(nineA)).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('deleting the waypoint USR shows takes the USR type to USR 0 for the ident 0 (#487)', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        addUserWaypoint(props, '9A', 46.5, 7.5);
        const nineB = addUserWaypoint(props, '9B', 46.6, 7.6);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        unit.panel.pushScan();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' 9B             ');
        //A creation for 9C, started and left half finished
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(1); //B to C
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        unit.panel.outer(4); //User Pos L/L?
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.usrPage.creation).not.toBeNull();
        unit.panel.crsr();
        await showPage(unit, 'OTH', 4);
        await unit.ticks();
        //Leaving the type gave back 9B and forgot the creation (UsrPage.destroy)
        expect(props.memory.usrPage.facility).toBe(nineB);
        expect(props.memory.usrPage.creation).toBeNull();
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), BLANK, BLANK]);
        expect(props.memory.usrPage).toEqual({facility: null, ident: '0', lastMatch: null, nearest: false, creation: null});
        unit.panel.crsr();
        unit.panel.outer(-6);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect(pageRows(unit)).toEqual([' 0     USR at:  ', ' User Pos L/L?  ', ' User Pos R/D?  ', ' Present Pos?   ']);
        expect(props.memory.usrPage.creation).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    // A user waypoint named 0 exists: the ident 0 after the deletion has a match, so USR shows that waypoint and not
    // USR 0, which would offer to create a waypoint that is stored already
    it('deleting the waypoint USR shows takes the USR type to the waypoint 0 when one is stored', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const zero = addUserWaypoint(props, '0', 46.4, 7.4);
        addUserWaypoint(props, '9B', 46.6, 7.6);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        unit.panel.pushScan();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' 9B             ');
        await showPage(unit, 'OTH', 4);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('0'), BLANK, BLANK]);
        expect(props.memory.usrPage).toEqual({facility: zero, ident: '0', lastMatch: null, nearest: false, creation: null});
        unit.panel.crsr();
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(Usr0Page);
        expect(pageRows(unit)[0]).toBe(' 0              ');
        expect(unit.errors).toEqual([]);
    });

    it('deleting the waypoint 0 that USR shows takes the USR type to USR 0 for the ident 0', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        addUserWaypoint(props, '0', 46.4, 7.4);
        addUserWaypoint(props, '9B', 46.6, 7.6);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' 0              ');
        await showPage(unit, 'OTH', 4);
        unit.panel.crsr();
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9B'), BLANK, BLANK]);
        expect(props.memory.usrPage).toEqual({facility: null, ident: '0', lastMatch: null, nearest: false, creation: null});
        expect(unit.errors).toEqual([]);
    });

    it('deleting another waypoint leaves the waypoint USR shows', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const nineA = addUserWaypoint(props, '9A', 46.5, 7.5);
        addUserWaypoint(props, '9B', 46.6, 7.6);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' 9A             ');
        await showPage(unit, 'OTH', 4);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), BLANK, BLANK]);
        expect(props.memory.usrPage.facility).toBe(nineA);
        expect(props.memory.usrPage.ident).toBe('9A');
        expect(unit.errors).toEqual([]);
    });

    it('a list follows its store while it shows', async () => {
        const {unit, props} = await oth4Unit(['9B']);
        expect(pageRows(unit)).toEqual([HEADER, row('9B'), BLANK, BLANK]);
        addUserWaypoint(props, '9A', 46, 7);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('9B'), BLANK]);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth4Page);
        expect(unit.errors).toEqual([]);
    });

    it('a list left no longer follows its store', async () => {
        const {unit, props} = await oth4Unit(['9B']);
        const left = mainPage(unit).getPage() as Oth4Page;
        const entries = vi.spyOn(left as unknown as { entries: () => unknown }, 'entries');
        addUserWaypoint(props, '9C', 46.2, 7.2);
        expect(entries).toHaveBeenCalledTimes(1); // Precondition: the spy sees the list follow
        await showPage(unit, 'OTH', 5);
        await unit.ticks();
        entries.mockClear();
        addUserWaypoint(props, '9A', 46, 7);
        props.facilityRepository.remove(ICAO.value('U', USER_WAYPOINT, '', '9B'));
        expect(entries).not.toHaveBeenCalled();
        expect(unit.errors).toEqual([]);
    });

    it('drops an open question when its entry leaves the row by a change of the store, so that ENT deletes nothing', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA']);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), question('9B'), row('AA')]);
        props.facilityRepository.remove(ICAO.value('U', USER_WAYPOINT, '', '9A'));
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9B'), row('AA'), BLANK]);
        expect(pageMask(unit)).toEqual(onRow(2));
        unit.panel.ent();
        await unit.ticks();
        expect(repositoryIdents(props)).toEqual(['9B', 'AA']);
        expect(unit.errors).toEqual([]);
    });

    it('a scrolled list that a change of the store shrinks below its first row shows its last entries', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA', 'AB', 'AC']);
        unit.panel.crsr();
        unit.panel.outer(4);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('AA'), row('AB'), row('AC')]);
        for (const ident of ['AA', 'AB', 'AC']) {
            props.facilityRepository.remove(ICAO.value('U', USER_WAYPOINT, '', ident));
        }
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('9B'), BLANK]);
        expect(unit.errors).toEqual([]);
    });
});

describe('OTH 4 and the active waypoint (the trainer, 2026-12-06; design of session 8b, section 10)', () => {
    /** The cells 0 to 5 of status rows 2 and 3 */
    const scratchpad = (unit: HeadlessUnit) => unit.screen.text().slice(2).map(r => r.substring(0, 6));
    /** A row with the arrow in cell 19 of the screen, the 13th of the area's 16 cells */
    const arrowRow = (ident: string, arrow: string) => `      ${ident.padEnd(5, ' ')} ${arrow}   `;

    /** The unit of waypoints 9A, 9B, AA with a Direct To to 9B */
    async function activeUnit() {
        const booted = await oth4Unit(['9A', '9B', 'AA']);
        const target = booted.props.facilityRepository.get(ICAO.value('U', USER_WAYPOINT, '', '9B'))!;
        directTo(booted.props, {lat: 46, lon: 7}, target);
        await booted.unit.ticks();
        return {...booted, target};
    }

    it('marks the active waypoint with the arrow in cell 19 and no other, and the arrow goes with the Direct To', async () => {
        const {unit, props} = await activeUnit();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), arrowRow('9B', ACTIVE_ARROW), row('AA')]);
        expect(ACTIVE_ARROW).toBe('\u25B6');
        props.memory.nav.activeWaypoint.cancelDirectTo();
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('9B'), row('AA')]);
        expect(unit.errors).toEqual([]);
    });

    it('CLR on the active waypoint shows Active Wpt in reverse video, opens no question and keeps the waypoint', async () => {
        const {unit, props} = await activeUnit();
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Active', ' Wpt  ']);
        expect(unit.screen.mask().slice(2).map(r => r.substring(0, 6))).toEqual(['IIIIII', 'IIIIII']);
        expect(pageRows(unit)[2]).toBe(arrowRow('9B', ACTIVE_ARROW));
        unit.panel.ent();
        await unit.ticks();
        expect(repositoryIdents(props)).toEqual(['9A', '9B', 'AA']);
        expect(unit.errors).toEqual([]);
    });

    it('CLR on another row asks as before', async () => {
        const {unit, props} = await activeUnit();
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(question('9A'));
        expect(scratchpad(unit)).not.toEqual(['Active', ' Wpt  ']);
        unit.panel.ent();
        await unit.ticks();
        expect(repositoryIdents(props)).toEqual(['9B', 'AA']);
        expect(unit.errors).toEqual([]);
    });

    it('an airport of the same ident as a user waypoint is not the active waypoint of its row: no arrow, CLR asks', async () => {
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), airport('9B', 47, 8)]});
        ['9A', '9B', 'AA'].forEach((ident, i) => addUserWaypoint(props, ident, 46 + i / 10, 7 + i / 10));
        const apt = (await props.facilityLoader.getFacility(FacilityType.Airport, ICAO.value('A', '', '', '9B')));
        directTo(props, {lat: 46, lon: 7}, apt);
        await showPage(unit, 'OTH', 4);
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('9B');
        expect(pageRows(unit)).toEqual([HEADER, row('9A'), row('9B'), row('AA')]);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe(question('9B'));
        expect(unit.errors).toEqual([]);
    });
});

describe('OTH 4 and the flight plans (3-65, C-1; the trainer, #253)', () => {
    const scratchpad = (unit: HeadlessUnit) => unit.screen.text().slice(2).map(r => r.substring(0, 6));
    /** A row with the text in cells 18 to 20 of the screen, after the ident */
    const numberRow = (ident: string, number: string) => `      ${ident.padEnd(5, ' ')} ${number}   `;

    function wpt(props: PageProps, ident: string) {
        return props.facilityRepository.get(ICAO.value('U', USER_WAYPOINT, '', ident))!;
    }

    it('shows the number of the lowest plan that holds the user waypoint in cell 19', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA']);
        setFlightplan(props, 7, [wpt(props, '9A'), wpt(props, '9B')]);
        setFlightplan(props, 3, [wpt(props, '9A')]);
        setFlightplan(props, 0, [wpt(props, 'AA')]);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, numberRow('9A', '3'), numberRow('9B', '7'), numberRow('AA', '0')]);
        expect(unit.errors).toEqual([]);
    });

    it('the arrow wins cell 19 for the active waypoint', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA']);
        setFlightplan(props, 3, [wpt(props, '9A'), wpt(props, '9B')]);
        directTo(props, {lat: 46, lon: 7}, wpt(props, '9B'));
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, numberRow('9A', '3'), numberRow('9B', ACTIVE_ARROW), row('AA')]);
    });

    it('CLR on a waypoint a plan holds shows Used / In Fpl and asks nothing; the row and the cursor stay', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA']);
        setFlightplan(props, 5, [wpt(props, '9A')]);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual([' Used ', 'In Fpl']);
        expect(pageRows(unit)[1]).toBe(numberRow('9A', '5'));
        expect(pageMask(unit)).toEqual(onRow(1));
        unit.panel.ent();
        await unit.ticks();
        expect(repositoryIdents(props)).toEqual(['9A', '9B', 'AA']);
        expect(unit.errors).toEqual([]);
    });

    it('Active / Wpt comes first for the active waypoint in a plan (FPL 0 and FPL 2)', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA']);
        setFlightplan(props, 0, [wpt(props, '9A'), wpt(props, '9B')]);
        setFlightplan(props, 2, [wpt(props, '9B')]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary({lat: 46, lon: 7}), 1);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Active', ' Wpt  ']);
        expect(repositoryIdents(props)).toEqual(['9A', '9B', 'AA']);
    });

    it('the number follows a plan edit while OTH 4 shows', async () => {
        const {unit, props} = await oth4Unit(['9A', '9B', 'AA']);
        expect(pageRows(unit)[1]).toBe(row('9A'));
        setFlightplan(props, 4, [wpt(props, '9A')]);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(numberRow('9A', '4'));
        setFlightplan(props, 4, []);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(row('9A'));
    });
});
