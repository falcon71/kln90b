import {describe, expect, it} from 'vitest';
import {AirportFacility, Facility} from '@microsoft/msfs-sdk';
import {KLNFixType, KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {HeadlessUnit} from '../../harness/boot';
import {
    flashLooks, HOME, mainPage, powerCycleToFrame, poweredUnit, pageId, scratchpad, press,
} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {setFlightplan, idents} from '../../harness/flightplan';
import {clearMessages, directTo, temporary} from '../../harness/navigation';
import {approachWorld, loadApproachByPanel, setApproach, showApt8} from '../../harness/approaches';
import {moveAircraft} from '../../harness/nearest';
import {positionOf} from '../../harness/geo';
import {pointFrom} from '@klncore/testing/navdata/geometry';
import {BootOptions} from '../../harness/boot';
import {GatedFacilityClient} from '../../harness/GatedFacilityClient';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {PageProps} from '../../../src/pages/Page';
import {Apt7Page} from '../../../src/pages/Apt7Page';
import {Apt8Page} from '../../../src/pages/Apt8Page';
import {ApproachIafPage, ApproachPreviewPage, ApproachReplacePage} from '../../../src/pages/ApproachSteps';
import {ApproachMakeRoomPage} from '../../../src/pages/ApproachMakeRoomPage';
import {Fpl0Page} from '../../../src/pages/FplPage';

// APT 8, ACT 8 and the steps of an approach's selection (design of session 18, section 6; the KLN 89 trainer,
// 2026-12-10, report of session 18, sections 1 and 5 and its follow-up B). Texts and cells are the trainer's

type World = ReturnType<typeof approachWorld>;

const ARROW = '\u25B6';
const BLANK = ' '.repeat(16);
/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;
/** A navdata cycle that ended long before the test's clock: the data base is expired */
const EXPIRED_RANGE = 'MAR19APR16/26';
/** Longer than the scratchpad shows a message, in display ticks */
const SCRATCHPAD_GONE = 24;

const panel = (approval: string) => `<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Approval>${approval}</Approval></Instrument></PlaneHTMLConfig>`;

/** A unit at HOME on the test database and the approach world, FPL 0 holding the waypoints */
async function worldUnit(enRoute: (w: World) => Facility[] = () => [], options: BootOptions = {}, world: World = approachWorld()) {
    const facilities = [...testDatabase(), ...world.facilities.filter(f => !(options.facilities ?? []).some(o => o.icaoStruct.ident === f.icaoStruct.ident)),
        ...(options.facilities ?? [])];
    const {unit, props} = await poweredUnit({...options, facilities});
    setFlightplan(props, 0, enRoute(world));
    await unit.ticks(CALCULATION);
    clearMessages(props);
    return {unit, props, world};
}

/** Whether the mode field `Leg` in cells 3 to 5 of status row 2 has the cursor */
function onLeg(unit: HeadlessUnit): boolean {
    return unit.screen.text()[2].substring(3, 6) === 'Leg' && /^[UuB]{3}$/.test(unit.screen.mask()[2].substring(3, 6));
}

/** The page area's mask with the dark tick's cells read as underlined, so that the cursor's place reads alike at every tick */
function cursorMask(unit: HeadlessUnit): string[] {
    return pageMask(unit).map(row => row.replace(/B/g, 'U'));
}

/** A mask row of the page area underlined over the page area's cells from `from` to `to` (screen cells) */
function underlined(from: number, to: number): string {
    return '.'.repeat(from - 7) + 'U'.repeat(to - from + 1) + '.'.repeat(22 - to);
}

const DOTS = '.'.repeat(16);

/** The idents with the suffixes of FPL 0's waypoints, computed from the legs here, not by the unit */
function shapes(props: PageProps): string[] {
    const suffix: Record<number, string> = {[KLNFixType.IAF]: 'i', [KLNFixType.FAF]: 'f', [KLNFixType.MAP]: 'm', [KLNFixType.MAHP]: 'h'};
    return props.memory.flightplans[0].getLegs().map(leg =>
        leg.wpt.icaoStruct.ident + (leg.type === KLNLegType.APP && leg.fixType !== undefined ? suffix[leg.fixType] : ''));
}

/** Turns a knob and waits a display tick after every click */
async function turn(unit: HeadlessUnit, knob: 'outer' | 'inner', clicks: number): Promise<void> {
    for (let i = 0; i < Math.abs(clicks); i++) {
        unit.panel[knob](Math.sign(clicks));
        await unit.ticks();
    }
}

/** KAUW with a fourth approach, KUGN's RNAV 05, in front of its own, so that the list is longer than the rows */
function kauwWithFour(world: World): AirportFacility {
    const rnav05 = world.kugn.approaches.find(a => a.name === 'RNAV 05')!;
    return {...world.kauw, approaches: [rnav05, ...world.kauw.approaches]} as AirportFacility;
}

describe('the slots (design 6.1)', () => {
    it('APT 7 before APT 8, one click counter-clockwise from APT 1 on a unit approved for approaches', async () => {
        const {unit} = await worldUnit();
        await showPage(unit, 'APT', 1);
        await turn(unit, 'inner', -1);
        expect(pageId(unit)).toBe('APT 8 ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        await turn(unit, 'inner', -1);
        expect(pageId(unit)).toBe('APT 7 ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        expect(unit.errors).toEqual([]);
    });

    for (const approval of ['EnRoute', 'VFR']) {
        it(`no APT 8 with the approval ${approval}: APT 7 is the last page`, async () => {
            const {unit} = await worldUnit(() => [], {panelXml: panel(approval)});
            await showPage(unit, 'APT', 1);
            await turn(unit, 'inner', -1);
            expect(pageId(unit)).toBe('APT 7 ');
            await turn(unit, 'inner', 1);
            expect(pageId(unit)).toBe('APT 1 ');
            expect(unit.errors).toEqual([]);
        });
    }

    it('ACT 8 of the destination one click counter-clockwise from ACT 1: the ACT row with A in cell 18, the list below', async () => {
        const {unit, props} = await worldUnit(w => [w.c29, w.kugn]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showPage(unit, 'ACT', 1);
        await turn(unit, 'inner', -1);
        expect(pageId(unit)).toBe('ACT 8 ');
        expect(pageRows(unit)).toEqual([`${ARROW} 2 KUGN   A    `, ' 1 NDB   23     ', ' 2 RNAV  05     ', BLANK]);
        await turn(unit, 'inner', -1);
        expect(pageId(unit)).toBe('ACT 7 ');
        expect(unit.errors).toEqual([]);
    });

    it('no ACT 8 with the approval EnRoute: ACT 7 is the last page of an airport', async () => {
        const {unit, props} = await worldUnit(w => [w.c29, w.kugn], {panelXml: panel('EnRoute')});
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showPage(unit, 'ACT', 1);
        await turn(unit, 'inner', -1);
        expect(pageId(unit)).toBe('ACT 7 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('the approach list (design 6.2; report 5)', () => {
    it.each([
        ['KUGN', (w: World) => w.kugn, [' 1 NDB   23     ', ' 2 RNAV  05     ', BLANK]],
        ['KMKE', (w: World) => w.kmke, [' 1 NDB   01L    ', ' 2 NDB   07R    ', BLANK]],
        ['KAUW', (w: World) => w.kauw, [' 1 VOR/D 12     ', ' 2 NDB-  B      ', ' 3 VOR-  A      ']],
        ['KNOA', (w: World) => w.knoa, ['   No Approach  ', '  In Data Base  ', 'For This Airport']],
    ])('%s: the ident in 8, IAP in 18, the number in 8 and the name from 10', async (ident, airport, rows) => {
        const {unit, world} = await worldUnit();
        await showApt8(unit, airport(world));
        expect(pageRows(unit)).toEqual([` ${ident.padEnd(4)}      IAP  `, ...rows]);
        expect(unit.errors).toEqual([]);
    });

    it('runway approaches before circling ones, whatever the order of the navdata (KAUW, report 5)', async () => {
        const world = approachWorld();
        const reversed = {...world.kauw, approaches: [...world.kauw.approaches].reverse()} as AirportFacility;
        const {unit} = await worldUnit(() => [], {facilities: [reversed]}, world);
        await showApt8(unit, reversed);
        expect(pageRows(unit).slice(1)).toEqual([' 1 VOR/D 12     ', ' 2 NDB-  B      ', ' 3 VOR-  A      ']);
    });

    it('the active arrow in cell 7 while the airport is the active waypoint', async () => {
        const {unit, props, world} = await worldUnit(w => [w.c29, w.kugn]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showApt8(unit, world.kugn);
        expect(pageRows(unit)[0]).toBe(`${ARROW}KUGN      IAP  `);
    });

    it('more than three: the last approach pinned on row 3, the others scrolling above it under the cursor', async () => {
        const world = approachWorld();
        const kauw = kauwWithFour(world);
        const {unit} = await worldUnit(() => [], {facilities: [kauw]}, world);
        await showApt8(unit, kauw);
        expect(pageRows(unit).slice(1)).toEqual([' 1 RNAV  05     ', ' 2 VOR/D 12     ', ' 4 VOR-  A      ']);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 2);
        expect(pageRows(unit).slice(1)).toEqual([' 2 VOR/D 12     ', ' 3 NDB-  B      ', ' 4 VOR-  A      ']);
        expect(cursorMask(unit)[2]).toBe(underlined(10, 18));
        await turn(unit, 'outer', 1);
        expect(cursorMask(unit)[3]).toBe(underlined(10, 18));
        await turn(unit, 'outer', -3);
        expect(pageRows(unit).slice(1)).toEqual([' 1 RNAV  05     ', ' 2 VOR/D 12     ', ' 4 VOR-  A      ']);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 18));
        expect(unit.errors).toEqual([]);
    });
});

describe('the cursor on APT 8 (design 6.2; follow-up B)', () => {
    it('CRSR on the first approach, its underline lit on the dark tick; the inner knob does not move it', async () => {
        const {unit, world} = await worldUnit();
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        const looks = await flashLooks(unit);
        expect(looks.lit.map(r => r.substring(7))).toEqual([DOTS, underlined(10, 18), DOTS, DOTS]);
        expect(looks.dark[1].substring(7)).toBe('...uuuuuuuuu....');
        await turn(unit, 'inner', 1);
        await turn(unit, 'inner', -2);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 18));
        expect(pageRows(unit)[0]).toBe(' KUGN      IAP  ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
    });

    it('counter-clockwise through the ident cells, last to first, to Leg and no further; clockwise back, stopping on the last approach', async () => {
        const {unit, world} = await worldUnit();
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        for (const cell of [11, 10, 9, 8]) {
            await turn(unit, 'outer', -1);
            expect(cursorMask(unit)[0]).toBe(underlined(cell, cell));
        }
        await turn(unit, 'outer', -1);
        expect(onLeg(unit)).toBe(true);
        await turn(unit, 'outer', -2);
        expect(onLeg(unit)).toBe(true);
        for (const cell of [8, 9, 10, 11]) {
            await turn(unit, 'outer', 1);
            expect(cursorMask(unit)[0]).toBe(underlined(cell, cell));
        }
        await turn(unit, 'outer', 1);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 18));
        await turn(unit, 'outer', 1);
        expect(cursorMask(unit)[2]).toBe(underlined(10, 18));
        await turn(unit, 'outer', 2);
        expect(cursorMask(unit)[2]).toBe(underlined(10, 18));
        expect(unit.errors).toEqual([]);
    });

    it('ACT 8: counter-clockwise from the first approach straight to Leg (follow-up B)', async () => {
        const {unit, props} = await worldUnit(w => [w.c29, w.kugn]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showPage(unit, 'ACT', 1);
        await turn(unit, 'inner', -1);
        await press(unit, 'crsr');
        expect(cursorMask(unit)[1]).toBe(underlined(10, 18));
        await turn(unit, 'outer', -1);
        expect(onLeg(unit)).toBe(true);
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, DOTS, DOTS]);
        await turn(unit, 'outer', 1);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 18));
    });
});

