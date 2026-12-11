import {describe, expect, it} from 'vitest';
import {AirportFacility, Facility} from '@microsoft/msfs-sdk';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {flashLooks, HOME, mainPage, poweredUnit} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage} from '../../harness/waypointPages';
import {setFlightplan} from '../../harness/flightplan';
import {clearMessages, temporary} from '../../harness/navigation';
import {showApt7, sidStarWorld} from '../../harness/sidStars';
import {Apt7Page} from '../../../src/pages/Apt7Page';
import {Apt8Page} from '../../../src/pages/Apt8Page';

// APT 7 and ACT 7, the SIDs and STARs of an airport (3-51; design of session 20, section 5; the KLN 89 trainer,
// 2026-12-11, report of session 20, sections 1, 2 and F1). Texts and cells are the trainer's, unless a test says it holds
// a call of the design

type World = ReturnType<typeof sidStarWorld>;

const ARROW = '\u25B6';
const BLANK = ' '.repeat(16);
const DOTS = '.'.repeat(16);
/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;
/** A navdata cycle that ended long before the test's clock: the data base is expired */
const EXPIRED_RANGE = 'MAR19APR16/26';
/** Longer than the scratchpad shows a message, in display ticks */
const SCRATCHPAD_GONE = 24;
/** The rows of an airport without a SID or STAR (the trainer, section 2) */
const NO_SID_STAR = ['   No SID/STAR  ', '  In Data Base  ', 'For This Airport'];

const panel = (approval: string) => `<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Approval>${approval}</Approval></Instrument></PlaneHTMLConfig>`;

/** A unit at HOME on the test database and the SID/STAR world, FPL 0 holding the waypoints */
async function worldUnit(enRoute: (w: World) => Facility[] = () => [], options: BootOptions = {}, world: World = sidStarWorld()) {
    const extra = options.facilities ?? [];
    const facilities = [...testDatabase(), ...world.facilities.filter(f => !extra.some(o => o.icaoStruct.ident === f.icaoStruct.ident)),
        ...extra];
    const {unit, props} = await poweredUnit({...options, facilities});
    setFlightplan(props, 0, enRoute(world));
    await unit.ticks(CALCULATION);
    clearMessages(props);
    return {unit, props, world};
}

/** KMKE as the trainer has it (section 1): the one STAR TRUDO1, no SID */
function trainerKmke(world: World): AirportFacility {
    return {...world.kmke, departures: [], arrivals: world.kmke.arrivals.filter(p => p.name === 'TRUDO1')} as AirportFacility;
}

/** KMKE with ten STARs, copies of TRUDO1 under the names given, in the navdata's order */
function kmkeWithStars(world: World, names: string[]): AirportFacility {
    const trudo1 = world.kmke.arrivals.find(p => p.name === 'TRUDO1')!;
    return {...world.kmke, departures: [], arrivals: names.map(name => ({...trudo1, name}))} as AirportFacility;
}

