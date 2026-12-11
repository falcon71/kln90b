import {describe, expect, it} from 'vitest';
import {AirportFacility, Facility} from '@microsoft/msfs-sdk';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {HOME, mainPage, poweredUnit} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage} from '../../harness/waypointPages';
import {setFlightplan} from '../../harness/flightplan';
import {clearMessages, temporary} from '../../harness/navigation';
import {loadSidStarByPanel, showApt7, sidStarWorld} from '../../harness/sidStars';
import {Leg, sid} from '@klncore/testing/navdata/procedures';
import {GatedFacilityClient} from '../../harness/GatedFacilityClient';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {PageProps} from '../../../src/pages/Page';
import {Apt7Page} from '../../../src/pages/Apt7Page';
import {DirectToPage} from '../../../src/pages/DirectToPage';
import {SidStarPreviewPage, SidStarRunwayPage, SidStarTransitionPage} from '../../../src/pages/SidStarSteps';
import {SidStarAirportPage} from '../../../src/pages/SidStarQuestions';
import {Fpl0Page} from '../../../src/pages/FplPage';

// The steps of a SID's or STAR's selection over APT 7 and ACT 7 (5-30 to 5-32; design of session 20, section 6; the
// KLN 89 trainer, 2026-12-11, report of session 20, sections 11 and F5). TRUDO1's texts and cells are the trainer's; the
// SIDs, RYDER4's transitions and `Trans` are calls of the design (sections 6.1 and 6.3), on the routes sidStarWorld builds

type World = ReturnType<typeof sidStarWorld>;

const BLANK = ' '.repeat(16);
const DOTS = '.'.repeat(16);
/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;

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

/** A unit whose KMKE is the trainer's, on its APT 7 */
async function trudoUnit() {
    const world = sidStarWorld();
    const kmke = trainerKmke(world);
    const u = await worldUnit(() => [], {facilities: [kmke]}, world);
    await showApt7(u.unit, kmke);
    return {...u, kmke};
}

