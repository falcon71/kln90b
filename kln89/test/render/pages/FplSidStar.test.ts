import {afterEach, describe, expect, it} from 'vitest';
import {AirportFacility, Facility, LegTurnDirection, VorFacility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {pointBefore} from '@klncore/testing/navdata/geometry';
import {airport, intersection} from '@klncore/testing/navdata/builders';
import {Leg, sid, star, withProcedures} from '@klncore/testing/navdata/procedures';
import {KLNFixType, KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {COVERS, flashLooks, HOME, loseFix, mainPage, poweredUnit, press, pageId, scratchpad} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {
    flightplanCursor, rowHeads, blankEndRow, fplRow, setFlightplan, labelRow, appRow, appLabelRow, whole, insertLegs,
    showFpl0, directToOffPlan, cell7,
} from '../../harness/flightplan';
import {clearMessages, directTo, temporary} from '../../harness/navigation';
import {destination, fromTo, Position, SIM_EARTH_NM, positionOf as at, simNm as nm} from '../../harness/geo';
import {moveAircraft} from '../../harness/nearest';
import {approachLegs} from '../../harness/approaches';
import {sidStarLegs, sidStarWorld} from '../../harness/sidStars';
import {PageProps} from '../../../src/pages/Page';
import {FplPage} from '../../../src/pages/FplPage';
import {Apt7Page} from '../../../src/pages/Apt7Page';
import {Apt8Page} from '../../../src/pages/Apt8Page';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {FplMakeRoomPage} from '../../../src/pages/FplMakeRoomPage';
import {WaypointTypePage} from '../../../src/pages/WaypointTypePage';

// FPL 0 with a SID and a STAR beside an approach (design of session 20, sections 8.1, 8.2 and 8.5; the KLN 89 trainer,
// 2026-12-11, report of session 20, sections 7, F4, F6 and F7). The approach's own rows are session 18's
// (FplApproach.test.ts); texts and cells are the trainer's unless a test says it holds a call of the design. The trainer
// showed a STAR only: a SID's header, prompts and rows are the design's (8.1, 8.2) and the program's texts

type World = ReturnType<typeof sidStarWorld>;

const LEG_FROM = '\u250C';
const LEG_BAR = '\u2502';
const LEG_TO = '\u2514';
const ARROW = '\u25B6';
/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;
/** A navdata cycle that ended long before the test's clock: the data base is expired */
const EXPIRED_RANGE = 'MAR19APR16/26';

/** The SID's header with the cursor off: the name right-aligned in cells 8 to 13, `-SID` from 14 (design 8.1, figure 5-37) */
const KENOS3_HEADER = ' KENOS3-SID     ';
/** The STAR's header: ` TRUDO1-STAR` with `TRUDO1` from cell 8 (the trainer, section 7 and F4) */
const TRUDO1_HEADER = ' TRUDO1-STAR    ';
/** The approach's header (the trainer, F4: `NDB` col 8, `01L` col 14, `KMKE` col 19) */
const NDB_01L_HEADER = ' NDB   01L  KMKE';
/** The fence after the MAP */
const FENCE = '*NO WPT SEQ     ';
/**
 * The headers' prompts under the cursor, from cell 8: the STAR's the trainer's (section 7, F6: `CHANGE` col 8, `STAR?` col
 * 15-19), the SID's the design's (8.2) with the program's texts, the approach's session 18's
 */
const CHANGE_SID = ' CHANGE SID?    ';
const CHANGE_STAR = ' CHANGE STAR?   ';
const DELETE_STAR = ' DELETE STAR?   ';
const DELETE_SID = ' DELETE SID?    ';
const CHANGE_APPR = ' CHANGE APPR?   ';
/** The prompt's look: underlined over cells 8 to 22, the whole field dark on the dark tick (the trainer, section 7, F6) */
const PROMPT_LIT = '.' + 'U'.repeat(15);
const PROMPT_DARK = '.' + 'B'.repeat(15);

/** A row of a SID or STAR waypoint: the `.` separator in cell 10, the bare ident from 11 (design 8.1; the trainer, section 7) */
function sidStarRow(cell7: string, number: number, ident: string, value: string): string {
    return `${cell7}${String(number).padStart(2)}.${ident.padEnd(5)}  ${value.padStart(5)}`;
}

function sidStarLabelRow(cell7: string, number: number, ident: string): string {
    return sidStarRow(cell7, number, ident, '').substring(0, 12) + '>Dis';
}

/** The idents of FPL 0 with the type of each leg, read from the legs here */
function plan(props: PageProps): string[] {
    const types = {[KLNLegType.USER]: ':', [KLNLegType.SID]: 'S', [KLNLegType.STAR]: 'T', [KLNLegType.APP]: 'A'};
    return props.memory.flightplans[0].getLegs().map(leg => types[leg.type] + leg.wpt.icaoStruct.ident);
}

/** A unit on the test database and the SID/STAR world, the world's airports replaced by those of `airports` */
async function worldUnit(world: World, options: BootOptions = {}, airports: AirportFacility[] = []) {
    const replaced = (f: Facility) => airports.some(a => a.icaoStruct.ident === f.icaoStruct.ident);
    const facilities = [...testDatabase(), ...world.facilities.filter(f => !replaced(f)), ...airports];
    return poweredUnit({...options, facilities});
}

/**
 * FPL 0 `KUGN [KENOS3 RW05 LEESR] BAE [TRUDO1 01L] [NDB 01L by MK] KMKE`, a Direct To off the plan, FPL 0 shown with the
 * cursor off. The STAR's CAPPY carries the fix type IAF, as the conversion of a real STAR may set one on a SID's or a
 * STAR's leg, so that its row shows whether a suffix is drawn there
 */
async function threeUnit(options: BootOptions = {}) {
    const world = sidStarWorld();
    const {unit, props} = await worldUnit(world, options);
    setFlightplan(props, 0, [world.kugn, world.bae, world.kmke]);
    insertLegs(props, 2, await approachLegs(props, world.kmke, 'NDB 01L', 'MK'));
    const star = await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null);
    insertLegs(props, 2, star.map(leg => leg.wpt.icaoStruct.ident === 'CAPPY' ? {...leg, fixType: KLNFixType.IAF} : leg));
    insertLegs(props, 1, await sidStarLegs(props, world.kugn, 'KENOS3', KLNLegType.SID, '05', 'LEESR'));
    expect(plan(props)).toEqual([
        ':KUGN', 'SRW05', 'SDAREN', 'SKENOS', 'SLEESR', ':BAE', 'TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY',
        'AMK', 'AMK', 'ARW01L', 'ABAE', ':KMKE',
    ]);
    await unit.ticks(CALCULATION);
    await directToOffPlan(unit, props);
    await showFpl0(unit);
    return {unit, props, world};
}

/**
 * The trainer's FPL 0 of section 7 and F6, `ADAME BAE [TRUDO1 01L] KMKE`, a Direct To off the plan, FPL 0 shown
 * @param kmke the KMKE the STAR is built from and the database holds
 */
async function starUnit(world: World = sidStarWorld(), kmke: AirportFacility = world.kmke, options: BootOptions = {}) {
    const {unit, props} = await worldUnit(world, options, [kmke]);
    const adame = testDatabase().find(f => f.icaoStruct.ident === 'ADAME')!;
    setFlightplan(props, 0, [adame, world.bae, kmke]);
    insertLegs(props, 2, await sidStarLegs(props, kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
    await unit.ticks(CALCULATION);
    await directToOffPlan(unit, props);
    await showFpl0(unit);
    return {unit, props, world};
}

/** A procedure's header under the cursor reads as its text without cell 7 (`CHANGE STAR?`) */
const {cursorAt, walk, walkTo} = flightplanCursor((row, mask) => /^\.[UB]{15}$/.test(mask) ? row.substring(1).trim() : null);

/** The unit can read the course, 300, from the indicator */
async function readCourse(unit: HeadlessUnit, props: PageProps): Promise<void> {
    coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', true);
    coreSimEnv().sim.set('NAV OBS:1', 'degrees', 300);
    await unit.ticks(2 * CALCULATION);
    expect(props.modeController.isObsReadFromIndicator()).toBe(true);
}

/** The OBS key, and the mode it is expected to lead to */
async function pressObs(unit: HeadlessUnit, props: PageProps, mode: 'OBS' | 'Leg'): Promise<void> {
    unit.panel.obs();
    await unit.ticks(CALCULATION);
    expect(props.modeController.isObsModeActive()).toBe(mode === 'OBS');
}

//The trainer, 2027-01-01, 2 runs for each header. The cursor stays, so the header reads its prompt
describe('the OBS key with the course read from the indicator takes back a header\'s DELETE', () => {
    it.each(['SID', 'APPR'])('back to Leg: DELETE %s? is CHANGE again, and ENT deletes nothing (#669)', async type => {
        const {unit, props} = await threeUnit();
        props.modeController.switchToEnrObsMode();
        await readCourse(unit, props);
        const before = plan(props);
        await press(unit, 'crsr');
        await walkTo(unit, `CHANGE ${type}?`);
        await press(unit, 'clr');
        expect(cursorAt(unit)).toBe(`DELETE ${type}?`);
        await pressObs(unit, props, 'Leg');
        expect(cursorAt(unit)).toBe(`CHANGE ${type}?`);
        await press(unit, 'ent');
        expect(plan(props)).toEqual(before);
    });

    it.each(['SID', 'APPR'])('into OBS mode: DELETE %s? is CHANGE again, and ENT deletes nothing (#745)', async type => {
        const {unit, props} = await threeUnit();
        await readCourse(unit, props);
        const before = plan(props);
        await press(unit, 'crsr');
        await walkTo(unit, `CHANGE ${type}?`);
        await press(unit, 'clr');
        expect(cursorAt(unit)).toBe(`DELETE ${type}?`);
        await pressObs(unit, props, 'OBS');
        expect(cursorAt(unit)).toBe(`CHANGE ${type}?`);
        await press(unit, 'ent');
        expect(plan(props)).toEqual(before);
    });
});

function messages(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
}

describe('FPL 0 with a SID, a STAR and an approach (design of session 20, section 8.1; the STAR\'s rows the trainer\'s, section 7 and F4)', () => {
    it('cursor off: KUGN, the SID\'s header from cell 8, its `.` rows, KMKE pinned', async () => {
        const {unit} = await threeUnit();
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 1, 'KUGN'),
            KENOS3_HEADER,
            sidStarRow(' ', 2, 'RW05', '----'),
            fplRow(' ', 16, 'KMKE', '----'),
        ]);
        expect(unit.errors).toEqual([]);
    });

    it('the stops: each header before its procedure\'s rows, the numbers running on across the three', async () => {
        const {unit} = await threeUnit();
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('label');
        expect(await walk(unit, 21)).toEqual([
            'CHANGE SID?', '2', '3', '4', '5', '6', 'CHANGE STAR?', '7', '8', '9', '10', '11', 'CHANGE APPR?',
            '12', '13', '14', '15', '16', '17', '17', '17',
        ]);
        //Back: the label only after the top row at the start, the fence's (the trainer, 2026-12-28, E.5). From there the cursor
        //is on the top row, and the row above a header there is a waypoint, never the label (E.1; #644)
        expect(await walk(unit, -21)).toEqual([
            '16', '15', 'label', '14', '13', '12', 'CHANGE APPR?', '11', '10', '9', '8', '7', 'CHANGE STAR?',
            '6', '5', '4', '3', '2', 'CHANGE SID?', '1', 'mode',
        ]);
        expect(unit.errors).toEqual([]);
    });

    it('the rows on the way: `5.LEESR 6:BAE`, the STAR\'s header, `7.TRUDO`, `11.CAPPY` bare with its IAF type, the approach as in session 18', async () => {
        const {unit} = await threeUnit();
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE STAR?');
        expect(pageRows(unit)).toEqual([
            sidStarLabelRow(' ', 5, 'LEESR'),
            fplRow(' ', 6, 'BAE', '----'),
            CHANGE_STAR,
            fplRow(' ', 16, 'KMKE', '----'),
        ]);
        expect(await walk(unit, 1)).toEqual(['7']);
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 6, 'BAE'),
            TRUDO1_HEADER,
            sidStarRow(' ', 7, 'TRUDO', '----'),
            fplRow(' ', 16, 'KMKE', '----'),
        ]);
        await walkTo(unit, '12');
        expect(pageRows(unit)).toEqual([
            sidStarLabelRow(' ', 11, 'CAPPY'),
            NDB_01L_HEADER,
            appRow(' ', 12, 'MKi', '----'),
            fplRow(' ', 16, 'KMKE', '----'),
        ]);
        //Past the fence onto BAEh, which the bottom row does not show: BAEh in row 2 (session 18)
        await walkTo(unit, '15');
        expect(pageRows(unit)).toEqual([
            appLabelRow(' ', 14, 'RW01Lm'),
            FENCE,
            appRow(' ', 15, 'BAEh', '----'),
            fplRow(' ', 16, 'KMKE', '----'),
        ]);
        await walkTo(unit, '17');
        expect(pageRows(unit)).toEqual([FENCE.substring(0, 12) + '>Dis', appRow(' ', 15, 'BAEh', '----'), fplRow(' ', 16, 'KMKE', '----'), blankEndRow(17)]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the cursor on a header (design of session 20, section 8.2; the STAR\'s the trainer\'s, section 7, F5 and F6)', () => {
    it('ENT on CHANGE STAR? behind a SID acts on the STAR: APT 7 of KMKE on its STAR screen, the cursor on TRUDO1 (design 8.2)', async () => {
        const {unit, props} = await threeUnit();
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE STAR?');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        expect(props.memory.aptPage.facility?.icaoStruct.ident).toBe('KMKE');
        //KMKE has a SID and two STARs: the STAR screen, RYDER4 before TRUDO1
        expect(pageRows(unit)).toEqual([' KMKE      STAR ', ' 1 RYDER4       ', ' 2 TRUDO1       ', ' '.repeat(16)]);
        expect(pageMask(unit)[2].replace(/B/g, 'U')).toBe('...UUUUUU.......');
        expect(unit.errors).toEqual([]);
    });

    it('ENT on CHANGE APPR? behind a SID and a STAR acts on the approach: APT 8 of KMKE, the cursor on NDB 01L', async () => {
        const {unit, props} = await threeUnit();
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE APPR?');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        expect(props.memory.aptPage.facility?.icaoStruct.ident).toBe('KMKE');
        expect(pageRows(unit)).toEqual([' KMKE      IAP  ', ' 1 NDB   01L    ', ' 2 NDB   07R    ', ' '.repeat(16)]);
        expect(pageMask(unit)[1].replace(/B/g, 'U')).toMatch(/^\.\.\.U+\.*$/);
        expect(unit.errors).toEqual([]);
    });

    it('only the header under the cursor shows its prompt: a one-leg STAR right before the approach, each header in turn', async () => {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        setFlightplan(props, 0, [world.bae, world.kmke]);
        insertLegs(props, 1, await approachLegs(props, world.kmke, 'NDB 01L', 'MK'));
        insertLegs(props, 1, (await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null)).slice(-1));
        expect(plan(props)).toEqual([':BAE', 'TCAPPY', 'AMK', 'AMK', 'ARW01L', 'ABAE', ':KMKE']);
        await unit.ticks(CALCULATION);
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE APPR?');
        expect(pageRows(unit)).toEqual([TRUDO1_HEADER, sidStarRow(' ', 2, 'CAPPY', '----'), CHANGE_APPR, fplRow(' ', 7, 'KMKE', '----')]);
        expect(await walk(unit, -2)).toEqual(['2', 'CHANGE STAR?']);
        expect(pageRows(unit)).toEqual([CHANGE_STAR, sidStarRow(' ', 2, 'CAPPY', '----'), NDB_01L_HEADER, fplRow(' ', 7, 'KMKE', '----')]);
        expect(unit.errors).toEqual([]);
    });

    it('a STAR\'s header on the top row holds no label: counter-clockwise the label scrolls one row up over it (as session 18\'s q5-fpl0-or1)', async () => {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        setFlightplan(props, 0, [world.kmke]);
        insertLegs(props, 0, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        expect(plan(props)).toEqual(['TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY', ':KMKE']);
        //A Direct To to VEENA: its from waypoint TRUDO on the top row, the header and the empty row above it scrolled away
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showFpl0(unit);
        expect(pageRows(unit)[0].substring(0, 9)).toBe('  1.TRUDO');
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('label');
        expect(await walk(unit, -4)).toEqual(['1', 'CHANGE STAR?', 'label', 'mode']);
        expect(await walk(unit, 1)).toEqual(['label']);
        expect(pageRows(unit).slice(0, 2)).toEqual(['            >Dis', TRUDO1_HEADER]);
        expect(unit.errors).toEqual([]);
    });

    it('CHANGE STAR? is a prompt: CHANGE in 8, STAR? in 15 to 19, underlined 8 to 22, dark as a whole; CLR DELETE STAR? and back', async () => {
        const {unit} = await starUnit();
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE STAR?');
        const r = pageRows(unit).indexOf(CHANGE_STAR);
        let looks = await flashLooks(unit);
        expect(looks.text[r].substring(7)).toBe(CHANGE_STAR);
        expect(looks.lit[r].substring(7)).toBe(PROMPT_LIT);
        expect(looks.dark[r].substring(7)).toBe(PROMPT_DARK);
        await press(unit, 'clr');
        looks = await flashLooks(unit);
        expect(looks.text[r].substring(7)).toBe(DELETE_STAR);
        expect(looks.lit[r].substring(7)).toBe(PROMPT_LIT);
        expect(looks.dark[r].substring(7)).toBe(PROMPT_DARK);
        await press(unit, 'clr');
        expect(pageRows(unit)[r]).toBe(CHANGE_STAR);
        expect(unit.errors).toEqual([]);
    });

    it('ENT on DELETE STAR? removes the STAR with its inserted row, KMKE stays, the cursor on KMKE\'s row, no message (F6)', async () => {
        const {unit, props, world} = await starUnit();
        //C29 inserted into the STAR in front of MATRU, as a STAR leg (the trainer's `C29` of F6)
        const matru = props.memory.flightplans[0].getLegs()[4];
        expect(matru.wpt.icaoStruct.ident).toBe('MATRU');
        insertLegs(props, 4, [{wpt: world.c29, type: KLNLegType.STAR, procedure: matru.procedure, parentFacility: matru.parentFacility}]);
        await unit.ticks(CALCULATION);
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TTRUDO', 'TVEENA', 'TC29', 'TMATRU', 'TBUKKI', 'TCAPPY', ':KMKE']);
        clearMessages(props);
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE STAR?');
        await press(unit, 'clr');
        await press(unit, 'ent');
        await unit.ticks(CALCULATION);
        expect(plan(props)).toEqual([':ADAME', ':BAE', ':KMKE']);
        expect(cursorAt(unit)).toBe('3');
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'ADAME'), fplRow(' ', 2, 'BAE', '----'), fplRow(' ', 3, 'KMKE', '----'), blankEndRow(4)]);
        expect(messages(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, "The cursor under covering pages", 5; read for a STAR, the SID and the approach by the same rule
    it.each(COVERS)('DELETE ...? stays under $name, the cursor on it, and CLR then gives CHANGE ...? (#665)', async ({cover}) => {
        const {unit, props} = await threeUnit();
        const before = plan(props);
        await press(unit, 'crsr');
        for (const type of ['SID?', 'STAR?', 'APPR?']) {
            await walkTo(unit, `CHANGE ${type}`);
            await press(unit, 'clr');
            const rows = pageRows(unit);
            expect(cursorAt(unit)).toBe(`DELETE ${type}`);
            await cover(unit);
            expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
            expect([cursorAt(unit), pageRows(unit)]).toEqual([`DELETE ${type}`, rows]);
            await press(unit, 'clr');
            expect(cursorAt(unit)).toBe(`CHANGE ${type}`);
        }
        expect(plan(props)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    //The trainer, 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md, A.5): the row behind the STAR takes
    //the header's place, and the page goes back to the plan's start only when it is shown again
    it('ENT on DELETE STAR? with the header on the top row keeps the top row: KMKE, the blank end, two empty rows (#647)', async () => {
        const {unit, props} = await starUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '6');
        await walkTo(unit, 'CHANGE STAR?', -1);
        expect(pageRows(unit)[0]).toBe(CHANGE_STAR);
        await press(unit, 'clr');
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':ADAME', ':BAE', ':KMKE']);
        const short = [labelRow(' ', 3, 'KMKE'), blankEndRow(4), ' '.repeat(16), ' '.repeat(16)];
        expect(cursorAt(unit)).toBe('3');
        expect(pageRows(unit)).toEqual(short);

        await press(unit, 'crsr');
        await unit.ticks(CALCULATION);
        expect(cursorAt(unit)).toBeNull();
        expect(pageRows(unit)).toEqual(short);

        await showPage(unit, 'NAV', 1);
        await showFpl0(unit);
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'ADAME'), fplRow(' ', 2, 'BAE', '----'), fplRow(' ', 3, 'KMKE', '----'), blankEndRow(4)]);
        expect(unit.errors).toEqual([]);
    });

    //These rows follow from the rule of the same report (its rule 2: an edit leaves the top row's index), in which the empty
    //row above a header that starts the plan comes with the label only; they were not read
    it('deleting the waypoints in front of the STAR puts its header on the top row, not the empty row above it (#647)', async () => {
        const {unit, props} = await starUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '1', -1);
        for (const left of [':BAE', 'TTRUDO']) {
            await press(unit, 'clr');
            await press(unit, 'ent');
            expect(plan(props)[0]).toBe(left);
        }
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        expect(pageRows(unit)).toEqual([
            CHANGE_STAR, sidStarRow(' ', 1, 'TRUDO', '----'), sidStarRow(' ', 2, 'VEENA', '----'), fplRow(' ', 6, 'KMKE', '----'),
        ]);

        await press(unit, 'clr');
        await press(unit, 'ent');
        expect(cursorAt(unit)).toBe('1');
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'KMKE'), blankEndRow(2), ' '.repeat(16), ' '.repeat(16)]);
        expect(unit.errors).toEqual([]);
    });

    //The header goes with the last row of the STAR (#592), here from above the page. The row behind it, which gets the cursor,
    //takes the deleted row's place; no reading of the trainer
    it('deleting the STAR\'s only waypoint on the top row, its header above the page, puts the row behind it there (#647)', async () => {
        const {unit, props, world} = await starUnit();
        const fpl = props.memory.flightplans[0];
        for (let i = 0; i < 4; i++) {
            fpl.deleteLeg(3);
        }
        insertLegs(props, 4, [{wpt: world.bae, type: KLNLegType.USER}, {wpt: world.c29, type: KLNLegType.USER}]);
        await unit.ticks(CALCULATION);
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TTRUDO', ':KMKE', ':BAE', ':C29']);
        await press(unit, 'crsr');
        await walkTo(unit, '7');
        await walkTo(unit, '3', -1);
        expect(pageRows(unit)[0].substring(0, 9)).toBe('  3.TRUDO');
        await press(unit, 'clr');
        await press(unit, 'ent');
        expect(cursorAt(unit)).toBe('3');
        expect(pageRows(unit)).toEqual([labelRow(' ', 3, 'KMKE'), fplRow(' ', 4, 'BAE', '----'), fplRow(' ', 5, 'C29', '----'), blankEndRow(6)]);
        expect(unit.errors).toEqual([]);
    });

    it('ENT on DELETE STAR? puts the cursor on the approach\'s header that followed it; DELETE SID? on BAE (design 8.2)', async () => {
        const {unit, props} = await threeUnit();
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE STAR?');
        await press(unit, 'clr');
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':KUGN', 'SRW05', 'SDAREN', 'SKENOS', 'SLEESR', ':BAE', 'AMK', 'AMK', 'ARW01L', 'ABAE', ':KMKE']);
        expect(cursorAt(unit)).toBe('CHANGE APPR?');

        await walkTo(unit, 'CHANGE SID?', -1);
        await press(unit, 'clr');
        expect(pageRows(unit)).toContain(DELETE_SID);
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':KUGN', ':BAE', 'AMK', 'AMK', 'ARW01L', 'ABAE', ':KMKE']);
        expect(cursorAt(unit)).toBe('2');
        expect(pageRows(unit)).toContain(labelRow(' ', 2, 'BAE'));
        expect(unit.errors).toEqual([]);
    });

    it('ENT on CHANGE STAR? shows APT 7 of KMKE with the cursor on TRUDO1 and no D Base; APT 7 once the cursor is off (F5)', async () => {
        const world = sidStarWorld();
        //KMKE with STARs only, as the trainer's (section 1): RYDER4 first in the list, so that the cursor's place is TRUDO1's
        const kmke = {...world.kmke, departures: []} as AirportFacility;
        const {unit, props} = await starUnit(world, kmke, {navdataRange: EXPIRED_RANGE});
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE STAR?');
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY', ':KMKE']);
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(Apt7Page);
        expect(props.memory.aptPage.facility?.icaoStruct.ident).toBe('KMKE');
        expect(pageRows(unit)).toEqual([' KMKE      STAR ', ' 1 RYDER4       ', ' 2 TRUDO1       ', ' '.repeat(16)]);
        expect(pageMask(unit)[2].replace(/B/g, 'U')).toBe('...UUUUUU.......');
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
        await unit.ticks(8);
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
        await press(unit, 'crsr');
        expect(pageId(unit)).toBe('APT 7 ');
        expect(unit.errors).toEqual([]);
    });

    it('ENT on CHANGE SID? shows the SID screen of KUGN, APT+7, on UGN7; CHANGE APPR? still APT 8 (design 8.2)', async () => {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        setFlightplan(props, 0, [world.kugn, world.bae, world.kmke]);
        insertLegs(props, 2, await approachLegs(props, world.kmke, 'NDB 01L', 'MK'));
        insertLegs(props, 1, await sidStarLegs(props, world.kugn, 'UGN7', KLNLegType.SID, '05', 'DUBOK'));
        await unit.ticks(CALCULATION);
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        //The name right-aligned in six cells from cell 8 (design 8.1)
        expect(pageRows(unit)[1]).toBe('   UGN7-SID     ');
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE SID?');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        expect(props.memory.aptPage.facility?.icaoStruct.ident).toBe('KUGN');
        expect(pageRows(unit)).toEqual([' KUGN      SID  ', ' 1 KENOS3       ', ' 2 UGN7         ', ' '.repeat(16)]);
        expect(pageMask(unit)[2].replace(/B/g, 'U')).toBe('...UUUUUU.......');
        await press(unit, 'crsr');
        expect(pageId(unit)).toBe('APT+7 ');

        await showFpl0(unit);
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE APPR?');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        expect(unit.errors).toEqual([]);
    });

    it('the inner knob on the STAR\'s header opens an en route `:` entry in front of it; ENT puts the waypoint before the STAR (section 7)', async () => {
        const {unit, props} = await starUnit();
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE STAR?');
        unit.panel.inner(1);
        await unit.ticks();
        //The trainer: `3:` with the fill-in ADAME, KMKE renumbered to 9
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'ADAME'), fplRow(' ', 2, 'BAE', '----'), fplRow(' ', 3, 'ADAME', '----'), fplRow(' ', 9, 'KMKE', '----')]);
        //CLR cancels, the cursor back on the header
        await press(unit, 'clr');
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        unit.panel.inner(1);
        await unit.ticks();
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(plan(props)).toEqual([':ADAME', ':BAE', ':ADAME', 'TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY', ':KMKE']);
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        expect(unit.errors).toEqual([]);
    });
});