/** The page id in status row 3 */
function pageId(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/** The scratchpad: cells 0 to 5 of status rows 2 and 3 */
function scratchpad(unit: HeadlessUnit): string[] {
    return unit.screen.text().slice(2).map(row => row.substring(0, 6));
}

/** Whether the mode field `Leg` in cells 3 to 5 of status row 2 has the cursor */
function onLeg(unit: HeadlessUnit): boolean {
    return unit.screen.text()[2].substring(3, 6) === 'Leg' && /^[UuB]{3}$/.test(unit.screen.mask()[2].substring(3, 6));
}

/** The page area's mask with the dark tick's cells read as underlined, so that the cursor's place reads alike at every tick */
function cursorMask(unit: HeadlessUnit): string[] {
    return pageMask(unit).map(row => row.replace(/B/g, 'U'));
}

/** A mask row of the page area underlined over the screen cells from `from` to `to` */
function underlined(from: number, to: number): string {
    return '.'.repeat(from - 7) + 'U'.repeat(to - from + 1) + '.'.repeat(22 - to);
}

/** Turns a knob and waits a display tick after every click */
async function turn(unit: HeadlessUnit, knob: 'outer' | 'inner', clicks: number): Promise<void> {
    for (let i = 0; i < Math.abs(clicks); i++) {
        unit.panel[knob](Math.sign(clicks));
        await unit.ticks();
    }
}

async function press(unit: HeadlessUnit, key: 'clr' | 'ent' | 'crsr'): Promise<void> {
    unit.panel[key]();
    await unit.ticks();
}

/** A unit with the destination KMKE (the trainer's, TRUDO1 only) the active waypoint of FPL 0, number 2, on ACT 7 */
async function act7Unit(options: BootOptions = {}) {
    const world = sidStarWorld();
    const kmke = trainerKmke(world);
    const {unit, props} = await worldUnit(w => [w.c29, kmke], {...options, facilities: [kmke]}, world);
    props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
    await unit.ticks(CALCULATION);
    await showPage(unit, 'ACT', 1);
    await turn(unit, 'inner', -2);
    expect(pageId(unit)).toBe('ACT 7 ');
    return {unit, props, world};
}

describe('the slots (design of session 20, section 5.1)', () => {
    it('APT 7 between APT 6 and APT 8 on a unit approved for approaches', async () => {
        const {unit} = await worldUnit();
        await showPage(unit, 'APT', 6);
        await turn(unit, 'inner', 1);
        expect(pageId(unit)).toBe('APT 7 ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        await turn(unit, 'inner', 1);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        expect(unit.errors).toEqual([]);
    });

    for (const approval of ['EnRoute', 'VFR']) {
        it(`APT 7 the last page with the approval ${approval} (5-1; VFR a call of the design)`, async () => {
            const {unit} = await worldUnit(() => [], {panelXml: panel(approval)});
            await showPage(unit, 'APT', 1);
            await turn(unit, 'inner', -1);
            expect(pageId(unit)).toBe('APT 7 ');
            expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
            expect(unit.errors).toEqual([]);
        });
    }
});

describe('APT 7 with one type: KMKE (the trainer, section 1)', () => {
    it('the ident in 8, STAR in 18 to 21, the number in 8 and the name from 10, the page id APT 7', async () => {
        const world = sidStarWorld();
        const kmke = trainerKmke(world);
        const {unit} = await worldUnit(() => [], {facilities: [kmke]}, world);
        await showApt7(unit, kmke);
        expect(pageRows(unit)).toEqual([' KMKE      STAR ', ' 1 TRUDO1       ', BLANK, BLANK]);
        expect(pageId(unit)).toBe('APT 7 ');
        expect(unit.errors).toEqual([]);
    });

    it('the active arrow in cell 7 while the airport is the active waypoint', async () => {
        const world = sidStarWorld();
        const kmke = trainerKmke(world);
        const {unit, props} = await worldUnit(w => [w.c29, kmke], {facilities: [kmke]}, world);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showApt7(unit, kmke);
        expect(pageRows(unit)[0]).toBe(`${ARROW}KMKE      STAR `);
    });

    it('alphabetical by name whatever the navdata\'s order (a call of the design, section 5.2): RYDER4 before TRUDO1', async () => {
        const {unit, world} = await worldUnit();
        const kmke = {...world.kmke, departures: []} as AirportFacility;
        expect(kmke.arrivals.map(p => p.name)).toEqual(['TRUDO1', 'RYDER4']);
        await showApt7(unit, kmke);
        expect(pageRows(unit)).toEqual([' KMKE      STAR ', ' 1 RYDER4       ', ' 2 TRUDO1       ', BLANK]);
    });

    it('ten STARs: the number in 7 and 8, the last pinned on row 3, the others scrolling above it under the cursor (a call of the design, section 5.2)', async () => {
        const world = sidStarWorld();
        const names = ['JULIE1', 'ALPHA1', 'BRAVO2', 'CHARL3', 'DELTA4', 'ECHOS5', 'FOXTR6', 'GOLFS7', 'HOTEL8', 'INDIA9'];
        const kmke = kmkeWithStars(world, names);
        const {unit} = await worldUnit(() => [], {facilities: [kmke]}, world);
        await showApt7(unit, kmke);
        expect(pageRows(unit)).toEqual([' KMKE      STAR ', ' 1 ALPHA1       ', ' 2 BRAVO2       ', '10 JULIE1       ']);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 8);
        expect(pageRows(unit).slice(1)).toEqual([' 8 HOTEL8       ', ' 9 INDIA9       ', '10 JULIE1       ']);
        expect(cursorMask(unit)[2]).toBe(underlined(10, 15));
        await turn(unit, 'outer', 1);
        expect(cursorMask(unit)[3]).toBe(underlined(10, 15));
        expect(unit.errors).toEqual([]);
    });
});

describe('APT 7 with both types: KUGN (3-51; the SID screen first, a call of the design, section 5.2)', () => {
    it('the SID screen first, the STAR screen after the pushed inner knob, both APT+7; on from the STAR screen to APT 8', async () => {
        const {unit, world} = await worldUnit();
        const page = await showApt7(unit, world.kugn);
        expect(pageRows(unit)).toEqual([' KUGN      SID  ', ' 1 KENOS3       ', ' 2 UGN7         ', BLANK]);
        expect(pageId(unit)).toBe('APT+7 ');
        expect(page.procedureType()).toBe(KLNLegType.SID);
        await turn(unit, 'inner', 1);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(pageRows(unit)).toEqual([' KUGN      STAR ', ' 1 UGN2         ', BLANK, BLANK]);
        expect(pageId(unit)).toBe('APT+7 ');
        expect(page.procedureType()).toBe(KLNLegType.STAR);
        await turn(unit, 'inner', 1);
        expect(pageId(unit)).toBe('APT 8 ');
        expect(unit.errors).toEqual([]);
    });

    it('counter-clockwise from APT 8 to the STAR screen, then the SID screen', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.kugn);
        await turn(unit, 'inner', 2);
        expect(pageId(unit)).toBe('APT 8 ');
        await turn(unit, 'inner', -1);
        expect(pageRows(unit)[0]).toBe(' KUGN      STAR ');
        expect(pageId(unit)).toBe('APT+7 ');
        await turn(unit, 'inner', -1);
        expect(pageRows(unit)[0]).toBe(' KUGN      SID  ');
        await turn(unit, 'inner', -1);
        expect(pageId(unit)).toBe('APT 6 ');
    });

    it('counter-clockwise from APT 8 left on an ident without a match: the airport back on the STAR screen, as on APT 4; a later airport on its first screen', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.kugn);
        await turn(unit, 'inner', 2);
        expect(pageId(unit)).toBe('APT 8 ');
        await press(unit, 'crsr');
        await turn(unit, 'outer', -4);
        unit.panel.inner(-9); //K to B at once, no airport in between: no airport
        await unit.ticks();
        expect(pageRows(unit).slice(1, 3)).toEqual(['  No Matching   ', '   Waypoint     ']);
        await press(unit, 'crsr');
        await turn(unit, 'inner', -1);
        const page = mainPage(unit).getPage() as Apt7Page;
        expect(pageRows(unit)).toEqual([' KUGN      STAR ', ' 1 UGN2         ', BLANK, BLANK]);
        expect(pageId(unit)).toBe('APT+7 ');
        //Only that entry: an airport called up later opens on its first screen, the fixture's KMKE on its SIDs
        page.showWaypoint(world.kmke);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' KMKE      SID  ', ' 1 MKE5         ', BLANK, BLANK]);
        expect(pageId(unit)).toBe('APT+7 ');
        expect(unit.errors).toEqual([]);
    });

    it('a new airport called up on the STAR screen opens on its first screen: KMKE of one type its STARs, of both its SIDs', async () => {
        const {unit, world} = await worldUnit();
        const page = await showApt7(unit, world.kugn, 1);
        expect(pageRows(unit)[0]).toBe(' KUGN      STAR ');
        page.showWaypoint(trainerKmke(world));
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' KMKE      STAR ', ' 1 TRUDO1       ', BLANK, BLANK]);
        expect(pageId(unit)).toBe('APT 7 ');

        page.showWaypoint(world.kugn);
        await unit.ticks();
        await turn(unit, 'inner', 1);
        expect(pageRows(unit)[0]).toBe(' KUGN      STAR ');
        page.showWaypoint(world.kmke);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' KMKE      SID  ', ' 1 MKE5         ', BLANK, BLANK]);
        expect(pageId(unit)).toBe('APT+7 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('APT 7 without a SID or STAR (the trainer, section 2)', () => {
    it('KNOA: No SID/STAR In Data Base For This Airport, the page id APT 7', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.knoa);
        expect(pageRows(unit)).toEqual([' KNOA           ', ...NO_SID_STAR]);
        expect(pageId(unit)).toBe('APT 7 ');
    });

    it('KRAC, whose SID and STAR are all headings, lists neither (ruling R3 of session 20)', async () => {
        const {unit, world} = await worldUnit();
        expect(world.krac.departures.length + world.krac.arrivals.length).toBe(2);
        await showApt7(unit, world.krac);
        expect(pageRows(unit)).toEqual([' KRAC           ', ...NO_SID_STAR]);
        expect(pageId(unit)).toBe('APT 7 ');
    });

    it('CRSR on the ident\'s first cell; clockwise it stops on the ident\'s last cell, no stop on the rows', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.knoa);
        await press(unit, 'crsr');
        expect(cursorMask(unit)).toEqual([underlined(8, 8), DOTS, DOTS, DOTS]);
        for (const cell of [9, 10, 11, 11, 11]) {
            await turn(unit, 'outer', 1);
            expect(cursorMask(unit)).toEqual([underlined(cell, cell), DOTS, DOTS, DOTS]);
        }
        expect(unit.errors).toEqual([]);
    });

    it('an ident without a match: No Matching Waypoint, as APT 8 (a call of the design, section 5.2)', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.knoa);
        await press(unit, 'crsr');
        await turn(unit, 'inner', -9); //K to B: no airport
        expect(pageRows(unit)[0].substring(0, 2)).toBe(' B');
        expect(pageRows(unit).slice(1)).toEqual(['  No Matching   ', '   Waypoint     ', BLANK]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the cursor on APT 7 (the trainer, section 1)', () => {
    it('CRSR on the first name, cells 10 to 15 underlined, the number not; the inner knob and CLR change nothing', async () => {
        const world = sidStarWorld();
        const kmke = trainerKmke(world);
        const {unit} = await worldUnit(() => [], {facilities: [kmke]}, world);
        await showApt7(unit, kmke);
        await press(unit, 'crsr');
        const looks = await flashLooks(unit);
        expect(looks.lit.map(r => r.substring(7))).toEqual([DOTS, underlined(10, 15), DOTS, DOTS]);
        expect(pageId(unit)).toBe('*CRSR*');
        const text = unit.screen.text();
        await turn(unit, 'inner', 1);
        await turn(unit, 'inner', -2);
        await press(unit, 'clr');
        expect(unit.screen.text()).toEqual(text);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
    });

    it('the Ent prompt in status row 2 on the name, not on the ident (the trainer, section 1)', async () => {
        const world = sidStarWorld();
        const kmke = trainerKmke(world);
        const {unit} = await worldUnit(() => [], {facilities: [kmke]}, world);
        await showApt7(unit, kmke);
        await press(unit, 'crsr');
        expect(unit.screen.text()[2].substring(0, 2)).toBe('\uE010\uE011');
        await turn(unit, 'outer', -1);
        expect(unit.screen.text()[2].substring(0, 2)).toBe('  ');
    });

    it('counter-clockwise from the name through the ident\'s cells, last to first, to Leg; clockwise back to the name', async () => {
        const world = sidStarWorld();
        const kmke = trainerKmke(world);
        const {unit} = await worldUnit(() => [], {facilities: [kmke]}, world);
        await showApt7(unit, kmke);
        await press(unit, 'crsr');
        for (const cell of [11, 10, 9, 8]) {
            await turn(unit, 'outer', -1);
            expect(cursorMask(unit)[0]).toBe(underlined(cell, cell));
        }
        await turn(unit, 'outer', -1);
        expect(onLeg(unit)).toBe(true);
        for (const cell of [8, 9, 10, 11]) {
            await turn(unit, 'outer', 1);
            expect(cursorMask(unit)[0]).toBe(underlined(cell, cell));
        }
        await turn(unit, 'outer', 1);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));
        await turn(unit, 'outer', 1);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));
        expect(unit.errors).toEqual([]);
    });
});

