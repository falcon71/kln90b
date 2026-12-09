import {describe, expect, it, vi} from 'vitest';
import {AirportFacility, ICAO, IcaoValue} from '@microsoft/msfs-sdk';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {flashLooks, mainPage, poweredUnit} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {pageMask as areaMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {REMARK_LINE_LENGTH} from '../../../src/settings/KLN89BUserRemarkSettings';
import {PageProps} from '../../../src/pages/Page';
import {Oth5Page} from '../../../src/pages/Oth5Page';
import {Apt6Page} from '../../../src/pages/AptPage';
import {Usr3Page} from '../../../src/pages/UsrPage';

const ENT_PROMPT = '\uE010\uE011';
const LAST_APT = 'KLN89.TEST.profile_1.lastApt';
const BLANK = ' '.repeat(16);
const PLAIN = '.'.repeat(16);
/** The header in cells 7 to 20 (the KLN 89 trainer, 2026-12-05) */
const HEADER = 'Wpts w/Remarks  ';
/** The cursor's cells of a row, 8 to 20 */
const CURSOR = '.' + 'U'.repeat(13) + '..';
const DARK = '.' + 'B'.repeat(13) + '..';
/** Row 1 of APT 6 and USR 3 without a remark (the KLN 89 trainer, 2026-12-05) */
const REMARKS_ROW = '  [Remarks]     ';

/** A row of the list: the ident in cells 13 to 17, A or U in 19 */
const row = (ident: string, letter: 'A' | 'U'): string => `      ${ident.padEnd(5, ' ')} ${letter}   `;
/** The delete question: `Del` 8-10, the ident 13-17, the letter 19, `?` 20 */
const question = (ident: string, letter: 'A' | 'U'): string => ` Del  ${ident.padEnd(5, ' ')} ${letter}?  `;

/** A remark line as the store keeps it */
const pad = (text: string) => text.padEnd(REMARK_LINE_LENGTH, ' ');
const REMARK: [string, string, string] = [pad('REMARK'), pad(''), pad('')];

/** The ICAO of an airport of the test database */
const aptIcao = (ident: string): IcaoValue => (testFacility(ident, 'A') as AirportFacility).icaoStruct;
/** The ICAO of a user waypoint */
const usrIcao = (ident: string): IcaoValue => ICAO.value('U', USER_WAYPOINT, '', ident);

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

/**
 * A powered unit on the test database with the user waypoint 9A, remarks for KLIT, 9A and ZBAA, and KLIT the last
 * airport, that shows OTH 5
 */
async function oth5Unit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({
        facilities: testDatabase(), ...options,
        storage: {[LAST_APT]: icaoV2(testFacility('KLIT', 'A'))},
    });
    addUserWaypoint(props, '9A', 46.5, 7.5);
    props.remarks.saveRemarks(aptIcao('ZBAA'), REMARK);
    props.remarks.saveRemarks(usrIcao('9A'), REMARK);
    props.remarks.saveRemarks(aptIcao('KLIT'), REMARK);
    await showPage(unit, 'OTH', 5);
    await unit.ticks();
    return {unit, props};
}