describe('D Base / Expire (design 6.6; report 1)', () => {
    it('at CRSR on APT 8 with an expired data base, in the scratchpad, for its time', async () => {
        const {unit, world} = await worldUnit(() => [], {navdataRange: EXPIRED_RANGE});
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        expect(scratchpad(unit)).toEqual(['D Base', 'Expire']);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 18));
        await unit.ticks(SCRATCHPAD_GONE);
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
        //CRSR turning the cursor off shows nothing
        await press(unit, 'crsr');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
    });

    it('not with a current data base', async () => {
        const {unit, world} = await worldUnit();
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
    });

    it('at CRSR on ACT 8 too', async () => {
        const {unit, props} = await worldUnit(w => [w.c29, w.kugn], {navdataRange: EXPIRED_RANGE});
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showPage(unit, 'ACT', 1);
        await turn(unit, 'inner', -1);
        await unit.ticks(SCRATCHPAD_GONE);
        await press(unit, 'crsr');
        expect(scratchpad(unit)).toEqual(['D Base', 'Expire']);
    });

    it('not after ENT on an approach, on an IAF or on ADD TO FPL 0?', async () => {
        const {unit, world} = await worldUnit(() => [], {navdataRange: EXPIRED_RANGE});
        await showApt8(unit, world.kauw);
        await press(unit, 'crsr');
        await unit.ticks(SCRATCHPAD_GONE);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachIafPage);
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
    });
});