describe('the STAR\'s first waypoint active with the cursor off (#239 for every header, design 8.1)', () => {
    afterEach(() => {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
    });

    /** `KUGN BAE [TRUDO1 01L] KMKE`, `milesBefore` NM before TRUDO on the active leg from BAE to it, FPL 0 shown */
    async function legIntoStarUnit(milesBefore = 10) {
        const world = sidStarWorld();
        const position = pointBefore(at(world.bae), at(world.trudo), milesBefore);
        const {unit, props} = await worldUnit(world, {position});
        props.userSettings.getSetting('turnAnticipation').set(false); //The alert from 36 s before TRUDO (4-10)
        setFlightplan(props, 0, [world.kugn, world.bae, world.kmke]);
        insertLegs(props, 2, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        await unit.ticks(2 * CALCULATION);
        const active = props.memory.nav.activeWaypoint;
        expect([active.getActiveFplIdx(), active.isDctNavigation()]).toEqual([2, false]);
        await showFpl0(unit);
        return {unit, props, world, position};
    }

    //The rows after CRSR: the trainer, 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md, E.1 "STAR with
    //waypoints in front" and E.4; the header's cell 7: "Cell 7 of a header" (#655)
    it('the STAR\'s header takes the top row with the middle piece of the leg symbol, BAE scrolled away; CRSR puts the cursor on it and scrolls nothing, and counter-clockwise BAE scrolls in (#644)', async () => {
        const world = sidStarWorld();
        //10 NM before TRUDO on the leg from BAE: the engine activates the leg to the STAR's first waypoint (#551)
        const position = pointBefore(at(world.bae), at(world.trudo), 10);
        const {unit, props} = await worldUnit(world, {position});
        setFlightplan(props, 0, [world.bae, world.kmke]);
        insertLegs(props, 1, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        await unit.ticks(2 * CALCULATION);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        await showFpl0(unit);
        const trudo = nm(position, at(world.trudo));
        const veena = trudo + nm(at(world.trudo), at(world.veena));
        const kmke = veena + nm(at(world.veena), at(world.matru)) + nm(at(world.matru), at(world.bukki))
            + nm(at(world.bukki), at(world.cappy)) + nm(at(world.cappy), at(world.kmke));
        expect(pageRows(unit)).toEqual([
            LEG_BAR + TRUDO1_HEADER.substring(1),
            sidStarRow(LEG_TO, 2, 'TRUDO', whole(trudo)),
            sidStarRow(' ', 3, 'VEENA', whole(veena)),
            fplRow(' ', 7, 'KMKE', whole(kmke)),
        ]);

        const prompt = LEG_BAR + CHANGE_STAR.substring(1);
        const headerOnTop = (header: string) => [
            header,
            sidStarRow(LEG_TO, 2, 'TRUDO', whole(trudo)),
            sidStarRow(' ', 3, 'VEENA', whole(veena)),
            fplRow(' ', 7, 'KMKE', whole(kmke)),
        ];
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        expect(pageRows(unit)).toEqual(headerOnTop(prompt));
        await press(unit, 'crsr');
        expect(pageRows(unit)).toEqual(headerOnTop(LEG_BAR + TRUDO1_HEADER.substring(1)));
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        expect(await walk(unit, 1)).toEqual(['2']);
        expect(pageRows(unit)).toEqual(headerOnTop(LEG_BAR + TRUDO1_HEADER.substring(1)));
        expect(await walk(unit, 1)).toEqual(['3']);
        expect(pageRows(unit)).toEqual(headerOnTop(LEG_BAR + TRUDO1_HEADER.substring(1)));

        expect(await walk(unit, -3)).toEqual(['2', 'CHANGE STAR?', '1']);
        const baeOnTop = [
            labelRow(LEG_FROM, 1, 'BAE'),
            LEG_BAR + TRUDO1_HEADER.substring(1),
            sidStarRow(LEG_TO, 2, 'TRUDO', whole(trudo)),
            fplRow(' ', 7, 'KMKE', whole(kmke)),
        ];
        expect(pageRows(unit)).toEqual(baeOnTop);
        //With a waypoint on the top row CRSR lands on the label, nothing scrolls either
        await press(unit, 'crsr');
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('label');
        expect(pageRows(unit)).toEqual(baeOnTop);
        expect(await walk(unit, 1)).toEqual(['CHANGE STAR?']);
        expect(await walk(unit, -2)).toEqual(['label', '1']);
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, "Cell 7 of a header", the table
    it('the header has the middle piece wherever it shows, also as CHANGE STAR? and DELETE STAR? (#655)', async () => {
        const {unit} = await legIntoStarUnit();
        expect(pageRows(unit)[0]).toBe(LEG_BAR + TRUDO1_HEADER.substring(1));
        expect(cell7(unit)).toEqual([LEG_BAR, LEG_TO, ' ', ' ']);
        const prompts = async (row: number, symbols: string[]) => {
            expect(pageRows(unit)[row]).toBe(LEG_BAR + CHANGE_STAR.substring(1));
            expect(cell7(unit)).toEqual(symbols);
            await press(unit, 'clr');
            expect(pageRows(unit)[row]).toBe(LEG_BAR + DELETE_STAR.substring(1));
            expect(cell7(unit)).toEqual(symbols);
            await press(unit, 'clr');
        };
        await press(unit, 'crsr');
        await prompts(0, [LEG_BAR, LEG_TO, ' ', ' ']);

        //From, middle and to, the cursor on the from waypoint, the header and the to waypoint
        for (const where of ['2', 'CHANGE STAR?', '3']) {
            await walkTo(unit, where, where === '2' ? -1 : 1);
            expect(cell7(unit)).toEqual([LEG_FROM, LEG_BAR, LEG_TO, ' ']);
        }

        //The to waypoint out of view below
        await walkTo(unit, '1', -1);
        await walkTo(unit, 'CHANGE STAR?');
        await prompts(2, [' ', LEG_FROM, LEG_BAR, ' ']);
        expect(unit.errors).toEqual([]);
    });

    //"Cell 7 of a header", point 7, and "Entry and alert on FPL 0", point 5
    it('during the waypoint alert the middle piece stays lit and the symbol of the to waypoint flashes, the cursor on the header too (#658)', async () => {
        const {unit, props, world} = await legIntoStarUnit(1.5);
        //0.5 NM on along the leg, which gives the receiver the track: 1 NM before TRUDO at 180 kt, 20 s to go
        const next = pointBefore(at(world.bae), at(world.trudo), 1);
        moveAircraft(next.lat, next.lon);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        await unit.ticks(2 * CALCULATION);
        expect(props.memory.nav.waypointAlert).toBe(true);
        let looks = await flashLooks(unit);
        expect(looks.text.map(row => row.charAt(7))).toEqual([LEG_BAR, LEG_TO, ' ', ' ']);
        expect(looks.dark.map(row => row.charAt(7))).toEqual(['.', 'B', '.', '.']);

        await press(unit, 'crsr');
        await walkTo(unit, '2', -1);
        await walkTo(unit, 'CHANGE STAR?');
        looks = await flashLooks(unit);
        expect(looks.text.map(row => row.charAt(7))).toEqual([LEG_FROM, LEG_BAR, LEG_TO, ' ']);
        expect(looks.dark.map(row => row.charAt(7))).toEqual(['.', '.', 'B', '.']);
        expect(looks.dark[1].substring(7)).toBe(PROMPT_DARK);
        expect(unit.errors).toEqual([]);
    });

    it('the header has no symbol during a Direct To to the STAR\'s first waypoint (#655)', async () => {
        const {unit, props, position} = await legIntoStarUnit();
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(position), 2);
        await unit.ticks(CALCULATION);
        expect(pageRows(unit)[0]).toBe(TRUDO1_HEADER);
        expect(cell7(unit)).toEqual([' ', ARROW, ' ', ' ']);
    });

    //The rule of the leg symbols (4-8), not read for the header
    it('the header has no symbol while the navigation is flagged (#655)', async () => {
        const {unit, props} = await legIntoStarUnit();
        loseFix(props);
        await unit.ticks(CALCULATION);
        expect(props.memory.nav.distToActive).toBeNull();
        expect(pageRows(unit)[0]).toBe(TRUDO1_HEADER);
        expect(cell7(unit)).toEqual([' ', ' ', ' ', ' ']);
    });

    //"Cell 7 of a header", point 5
    it('the leg from the STAR into the approach behind it: the approach\'s header has the middle piece, the STAR\'s none (#655)', async () => {
        const world = sidStarWorld();
        const position = pointBefore(at(world.cappy), at(world.mk), 1);
        const {unit, props} = await worldUnit(world, {position});
        setFlightplan(props, 0, [world.bae, world.kmke]);
        insertLegs(props, 1, await approachLegs(props, world.kmke, 'NDB 01L', 'MK'));
        insertLegs(props, 1, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        await unit.ticks(2 * CALCULATION);
        expect(plan(props)).toEqual([':BAE', 'TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY', 'AMK', 'AMK', 'ARW01L', 'ABAE', ':KMKE']);
        const active = props.memory.nav.activeWaypoint;
        expect([active.getActiveFplIdx(), active.isDctNavigation()]).toEqual([6, false]);
        await showFpl0(unit);
        expect(pageRows(unit)[0]).toBe(LEG_BAR + NDB_01L_HEADER.substring(1));
        expect(cell7(unit)).toEqual([LEG_BAR, LEG_TO, ' ', ' ']);
        await press(unit, 'crsr');
        expect(pageRows(unit)[0]).toBe(LEG_BAR + CHANGE_APPR.substring(1));
        await walkTo(unit, '6', -1);
        expect(cell7(unit)).toEqual([LEG_FROM, LEG_BAR, LEG_TO, ' ']);
        await walkTo(unit, '1', -1);
        expect(pageRows(unit)[1]).toBe(TRUDO1_HEADER);
        expect(cell7(unit)).toEqual([' ', ' ', ' ', ' ']);
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, "Cell 7 of a header": the entries in front of the header and of the first STAR waypoint
    it.each([
        ['the header', 'CHANGE STAR?', ':'],
        ['the STAR\'s first waypoint', '3', '.'],
    ])('an entry in front of %s removes every leg symbol, and CLR brings them back (#657)', async (_name, row, separator) => {
        const {unit} = await legIntoStarUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '2', -1);
        await walkTo(unit, row);
        const rows = pageRows(unit);
        expect(cell7(unit)).toEqual([LEG_FROM, LEG_BAR, LEG_TO, ' ']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(cell7(unit)).toEqual([' ', ' ', ' ', ' ']);
        expect(pageRows(unit).filter(r => r.startsWith(`  3${separator}ADAME`))).toHaveLength(1);
        await press(unit, 'clr');
        expect(pageRows(unit)).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });

    //The trainer, 2026-12-28, E.3
    it('CRSR with a SID\'s header on the top row puts the cursor on it and scrolls nothing; counter-clockwise KUGN scrolls in (#644)', async () => {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        setFlightplan(props, 0, [world.kugn, world.bae]);
        insertLegs(props, 1, await sidStarLegs(props, world.kugn, 'KENOS3', KLNLegType.SID, '05', 'LEESR'));
        expect(plan(props)).toEqual([':KUGN', 'SRW05', 'SDAREN', 'SKENOS', 'SLEESR', ':BAE']);
        //A Direct To to the SID's first waypoint puts its header on the top row
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showFpl0(unit);
        const rows = pageRows(unit);
        expect(rows[0]).toBe(KENOS3_HEADER);
        expect(rows[3].substring(0, 9)).toBe('  6:BAE  ');
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('CHANGE SID?');
        expect(pageRows(unit)).toEqual([CHANGE_SID, ...rows.slice(1)]);
        expect(await walk(unit, 1)).toEqual(['2']);
        expect(pageRows(unit)).toEqual(rows);
        expect(await walk(unit, -2)).toEqual(['CHANGE SID?', '1']);
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'KUGN'), KENOS3_HEADER, rows[1], rows[3]]);
        expect(unit.errors).toEqual([]);
    });
});

//The trainer, 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md, E.1): the empty row and the label come
//in only over a header that starts the plan
describe('the cursor around a header that starts the plan (#644)', () => {
    async function starFirstUnit() {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        setFlightplan(props, 0, [world.kmke]);
        insertLegs(props, 0, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        return {unit, props, world};
    }

    const TRUDO = sidStarRow(' ', 1, 'TRUDO', '----');
    const VEENA = sidStarRow(' ', 2, 'VEENA', '----');
    const KMKE = fplRow(' ', 6, 'KMKE', '----');
    const LABEL_ROW = '            >Dis';

    it('CRSR lands on the header, one click counter-clockwise brings the label over the empty row, and clockwise the header holds no label', async () => {
        const {unit} = await starFirstUnit();
        expect(pageRows(unit)).toEqual([TRUDO1_HEADER, TRUDO, VEENA, KMKE]);
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        expect(pageRows(unit)).toEqual([CHANGE_STAR, TRUDO, VEENA, KMKE]);
        expect(await walk(unit, -1)).toEqual(['label']);
        expect(pageRows(unit)).toEqual([LABEL_ROW, TRUDO1_HEADER, TRUDO, KMKE]);
        expect(await walk(unit, 1)).toEqual(['CHANGE STAR?']);
        expect(pageRows(unit)).toEqual([LABEL_ROW, CHANGE_STAR, TRUDO, KMKE]);
        expect(await walk(unit, 1)).toEqual(['1']);
        expect(pageRows(unit)).toEqual([LABEL_ROW, TRUDO1_HEADER, TRUDO, KMKE]);
        expect(await walk(unit, 1)).toEqual(['2']);
        expect(pageRows(unit)).toEqual([TRUDO1_HEADER, TRUDO, VEENA, KMKE]);
        expect(await walk(unit, -4)).toEqual(['1', 'CHANGE STAR?', 'label', 'mode']);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR with the empty row on the top row lands on the label', async () => {
        const {unit} = await starFirstUnit();
        await press(unit, 'crsr');
        await walk(unit, -1);
        await press(unit, 'crsr');
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('label');
        expect(pageRows(unit)).toEqual([LABEL_ROW, TRUDO1_HEADER, TRUDO, KMKE]);
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, "Delete FPL? during a Direct To to waypoint 1", the rows of the STAR; the cursor's way to the
    //label as in E.1
    it('a Direct To to the first waypoint keeps the header on the top row, without the empty row, which only the label brings (#656)', async () => {
        const {unit, props, world} = await starFirstUnit();
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 0);
        await unit.ticks(CALCULATION);
        const trudo = nm(HOME, at(world.trudo));
        const veena = trudo + nm(at(world.trudo), at(world.veena));
        const active = sidStarRow(ARROW, 1, 'TRUDO', whole(trudo));
        const rows = pageRows(unit);
        expect(rows.slice(0, 3)).toEqual([TRUDO1_HEADER, active, sidStarRow(' ', 2, 'VEENA', whole(veena))]);
        expect(rows[3].substring(0, 9)).toBe('  6:KMKE ');
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        expect(pageRows(unit)).toEqual([CHANGE_STAR, ...rows.slice(1)]);
        expect(await walk(unit, -1)).toEqual(['label']);
        expect(pageRows(unit)).toEqual([LABEL_ROW, TRUDO1_HEADER, active, rows[3]]);
        //The view of the cursor stays when it goes off, and the page shown again starts with the header
        await press(unit, 'crsr');
        expect(pageRows(unit)).toEqual([LABEL_ROW, TRUDO1_HEADER, active, rows[3]]);
        await showPage(unit, 'FPL', 1);
        await showFpl0(unit);
        expect(pageRows(unit)).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });

    //CRSR lands on the course in OBS mode (design of session 13, section 8.2). Clockwise the header on the top row takes the
    //cursor (the report of 2026-12-28, "Control: the outer knob from the course when it is NOT readable", read with waypoints
    //in front of the STAR; #667)
    it('in OBS mode CRSR lands on the course and scrolls nothing; clockwise the cursor goes onto the header, without a scroll', async () => {
        const {unit, props} = await starFirstUnit();
        props.modeController.switchToEnrObsMode();
        await unit.ticks(CALCULATION);
        const rows = pageRows(unit);
        expect(rows[0]).toBe(TRUDO1_HEADER);
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('mode');
        expect(pageRows(unit)).toEqual(rows);
        expect(await walk(unit, 1)).toEqual(['CHANGE STAR?']);
        expect(pageRows(unit)).toEqual([CHANGE_STAR, ...rows.slice(1)]);
        expect(await walk(unit, 1)).toEqual(['1']);
        expect(pageRows(unit)).toEqual(rows);
        expect(await walk(unit, -3)).toEqual(['CHANGE STAR?', 'label', 'mode']);
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, "Covering pages, and the course field", B, read with a waypoint on the top row
    it('a cursor on the course that becomes readable from the indicator stays there, and the outer knob takes it to the header without a scroll (#661)', async () => {
        const {unit, props} = await starFirstUnit();
        props.modeController.switchToEnrObsMode();
        await unit.ticks(CALCULATION);
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('mode');
        const rows = pageRows(unit);
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', true);
        coreSimEnv().sim.set('NAV OBS:1', 'degrees', 123);
        await unit.ticks(2 * CALCULATION);
        expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        expect([cursorAt(unit), pageRows(unit)]).toEqual(['mode', rows]);
        expect(await walk(unit, 1)).toEqual(['CHANGE STAR?']);
        expect(pageRows(unit)).toEqual([CHANGE_STAR, ...rows.slice(1)]);
        expect(unit.errors).toEqual([]);
    });
});

//The report of 2026-12-28, "Control: the outer knob from the course when it is NOT readable"
describe('the outer knob from the course with a STAR\'s header on the top row (#667)', () => {
    it('goes onto the header without a scroll, clockwise to the first waypoint; counter-clockwise the waypoint in front scrolls in', async () => {
        const {unit, props} = await starUnit();
        props.modeController.switchToEnrObsMode();
        await unit.ticks(CALCULATION);
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE STAR?');
        await walkTo(unit, '6');
        await walkTo(unit, 'CHANGE STAR?', -1);
        await press(unit, 'crsr');
        const rows = pageRows(unit);
        expect(rows[0]).toBe(TRUDO1_HEADER);
        await press(unit, 'crsr');
        expect([cursorAt(unit), pageRows(unit)]).toEqual(['mode', rows]);
        expect(await walk(unit, 1)).toEqual(['CHANGE STAR?']);
        expect(pageRows(unit)).toEqual([CHANGE_STAR, ...rows.slice(1)]);
        expect(await walk(unit, 1)).toEqual(['3']);
        expect(pageRows(unit)).toEqual(rows);
        expect(await walk(unit, -2)).toEqual(['CHANGE STAR?', '2']);
        expect(pageRows(unit)[0].substring(1, 7)).toBe(' 2:BAE');
        expect(pageRows(unit)[1]).toBe(TRUDO1_HEADER);
        expect(unit.errors).toEqual([]);
    });
});

describe('the last row with a header on the top row (#644; no wrap, #218)', () => {
    it('clockwise the cursor stays on the blank end: the label, which the header does not hold, comes nowhere else either', async () => {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        setFlightplan(props, 0, [world.bae, world.kmke]);
        insertLegs(props, 1, (await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null)).slice(0, 1));
        expect(plan(props)).toEqual([':BAE', 'TTRUDO', ':KMKE']);
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        await press(unit, 'crsr');
        await walkTo(unit, '4');
        const rows = [TRUDO1_HEADER, sidStarRow(' ', 2, 'TRUDO', '----'), fplRow(' ', 3, 'KMKE', '----'), blankEndRow(4)];
        expect(pageRows(unit)).toEqual(rows);
        expect(await walk(unit, 2)).toEqual(['4', '4']);
        expect(pageRows(unit)).toEqual(rows);
        expect(await walk(unit, -5)).toEqual(['3', '2', 'CHANGE STAR?', '1', 'mode']);
        expect(unit.errors).toEqual([]);
    });
});

//Not read in the trainer: FPL 0 changes by no key of the page here, and a header's row cannot hold the label
describe('a header that comes to the top row under the cursor on the label (#644)', () => {
    it('the cursor goes onto the header, and the knob goes on from there', async () => {
        const {unit, props} = await starUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '3');
        await walkTo(unit, 'label', -1);
        expect(pageRows(unit)[0]).toBe(labelRow(' ', 2, 'BAE'));
        props.memory.flightplans[0].deleteLeg(0);
        await unit.ticks();
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        expect(pageRows(unit)[0]).toBe(CHANGE_STAR);
        expect(await walk(unit, 1)).toEqual(['2']);
        expect(unit.errors).toEqual([]);
    });

    it.each([['clockwise onto TRUDO', 1, '2'], ['counter-clockwise onto BAE', -1, '1']] as const)(
        'a click before the next display tick goes on from the header, %s', async (_name, direction, wanted) => {
            const {unit, props} = await starUnit();
            await press(unit, 'crsr');
            await walkTo(unit, '3');
            await walkTo(unit, 'label', -1);
            expect(pageRows(unit)[0]).toBe(labelRow(' ', 2, 'BAE'));
            props.memory.flightplans[0].deleteLeg(0);
            expect(await walk(unit, direction)).toEqual([wanted]);
            expect(unit.errors).toEqual([]);
        });
});

/** The Ent prompt in cells 0 and 1 of status row 2 */
const ENT_PROMPT = '\uE010\uE011';

/** Where the cursor stops from the mode field clockwise to the end of the list, the cursor put on the mode field first */
async function allStops(unit: HeadlessUnit): Promise<(string | null)[]> {
    await walkTo(unit, 'mode', -1);
    const where: (string | null)[] = [];
    for (let i = 0; i < 40; i++) {
        unit.panel.outer(1);
        await unit.ticks();
        const now = cursorAt(unit);
        if (now === where[where.length - 1]) {
            break;
        }
        where.push(now);
    }
    return where;
}

describe('adding a waypoint to a STAR (5-33; design of session 20, section 8.3; the trainer, section 7)', () => {
    it('the inner knob on 3.TRUDO opens a `.` entry after the header; ENT ENT puts the waypoint in as a leg of the STAR, the cursor on 4.TRUDO', async () => {
        const {unit, props} = await starUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '3');
        unit.panel.inner(1);
        await unit.ticks();
        //The trainer: `3.` with the dot and the fill-in ADAME, in front of TRUDO and after the STAR's header
        expect(pageRows(unit)).toEqual([labelRow(' ', 2, 'BAE'), TRUDO1_HEADER, sidStarRow(' ', 3, 'ADAME', '----'), fplRow(' ', 9, 'KMKE', '----')]);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TADAME', 'TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY', ':KMKE']);
        expect(cursorAt(unit)).toBe('4');
        expect(pageRows(unit)).toContain(sidStarRow(' ', 3, 'ADAME', '----'));
        expect(unit.errors).toEqual([]);
    });

    it('a typed C29 goes in as a leg of the STAR (its procedure and airport), with one STAR header over it', async () => {
        const {unit, props} = await starUnit();
        unit.panel.keyboard();
        await unit.ticks();
        await walkTo(unit, '3');
        unit.panel.type('C29');
        await unit.ticks();
        expect(pageRows(unit)).toEqual([labelRow(' ', 2, 'BAE'), TRUDO1_HEADER, sidStarRow(' ', 3, 'C29', '----'), fplRow(' ', 9, 'KMKE', '----')]);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TC29', 'TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY', ':KMKE']);
        const legs = props.memory.flightplans[0].getLegs();
        expect(legs[2].procedure).toBe(legs[3].procedure);
        expect(legs[2].parentFacility).toBe(legs[3].parentFacility);
        expect(legs[2].procedure!.displayName).toBe('TRUDO1-STAR');
        expect(legs[2].parentFacility!.icaoStruct.ident).toBe('KMKE');
        expect(cursorAt(unit)).toBe('4');
        //Not split under a second header: one STAR header, in front of C29
        expect(await allStops(unit)).toEqual(['1', 'label', '2', 'CHANGE STAR?', '3', '4', '5', '6', '7', '8', '9', '10']);
        expect(unit.errors).toEqual([]);
    });

    it('the inner knob or a key on KMKE right after the STAR\'s last row opens an en route `:` entry, which goes in after the STAR', async () => {
        const {unit, props} = await starUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '8');
        unit.panel.inner(1);
        await unit.ticks();
        //The trainer: `8:` with the colon (its `9:`, one waypoint more in its plan)
        expect(pageRows(unit)).toContain(fplRow(' ', 8, 'ADAME', '----'));
        await press(unit, 'clr');
        expect(cursorAt(unit)).toBe('8');
        await press(unit, 'crsr');
        unit.panel.keyboard();
        await unit.ticks();
        await walkTo(unit, '8');
        unit.panel.type('A');
        await unit.ticks();
        expect(pageRows(unit)).toContain(fplRow(' ', 8, 'ADAME', '----'));
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY', ':ADAME', ':KMKE']);
        expect(unit.errors).toEqual([]);
    });
});

describe('adding a waypoint to a SID (a call of the design, section 8.3: the trainer showed no SID)', () => {
    it('the inner knob on 2.RW05 opens a `.` entry after KENOS3-SID; ENT ENT puts the waypoint in as a leg of the SID, one SID header over it', async () => {
        const {unit, props} = await threeUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '2');
        unit.panel.inner(1);
        await unit.ticks();
        const rows = pageRows(unit);
        expect(rows[rows.indexOf(KENOS3_HEADER) + 1]).toBe(sidStarRow(' ', 2, 'ADAME', '----'));
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await press(unit, 'ent');
        expect(plan(props).slice(0, 4)).toEqual([':KUGN', 'SADAME', 'SRW05', 'SDAREN']);
        const legs = props.memory.flightplans[0].getLegs();
        expect(legs[1].procedure).toBe(legs[2].procedure);
        expect(legs[1].parentFacility).toBe(legs[2].parentFacility);
        expect(legs[1].procedure!.displayName).toBe('KENOS3-SID');
        expect(legs[1].parentFacility!.icaoStruct.ident).toBe('KUGN');
        expect(cursorAt(unit)).toBe('3');
        expect((await allStops(unit)).filter(stop => stop === 'CHANGE SID?')).toEqual(['CHANGE SID?']);
        expect(unit.errors).toEqual([]);
    });
});

describe('the fly-over question on an entry in front of a STAR row (4-3; design of session 20, section 8.3)', () => {
    it('SID/STAR? on a fix another STAR flies over makes a fly-over leg of the STAR, under its one header', async () => {
        //KFLY's STAR FLY1 flies over its terminal fix ZFLY, so that the core's isSidStarFlyOver answers true for ZFLY
        const zfly = intersection('ZFLY', 42.7, -88.3, {region: 'K5', airport: 'KFLY'});
        const kfly = withProcedures(airport('KFLY', 42.9, -88.4, {region: 'K5'}), {
            arrivals: [star('FLY1', {common: [Leg.TF(zfly, 0, true)]})],
        });
        const world = sidStarWorld();
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities, zfly, kfly]});
        const adame = testDatabase().find(f => f.icaoStruct.ident === 'ADAME')!;
        setFlightplan(props, 0, [adame, world.bae, world.kmke]);
        insertLegs(props, 2, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        await unit.ticks(CALCULATION);
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        unit.panel.keyboard();
        await unit.ticks();
        await walkTo(unit, '4');
        unit.panel.type('ZFLY');
        await unit.ticks();
        expect(pageRows(unit)).toContain(sidStarRow(' ', 4, 'ZFLY', '----'));
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointTypePage);
        //Clockwise to SID/STAR?, then ENT
        unit.panel.outer(1);
        await unit.ticks();
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TTRUDO', 'TZFLY', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY', ':KMKE']);
        const legs = props.memory.flightplans[0].getLegs();
        expect(legs[3].flyOver).toBe(true);
        expect(legs[3].procedure).toBe(legs[2].procedure);
        expect(legs[3].parentFacility).toBe(legs[2].parentFacility);
        expect((await allStops(unit)).filter(stop => stop === 'CHANGE STAR?')).toEqual(['CHANGE STAR?']);
        expect(unit.errors).toEqual([]);
    });
});