describe('D Base / Expire (the trainer, sections 1, 2 and F1)', () => {
    it('at CRSR on APT 7 with an expired data base, with the cursor on the first name', async () => {
        const world = sidStarWorld();
        const kmke = trainerKmke(world);
        const {unit} = await worldUnit(() => [], {facilities: [kmke], navdataRange: EXPIRED_RANGE}, world);
        await showApt7(unit, kmke);
        await press(unit, 'crsr');
        expect(scratchpad(unit)).toEqual(['D Base', 'Expire']);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));
    });

    it('at CRSR on KNOA too, with the cursor on the ident', async () => {
        const {unit, world} = await worldUnit(() => [], {navdataRange: EXPIRED_RANGE});
        await showApt7(unit, world.knoa);
        await press(unit, 'crsr');
        expect(scratchpad(unit)).toEqual(['D Base', 'Expire']);
        expect(cursorMask(unit)[0]).toBe(underlined(8, 8));
    });

    it('not with a current data base', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
    });

    it('at CRSR on ACT 7 too', async () => {
        const {unit} = await act7Unit({navdataRange: EXPIRED_RANGE});
        await unit.ticks(SCRATCHPAD_GONE);
        await press(unit, 'crsr');
        expect(scratchpad(unit)).toEqual(['D Base', 'Expire']);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));
    });
});