describe('the steps (design 6.3 to 6.5; report 5)', () => {
    it('ENT on KAUW VOR/D 12 shows its IAF list: the header, IAF in 9, the numbers in 13, the idents from 15', async () => {
        const {unit, world} = await worldUnit();
        await showApt8(unit, world.kauw);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachIafPage);
        expect(pageRows(unit)).toEqual([' VOR/D 12   KAUW', '  IAF 1 D104U   ', '      2 D271U   ', '      3 HENNI   ']);
        expect(cursorMask(unit)).toEqual([DOTS, underlined(15, 19), DOTS, DOTS]);
        expect(pageId(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    it('ENT on KUGN NDB 23, one transition, goes straight to the preview: the last waypoint on row 2, ADD TO FPL 0? in 9', async () => {
        const {unit, world} = await worldUnit();
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(pageRows(unit)).toEqual([' NDB   23   KUGN', ' 1 UGi          ', ' 4 UGh          ', '  ADD TO FPL 0? ']);
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, DOTS, underlined(9, 21)]);
        expect(unit.errors).toEqual([]);
    });

    it('the outer knob counter-clockwise onto the waypoints from the last upward, row 1 the waypoint before; back to the prompt', async () => {
        const {unit, world} = await worldUnit();
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await turn(unit, 'outer', -1);
        expect(pageRows(unit).slice(1, 3)).toEqual([' 3 RW23m        ', ' 4 UGh          ']);
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, underlined(10, 15), DOTS]);
        await turn(unit, 'outer', -1);
        expect(pageRows(unit).slice(1, 3)).toEqual([' 3 RW23m        ', ' 4 UGh          ']);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));
        await turn(unit, 'outer', -1);
        expect(pageRows(unit)[1]).toBe(' 2 UGf          ');
        await turn(unit, 'outer', -2);
        expect(pageRows(unit)[1]).toBe(' 1 UGi          ');
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));
        await turn(unit, 'outer', 3);
        expect(cursorMask(unit)[2]).toBe(underlined(10, 15));
        await turn(unit, 'outer', 1);
        expect(cursorMask(unit)[3]).toBe(underlined(9, 21));
        expect(pageRows(unit)[1]).toBe(' 1 UGi          ');
        expect(unit.errors).toEqual([]);
    });

    it('CLR walks back one step, the choice kept (#273): preview, IAF list on the IAF chosen, APT 8 on the approach chosen', async () => {
        const {unit, props, world} = await worldUnit();
        await showApt8(unit, world.kauw);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(pageRows(unit)[0]).toBe(' VOR/D 12   KAUW');
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachIafPage);
        expect(cursorMask(unit)[2]).toBe(underlined(15, 19));
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 18));
        expect(shapes(props)).toEqual([]);

        //A skipped IAF list: CLR on the preview goes back to APT 8, on the second approach
        await showApt8(unit, world.kugn);
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(pageRows(unit)[0]).toBe(' RNAV  05   KUGN');
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        expect(cursorMask(unit)[2]).toBe(underlined(10, 18));
        expect(unit.errors).toEqual([]);
    });

    it('ENT on ADD TO FPL 0? loads and shows FPL 0 with the cursor off', async () => {
        const {unit, props, world} = await worldUnit(w => [w.bae, w.c29]);
        await loadApproachByPanel(unit, world.kauw, 1, 3);
        //From HENNI the final's CF12 follows the IAF, then HENNI again as the FAF (the approach as approachWorld builds it)
        expect(shapes(props)).toEqual(['BAE', 'C29', 'HENNIi', 'CF12', 'HENNIf', 'MA12m', 'AUWh']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(pageId(unit)).toBe('FPL 0 ');
        expect(unit.errors).toEqual([]);
    });

    it('with an approach in FPL 0 the replace question first; CLR back to the preview, the old approach kept; ENT replaces', async () => {
        const {unit, props, world} = await worldUnit(w => [w.c29, w.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        await unit.ticks(CALCULATION);
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachReplacePage);
        const looks = await flashLooks(unit);
        expect(looks.text.map(r => r.substring(7))).toEqual([' NDB   23   KUGN', 'Replace Existing', '    Approach    ', '    APPROVE?    ']);
        expect(looks.lit.map(r => r.substring(7))).toEqual([DOTS, DOTS, DOTS, underlined(11, 18)]);
        expect(looks.dark[3].substring(7)).toBe('....BBBBBBBB....');

        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(cursorMask(unit)[3]).toBe(underlined(9, 21));
        expect(shapes(props)).toEqual(['C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);

        await press(unit, 'clr');
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachReplacePage);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['C29', 'LEESRi', 'FF05f', 'RW05m', 'WAUKEh', 'KUGN']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('from ACT 8 the load ends on FPL 0 too, with the cursor off', async () => {
        const {unit, props} = await worldUnit(w => [w.c29, w.kugn]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showPage(unit, 'ACT', 1);
        await turn(unit, 'inner', -1);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(pageId(unit)).toBe('*CRSR*');
        await press(unit, 'crsr');
        expect(pageId(unit)).toBe('ACT 8 ');
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });
});

/**
 * FPL 0 as the trainer's overflow runs (report 2): twenty en route waypoints, the last KMKE, with STAR legs in front of
 * KMKE, `rows` legs in all
 */
function overflowPlan(props: PageProps, world: World, rows: number): void {
    const enRoute: Facility[] = [testFacility('ADAME'), world.bae, world.c29, testFacility('BADAN'), testFacility('BURNT'),
        testFacility('BV1'), testFacility('CANNE'), testFacility('KLO', 'V'), testFacility('TRA'), testFacility('ZUE'),
        testFacility('ZNEAR'), testFacility('KAIG'), testFacility('AIG'), testFacility('02OBK'), testFacility('KFWA'),
        testFacility('KLIT'), testFacility('ZZAA'), testFacility('ZZTF'), testFacility('ZZSH'), world.kmke];
    const star: KLNFlightplanLeg[] = [];
    for (let i = 0; star.length < rows - enRoute.length; i++) {
        star.push({wpt: [world.mk, world.gm, world.rw01l][i % 3], type: KLNLegType.STAR, parentFacility: world.kmke});
    }
    const legs: KLNFlightplanLeg[] = enRoute.map(wpt => ({wpt, type: KLNLegType.USER}));
    legs.splice(enRoute.length - 1, 0, ...star);
    props.memory.flightplans[0].loadLegs(legs);
}

describe('room for the approach (design 6.5, 7.3; report 2)', () => {
    async function overflowUnit(rows: number, dtoTo: (w: World) => Facility) {
        const {unit, props, world} = await worldUnit();
        overflowPlan(props, world, rows);
        directTo(props, HOME, dtoTo(world));
        await unit.ticks(CALCULATION);
        return {unit, props, world};
    }

    it('the room question after ADD TO FPL 0?; ENT deletes from the start, loads and shows FPL 0 with the cursor off (run 1)', async () => {
        const {unit, props, world} = await overflowUnit(32, w => w.kmke);
        await loadApproachByPanel(unit, world.kmke, 1);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachMakeRoomPage);
        expect(pageRows(unit)[0]).toBe(' Delete 1 Wpt   ');
        await press(unit, 'ent');
        expect(idents(props, 0).length).toBe(35);
        expect(idents(props, 0)[0]).toBe('BAE');
        expect(shapes(props).slice(30)).toEqual(['MKi', 'MKf', 'RW01Lm', 'BAEh', 'KMKE']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('CLR on the room question shows FPL 0 with nothing loaded (run 3)', async () => {
        const {unit, props, world} = await overflowUnit(33, w => w.kmke);
        const before = idents(props, 0);
        await loadApproachByPanel(unit, world.kmke, 1);
        expect(pageRows(unit)[0]).toBe(' Delete 2 Wpts  ');
        await press(unit, 'clr');
        expect(idents(props, 0)).toEqual(before);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('Fpl Is Full when the deletion would reach the active waypoint: the preview stays, FPL 0 unchanged (run 2)', async () => {
        const {unit, props, world} = await overflowUnit(34, w => w.bae);
        const before = idents(props, 0);
        await loadApproachByPanel(unit, world.kmke, 1);
        expect(scratchpad(unit)).toEqual(['Fpl Is', ' Full ']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(cursorMask(unit)[3]).toBe(underlined(9, 21));
        expect(idents(props, 0)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    /**
     * FPL 0 of 32 rows and KENW's RNAV 25 (three waypoints) appended: 35. Without the old approach the load of KMKE NDB 01L
     * needs one waypoint to go; counting the old approach's legs it would need four
     */
    async function replaceUnit(dtoTo: (w: World) => Facility) {
        const {unit, props, world} = await worldUnit();
        overflowPlan(props, world, 32);
        await setApproach(props, world.kenw, 'RNAV 25', 'ENWIA');
        directTo(props, HOME, dtoTo(world));
        await unit.ticks(CALCULATION);
        expect(idents(props, 0).length).toBe(35);
        await showApt8(unit, world.kmke);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        await press(unit, 'ent');
        return {unit, props, world};
    }

    it('with an approach in FPL 0 the replace question comes first, then the room of the plan without the old approach', async () => {
        const {unit, props} = await replaceUnit(w => w.kmke);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachReplacePage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachMakeRoomPage);
        expect(pageRows(unit)[0]).toBe(' Delete 1 Wpt   ');
        await press(unit, 'ent');
        expect(idents(props, 0).length).toBe(35);
        expect(idents(props, 0)[0]).toBe('BAE');
        expect(idents(props, 0)).not.toContain('ENWIA');
        expect(shapes(props).slice(30)).toEqual(['MKi', 'MKf', 'RW01Lm', 'BAEh', 'KMKE']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(unit.errors).toEqual([]);
    });

    it('Fpl Is Full after ENT on APPROVE?: the preview shows, the old approach kept', async () => {
        const {unit, props} = await replaceUnit(() => testFacility('ADAME'));
        const before = shapes(props);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachReplacePage);
        await press(unit, 'ent');
        expect(scratchpad(unit)).toEqual(['Fpl Is', ' Full ']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(cursorMask(unit)[3]).toBe(underlined(9, 21));
        expect(shapes(props)).toEqual(before);
        expect(shapes(props).slice(32)).toEqual(['ENWIAi', 'ENWFFf', 'RW25m']);
        expect(unit.errors).toEqual([]);
    });

    it('the room question\'s ENT with a plan that grew meanwhile loads nothing and asks again with the new count (ruling R7)', async () => {
        const {unit, props, world} = await overflowUnit(32, w => w.kmke);
        await loadApproachByPanel(unit, world.kmke, 1);
        expect(pageRows(unit)[0]).toBe(' Delete 1 Wpt   ');
        props.memory.flightplans[0].insertLeg(19, {wpt: world.gm, type: KLNLegType.STAR, parentFacility: world.kmke});
        await unit.ticks(CALCULATION);
        const grown = idents(props, 0);
        expect(grown.length).toBe(33);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachMakeRoomPage);
        expect(pageRows(unit)[0]).toBe(' Delete 2 Wpts  ');
        expect(idents(props, 0)).toEqual(grown);
        await press(unit, 'ent');
        expect(idents(props, 0).length).toBe(35);
        expect(idents(props, 0)[0]).toBe('C29');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(unit.errors).toEqual([]);
    });

    it('the room question\'s ENT plans again on the plan of that moment (#222): Fpl Is Full when the active waypoint went to the front', async () => {
        const {unit, props, world} = await overflowUnit(33, w => w.kmke);
        await loadApproachByPanel(unit, world.kmke, 1);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachMakeRoomPage);
        directTo(props, HOME, world.bae);
        await unit.ticks(CALCULATION);
        const before = idents(props, 0);
        await press(unit, 'ent');
        expect(scratchpad(unit)).toEqual(['Fpl Is', ' Full ']);
        expect(idents(props, 0)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });
});

describe('CHANGE APPR? (design 6.8; report 5)', () => {
    /** FPL 0 with the approach loaded, shown with the cursor on its header */
    async function changeUnit(name: string, transition: string, options: BootOptions = {}) {
        const u = await worldUnit(w => [w.c29, w.kugn], options);
        await setApproach(u.props, u.world.kugn, name, transition, 1);
        await u.unit.ticks(CALCULATION);
        await showPage(u.unit, 'FPL', 0);
        await press(u.unit, 'crsr');
        for (let i = 0; i < 12 && pageRows(u.unit).every(row => !row.startsWith(' CHANGE APPR?')); i++) {
            await turn(u.unit, 'outer', -1);
        }
        expect(pageRows(u.unit)).toContain(' CHANGE APPR?   ');
        return u;
    }

    it('ENT opens APT 8 of the airport with the cursor on, on the loaded approach (RNAV 05), without D Base Expire', async () => {
        const {unit, props} = await changeUnit('RNAV 05', 'LEESR', {navdataRange: EXPIRED_RANGE});
        await unit.ticks(SCRATCHPAD_GONE);
        await press(unit, 'ent');
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(Apt8Page);
        expect(page.isCursorActive()).toBe(true);
        expect(pageRows(unit)).toEqual([' KUGN      IAP  ', ' 1 NDB   23     ', ' 2 RNAV  05     ', BLANK]);
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, underlined(10, 18), DOTS]);
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
        expect(pageId(unit)).toBe('*CRSR*');
        //The airport is the APT type's waypoint: APT 1 shows it
        await press(unit, 'crsr');
        await showPage(unit, 'APT', 1);
        expect(pageRows(unit)[0].substring(1, 5)).toBe('KUGN');
        expect(shapes(props)).toEqual(['C29', 'LEESRi', 'FF05f', 'RW05m', 'WAUKEh', 'KUGN']);
        expect(unit.errors).toEqual([]);
    });

    it('a load started there ends on FPL 0 with the cursor off and its rows (Review Focus 3)', async () => {
        const {unit, props} = await changeUnit('RNAV 05', 'LEESR');
        await press(unit, 'ent');
        await turn(unit, 'outer', -1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachReplacePage);
        await press(unit, 'ent');
        await unit.ticks(CALCULATION);
        expect(shapes(props)).toEqual(['C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(Fpl0Page);
        expect(page.isCursorActive()).toBe(false);
        expect(pageRows(unit).join('|')).toContain('UGi');
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.errors).toEqual([]);
    });
});

describe('a power-off with a step pushed (Review Focus 4)', () => {
    it.each([
        ['the IAF list', 'kauw', ApproachIafPage],
        ['the preview', 'kugn', ApproachPreviewPage],
    ] as const)('with %s pushed, then on: no step page, FPL 0 unchanged', async (_what, airport, step) => {
        const {unit, props, world} = await worldUnit(w => [w.bae, w.c29]);
        await showApt8(unit, world[airport]);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(step);
        await powerCycleToFrame(unit, 1000);
        await unit.ticks(CALCULATION);
        const page = mainPage(unit).getPage();
        expect(page).not.toBeInstanceOf(ApproachIafPage);
        expect(page).not.toBeInstanceOf(ApproachPreviewPage);
        expect(shapes(props)).toEqual(['BAE', 'C29']);
        expect(unit.errors).toEqual([]);
    });
});

describe('an approach without transitions (design 6.3)', () => {
    it('KAUW NDB-B, circling: the IAF step is skipped, the preview from its IAF, and the load', async () => {
        const {unit, props, world} = await worldUnit();
        await showApt8(unit, world.kauw);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(pageRows(unit)).toEqual([' NDB-  B    KAUW', ' 1 CF12i        ', ' 4 AUWh         ', '  ADD TO FPL 0? ']);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['CF12i', 'HENNIf', 'MA12m', 'AUWh']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(unit.errors).toEqual([]);
    });
});

describe('a conversion that answers late', () => {
    it('pushes no preview once the page it started on is left (the steps belong to that page)', async () => {
        const world = approachWorld();
        const gate = new GatedFacilityClient(new MemoryFacilityClient([...testDatabase(), ...world.facilities]));
        const {unit, props} = await poweredUnit({facilityClient: gate.asClient()});
        await unit.ticks(CALCULATION);
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        gate.close();
        await press(unit, 'ent');
        expect(gate.pending().length).toBeGreaterThan(0);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(ApproachPreviewPage);
        expect(pageId(unit)).toBe('VOR 1 ');
        expect(shapes(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('pushes no preview once the airport on the same APT 8 changed (a scan with the cursor off)', async () => {
        const world = approachWorld();
        const gate = new GatedFacilityClient(new MemoryFacilityClient([...testDatabase(), ...world.facilities]));
        const {unit} = await poweredUnit({facilityClient: gate.asClient()});
        await unit.ticks(CALCULATION);
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        gate.close();
        await press(unit, 'ent');
        //The conversion waits for the approach's fixes
        expect(gate.descriptions()).toEqual(['get UG', 'get UG', 'get RW23', 'get UG']);
        await press(unit, 'crsr');
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        //The scan's step loads its airport while the conversion still waits: the airport changes first
        unit.panel.pushScan();
        gate.release('get LWSK');
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' LWSK      IAP  ');
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        expect(pageRows(unit)[0]).toBe(' LWSK      IAP  ');
        expect(unit.errors).toEqual([]);
    });

    /**
     * KAUW's VOR/D 12, approach 1 of its APT 8, on the IAF list; the conversion from IAF 1, D104U, held back by the gate
     * @param leave how the IAF list is left while the conversion waits, or null to wait on it
     */
    async function lateFromIafList(leave: ((unit: HeadlessUnit) => Promise<void>) | null) {
        const world = approachWorld();
        const gate = new GatedFacilityClient(new MemoryFacilityClient([...testDatabase(), ...world.facilities]));
        const {unit, props} = await poweredUnit({facilityClient: gate.asClient()});
        await unit.ticks(CALCULATION);
        await showApt8(unit, world.kauw);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachIafPage);
        gate.close();
        await press(unit, 'ent');
        expect(gate.pending().length).toBeGreaterThan(0);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachIafPage);
        if (leave !== null) {
            await leave(unit);
        }
        gate.open();
        await unit.ticks(2);
        return {unit, props};
    }

    it('pushes no preview from the IAF list once CLR has left it', async () => {
        const {unit, props} = await lateFromIafList(async unit => {
            await press(unit, 'clr');
            expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        });
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        expect(shapes(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('pushes the preview from the IAF list when it answers while the list still shows', async () => {
        const {unit} = await lateFromIafList(null);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(unit.errors).toEqual([]);
    });

    it('pushes the preview when it answers while the page still shows', async () => {
        const world = approachWorld();
        const gate = new GatedFacilityClient(new MemoryFacilityClient([...testDatabase(), ...world.facilities]));
        const {unit} = await poweredUnit({facilityClient: gate.asClient()});
        await unit.ticks(CALCULATION);
        await showApt8(unit, world.kugn);
        await press(unit, 'crsr');
        gate.close();
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(unit.errors).toEqual([]);
    });
});

// #666, the KLN 89 trainer, 2027-01-01 (docs/kln89-trainer-record.md): the list of the waypoints keeps the entry of the moment it
// appeared; the load, at the last ENT, computes it again from the position of its own moment
describe('the entry of a DME arc at the load (5-22, #666)', () => {
    /** 40 NM from AUW on the 60 radial, which the left arc D104U to CF12 of KAUW's VOR/D 12 spans; its preview shows */
    async function previewShown(enRoute: (w: World) => Facility[] = () => [], prepare?: (props: PageProps, w: World) => Promise<unknown> | void) {
        const auw = positionOf(approachWorld().auw);
        const {unit, props, world} = await worldUnit(enRoute, {position: pointFrom(auw, 60, 40)});
        await prepare?.(props, world);
        await unit.ticks(CALCULATION);
        await showApt8(unit, world.kauw);
        await press(unit, 'crsr');
        await press(unit, 'ent'); // VOR/D 12
        await press(unit, 'ent'); // D104U
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachPreviewPage);
        expect(pageRows(unit)[1]).toBe(' 1 D060Ui       ');
        const flyTo = async (radial: number) => {
            const to = pointFrom(auw, radial, 40);
            moveAircraft(to.lat, to.lon);
            await unit.ticks(2 * CALCULATION);
        };
        return {unit, props, world, flyTo};
    }

    const REST = ['CF12', 'HENNIf', 'MA12m', 'AUWh'];

    it('is on the radial of ADD TO FPL 0?, while the preview keeps the one it was opened on', async () => {
        const {unit, props, flyTo} = await previewShown();
        await flyTo(20);
        expect(pageRows(unit)[1]).toBe(' 1 D060Ui       ');
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['D020Ui', ...REST]);
        expect(unit.errors).toEqual([]);
    });

    it('is the published start fix when the radial has left the arc', async () => {
        const {unit, props, flyTo} = await previewShown();
        await flyTo(180);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['D104Ui', ...REST]);
        expect(unit.errors).toEqual([]);
    });

    it('is on the radial of APPROVE? when an approach is replaced', async () => {
        const {unit, props, flyTo} = await previewShown(() => [], (p, w) => setApproach(p, w.kugn, 'NDB 23', 'UG'));
        await flyTo(40);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachReplacePage);
        await flyTo(20);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['D020Ui', ...REST]);
        expect(unit.errors).toEqual([]);
    });

    it('is on the radial of CONTINUE? when the load needs room', async () => {
        const {unit, props, flyTo} = await previewShown(() => [], (p, w) => {
            overflowPlan(p, w, 32);
            directTo(p, HOME, w.kmke);
        });
        await flyTo(40);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachMakeRoomPage);
        await flyTo(20);
        await press(unit, 'ent');
        expect(shapes(props)).toHaveLength(35);
        expect(shapes(props).filter(s => s.startsWith('D0'))).toEqual(['D020Ui']);
        expect(unit.errors).toEqual([]);
    });

    //The unit looks for the duplicate in front of the approach after it has computed the entry (the trainer's program, 0x41568B)
    it('the en route waypoint in front that was the entry of the preview only stays', async () => {
        const {unit, props, flyTo} = await previewShown(w => [w.bae, w.d104u]);
        await flyTo(20);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['BAE', 'D104U', 'D020Ui', ...REST]);
        expect(unit.errors).toEqual([]);
    });

    it('the en route waypoint in front that is the start fix the radial has gone back to is deleted', async () => {
        const {unit, props, flyTo} = await previewShown(w => [w.bae, w.d104u]);
        await flyTo(180);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['BAE', 'D104Ui', ...REST]);
        expect(props.messageHandler.getMessages().map(m => m.message.join('/'))).toEqual(['D104U Deleted/From FPL 0']);
        expect(unit.errors).toEqual([]);
    });
});