describe('deleting a waypoint of a STAR (design of session 20, section 8.4; the trainer, section 7 and F8)', () => {
    it('CLR on 7.CAPPY asks `Del CAPPY ?`: Del in 7, the ident from 11, ? in 17; ENT deletes it, the cursor on KMKE that followed', async () => {
        const {unit, props} = await starUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '7');
        await press(unit, 'clr');
        const looks = await flashLooks(unit);
        const r = looks.text.findIndex(row => row.substring(7, 10) === 'Del');
        expect(looks.text[r].substring(7, 18)).toBe('Del CAPPY ?');
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TTRUDO', 'TVEENA', 'TMATRU', 'TBUKKI', ':KMKE']);
        expect(cursorAt(unit)).toBe('7');
        expect(pageRows(unit)).toContain(fplRow(' ', 7, 'KMKE', '----'));
        expect(unit.errors).toEqual([]);
    });

    it('the active STAR row TRUDO is deleted the same way, without a question of its own; the cursor on VEENA', async () => {
        const world = sidStarWorld();
        const position = pointBefore(at(world.bae), at(world.trudo), 10);
        const {unit, props} = await worldUnit(world, {position});
        setFlightplan(props, 0, [world.bae, world.kmke]);
        insertLegs(props, 1, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        await unit.ticks(2 * CALCULATION);
        expect(props.memory.nav.activeWaypoint.getActiveLeg()?.wpt.icaoStruct.ident).toBe('TRUDO');
        await showFpl0(unit);
        await press(unit, 'crsr');
        await walkTo(unit, '2');
        await press(unit, 'clr');
        expect(pageRows(unit).some(row => row.startsWith('Del TRUDO ?'))).toBe(true);
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':BAE', 'TVEENA', 'TMATRU', 'TBUKKI', 'TCAPPY', ':KMKE']);
        expect(cursorAt(unit)).toBe('2');
        await unit.ticks(CALCULATION);
        expect(unit.errors).toEqual([]);
    });

    it('deleting every row of the STAR leaves no header; the cursor on KMKE after the last (#592; the trainer, 2026-12-27)', async () => {
        const {unit, props} = await starUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '3');
        for (let i = 0; i < 5; i++) {
            await press(unit, 'clr');
            await press(unit, 'ent');
            expect(cursorAt(unit)).toBe('3');
        }
        expect(plan(props)).toEqual([':ADAME', ':BAE', ':KMKE']);
        expect(pageRows(unit)).not.toContain(TRUDO1_HEADER);
        expect(pageRows(unit).some(row => row.substring(1, 8) === ' 3:KMKE')).toBe(true);
        expect(await allStops(unit)).toEqual(['1', 'label', '2', '3', '4']);
        expect(unit.errors).toEqual([]);
    });
});