describe('OTH 5', () => {
    it('OTH 5 lists the airports and user waypoints with remarks, A and U in cell 19', async () => {
        const {unit} = await oth5Unit();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth5Page);
        expect(pageRows(unit)).toEqual([HEADER, row('9A', 'U'), row('KLIT', 'A'), row('ZBAA', 'A')]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('OTH 5 ');
        expect(unit.errors).toEqual([]);
    });

    it('its empty list shows the header alone', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        addUserWaypoint(props, '9A', 46.5, 7.5);
        await showPage(unit, 'OTH', 5);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, BLANK, BLANK, BLANK]);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(1));
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, BLANK, BLANK, BLANK]);
        expect(unit.errors).toEqual([]);
    });

    it('above the top row the outer knob reaches Leg, the mode field of the frame, and stops; clockwise returns to row 1 (design of session 13, section 8.3)', async () => {
        const {unit} = await oth5Unit();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)).toEqual(onRow(1));
        unit.panel.outer(-1);
        let looks = await flashLooks(unit);
        expect(pageMask(unit)).toEqual([PLAIN, PLAIN, PLAIN, PLAIN]);
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        unit.panel.outer(-1);
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        expect(pageRows(unit)).toEqual([HEADER, row('9A', 'U'), row('KLIT', 'A'), row('ZBAA', 'A')]);
        unit.panel.outer(1);
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('...');
        expect(pageMask(unit)).toEqual(onRow(1));
        expect(unit.errors).toEqual([]);
    });

    it('CLR shows the delete question with the letter in 19, flashing as a prompt, with Ent', async () => {
        const {unit} = await oth5Unit();
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, question('9A', 'U'), row('KLIT', 'A'), row('ZBAA', 'A')]);
        const looks = await flashLooks(unit);
        expect(looks.lit.map(r => r.substring(7))).toEqual(onRow(1));
        expect(looks.dark.map(r => r.substring(7))).toEqual([PLAIN, DARK, PLAIN, PLAIN]);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A', 'U'), question('KLIT', 'A'), row('ZBAA', 'A')]);
        expect(unit.errors).toEqual([]);
    });

    it('deleting a remark keeps the waypoint, and USR 3 shows [Remarks] again', async () => {
        const {unit, props} = await oth5Unit();
        unit.panel.crsr();
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('KLIT', 'A'), row('ZBAA', 'A'), BLANK]);
        expect(pageMask(unit)).toEqual(onRow(1));
        expect(props.remarks.hasRemarks(usrIcao('9A'))).toBe(false);
        expect(props.facilityRepository.get(usrIcao('9A'))).toBeDefined();
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('      9A        ');
        await showPage(unit, 'USR', 3);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr3Page);
        expect(pageRows(unit)).toEqual([' 9A             ', REMARKS_ROW, BLANK, BLANK]);
        expect(unit.errors).toEqual([]);
    });

    it("APT 6 after deleting an airport's remark shows [Remarks]", async () => {
        const {unit, props} = await oth5Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A', 'U'), row('ZBAA', 'A'), BLANK]);
        expect(props.remarks.hasRemarks(aptIcao('KLIT'))).toBe(false);
        expect(props.remarks.hasRemarks(aptIcao('ZBAA'))).toBe(true);
        unit.panel.crsr();
        await showPage(unit, 'APT', 6);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt6Page);
        expect(pageRows(unit)).toEqual([' KLIT           ', REMARKS_ROW, BLANK, BLANK]);
        expect(unit.errors).toEqual([]);
    });

    it('a list left no longer follows its store', async () => {
        const {unit, props} = await oth5Unit();
        const left = mainPage(unit).getPage() as Oth5Page;
        const entries = vi.spyOn(left as unknown as { entries: () => unknown }, 'entries');
        props.remarks.deleteRemarks(aptIcao('ZBAA'));
        expect(entries).toHaveBeenCalledTimes(1); // Precondition: the spy sees the list follow
        await showPage(unit, 'OTH', 4);
        await unit.ticks();
        entries.mockClear();
        props.remarks.saveRemarks(aptIcao('ZBAA'), REMARK);
        props.remarks.deleteRemarks(aptIcao('KLIT'));
        expect(entries).not.toHaveBeenCalled();
        expect(unit.errors).toEqual([]);
    });

    it('a list follows its store while it shows', async () => {
        const {unit, props} = await oth5Unit();
        props.remarks.deleteRemarks(aptIcao('KLIT'));
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A', 'U'), row('ZBAA', 'A'), BLANK]);
        props.remarks.saveRemarks(aptIcao('KLIT'), REMARK);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([HEADER, row('9A', 'U'), row('KLIT', 'A'), row('ZBAA', 'A')]);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth5Page);
        expect(unit.errors).toEqual([]);
    });
});