/** The page id in status row 3 */
function pageId(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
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

/** The idents of FPL 0's waypoints */
function idents(props: PageProps): string[] {
    return props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

describe('TRUDO1, a STAR of four runways and no transition (the trainer, section 11)', () => {
    it('ENT gives the runway step: the header from 7, Runway in 8, the number in 15, the runway from 17; the fourth pinned on row 3', async () => {
        const {unit} = await trudoUnit();
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(pageRows(unit)).toEqual(['TRUDO1-STAR KMKE', ' Runway 1 RW01L ', '        2 RW07R ', '        4 RW25L ']);
        expect(cursorMask(unit)).toEqual([DOTS, underlined(17, 21), DOTS, DOTS]);
        expect(pageId(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    it('the outer knob to entry 3 shows RW19R, the list scrolled; it stops on the last entry', async () => {
        const {unit} = await trudoUnit();
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await turn(unit, 'outer', 2);
        expect(pageRows(unit).slice(1)).toEqual([' Runway 2 RW07R ', '        3 RW19R ', '        4 RW25L ']);
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, underlined(17, 21), DOTS]);
        await turn(unit, 'outer', 2);
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, DOTS, underlined(17, 21)]);
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(unit.errors).toEqual([]);
    });

    it('ENT on RW07R gives the preview: Waypts in 8, 1 TRUDO, 4 TEELS, ADD TO FPL 0? from 9 with the cursor', async () => {
        const {unit} = await trudoUnit();
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        expect(pageRows(unit)).toEqual(['TRUDO1-STAR KMKE', ' Waypts 1 TRUDO ', '        4 TEELS ', '  ADD TO FPL 0? ']);
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, DOTS, underlined(9, 21)]);
        expect(pageId(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    it('RW01L\'s preview: 1 TRUDO and 5 CAPPY', async () => {
        const {unit} = await trudoUnit();
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(pageRows(unit).slice(1, 3)).toEqual([' Waypts 1 TRUDO ', '        5 CAPPY ']);
        expect(unit.errors).toEqual([]);
    });

    it('CLR on the preview returns to the runway step on RW07R, the list as it was; CLR again to APT 7 on TRUDO1; ENT opens at RW01L', async () => {
        const {unit, props} = await trudoUnit();
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await turn(unit, 'outer', 2);
        await turn(unit, 'outer', -1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);

        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(pageRows(unit).slice(1)).toEqual([' Runway 2 RW07R ', '        3 RW19R ', '        4 RW25L ']);
        expect(cursorMask(unit)).toEqual([DOTS, underlined(17, 21), DOTS, DOTS]);

        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        expect(pageRows(unit)[1]).toBe(' 1 TRUDO1       ');
        expect(cursorMask(unit)[1]).toBe(underlined(10, 15));

        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(pageRows(unit)[1]).toBe(' Runway 1 RW01L ');
        expect(cursorMask(unit)).toEqual([DOTS, underlined(17, 21), DOTS, DOTS]);
        expect(idents(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the preview\'s waypoints and its prompt (a call of the design of session 20, section 6.4, as the approach\'s preview)', () => {
    it('the outer knob counter-clockwise onto the waypoints from the last upward, row 1 the waypoint before; back to the prompt', async () => {
        const {unit} = await trudoUnit();
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        await turn(unit, 'outer', -1);
        expect(pageRows(unit).slice(1, 3)).toEqual([' Waypts 3 BONOT ', '        4 TEELS ']);
        expect(cursorMask(unit)).toEqual([DOTS, DOTS, underlined(17, 21), DOTS]);
        await turn(unit, 'outer', -1);
        expect(cursorMask(unit)[1]).toBe(underlined(17, 21));
        await turn(unit, 'outer', -2);
        expect(pageRows(unit)[1]).toBe(' Waypts 1 TRUDO ');
        expect(cursorMask(unit)[1]).toBe(underlined(17, 21));
        await turn(unit, 'outer', -1);
        expect(pageRows(unit)[1]).toBe(' Waypts 1 TRUDO ');
        expect(cursorMask(unit)[1]).toBe(underlined(17, 21));
        await turn(unit, 'outer', 4);
        expect(cursorMask(unit)[3]).toBe(underlined(9, 21));
        expect(unit.errors).toEqual([]);
    });

    it('ENT on ADD TO FPL 0? of an empty FPL 0 asks the airport question first, nothing loaded yet (the trainer, F2)', async () => {
        const {unit, props} = await trudoUnit();
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarAirportPage);
        expect(idents(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the order of the steps (5-30 to 5-32; design of session 20, section 6.1)', () => {
    it('the KUGN SID KENOS3, two runways and two transitions: the runway step, then the transitions with Trans in 8, then the preview', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(pageRows(unit)).toEqual(['KENOS3-SID  KUGN', ' Runway 1 RW05  ', '        2 RW23  ', BLANK]);

        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarTransitionPage);
        expect(pageRows(unit)).toEqual(['KENOS3-SID  KUGN', ' Trans  1 LEESR ', '        2 WAUKE ', BLANK]);
        expect(cursorMask(unit)).toEqual([DOTS, underlined(17, 21), DOTS, DOTS]);

        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        //RW23's route, RW23 and MORDE, the common KENOS, then WAUKE (sidStarWorld)
        expect(pageRows(unit)).toEqual(['KENOS3-SID  KUGN', ' Waypts 1 RW23  ', '        4 WAUKE ', '  ADD TO FPL 0? ']);

        //CLR walks back through the transitions on WAUKE and the runways on RW23
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarTransitionPage);
        expect(cursorMask(unit)[2]).toBe(underlined(17, 21));
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(cursorMask(unit)[2]).toBe(underlined(17, 21));
        expect(unit.errors).toEqual([]);
    });

    it('the KMKE STAR RYDER4, two transitions and no runway legs: the transition step first, then the preview, no runway step', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.kmke, 1);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarTransitionPage);
        expect(pageRows(unit)).toEqual(['RYDER4-STAR KMKE', ' Trans  1 RBELL ', '        2 KEEPR ', BLANK]);

        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        expect(pageRows(unit)).toEqual(['RYDER4-STAR KMKE', ' Waypts 1 KEEPR ', '        2 RYDER ', '  ADD TO FPL 0? ']);

        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarTransitionPage);
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        expect(unit.errors).toEqual([]);
    });

    it('a STAR\'s runway step after its transition step (TRUDO1 with two transitions, a copy of sidStarWorld\'s)', async () => {
        const world = sidStarWorld();
        const trudo1 = world.kmke.arrivals.find(p => p.name === 'TRUDO1')!;
        const ryder4 = world.kmke.arrivals.find(p => p.name === 'RYDER4')!;
        const kmke = {...world.kmke, departures: [], arrivals: [{...trudo1, enRouteTransitions: ryder4.enRouteTransitions}]} as AirportFacility;
        const {unit} = await worldUnit(() => [], {facilities: [kmke]}, world);
        await showApt7(unit, kmke);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarTransitionPage);
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(pageRows(unit)).toEqual(['TRUDO1-STAR KMKE', ' Runway 1 RW01L ', '        2 RW07R ', '        4 RW25L ']);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        expect(pageRows(unit)[1]).toBe(' Waypts 1 KEEPR ');
        expect(pageRows(unit)[2]).toBe('        7 CAPPY ');
        expect(unit.errors).toEqual([]);
    });

    it('the KMKE SID MKE5: the runway step lists RW01B and RW19B; its one transition is taken without asking', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.kmke);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(pageRows(unit)).toEqual(['  MKE5-SID  KMKE', ' Runway 1 RW01B ', '        2 RW19B ', BLANK]);

        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        //RW19's BRIWY, the common PEWAK, the transition GEEBO (sidStarWorld)
        expect(pageRows(unit)).toEqual(['  MKE5-SID  KMKE', ' Waypts 1 BRIWY ', '        3 GEEBO ', '  ADD TO FPL 0? ']);
        expect(unit.errors).toEqual([]);
    });

    it('the KUGN SID UGN7 of one runway and one transition goes from ENT straight to the preview; CLR back to APT 7', async () => {
        const {unit, world} = await worldUnit();
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        expect(pageRows(unit)[0]).toBe('  UGN7-SID  KUGN');
        expect(pageRows(unit)[2]).toBe('        4 DUBOK ');
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        expect(cursorMask(unit)[2]).toBe(underlined(10, 15));
        expect(unit.errors).toEqual([]);
    });
});

describe('the transitions a SID can fly with its runway (the KLN 90B\'s rule, a call of the design of session 20, section 6.1)', () => {
    it('a runway of headings only leaves the one transition of a fix, taken without asking; the other runway asks both', async () => {
        const world = sidStarWorld();
        //No common legs: with RW05, whose legs are all headings, the transition HDG of headings only converts to nothing
        const hdg1 = sid('HDG1', {
            runways: [{runway: '05', legs: [Leg.CA(50)]}, {runway: '23', legs: [Leg.TF(world.rw23), Leg.TF(world.morde)]}],
            transitions: [{name: 'DUBOK', legs: [Leg.TF(world.dubok)]}, {name: 'HDG', legs: [Leg.VM(180)]}],
        });
        const kugn = {...world.kugn, departures: [hdg1], arrivals: []} as AirportFacility;
        const {unit} = await worldUnit(() => [], {facilities: [kugn]}, world);
        await showApt7(unit, kugn);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(pageRows(unit).slice(1, 3)).toEqual([' Runway 1 RW05  ', '        2 RW23  ']);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        expect(pageRows(unit)[1]).toBe(' Waypts 1 DUBOK ');
        await press(unit, 'clr');
        await turn(unit, 'outer', 1);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarTransitionPage);
        expect(pageRows(unit).slice(1, 3)).toEqual([' Trans  1 DUBOK ', '        2 HDG   ']);
        expect(unit.errors).toEqual([]);
    });
});

describe('OBS on a step (design of session 18, section 15, for every procedure\'s steps: no mode stop)', () => {
    it('with an active waypoint OBS on the runway step leaves the cursor on the entry', async () => {
        const {unit, props, world} = await worldUnit(w => [w.c29, w.kugn]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        unit.panel.obs();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(cursorMask(unit)).toEqual([DOTS, underlined(17, 21), DOTS, DOTS]);
        expect(unit.errors).toEqual([]);
    });
});

describe('ACT 7 (design of session 20, section 6)', () => {
    it('runs the same steps under the page id ACT 7', async () => {
        const world = sidStarWorld();
        const kmke = trainerKmke(world);
        const {unit, props} = await worldUnit(w => [w.c29, kmke], {facilities: [kmke]}, world);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showPage(unit, 'ACT', 1);
        await turn(unit, 'inner', -2);
        expect(pageId(unit)).toBe('ACT 7 ');
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(pageRows(unit)[0]).toBe('TRUDO1-STAR KMKE');
        await press(unit, 'crsr');
        expect(pageId(unit)).toBe('ACT 7 ');
        await press(unit, 'crsr');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        await press(unit, 'crsr');
        expect(pageId(unit)).toBe('ACT 7 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('a conversion that answers late', () => {
    /**
     * A unit over a gate on the test database and the SID/STAR world
     * @param replace facilities of the world replaced by copies, by ident
     */
    async function gatedUnit(replace: (w: World) => Facility[] = () => []) {
        const world = sidStarWorld();
        const copies = replace(world);
        const facilities = [...testDatabase(), ...world.facilities.filter(f => !copies.some(c => c.icaoStruct.ident === f.icaoStruct.ident)), ...copies];
        const gate = new GatedFacilityClient(new MemoryFacilityClient(facilities));
        const {unit, props} = await poweredUnit({facilityClient: gate.asClient()});
        await unit.ticks(CALCULATION);
        return {unit, props, world, gate, copies};
    }

    it('pushes no preview over a Direct To page pushed over APT 7 meanwhile', async () => {
        const {unit, world, gate} = await gatedUnit();
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        gate.close();
        await press(unit, 'ent');
        expect(gate.pending().length).toBeGreaterThan(0);
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(unit.errors).toEqual([]);
    });

    it('pushes no preview once the inner knob went on from ACT 7 to ACT 8 (UGN7, KUGN\'s one procedure in this copy)', async () => {
        const {unit, props, world, gate, copies} = await gatedUnit(w => [{...w.kugn, departures: w.kugn.departures.filter(p => p.name === 'UGN7'), arrivals: []} as AirportFacility]);
        const kugn = copies[0];
        setFlightplan(props, 0, [world.c29, kugn]);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showPage(unit, 'ACT', 1);
        await turn(unit, 'inner', -2);
        expect(pageId(unit)).toBe('ACT 7 ');
        await press(unit, 'crsr');
        gate.close();
        await press(unit, 'ent');
        expect(gate.pending().length).toBeGreaterThan(0);
        await press(unit, 'crsr');
        await turn(unit, 'inner', 1);
        expect(pageId(unit)).toBe('ACT 8 ');
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(SidStarPreviewPage);
        expect(pageId(unit)).toBe('ACT 8 ');
        expect(unit.errors).toEqual([]);
    });

    it('pushes no preview once the inner knob went on to the STAR screen of the same APT 7', async () => {
        const {unit, world, gate} = await gatedUnit();
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        gate.close();
        await press(unit, 'ent');
        expect(gate.pending().length).toBeGreaterThan(0);
        await press(unit, 'crsr');
        await turn(unit, 'inner', 1);
        expect(pageRows(unit)[1]).toBe(' 1 UGN2         ');
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        expect(pageRows(unit)[1]).toBe(' 1 UGN2         ');
        expect(unit.errors).toEqual([]);
    });

    it('pushes no preview once APT 7 it started on is left', async () => {
        const {unit, world, gate} = await gatedUnit();
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        gate.close();
        await press(unit, 'ent');
        expect(gate.pending().length).toBeGreaterThan(0);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(SidStarPreviewPage);
        expect(pageId(unit)).toBe('VOR 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('pushes no preview once the airport on the same APT 7 changed (a scan with the cursor off)', async () => {
        const {unit, world, gate} = await gatedUnit();
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        await turn(unit, 'outer', 1);
        gate.close();
        await press(unit, 'ent');
        //UGN7's conversion waits for its fixes
        expect(gate.descriptions()).toEqual(['get RW05', 'get VOLON', 'get KENOS', 'get DUBOK']);
        await press(unit, 'crsr');
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        //The scan's step loads its airport while the conversion still waits: the airport changes first
        unit.panel.pushScan();
        gate.release('get LWSK');
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 5)).toBe(' LWSK');
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        expect(pageRows(unit)[0].substring(0, 5)).toBe(' LWSK');
        expect(unit.errors).toEqual([]);
    });

    it('pushes no preview over a Direct To page pushed over the transition step meanwhile', async () => {
        const {unit, world, gate} = await gatedUnit();
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarTransitionPage);
        gate.close();
        await press(unit, 'ent');
        expect(gate.pending().length).toBeGreaterThan(0);
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(unit.errors).toEqual([]);
    });

    it('pushes no preview once the step it started on was cleared', async () => {
        const {unit, world, gate} = await gatedUnit();
        await showApt7(unit, world.kugn);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarTransitionPage);
        gate.close();
        await press(unit, 'ent');
        expect(gate.pending().length).toBeGreaterThan(0);
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        gate.open();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarRunwayPage);
        expect(unit.errors).toEqual([]);
    });
});

describe('loadSidStarByPanel (the harness)', () => {
    it('walks a SID\'s runway and transition steps and a STAR\'s on the second screen, and answers the airport and replace questions', async () => {
        const {unit, props, world} = await worldUnit();
        //KENOS3 RW23 WAUKE onto an empty FPL 0: the airport question, KUGN added at the start
        await loadSidStarByPanel(unit, world.kugn, KLNLegType.SID, 1, 2, 2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(idents(props)).toEqual(['KUGN', 'RW23', 'MORDE', 'KENOS', 'WAUKE']);
        //RYDER4 KEEPR: the airport question, KMKE added at the end
        await loadSidStarByPanel(unit, world.kmke, KLNLegType.STAR, 1, undefined, 2);
        expect(idents(props)).toEqual(['KUGN', 'RW23', 'MORDE', 'KENOS', 'WAUKE', 'KEEPR', 'RYDER', 'KMKE']);
        //TRUDO1 RW07R: the replace question
        await loadSidStarByPanel(unit, world.kmke, KLNLegType.STAR, 2, 2);
        expect(idents(props)).toEqual(['KUGN', 'RW23', 'MORDE', 'KENOS', 'WAUKE', 'TRUDO', 'VEENA', 'BONOT', 'TEELS', 'KMKE']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(unit.errors).toEqual([]);
    });

    it('throws when a step shows whose number is not given', async () => {
        const {unit, world} = await worldUnit();
        await expect(loadSidStarByPanel(unit, world.kugn, KLNLegType.SID, 1)).rejects.toThrow('the runway step shows without its number');
    });
});