// The trainer, 2026-12-27: its program clears the procedure with its last waypoint, so the header goes and the cursor is on
// the row that followed. The unchanged trainer crashes at that ENT; the readings come from a copy with the one wrong length
// corrected (docs/kln89-trainer-record.md)
describe('deleting the last remaining waypoint of a SID or STAR (#592; the trainer, 2026-12-27)', () => {
    /** FPL 0 shown with the cursor on: the waypoints of `front`, TRUDO1 on runway 01L, the waypoints of `behind` */
    async function trudo1Unit(front: (w: World) => Facility[], behind: (w: World) => Facility[], position?: (w: World) => Position) {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world, position === undefined ? {} : {position: position(world)});
        setFlightplan(props, 0, [...front(world), ...behind(world)]);
        insertLegs(props, front(world).length, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
        await unit.ticks(2 * CALCULATION);
        await showFpl0(unit);
        await press(unit, 'crsr');
        return {unit, props, world};
    }

    /** Deletes the first row of FPL 0 that holds the ident: CLR, ENT */
    async function remove(unit: HeadlessUnit, props: PageProps, ident: string): Promise<void> {
        const row = String(props.memory.flightplans[0].getLegs().findIndex(leg => leg.wpt.icaoStruct.ident === ident) + 1);
        await walkTo(unit, 'mode', -1);
        await walkTo(unit, row);
        await press(unit, 'clr');
        expect(pageRows(unit).some(r => r.startsWith(`Del ${ident.padEnd(5)} ?`))).toBe(true);
        await press(unit, 'ent');
        await unit.ticks(CALCULATION);
    }

    /** Deletes the rows of TRUDO1 but TRUDO, whose header is still there then */
    async function leaveTrudo(unit: HeadlessUnit, props: PageProps): Promise<void> {
        for (const ident of ['CAPPY', 'BUKKI', 'MATRU', 'VEENA']) {
            await remove(unit, props, ident);
        }
        expect(plan(props).filter(leg => leg.startsWith('T'))).toEqual(['TTRUDO']);
        expect(pageRows(unit).some(row => row.includes('TRUDO1-STAR'))).toBe(true);
    }

    function active(props: PageProps) {
        const aw = props.memory.nav.activeWaypoint;
        return {
            from: aw.getFromWpt()?.icaoStruct.ident ?? null, to: aw.getActiveWpt()?.icaoStruct.ident ?? null,
            idx: aw.getActiveFplIdx(), directTo: aw.isDctNavigation(),
        };
    }

    const NOTHING_ACTIVE = {from: null, to: null, idx: -1, directTo: false};
    const EMPTY = ' '.repeat(16);

    it('the from waypoint of the only leg: nothing is active, and the screen is the one after DELETE STAR?', async () => {
        const {unit, props} = await trudo1Unit(() => [], w => [w.kmke]);
        await leaveTrudo(unit, props);
        expect(active(props)).toMatchObject({from: 'TRUDO', to: 'KMKE'});
        await remove(unit, props, 'TRUDO');
        expect(plan(props)).toEqual([':KMKE']);
        expect(active(props)).toEqual(NOTHING_ACTIVE);
        expect(cursorAt(unit)).toBe('1');
        await press(unit, 'crsr');
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'KMKE'), blankEndRow(2), EMPTY, EMPTY]);

        const whole = await trudo1Unit(() => [], w => [w.kmke]);
        await walkTo(whole.unit, 'mode', -1);
        await walkTo(whole.unit, 'CHANGE STAR?');
        await press(whole.unit, 'clr');
        await press(whole.unit, 'ent');
        await whole.unit.ticks(CALCULATION);
        await press(whole.unit, 'crsr');
        expect(plan(whole.props)).toEqual([':KMKE']);
        expect(pageRows(whole.unit)).toEqual(pageRows(unit));
        expect(unit.errors).toEqual([]);
    });

    it('the active waypoint: the leg from the waypoint in front of the STAR to the one behind it becomes active', async () => {
        const {unit, props} = await trudo1Unit(w => [w.bae], w => [w.kmke], w => pointBefore(at(w.bae), at(w.trudo), 10));
        await leaveTrudo(unit, props);
        expect(active(props)).toEqual({from: 'BAE', to: 'TRUDO', idx: 1, directTo: false});
        await remove(unit, props, 'TRUDO');
        expect(plan(props)).toEqual([':BAE', ':KMKE']);
        expect(active(props)).toEqual({from: 'BAE', to: 'KMKE', idx: 1, directTo: false});
        expect(cursorAt(unit)).toBe('2');
        await press(unit, 'crsr');
        const rows = pageRows(unit);
        expect(rows[0]).toBe(labelRow(LEG_FROM, 1, 'BAE'));
        expect(rows[1].substring(0, 8)).toBe(`${LEG_TO} 2:KMKE`);
        expect(rows.slice(2)).toEqual([blankEndRow(3), EMPTY]);
        expect(unit.errors).toEqual([]);
    });

    it('during a Direct To to the airport behind the STAR: the Direct To stays on it, one number lower', async () => {
        const {unit, props, world} = await trudo1Unit(w => [w.bae], w => [w.kmke]);
        directTo(props, HOME, world.kmke);
        await leaveTrudo(unit, props);
        expect(active(props)).toMatchObject({to: 'KMKE', idx: 2, directTo: true});
        await remove(unit, props, 'TRUDO');
        expect(plan(props)).toEqual([':BAE', ':KMKE']);
        expect(active(props)).toMatchObject({to: 'KMKE', idx: 1, directTo: true});
        await press(unit, 'crsr');
        const rows = pageRows(unit);
        expect(rows[0]).toBe(labelRow(' ', 1, 'BAE'));
        expect(rows[1].substring(0, 8)).toBe('\u25B6 2:KMKE');
        expect(rows.slice(2)).toEqual([blankEndRow(3), EMPTY]);
        expect(unit.errors).toEqual([]);
    });

    it('during a Direct To to that waypoint: the Direct To goes on outside the plan', async () => {
        const {unit, props, world} = await trudo1Unit(w => [w.bae], w => [w.kmke]);
        directTo(props, HOME, world.trudo);
        await leaveTrudo(unit, props);
        expect(active(props)).toMatchObject({to: 'TRUDO', idx: 1, directTo: true});
        await remove(unit, props, 'TRUDO');
        expect(plan(props)).toEqual([':BAE', ':KMKE']);
        expect(active(props)).toMatchObject({to: 'TRUDO', idx: -1, directTo: true});
        await press(unit, 'crsr');
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'BAE'), fplRow(' ', 2, 'KMKE', '----'), blankEndRow(3), EMPTY]);
        expect(unit.errors).toEqual([]);
    });

    it('with nothing else in the plan: FPL 0 is empty, the cursor on its blank first row', async () => {
        const {unit, props} = await trudo1Unit(() => [], () => []);
        await leaveTrudo(unit, props);
        await remove(unit, props, 'TRUDO');
        expect(plan(props)).toEqual([]);
        expect(active(props)).toEqual(NOTHING_ACTIVE);
        expect(cursorAt(unit)).toBe('1');
        await press(unit, 'crsr');
        expect(pageRows(unit)).toEqual(['  1:_____   >Dis', EMPTY, EMPTY, EMPTY]);
        expect(unit.errors).toEqual([]);
    });

    // The header stands above the waypoint, so the label does not hide its value (the trainer, 2026-12-27)
    it('a Direct To to the last remaining waypoint, alone in the plan: dashes and no arrow, blank in OBS mode (#633)', async () => {
        const {unit, props, world} = await trudo1Unit(() => [], () => []);
        directTo(props, HOME, world.trudo);
        await leaveTrudo(unit, props);
        await press(unit, 'crsr');
        await unit.ticks(CALCULATION);
        expect(pageRows(unit)).toEqual([TRUDO1_HEADER, sidStarRow(' ', 1, 'TRUDO', '----'), blankEndRow(2), EMPTY]);
        unit.panel.obs();
        await unit.ticks(CALCULATION);
        expect(pageRows(unit)).toEqual([TRUDO1_HEADER, sidStarRow(' ', 1, 'TRUDO', ''), blankEndRow(2), EMPTY]);
        expect(unit.errors).toEqual([]);
    });

    // The trainer, 2026-12-27: the empty row with the label comes only when the cursor goes back to the label
    it('the last remaining waypoint alone in the plan, the cursor off: the header on the top row (#634)', async () => {
        const {unit, props} = await trudo1Unit(() => [], () => []);
        await leaveTrudo(unit, props);
        await press(unit, 'crsr');
        await unit.ticks(CALCULATION);
        expect(pageRows(unit)).toEqual([TRUDO1_HEADER, sidStarRow(' ', 1, 'TRUDO', '----'), blankEndRow(2), EMPTY]);
    });

    it('a waypoint the pilot inserted into the STAR holds the header until it is deleted as the last one', async () => {
        const {unit, props} = await trudo1Unit(() => [], w => [w.kmke]);
        const first = props.memory.flightplans[0].getLegs()[0];
        insertLegs(props, 0, [{...first, wpt: testFacility('ADAME')}]);
        await unit.ticks(CALCULATION);
        await leaveTrudoAndInserted(unit, props);
        await remove(unit, props, 'ADAME');
        expect(plan(props)).toEqual([':KMKE']);
        await press(unit, 'crsr');
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'KMKE'), blankEndRow(2), EMPTY, EMPTY]);
        expect(unit.errors).toEqual([]);
    });

    /** Deletes every published waypoint of TRUDO1, so that only the inserted ADAME is left under the header */
    async function leaveTrudoAndInserted(unit: HeadlessUnit, props: PageProps): Promise<void> {
        for (const ident of ['CAPPY', 'BUKKI', 'MATRU', 'VEENA', 'TRUDO']) {
            await remove(unit, props, ident);
        }
        expect(plan(props)).toEqual(['TADAME', ':KMKE']);
        expect(pageRows(unit).some(row => row.includes('TRUDO1-STAR'))).toBe(true);
    }

    it('the last waypoint of a SID takes the header of the SID with it', async () => {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        setFlightplan(props, 0, [world.kugn, world.bae]);
        insertLegs(props, 1, await sidStarLegs(props, world.kugn, 'KENOS3', KLNLegType.SID, '05', 'LEESR'));
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        await press(unit, 'crsr');
        for (const ident of ['LEESR', 'KENOS', 'DAREN']) {
            await remove(unit, props, ident);
        }
        expect(plan(props)).toEqual([':KUGN', 'SRW05', ':BAE']);
        expect(pageRows(unit)).toContain(KENOS3_HEADER);
        await remove(unit, props, 'RW05');
        expect(plan(props)).toEqual([':KUGN', ':BAE']);
        expect(cursorAt(unit)).toBe('2');
        await press(unit, 'crsr');
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'KUGN'), fplRow(' ', 2, 'BAE', '----'), blankEndRow(3), EMPTY]);
        expect(unit.errors).toEqual([]);
    });
});