describe('ACT 7 (the trainer, F1)', () => {
    it('row 0 the arrow in 7, the plan\'s number in 9, the ident from 11 and STAR in 18 to 21; the list below', async () => {
        const {unit} = await act7Unit();
        expect(pageRows(unit)).toEqual([`${ARROW} 2 KMKE   STAR `, ' 1 TRUDO1       ', BLANK, BLANK]);
        expect(unit.errors).toEqual([]);
    });

    it('counter-clockwise from the name straight to Leg: the ident takes no cursor; clockwise back', async () => {
        const {unit} = await act7Unit();
        await press(unit, 'crsr');
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));
        await turn(unit, 'outer', -1);
        expect(onLeg(unit)).toBe(true);
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, DOTS, DOTS]);
        await turn(unit, 'outer', 1);
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));
    });

    it('ACT 8 follows it on a unit approved for approaches', async () => {
        const {unit} = await act7Unit();
        await turn(unit, 'inner', 1);
        expect(pageId(unit)).toBe('ACT 8 ');
    });

    it('both screens of an airport with both types, SID then STAR, each with ACT+7 (a call of the design, section 5.2)', async () => {
        const {unit, props} = await worldUnit(w => [w.c29, w.kugn]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showPage(unit, 'ACT', 1);
        //Back from ACT 1 through ACT 8 to the last screen of ACT 7
        await turn(unit, 'inner', -2);
        expect(pageId(unit)).toBe('ACT+7 ');
        expect(pageRows(unit)).toEqual([`${ARROW} 2 KUGN   STAR `, ' 1 UGN2         ', BLANK, BLANK]);
        await turn(unit, 'inner', -1);
        expect(pageId(unit)).toBe('ACT+7 ');
        expect(pageRows(unit)).toEqual([`${ARROW} 2 KUGN   SID  `, ' 1 KENOS3       ', ' 2 UGN7         ', BLANK]);
        await turn(unit, 'inner', -1);
        expect(pageId(unit)).toBe('ACT 6 ');
        await turn(unit, 'inner', 1);
        expect(pageRows(unit)[0]).toBe(`${ARROW} 2 KUGN   SID  `);
        await turn(unit, 'inner', 1);
        expect(pageRows(unit)[0]).toBe(`${ARROW} 2 KUGN   STAR `);
        await turn(unit, 'inner', 1);
        expect(pageId(unit)).toBe('ACT 8 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('showForChange (design of session 20, section 8.2; the trainer, F5)', () => {
    it('opens APT 7 of KUGN on the STAR screen with the cursor on the STAR, and no D Base', async () => {
        const {unit, props, world} = await worldUnit(() => [], {navdataRange: EXPIRED_RANGE});
        Apt7Page.showForChange(props, world.kugn, 'UGN2', KLNLegType.STAR);
        await unit.ticks();
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(Apt7Page);
        expect(props.memory.aptPage.facility).toBe(world.kugn);
        expect(pageRows(unit)).toEqual([' KUGN      STAR ', ' 1 UGN2         ', BLANK, BLANK]);
        expect(cursorMask(unit)).toEqual([DOTS, underlined(10, 15), DOTS, DOTS]);
        expect(pageId(unit)).toBe('*CRSR*');
        expect(scratchpad(unit)).not.toEqual(['D Base', 'Expire']);
    });

    it('opens on the named SID, the second of the list', async () => {
        const {unit, props, world} = await worldUnit();
        Apt7Page.showForChange(props, world.kugn, 'UGN7', KLNLegType.SID);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KUGN      SID  ');
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, underlined(10, 15), DOTS]);
    });

    it('on the first one of the type\'s screen for a name the list lacks (Review Focus 3)', async () => {
        const {unit, props, world} = await worldUnit();
        Apt7Page.showForChange(props, world.kugn, 'NOPE1', KLNLegType.SID);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KUGN      SID  ');
        expect(cursorMask(unit)).toEqual([DOTS, underlined(10, 15), DOTS, DOTS]);
    });
});