// The trainer, 2026-12-28: header, waypoint and blank end fit on the page with the empty row and without it, so the page
// has two views, and only the cursor coming to the label and a page shown afresh change from one to the other
describe('FPL 0 that is one procedure waypoint alone (#634; the trainer, 2026-12-27 and 2026-12-28)', () => {
    const EMPTY = ' '.repeat(16);
    const TRUDO_ROW = sidStarRow(' ', 1, 'TRUDO', '----');
    const HEADER_ON_TOP = [TRUDO1_HEADER, TRUDO_ROW, blankEndRow(2), EMPTY];
    const LABEL_ON_TOP = ['            >Dis', TRUDO1_HEADER, TRUDO_ROW, blankEndRow(2)];
    const PROMPT = ' CHANGE STAR?   ';
    /** The rows with the header under the cursor, which shows its prompt there */
    const onHeader = (rows: string[]) => rows.map(row => row === TRUDO1_HEADER ? PROMPT : row);

    /** FPL 0 with the first `count` waypoints of TRUDO1 and nothing active, shown with the cursor off */
    async function starOnlyUnit(count: number) {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        const star = await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null);
        insertLegs(props, 0, star.slice(0, count));
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        return {unit, props, world};
    }

    /** The cursor on the blank end with the header on the top row, after VEENA, the second waypoint, was deleted */
    async function headerOnTopWithCursor() {
        const {unit, props} = await starOnlyUnit(2);
        await press(unit, 'crsr');
        await walkTo(unit, '3');
        await walkTo(unit, '2', -1);
        await press(unit, 'clr');
        await press(unit, 'ent');
        expect(plan(props)).toEqual(['TTRUDO']);
        expect(cursorAt(unit)).toBe('2');
        expect(pageRows(unit)).toEqual(HEADER_ON_TOP);
        return {unit, props};
    }

    it('shows the header on the top row with the cursor off', async () => {
        const {unit, props} = await starOnlyUnit(1);
        expect(plan(props)).toEqual(['TTRUDO']);
        expect(pageRows(unit)).toEqual(HEADER_ON_TOP);
        expect(unit.errors).toEqual([]);
    });

    it('counter-clockwise the rows stay up to the header, and the empty row comes with the label', async () => {
        const {unit} = await headerOnTopWithCursor();
        expect(await walk(unit, -1)).toEqual(['1']);
        expect(pageRows(unit)).toEqual(HEADER_ON_TOP);
        expect(await walk(unit, -1)).toEqual(['CHANGE STAR?']);
        expect(pageRows(unit)).toEqual(onHeader(HEADER_ON_TOP));
        expect(await walk(unit, -1)).toEqual(['label']);
        expect(pageRows(unit)).toEqual(LABEL_ON_TOP);
        expect(await walk(unit, -1)).toEqual(['mode']);
        expect(pageRows(unit)).toEqual(LABEL_ON_TOP);
        expect(unit.errors).toEqual([]);
    });

    it('clockwise from the label the empty row stays down to the blank end, and with the cursor off, until the page is shown again', async () => {
        const {unit} = await starOnlyUnit(1);
        //CRSR lands on the header, the label is one click counter-clockwise (report-fpl-window.md of 2026-12-28, E.1; #644)
        await press(unit, 'crsr');
        expect(await walk(unit, -1)).toEqual(['label']);
        expect(pageRows(unit)).toEqual(LABEL_ON_TOP);
        expect(await walk(unit, 1)).toEqual(['CHANGE STAR?']);
        expect(pageRows(unit)).toEqual(onHeader(LABEL_ON_TOP));
        expect(await walk(unit, 1)).toEqual(['1']);
        expect(pageRows(unit)).toEqual(LABEL_ON_TOP);
        expect(await walk(unit, 2)).toEqual(['2', '2']);
        expect(pageRows(unit)).toEqual(LABEL_ON_TOP);

        await press(unit, 'crsr');
        await unit.ticks(2 * CALCULATION);
        expect(cursorAt(unit)).toBeNull();
        expect(pageRows(unit)).toEqual(LABEL_ON_TOP);

        await showPage(unit, 'NAV', 1);
        await showFpl0(unit);
        expect(pageRows(unit)).toEqual(HEADER_ON_TOP);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR with the header on the top row puts the cursor on it and scrolls nothing; counter-clockwise the label comes over the empty row (#644)', async () => {
        const {unit} = await starOnlyUnit(1);
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        expect(pageRows(unit)).toEqual(onHeader(HEADER_ON_TOP));
        expect(await walk(unit, -1)).toEqual(['label']);
        expect(pageRows(unit)).toEqual(LABEL_ON_TOP);
        expect(unit.errors).toEqual([]);
    });

    it('an entry keeps the header on the top row, one in front of the header takes the top row; CLR brings the rows back', async () => {
        const {unit} = await headerOnTopWithCursor();
        const entry = async (rows: string[]) => {
            unit.panel.inner(1);
            await unit.ticks();
            expect(pageRows(unit).slice(0, 3)).toEqual(rows);
            await press(unit, 'clr');
        };
        await entry([TRUDO1_HEADER, TRUDO_ROW, fplRow(' ', 2, 'ADAME', '----')]);
        expect(pageRows(unit)).toEqual(HEADER_ON_TOP);
        await walk(unit, -1);
        await entry([TRUDO1_HEADER, sidStarRow(' ', 1, 'ADAME', '----'), sidStarRow(' ', 2, 'TRUDO', '----')]);
        expect(pageRows(unit)).toEqual(HEADER_ON_TOP);
        await walk(unit, -1);
        await entry([labelRow(' ', 1, 'ADAME'), TRUDO1_HEADER, sidStarRow(' ', 2, 'TRUDO', '----')]);
        expect(pageRows(unit)).toEqual(onHeader(HEADER_ON_TOP));
        expect(unit.errors).toEqual([]);
    });

    //The approval in front of the header leaves no empty row to scroll away, and the entry's row stays the top one: the
    //rule of the report of 2026-12-28, B.4 (no scroll unless the entry is in the bottom rows), which was not read for an
    //entry in front of a header that starts the plan
    it('an approved entry in front of the header stays on the top row, the cursor on the header (#647)', async () => {
        const {unit, props} = await headerOnTopWithCursor();
        await walk(unit, -2);
        unit.panel.inner(1);
        await unit.ticks();
        await press(unit, 'ent');
        await press(unit, 'ent');
        await unit.ticks(CALCULATION);
        expect(plan(props)).toEqual([':ADAME', 'TTRUDO']);
        expect(cursorAt(unit)).toBe('CHANGE STAR?');
        expect(pageRows(unit).slice(1)).toEqual([PROMPT, sidStarRow(' ', 2, 'TRUDO', '----'), blankEndRow(3)]);
        expect(pageRows(unit)[0]).toBe(labelRow(' ', 1, 'ADAME'));
        expect(unit.errors).toEqual([]);
    });

    it('an entry keeps the empty row above the header where the page shows it', async () => {
        const {unit} = await starOnlyUnit(1);
        //CRSR lands on the header, the label is one click counter-clockwise (report-fpl-window.md of 2026-12-28, E.1; #644)
        await press(unit, 'crsr');
        expect(await walk(unit, -1)).toEqual(['label']);
        const entry = async (rows: string[]) => {
            unit.panel.inner(1);
            await unit.ticks();
            expect(pageRows(unit)).toEqual([LABEL_ON_TOP[0], ...rows]);
            await press(unit, 'clr');
        };
        await walkTo(unit, 'CHANGE STAR?');
        await entry([fplRow(' ', 1, 'ADAME', '----'), TRUDO1_HEADER, sidStarRow(' ', 2, 'TRUDO', '----')]);
        expect(pageRows(unit)).toEqual(onHeader(LABEL_ON_TOP));
        await walkTo(unit, '1');
        await entry([TRUDO1_HEADER, sidStarRow(' ', 1, 'ADAME', '----'), sidStarRow(' ', 2, 'TRUDO', '----')]);
        expect(pageRows(unit)).toEqual(LABEL_ON_TOP);
        await walkTo(unit, '2');
        await entry([TRUDO1_HEADER, TRUDO_ROW, fplRow(' ', 2, 'ADAME', '----')]);
        expect(pageRows(unit)).toEqual(LABEL_ON_TOP);
        expect(unit.errors).toEqual([]);
    });

    it('`Delete FPL?` stands above the same three rows, and CLR brings the header back to the top row', async () => {
        const {unit} = await starOnlyUnit(1);
        await press(unit, 'clr');
        expect(pageRows(unit)).toEqual(['Delete FPL?     ', ...HEADER_ON_TOP.slice(0, 3)]);
        await press(unit, 'clr');
        expect(pageRows(unit)).toEqual(HEADER_ON_TOP);
        expect(unit.errors).toEqual([]);
    });
});

describe('a DME arc of a STAR or a SID (#509, #511, #603; KLN 89 5-24, 5-25; the trainer, 2026-12-15)', () => {
    afterEach(() => {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
    });

    /** On the 120 radial of BAE, 30 NM out: outside RYDER4's arc of 20 NM, inside its radials 090 to 150 */
    const radial120 = (world: World) => destination(at(world.bae), 120, 30);

    interface ArcOptions {
        /** The place of the aircraft at the load: on the 120 radial, by default, or on the 300 radial, outside the arc's */
        outside?: boolean;
        /** A waypoint KEEPR in front of RBELL, so that the arc does not begin the STAR */
        lead?: boolean;
        /** The arc in a SID, which it begins */
        sid?: boolean;
        /** After the load, the groundspeed of an aircraft on the 130 radial whose track to BAE meets the arc there */
        speed?: number;
    }

    /**
     * FPL 0 `ADAME BAE [the arc from RBELL or the computed entry to D150K, RYDER] KMKE`, a Direct To off the plan, FPL 0
     * shown with the cursor off
     */
    async function arcUnit(o: ArcOptions = {}) {
        const world = sidStarWorld();
        const transitions = [{
            name: 'RBELL', legs: [
                ...(o.lead ? [Leg.IF(world.keepr), Leg.TF(world.rbellFix)] : [Leg.IF(world.rbellFix)]),
                Leg.AF(world.arcEndFix, world.bae as VorFacility, {radiusNm: 20, fromRadial: 90, toRadial: 150, turn: LegTurnDirection.Right}),
                Leg.TF(world.ryder),
            ],
        }];
        const kmke = withProcedures(world.kmke, o.sid ? {departures: [sid('RYDER4', {transitions})]} : {arrivals: [star('RYDER4', {transitions})]});
        const type = o.sid ? KLNLegType.SID : KLNLegType.STAR;
        const position = o.outside ? destination(at(world.bae), 300, 30) : radial120(world);
        const {unit, props} = await worldUnit(world, {position}, [kmke]);
        const adame = testDatabase().find(f => f.icaoStruct.ident === 'ADAME')!;
        setFlightplan(props, 0, [adame, world.bae, kmke]);
        insertLegs(props, 2, await sidStarLegs(props, kmke, 'RYDER4', type, null, 'RBELL'));
        await unit.ticks(CALCULATION);
        await directToOffPlan(unit, props);
        if (o.speed !== undefined) {
            await fly(unit, world, o.speed);
        }
        await showFpl0(unit);
        clearMessages(props);
        await unit.ticks();
        return {unit, props, world};
    }

    /** The aircraft from 30 NM out on the 130 radial half a mile toward BAE, at the groundspeed */
    async function fly(unit: HeadlessUnit, world: World, speed: number) {
        const start = destination(at(world.bae), 130, 30);
        moveAircraft(start.lat, start.lon);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', speed);
        await unit.ticks(CALCULATION);
        const next = destination(start, fromTo(start, at(world.bae), SIM_EARTH_NM).bearing, 0.5);
        moveAircraft(next.lat, next.lon);
        await unit.ticks(CALCULATION);
    }

    //The entry's ident has the magnetic radial by BAE's published variation of 2 degrees east: 118 and 128
    const ENTERED = [':ADAME', ':BAE', 'TD118T', 'TD150K', 'TRYDER', ':KMKE'];
    const PUBLISHED = [':ADAME', ':BAE', 'TRBELL', 'TD150K', 'TRYDER', ':KMKE'];
    const LED = [':ADAME', ':BAE', 'TKEEPR', 'TRBELL', 'TD150K', 'TRYDER', ':KMKE'];
    const asksAnything = (unit: HeadlessUnit) => pageRows(unit).some(row => row.includes('MOVE?') || row.includes('Del '));

    async function clrOn(unit: HeadlessUnit, row: string): Promise<void> {
        await press(unit, 'crsr');
        await walkTo(unit, row);
        await press(unit, 'clr');
    }

    /** CLR on the row, then ENT: `Invald` / ` Del `, no question, FPL 0 as it was */
    async function expectRefused(unit: HeadlessUnit, props: PageProps, row: string): Promise<void> {
        const before = plan(props);
        await walkTo(unit, row);
        clearMessages(props);
        await press(unit, 'clr');
        expect(scratchpad(unit)).toEqual(['Invald', ' Del  ']);
        expect(asksAnything(unit)).toBe(false);
        await press(unit, 'ent');
        expect(plan(props)).toEqual(before);
        expect(cursorAt(unit)).toBe(row);
        expect(unit.errors).toEqual([]);
    }

    it.each([['without a track', undefined], ['at 30 kt', 30]])('CLR on the entry %s answers No / Intcpt at once and asks nothing; ENT then changes nothing', async (_name, speed) => {
        const {unit, props} = await arcUnit({speed});
        expect(plan(props)).toEqual(ENTERED);
        await clrOn(unit, '3');
        expect(scratchpad(unit)).toEqual(['  No  ', 'Intcpt']);
        expect(asksAnything(unit)).toBe(false);
        await press(unit, 'ent');
        expect(plan(props)).toEqual(ENTERED);
        expect(unit.errors).toEqual([]);
    });

    it('CLR on the entry at 31 kt asks `MOVE? ` in its row with the Ent prompt; ENT moves the entry onto the track', async () => {
        const {unit, props} = await arcUnit({speed: 31});
        const entry = props.memory.flightplans[0].getLegs()[2];
        await clrOn(unit, '3');
        const looks = await flashLooks(unit);
        const r = looks.text.findIndex(row => row.substring(8, 10) === ' 3');
        expect(looks.text[r].substring(7, 18)).toBe('  3 MOVE?  ');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        await press(unit, 'ent');
        expect(props.memory.flightplans[0].getLegs()[2]).toBe(entry);
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TD128T', 'TD150K', 'TRYDER', ':KMKE']);
        expect(cursorAt(unit)).toBe('3');
        expect(unit.errors).toEqual([]);
    });

    //The trainer, 2027-01-01, 4 runs: the question was still live
    it('OBS back to Leg with the course read from the indicator leaves `MOVE? ` open, and ENT then moves the entry (#669)', async () => {
        const {unit, props} = await arcUnit({speed: 120});
        props.modeController.switchToEnrObsMode();
        await readCourse(unit, props);
        await clrOn(unit, '3');
        const asked = () => pageRows(unit).filter(row => row.startsWith('  3 MOVE?')).length;
        expect(asked()).toBe(1);
        await pressObs(unit, props, 'Leg');
        expect(asked()).toBe(1);
        await press(unit, 'ent');
        expect(asked()).toBe(0);
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TD128T', 'TD150K', 'TRYDER', ':KMKE']);
        expect(cursorAt(unit)).toBe('3');
    });

    //The trainer, 2027-01-01, 5 runs
    it('OBS into OBS mode with the course read from the indicator leaves `MOVE? ` open, and CLR then withdraws it (#745)', async () => {
        const {unit, props} = await arcUnit({speed: 120});
        await readCourse(unit, props);
        await clrOn(unit, '3');
        const asked = () => pageRows(unit).filter(row => row.startsWith('  3 MOVE?')).length;
        expect(asked()).toBe(1);
        await pressObs(unit, props, 'OBS');
        expect(asked()).toBe(1);
        await press(unit, 'clr');
        expect(asked()).toBe(0);
        expect(cursorAt(unit)).toBe('3');
        expect(plan(props)).toEqual(ENTERED);
    });

    //The trainer, 2027-01-01, 8 runs for MSG, NRST and D->, and 2 for ALT
    describe.each(COVERS)('`MOVE? ` stays open under $name, the cursor on it (#746)', ({cover}) => {
        it.each(['ent', 'clr'] as const)('and is live: %s', async key => {
            const {unit, props} = await arcUnit({speed: 120});
            await clrOn(unit, '3');
            const rows = pageRows(unit);
            expect(rows.filter(row => row.startsWith('  3 MOVE?')).length).toBe(1);
            await cover(unit);
            expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
            expect(pageRows(unit)).toEqual(rows);
            await press(unit, key);
            expect(asksAnything(unit)).toBe(false);
            expect(cursorAt(unit)).toBe('3');
            expect(plan(props)).toEqual(key === 'ent' ? [':ADAME', ':BAE', 'TD128T', 'TD150K', 'TRYDER', ':KMKE'] : ENTERED);
            expect(unit.errors).toEqual([]);
        });
    });

    it('the Direct To page over `MOVE? ` offers the entry (#746)', async () => {
        const {unit} = await arcUnit({speed: 120});
        await clrOn(unit, '3');
        unit.panel.directTo();
        await unit.ticks();
        expect(pageId(unit)).not.toBe('FPL 0 ');
        expect(unit.screen.text().join('|')).toContain('D118T');
    });

    //The trainer, 2027-01-01, 1 run
    it('OBS with the course set on the unit takes the cursor to the course and withdraws `MOVE? ` (#746)', async () => {
        const {unit, props} = await arcUnit({speed: 120});
        await clrOn(unit, '3');
        await pressObs(unit, props, 'OBS');
        expect(cursorAt(unit)).toBe('mode');
        expect(asksAnything(unit)).toBe(false);
        expect(plan(props)).toEqual(ENTERED);
    });

    it('ENT on `MOVE? ` answers No / Intcpt when the aircraft has slowed down to 20 kt, and keeps the entry', async () => {
        const {unit, props, world} = await arcUnit({speed: 120});
        await clrOn(unit, '3');
        await fly(unit, world, 20);
        expect(pageRows(unit).some(row => row.includes('MOVE?'))).toBe(true); // The question is still open
        clearMessages(props);
        await press(unit, 'ent');
        expect(scratchpad(unit)).toEqual(['  No  ', 'Intcpt']);
        expect(asksAnything(unit)).toBe(false);
        expect(plan(props)).toEqual(ENTERED);
    });

    it('a STAR loaded outside the arc\'s radials keeps RBELL; CLR asks `MOVE? ` on it and ENT names it by its radial', async () => {
        const {unit, props} = await arcUnit({outside: true, speed: 120});
        expect(plan(props)).toEqual(PUBLISHED);
        await clrOn(unit, '3');
        expect(pageRows(unit).some(row => row.startsWith('  3 MOVE?'))).toBe(true);
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TD128T', 'TD150K', 'TRYDER', ':KMKE']);
    });

    it('CLR on the arc\'s end fix refuses with Invald / Del', async () => {
        const {unit, props} = await arcUnit({speed: 120});
        await press(unit, 'crsr');
        await expectRefused(unit, props, '4');
    });

    it('CLR on the start fix of a STAR\'s later arc refuses, also loaded inside its radials and after the waypoint in front is deleted', async () => {
        const {unit, props} = await arcUnit({lead: true, speed: 120});
        expect(plan(props)).toEqual(LED);
        await press(unit, 'crsr');
        await expectRefused(unit, props, '4');
        await walkTo(unit, '3', -1);
        await press(unit, 'clr');
        expect(pageRows(unit).some(row => row.startsWith('Del KEEPR ?'))).toBe(true);
        await press(unit, 'ent');
        expect(plan(props)).toEqual(PUBLISHED);
        await expectRefused(unit, props, '3');
    });

    it('CLR on both fixes of the arc that begins a SID refuses', async () => {
        const {unit, props} = await arcUnit({sid: true, speed: 120});
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'SRBELL', 'SD150K', 'SRYDER', ':KMKE']);
        await press(unit, 'crsr');
        await expectRefused(unit, props, '3');
        await expectRefused(unit, props, '4');
    });

    it('a second CLR withdraws `MOVE? ` when the aircraft has slowed down to 20 kt, without a message', async () => {
        const {unit, props, world} = await arcUnit({speed: 120});
        await press(unit, 'crsr');
        await walkTo(unit, '3');
        const quiet = scratchpad(unit);
        await press(unit, 'clr');
        await fly(unit, world, 20);
        clearMessages(props);
        expect(pageRows(unit).some(row => row.includes('MOVE?'))).toBe(true); // The question is still open
        await press(unit, 'clr');
        expect(asksAnything(unit)).toBe(false);
        expect(scratchpad(unit)).toEqual(quiet);
        expect(cursorAt(unit)).toBe('3');
        await press(unit, 'ent');
        expect(plan(props)).toEqual(ENTERED);
    });

    it('the inner knob on the entry opens a `.` entry in front of it, the arc\'s rows below keep their blank; after its ENT the entry still asks `MOVE? `', async () => {
        const {unit, props} = await arcUnit({speed: 120});
        await press(unit, 'crsr');
        //From below, so that the window has the row under the cursor on top and both fixes of the arc in view
        await walkTo(unit, '6');
        await walkTo(unit, '3', -1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit).map(row => row.substring(1, 9))).toEqual([' 3.ADAME', ' 4 D118T', ' 5 D150K', ' 7:KMKE ']);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await press(unit, 'ent');
        expect(plan(props)).toEqual([':ADAME', ':BAE', 'TADAME', 'TD118T', 'TD150K', 'TRYDER', ':KMKE']);
        clearMessages(props);
        await walkTo(unit, '4');
        await press(unit, 'clr');
        expect(pageRows(unit).some(row => row.startsWith('  4 MOVE?'))).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('the separator of cell 10 is a blank on the arc\'s two fixes and `.` on the other rows, in a STAR and in a SID', async () => {
        for (const options of [{lead: true}, {sid: true}]) {
            const {unit, props} = await arcUnit(options);
            const separators = new Map<string, string>();
            await press(unit, 'crsr');
            for (let clicks = 0; clicks < 9; clicks++) {
                for (const row of pageRows(unit)) {
                    if (/^.[ \d]\d/.test(row)) {
                        separators.set(row.substring(4, 9).trim(), row[3]);
                    }
                }
                unit.panel.outer(1);
                await unit.ticks();
            }
            separators.delete('_____');
            const expected = plan(props).map(leg => {
                const ident = leg.substring(1);
                return [ident, ident === 'RBELL' || ident === 'D150K' ? ' ' : leg[0] === ':' ? ':' : '.'];
            });
            expect([...separators].sort()).toEqual(expected.sort());
        }
    });

    it('the inner knob and a key on the arc\'s end fix refuse with Invald / Add and open nothing (#511)', async () => {
        const {unit, props} = await arcUnit();
        const before = plan(props);
        await press(unit, 'crsr');
        await walkTo(unit, '4');
        const rows = pageRows(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Invald', ' Add  ']);
        expect(pageRows(unit)).toEqual(rows);
        await press(unit, 'crsr');
        clearMessages(props);
        unit.panel.keyboard();
        await unit.ticks();
        await walkTo(unit, '4');
        unit.panel.type('A');
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Invald', ' Add  ']);
        expect(pageRows(unit)).toEqual(rows);
        expect(plan(props)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });
});

describe('the room an entry needs by its type (design of session 20, section 8.3: a SID or STAR entry toward the 35 only, an en route one toward both; #221)', () => {
    /** Twenty en route waypoints of the test database, KLO left out, the Direct To's target off the plan */
    const TWENTY = ['ZCD12', 'ZNAMD', 'ZNEAR', 'ZZAA', 'ZZTF', 'ZZSH', 'BADAN', 'TRA', 'ADAME', 'ZUE',
        'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ADAME'];

    /** FPL 0 of the en route waypoints with the STAR's legs inserted at the index, a Direct To off the plan, FPL 0 shown */
    async function roomUnit(enRoute: Facility[], at: number, starLegs: (legs: KLNFlightplanLeg[]) => KLNFlightplanLeg[]) {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        setFlightplan(props, 0, enRoute);
        insertLegs(props, at, starLegs(await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null)));
        await unit.ticks(CALCULATION);
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        return {unit, props, world};
    }

    /** FPL 0 at 20 en route and 25 in all: `1:ZCD12 .. 19:TRA [TRUDO1 20.TRUDO .. 24.CAPPY] 25:ADAME` */
    const twentyUnit = () => roomUnit(TWENTY.map(ident => testFacility(ident)), 19, legs => legs);

    /** FPL 0 at 35 with 3 en route: `1:ADAME 2:BAE [TRUDO1 32 legs] 35:KMKE` */
    async function fullUnit() {
        const world = sidStarWorld();
        const adame = testDatabase().find(f => f.icaoStruct.ident === 'ADAME')!;
        const u = await roomUnit([adame, world.bae, world.kmke], 2,
            legs => Array.from({length: 32}, (_, i) => ({...legs[i % legs.length]})));
        expect(props35(u.props)).toEqual({all: 35, enRoute: 3});
        return u;
    }

    function props35(props: PageProps): { all: number, enRoute: number } {
        const legs = props.memory.flightplans[0].getLegs();
        return {all: legs.length, enRoute: legs.filter(leg => leg.type === KLNLegType.USER).length};
    }

    it('at 20 en route: the inner knob in front of the STAR\'s header asks the room question, on a STAR row it opens the `.` entry at once', async () => {
        const {unit, props} = await twentyUnit();
        await press(unit, 'crsr');
        await walkTo(unit, 'CHANGE STAR?');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        await walkTo(unit, '20');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(pageRows(unit)).toContain(sidStarRow(' ', 20, 'ADAME', '----'));
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(props35(props)).toEqual({all: 26, enRoute: 20});
        expect(plan(props).slice(18, 22)).toEqual([':TRA', 'TADAME', 'TTRUDO', 'TVEENA']);
        expect(unit.errors).toEqual([]);
    });

    //The top row keeps its index in the plan, as over a deletion by the pilot: this follows from rule 2 of the report of
    //2026-12-28 and was not read. The empty row above the header, now the plan's first row, comes in above the page
    it('at 20 en route the room question\'s ENT keeps the top row where it makes the STAR\'s header the first row (#647)', async () => {
        const {unit, props} = await roomUnit(TWENTY.map(ident => testFacility(ident)), 1, legs => legs);
        await press(unit, 'crsr');
        await walkTo(unit, '9');
        const heads = () => rowHeads(unit);
        expect(heads()).toEqual(['  7:ZNAMD', '  8:ZNEAR', '  9:ZZAA ', ' 25:ADAME']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        await press(unit, 'ent');
        expect(plan(props).slice(0, 2)).toEqual(['TTRUDO', 'TVEENA']);
        expect(heads()).toEqual(['  7:ZNEAR', '  8:ADAME', '  9:ZZAA ', ' 25:ADAME']);
        expect(unit.errors).toEqual([]);
    });

    /**
     * FPL 0 of `count` en route waypoints, the STAR and its airport KMKE, scrolled to its end, and the STAR's CAPPY deleted,
     * so that the page is short: BUKKI, KMKE under the cursor, the blank end and an empty row
     */
    async function shortUnit(count: number) {
        const u = await roomUnit([...TWENTY.slice(0, count).map(ident => testFacility(ident)), sidStarWorld().kmke], count, legs => legs);
        await press(u.unit, 'crsr');
        await walkTo(u.unit, String(count + 7));
        await walkTo(u.unit, String(count + 5), -1);
        await press(u.unit, 'clr');
        await press(u.unit, 'ent');
        const heads = () => rowHeads(u.unit);
        const number = (n: number) => String(n).padStart(3);
        expect(heads()).toEqual([`${number(count + 4)}.BUKKI`, `${number(count + 5)}:KMKE `, `${number(count + 6)}:_____`, ' '.repeat(9)]);
        return {...u, heads};
    }

    //The report of 2026-12-28, B.1, with the test world's STAR
    it('no blank row once the entry is the 20th en route waypoint; CLR brings it back (#646)', async () => {
        const {unit, heads} = await shortUnit(18);
        const before = heads();
        unit.panel.inner(1);
        await unit.ticks();
        expect(heads()).toEqual([' 22.BUKKI', ' 23:ADAME', ' 24:KMKE ', ' '.repeat(9)]);
        await press(unit, 'clr');
        expect(heads()).toEqual(before);

        unit.panel.inner(1);
        await unit.ticks();
        await press(unit, 'ent');
        await press(unit, 'ent');
        const approved = [' 22.BUKKI', ' 23:ADAME', ' 24:KMKE ', ' '.repeat(9)];
        expect(heads()).toEqual(approved);
        expect(cursorAt(unit)).toBe('24');
        unit.panel.outer(1);
        await unit.ticks();
        expect(heads()).toEqual(approved);
        expect(cursorAt(unit)).toBe('24');
        expect(unit.errors).toEqual([]);
    });

    it('the blank row shows while the entry is the 19th en route waypoint (#646)', async () => {
        const {unit, heads} = await shortUnit(17);
        unit.panel.inner(1);
        await unit.ticks();
        expect(heads()).toEqual([' 21.BUKKI', ' 22:ADAME', ' 23:KMKE ', ' 24:_____']);
    });

    //Not read in the trainer: a leg of the STAR does not count among the 20 (#221), so room for an en route one is left
    it('the blank row shows at 19 en route under an entry of the STAR\'s leg (#646)', async () => {
        const {unit, heads} = await shortUnit(18);
        await walkTo(unit, '22', -1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(heads()).toEqual([' 22.ADAME', ' 23.BUKKI', ' 24:KMKE ', ' 25:_____']);
    });

    //Not read in the trainer: the 35 of FPL 0 count an entry of a procedure's leg too (#221). The STAR's only waypoint takes
    //its header with it, which leaves a short page with 34 waypoints: `1:KUGN [KENOS3 32 legs] 34:KMKE`
    it('no blank row while the entry of a SID\'s leg is the 35th waypoint; CLR brings it back (#646)', async () => {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        setFlightplan(props, 0, [world.kugn, world.kmke]);
        const star = await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null);
        const sid = await sidStarLegs(props, world.kugn, 'KENOS3', KLNLegType.SID, '05', 'LEESR');
        insertLegs(props, 1, [...Array.from({length: 32}, (_, i) => ({...sid[i % sid.length]})), star[0]]);
        await unit.ticks(CALCULATION);
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        await press(unit, 'crsr');
        await walkTo(unit, '35');
        await walkTo(unit, '34', -1);
        await press(unit, 'clr');
        await press(unit, 'ent');
        expect(props35(props)).toEqual({all: 34, enRoute: 2});
        const heads = () => rowHeads(unit);
        const short = [' 33.LEESR', ' 34:KMKE ', ' 35:_____', ' '.repeat(9)];
        expect(heads()).toEqual(short);

        await walkTo(unit, '33', -1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(heads()).toEqual([' 33.ADAME', ' 34.LEESR', ' 35:KMKE ', ' '.repeat(9)]);
        await press(unit, 'clr');
        expect(heads()).toEqual(short);
        expect(unit.errors).toEqual([]);
    });

    it('at 20 en route a key does the same as the inner knob: the room question in front of the header, the entry at once on a STAR row', async () => {
        const {unit} = await twentyUnit();
        unit.panel.keyboard();
        await unit.ticks();
        await walkTo(unit, 'CHANGE STAR?');
        unit.panel.type('A');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        await press(unit, 'clr');
        await walkTo(unit, '20');
        unit.panel.type('A');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(pageRows(unit)).toContain(sidStarRow(' ', 20, 'ADAME', '----'));
        expect(unit.errors).toEqual([]);
    });

    it('at 35 with 3 en route: the inner knob on a STAR row asks the room question, and its ENT makes room for a leg of the STAR', async () => {
        const {unit, props} = await fullUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '3');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        //ADAME went from the front; the entry stands in front of TRUDO, now number 2, after the header
        expect(pageRows(unit)).toContain(TRUDO1_HEADER);
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(props35(props)).toEqual({all: 35, enRoute: 2});
        expect(plan(props).slice(0, 3)).toEqual([':BAE', 'TADAME', 'TTRUDO']);
        expect(unit.errors).toEqual([]);
    });

    /**
     * FPL 0 `[KENOS3 1.RW05 2.DAREN 3.KENOS 4.LEESR] 5:ZCD12 6:ZNAMD .. 24:ADAME`, 20 en route, with the SID's airport KUGN in
     * front of it where `airport` says so (then `1:KUGN` and 19 more en route), and behind it `starLegs` legs of the STAR
     */
    async function sidFirstUnit(activate: (props: PageProps) => void, {airport = false, starLegs = 0} = {}) {
        const world = sidStarWorld();
        const {unit, props} = await worldUnit(world);
        const enRoute = TWENTY.map(ident => testFacility(ident));
        setFlightplan(props, 0, airport ? [world.kugn, ...enRoute.slice(1)] : enRoute);
        const star = await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null);
        insertLegs(props, 20, Array.from({length: starLegs}, (_, i) => ({...star[i % star.length]})));
        insertLegs(props, airport ? 1 : 0, await sidStarLegs(props, world.kugn, 'KENOS3', KLNLegType.SID, '05', 'LEESR'));
        expect(props35(props)).toEqual({all: 24 + starLegs, enRoute: 20});
        activate(props);
        await unit.ticks(CALCULATION);
        await showFpl0(unit);
        await press(unit, 'crsr');
        clearMessages(props);
        return {unit, props};
    }

    const directToRow = (number: number) => (props: PageProps) =>
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), number - 1);

    /** The inner knob on the row with the number, the question, its ENT, and the entry approved with the fill-in ADAME */
    async function enterInFrontOf(unit: HeadlessUnit, number: string, direction: 1 | -1 = 1): Promise<void> {
        await walkTo(unit, number, direction);
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        expect(pageRows(unit)[0]).toBe(' Delete 1 Wpt   ');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
    }

    const SID = ['SRW05', 'SDAREN', 'SKENOS', 'SLEESR'];
    const EN_ROUTE = TWENTY.map(ident => `:${ident}`);

    //The trainer, 2027-01-01: the question deletes the first waypoint outside every procedure, and the approval nothing
    it('with a SID first, the question\'s ENT deletes the first en route waypoint behind it, and the approval deletes nothing (#664)', async () => {
        const {unit, props} = await sidFirstUnit(directToRow(24));
        await enterInFrontOf(unit, '24');
        expect(plan(props)).toEqual([...SID, ...EN_ROUTE.slice(1)]);
        //The entry stands in front of the waypoint the knob was turned on, one number up
        expect(rowHeads(unit)).toEqual([' 21:ZUE  ', ' 22:TRA  ', ' 23:ADAME', ' 24:ADAME']);
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(plan(props)).toEqual([...SID, ...EN_ROUTE.slice(1, 19), ':ADAME', ':ADAME']);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(23);
        expect(unit.errors).toEqual([]);
    });

    it('an airport in front of its SID goes alone, and the SID stays (#664)', async () => {
        const {unit, props} = await sidFirstUnit(directToRow(24), {airport: true});
        await enterInFrontOf(unit, '24');
        expect(plan(props)).toEqual([...SID, ...EN_ROUTE.slice(1)]);
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(props35(props)).toEqual({all: 24, enRoute: 20});
        expect(plan(props).slice(0, 5)).toEqual([...SID, ':ZNAMD']);
        expect(unit.errors).toEqual([]);
    });

    it('a row of the SID in front of the active one may be the entry\'s place: it keeps its number, the waypoint goes behind it (#664)', async () => {
        //35 in all: an entry of the SID's leg needs room as well, and the first en route waypoint makes it
        const {unit, props} = await sidFirstUnit(directToRow(2), {starLegs: 11});
        await enterInFrontOf(unit, '3');
        expect(plan(props).slice(0, 5)).toEqual([...SID, ':ZNAMD']);
        expect(pageRows(unit)).toContain(sidStarRow(' ', 3, 'ADAME', '----'));
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(props35(props)).toEqual({all: 35, enRoute: 19});
        expect(plan(props).slice(0, 6)).toEqual(['SRW05', 'SDAREN', 'SADAME', 'SKENOS', 'SLEESR', ':ZNAMD']);
        expect(unit.errors).toEqual([]);
    });

    it('an entry in front of the waypoint that goes stands in front of the one that moved up (#664)', async () => {
        const {unit, props} = await sidFirstUnit(directToRow(24));
        await enterInFrontOf(unit, '5', -1);
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(plan(props)).toEqual([...SID, ':ADAME', ...EN_ROUTE.slice(1)]);
        expect(unit.errors).toEqual([]);
    });

    it('ENT on the question deletes nothing when there is room again by then, and opens the entry', async () => {
        const {unit, props} = await sidFirstUnit(directToRow(24));
        await walkTo(unit, '24');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        props.memory.flightplans[0].deleteLeg(10);
        const left = plan(props);
        await press(unit, 'ent');
        expect(plan(props)).toEqual(left);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(props35(props)).toEqual({all: 24, enRoute: 20});
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To to the first en route waypoint behind the SID: Fpl Is Full, the plan unchanged (#664)', async () => {
        const {unit, props} = await sidFirstUnit(directToRow(5));
        await walkTo(unit, '24');
        unit.panel.inner(1);
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Fpl Is', ' Full ']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(plan(props)).toEqual([...SID, ...EN_ROUTE]);
    });

    it('at 35 with 3 en route a key on a STAR row asks the same; an en route entry asks too, the 35 counting it as well', async () => {
        const {unit} = await fullUnit();
        unit.panel.keyboard();
        await unit.ticks();
        await walkTo(unit, '3');
        unit.panel.type('A');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        await press(unit, 'clr');
        await walkTo(unit, '2', -1);
        unit.panel.type('A');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        expect(unit.errors).toEqual([]);
    });
});
