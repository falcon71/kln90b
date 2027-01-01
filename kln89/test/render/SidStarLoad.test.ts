import {afterEach, describe, expect, it} from 'vitest';
import {AirportFacility, Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {intersection} from '@klncore/testing/navdata/builders';
import {KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {HeadlessUnit} from '../harness/boot';
import {flashLooks, HOME, mainPage, poweredUnit, press, scratchpad} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {pageMask, pageRows, testFacility} from '../harness/waypointPages';
import {setFlightplan, idents} from '../harness/flightplan';
import {clearMessages, directTo} from '../harness/navigation';
import {fromTo, positionOf} from '../harness/geo';
import {moveAircraft} from '../harness/nearest';
import {pointFrom} from '@klncore/testing/navdata/geometry';
import {loadApproachByPanel, setApproach} from '../harness/approaches';
import {loadSidStarByPanel, showApt7, sidStarLegs, sidStarWorld} from '../harness/sidStars';
import {PageProps} from '../../src/pages/Page';
import {Fpl0Page} from '../../src/pages/FplPage';
import {SidStarPreviewPage} from '../../src/pages/SidStarSteps';
import {
    addSidStar, SidStarAirportPage, SidStarMakeRoomPage, SidStarReplacePage,
} from '../../src/pages/SidStarQuestions';
import {loadSidStar, planSidStarLoad} from '../../src/data/ProcedureLoad';
import {isPilotDirectTo} from '../../src/data/PilotDirectTo';

// The load of a SID or STAR into FPL 0 and its questions (design of session 20, sections 6.5 and 7; the KLN 89 trainer,
// 2026-12-11, report of session 20, sections 4, F2 to F5 and G1 to G3). TRUDO1's texts, cells and plans are the trainer's;
// the SID's are calls of the design (the trainer's data base has no SID)

type World = ReturnType<typeof sidStarWorld>;

/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;
const DOTS = '.'.repeat(16);
const ENT_PROMPT = '\uE010\uE011';
/** The STAR screen of KMKE lists RYDER4, then TRUDO1 (Apt7Page) */
const TRUDO1 = 2;
const RW01L = 1;
const RW07R = 2;
/** The SID screen of KUGN lists KENOS3, then UGN7 */
const UGN7 = 2;

const DELETED_TRUDO = 'TRUDO Deleted/From FPL 0';
const REDUNDANT = 'Redundant WPTs In FPL/Edit Enroute WPTs/As Necessary';
/** TRUDO1 to RW01L (the trainer, section 1) */
const TRUDO1_01L = ['TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY'];
/** NDB 01L of KMKE: MKi MKf RW01Lm BAEh (approachWorld) */
const NDB01L = ['MK', 'MK', 'RW01L', 'BAE'];

/** A unit at HOME on the test database and the SID/STAR world, FPL 0 holding the waypoints */
async function worldUnit(enRoute: (w: World) => Facility[] = () => []) {
    const world = sidStarWorld();
    const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities]});
    setFlightplan(props, 0, enRoute(world));
    await unit.ticks(CALCULATION);
    clearMessages(props);
    return {unit, props, world};
}

function types(props: PageProps): KLNLegType[] {
    return props.memory.flightplans[0].getLegs().map(leg => leg.type);
}

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
}

/** The page area's mask with the dark tick's cells read as underlined */
function cursorMask(unit: HeadlessUnit): string[] {
    return pageMask(unit).map(row => row.replace(/B/g, 'U'));
}

/** A mask row of the page area underlined over the screen cells from `from` to `to` */
function underlined(from: number, to: number): string {
    return '.'.repeat(from - 7) + 'U'.repeat(to - from + 1) + '.'.repeat(22 - to);
}

/** MSG, the message page's rows, MSG again to close it */
async function messagePage(unit: HeadlessUnit): Promise<string[]> {
    unit.panel.msg();
    await unit.ticks();
    const rows = unit.screen.text();
    unit.panel.msg();
    await unit.ticks();
    return rows;
}

const row = (text: string) => text.padEnd(23, ' ');

/**
 * APT 7 of the airport, CRSR, the outer knob to the procedure, ENT, the runway step's entry when it shows, and ENT on
 * `ADD TO FPL 0?`: the page that shows then (a question, or FPL 0 after a load)
 */
async function addByPanel(unit: HeadlessUnit, airport: AirportFacility, screen: 0 | 1, number: number, runwayNumber?: number) {
    await showApt7(unit, airport, screen);
    await press(unit, 'crsr');
    unit.panel.outer(number - 1);
    await press(unit, 'ent');
    if (runwayNumber !== undefined) {
        unit.panel.outer(runwayNumber - 1);
        await press(unit, 'ent');
    }
    expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
    await press(unit, 'ent');
    return mainPage(unit).getPage();
}

/** TRUDO1 to the runway, by the panel, as addByPanel */
const addTrudo1 = (unit: HeadlessUnit, world: World, runwayNumber: number = RW01L) => addByPanel(unit, world.kmke, 1, TRUDO1, runwayNumber);

/** That FPL 0 shows, with the cursor off (the trainer, section 4) */
function expectFpl0(unit: HeadlessUnit): void {
    expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
    expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
}

describe('the airport question (the trainer, section 4, F2; design 6.5)', () => {
    it('ADAME BAE and TRUDO1: Add in 10, STAR in 14, And in 19; Airport in 7, 0 in 22; APPROVE? in 11 to 18, flashing', async () => {
        const {unit, props, world} = await worldUnit(w => [testFacility('ADAME'), w.bae]);
        const page = await addTrudo1(unit, world);
        expect(page).toBeInstanceOf(SidStarAirportPage);
        const looks = await flashLooks(unit);
        expect(looks.text.map(r => r.substring(7))).toEqual(['TRUDO1-STAR KMKE', '   Add STAR And ', 'Airport to Fpl 0', '    APPROVE?    ']);
        expect(looks.lit.map(r => r.substring(7))).toEqual([DOTS, DOTS, DOTS, underlined(11, 18)]);
        expect(looks.dark[3].substring(7)).toBe('....BBBBBBBB....');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(idents(props, 0)).toEqual(['ADAME', 'BAE']);
        expect(unit.errors).toEqual([]);
    });

    it('CLR returns to the waypoint step with the cursor on ADD TO FPL 0?, nothing loaded', async () => {
        const {unit, props, world} = await worldUnit(w => [testFacility('ADAME'), w.bae]);
        await addTrudo1(unit, world);
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        expect(cursorMask(unit)[3]).toBe(underlined(9, 21));
        expect(idents(props, 0)).toEqual(['ADAME', 'BAE']);
        expect(unit.errors).toEqual([]);
    });

    it('ENT appends the STAR and KMKE, and FPL 0 shows with the cursor off; no message', async () => {
        const {unit, props, world} = await worldUnit(w => [testFacility('ADAME'), w.bae]);
        await addTrudo1(unit, world);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual(['ADAME', 'BAE', ...TRUDO1_01L, 'KMKE']);
        expect(types(props)).toEqual([KLNLegType.USER, KLNLegType.USER, ...TRUDO1_01L.map(() => KLNLegType.STAR), KLNLegType.USER]);
        expectFpl0(unit);
        await unit.ticks(CALCULATION);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('an empty FPL 0 asks too, and gives the STAR and then KMKE (F2)', async () => {
        const {unit, props, world} = await worldUnit();
        expect(await addTrudo1(unit, world)).toBeInstanceOf(SidStarAirportPage);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual([...TRUDO1_01L, 'KMKE']);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });
});

describe('the duplicates of a STAR\'s load (the trainer, F3)', () => {
    it.each([
        ['BAE TRUDO KMKE: TRUDO deleted', ['BAE', 'TRUDO', 'KMKE'], ['BAE', ...TRUDO1_01L, 'KMKE'], [DELETED_TRUDO]],
        ['BAE TRUDO, after the airport question: TRUDO deleted', ['BAE', 'TRUDO'], ['BAE', ...TRUDO1_01L, 'KMKE'], [DELETED_TRUDO]],
        ['BAE CAPPY KMKE: kept, redundant', ['BAE', 'CAPPY', 'KMKE'], ['BAE', 'CAPPY', ...TRUDO1_01L, 'KMKE'], [REDUNDANT]],
        ['TRUDO BAE KMKE: kept, redundant', ['TRUDO', 'BAE', 'KMKE'], ['TRUDO', 'BAE', ...TRUDO1_01L, 'KMKE'], [REDUNDANT]],
    ])('%s', async (_, before, after, messages) => {
        const {unit, props, world} = await worldUnit(w => before.map(ident => ({BAE: w.bae, TRUDO: w.trudo, CAPPY: w.cappy, KMKE: w.kmke})[ident]!));
        await loadSidStarByPanel(unit, world.kmke, KLNLegType.STAR, TRUDO1, RW01L);
        expect(idents(props, 0)).toEqual(after);
        expectFpl0(unit);
        await unit.ticks(CALCULATION);
        expect(texts(props)).toEqual(messages);
        expect(unit.errors).toEqual([]);
    });

    it('the message page: * in 0, TRUDO in 1 to 5, Deleted from 7; From FPL 0 from 1 (F3)', async () => {
        const {unit, world} = await worldUnit(w => [w.bae, w.trudo, w.kmke]);
        await loadSidStarByPanel(unit, world.kmke, KLNLegType.STAR, TRUDO1, RW01L);
        await unit.ticks(CALCULATION);
        expect(await messagePage(unit)).toEqual([row('*TRUDO Deleted'), row(' From FPL 0'), row(''), row('')]);
    });
});

describe('a STAR and an approach (the trainer, F4, G1 to G3)', () => {
    it('NDB 01L first, then TRUDO1: the STAR in front of the approach, no question (F4)', async () => {
        const {unit, props, world} = await worldUnit(w => [w.bae, w.kmke]);
        await setApproach(props, world.kmke, 'NDB 01L', 'MK', 1);
        await unit.ticks(CALCULATION);
        clearMessages(props);
        await addTrudo1(unit, world);
        expectFpl0(unit);
        expect(idents(props, 0)).toEqual(['BAE', ...TRUDO1_01L, ...NDB01L, 'KMKE']);
        await unit.ticks(CALCULATION);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('TRUDO1 first, then NDB 01L: the approach after the STAR, in front of KMKE (F4)', async () => {
        const {unit, props, world} = await worldUnit(w => [w.bae, w.kmke]);
        await addTrudo1(unit, world);
        expect(idents(props, 0)).toEqual(['BAE', ...TRUDO1_01L, 'KMKE']);
        await loadApproachByPanel(unit, world.kmke, 1);
        expect(idents(props, 0)).toEqual(['BAE', ...TRUDO1_01L, ...NDB01L, 'KMKE']);
        expect(unit.errors).toEqual([]);
    });

    it('the approach without KMKE: no question, the STAR in front of the approach, no KMKE added, no message (G1)', async () => {
        const {unit, props, world} = await worldUnit(w => [testFacility('ADAME'), w.bae]);
        await setApproach(props, world.kmke, 'NDB 01L', 'MK');
        await unit.ticks(CALCULATION);
        clearMessages(props);
        expect(await addTrudo1(unit, world)).toBeInstanceOf(Fpl0Page);
        expect(idents(props, 0)).toEqual(['ADAME', 'BAE', ...TRUDO1_01L, ...NDB01L]);
        await unit.ticks(CALCULATION);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('an en route TRUDO right in front of that approach is deleted with its message (G3)', async () => {
        const {unit, props, world} = await worldUnit(w => [testFacility('ADAME'), w.bae, w.trudo]);
        await setApproach(props, world.kmke, 'NDB 01L', 'MK');
        await unit.ticks(CALCULATION);
        clearMessages(props);
        expect(await addTrudo1(unit, world)).toBeInstanceOf(Fpl0Page);
        expect(idents(props, 0)).toEqual(['ADAME', 'BAE', ...TRUDO1_01L, ...NDB01L]);
        await unit.ticks(CALCULATION);
        expect(texts(props)).toEqual([DELETED_TRUDO]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the replace question (the trainer, F5; design 6.5)', () => {
    /** BAE TRUDO1 to RW01L KMKE, C29 inserted into the STAR in front of MATRU */
    async function starUnit() {
        const u = await worldUnit(w => [w.bae, w.kmke]);
        await addTrudo1(u.unit, u.world);
        u.props.memory.flightplans[0].insertLeg(3, {wpt: u.world.c29, type: KLNLegType.STAR, parentFacility: u.world.kmke});
        await u.unit.ticks(CALCULATION);
        expect(idents(u.props, 0)).toEqual(['BAE', 'TRUDO', 'VEENA', 'C29', 'MATRU', 'BUKKI', 'CAPPY', 'KMKE']);
        return u;
    }

    it('another runway: Replace in 7, Existing in 15 to 22, STAR in 13 to 16, APPROVE? in 11 to 18, flashing', async () => {
        const {unit, world} = await starUnit();
        expect(await addTrudo1(unit, world, RW07R)).toBeInstanceOf(SidStarReplacePage);
        const looks = await flashLooks(unit);
        expect(looks.text.map(r => r.substring(7))).toEqual(['TRUDO1-STAR KMKE', 'Replace Existing', '      STAR      ', '    APPROVE?    ']);
        expect(looks.lit.map(r => r.substring(7))).toEqual([DOTS, DOTS, DOTS, underlined(11, 18)]);
        expect(looks.dark[3].substring(7)).toBe('....BBBBBBBB....');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(unit.errors).toEqual([]);
    });

    it('a STAR of another airport in FPL 0 asks too, and ENT replaces it', async () => {
        const {unit, props, world} = await worldUnit(w => [w.bae]);
        //KUGN's UGN2 (LEESR FF05) in front of KUGN, as its load puts it
        const ugn2: KLNFlightplanLeg[] = [world.leesr, world.ff05].map(wpt => ({wpt, type: KLNLegType.STAR, parentFacility: world.kugn}));
        props.memory.flightplans[0].loadLegs([{wpt: world.bae, type: KLNLegType.USER}, ...ugn2,
            {wpt: world.kugn, type: KLNLegType.USER}, {wpt: world.kmke, type: KLNLegType.USER}]);
        await unit.ticks(CALCULATION);
        expect(await addTrudo1(unit, world)).toBeInstanceOf(SidStarReplacePage);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual(['BAE', 'KUGN', ...TRUDO1_01L, 'KMKE']);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });

    it('the same STAR and the same runway asks too', async () => {
        const {unit, world} = await starUnit();
        expect(await addTrudo1(unit, world, RW01L)).toBeInstanceOf(SidStarReplacePage);
    });

    it('CLR returns to ADD TO FPL 0? and keeps the old STAR', async () => {
        const {unit, props, world} = await starUnit();
        await addTrudo1(unit, world, RW07R);
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        expect(cursorMask(unit)[3]).toBe(underlined(9, 21));
        expect(idents(props, 0)).toEqual(['BAE', 'TRUDO', 'VEENA', 'C29', 'MATRU', 'BUKKI', 'CAPPY', 'KMKE']);
        expect(unit.errors).toEqual([]);
    });

    it('ENT replaces the STAR with RW07R\'s route and drops the inserted C29', async () => {
        const {unit, props, world} = await starUnit();
        await addTrudo1(unit, world, RW07R);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual(['BAE', 'TRUDO', 'VEENA', 'BONOT', 'TEELS', 'KMKE']);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });

    it('then the airport question, when FPL 0 holds the STAR but not its airport (a call of the design, 6.5: the order)', async () => {
        const {unit, props, world} = await worldUnit(w => [w.bae]);
        const old: KLNFlightplanLeg[] = [world.trudo, world.veena].map(wpt => ({wpt, type: KLNLegType.STAR, parentFacility: world.kmke}));
        props.memory.flightplans[0].loadLegs([{wpt: world.bae, type: KLNLegType.USER}, ...old]);
        await unit.ticks(CALCULATION);
        expect(await addTrudo1(unit, world)).toBeInstanceOf(SidStarReplacePage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarAirportPage);
        await press(unit, 'clr');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        expect(idents(props, 0)).toEqual(['BAE', 'TRUDO', 'VEENA']);
        await press(unit, 'ent');
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual(['BAE', ...TRUDO1_01L, 'KMKE']);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });
});

describe('a SID (design 7.1; calls of the design)', () => {
    const UGN7_LEGS = ['RW05', 'VOLON', 'KENOS', 'DUBOK'];

    it('right after the first occurrence of its airport, no question', async () => {
        const {unit, props, world} = await worldUnit(w => [w.kugn, w.bae, w.kugn]);
        expect(await addByPanel(unit, world.kugn, 0, UGN7)).toBeInstanceOf(Fpl0Page);
        expect(idents(props, 0)).toEqual(['KUGN', ...UGN7_LEGS, 'BAE', 'KUGN']);
        expect(types(props).slice(1, 5)).toEqual(UGN7_LEGS.map(() => KLNLegType.SID));
        expect(unit.errors).toEqual([]);
    });

    it('to an airport not in FPL 0: Add SID  And, then the airport and the SID at the start', async () => {
        const {unit, props, world} = await worldUnit(w => [w.bae, w.c29]);
        expect(await addByPanel(unit, world.kugn, 0, UGN7)).toBeInstanceOf(SidStarAirportPage);
        expect(pageRows(unit)).toEqual(['  UGN7-SID  KUGN', '   Add SID  And ', 'Airport to Fpl 0', '    APPROVE?    ']);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual(['KUGN', ...UGN7_LEGS, 'BAE', 'C29']);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });

    it('the replace question names the SID from cell 13', async () => {
        const {unit, props, world} = await worldUnit(w => [w.kugn, w.bae]);
        await addByPanel(unit, world.kugn, 0, UGN7);
        expect(await addByPanel(unit, world.kugn, 0, UGN7)).toBeInstanceOf(SidStarReplacePage);
        expect(pageRows(unit)).toEqual(['  UGN7-SID  KUGN', 'Replace Existing', '      SID       ', '    APPROVE?    ']);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual(['KUGN', ...UGN7_LEGS, 'BAE']);
        expect(unit.errors).toEqual([]);
    });
});

/** 20 en route waypoints, the first `first` and the last `last`, the approach's legs in front of `last` to 35 legs */
function fullPlan(props: PageProps, world: World, first: Facility, last: Facility): void {
    const middle: KLNFlightplanLeg[] = Array.from({length: 18}, (_, i) =>
        ({wpt: intersection(`WP${String(i).padStart(3, '0')}`, 43 + i / 100, -88), type: KLNLegType.USER}));
    const app: KLNFlightplanLeg[] = Array.from({length: 15}, (_, i) =>
        ({wpt: [world.mk, world.gm, world.rw01l][i % 3], type: KLNLegType.APP, parentFacility: world.kmke}));
    props.memory.flightplans[0].loadLegs([{wpt: first, type: KLNLegType.USER}, ...middle, ...app, {wpt: last, type: KLNLegType.USER}]);
}

describe('room (design 6.5, 7.4)', () => {
    async function fullUnit(first: (w: World) => Facility, last: (w: World) => Facility) {
        const u = await worldUnit();
        fullPlan(u.props, u.world, first(u.world), last(u.world));
        directTo(u.props, HOME, last(u.world));
        await u.unit.ticks(CALCULATION);
        clearMessages(u.props);
        expect(idents(u.props, 0).length).toBe(35);
        return u;
    }

    it('TRUDO1 onto 35: Delete 5 Wpts; ENT deletes them from the start and loads to 35', async () => {
        const {unit, props, world} = await fullUnit(() => testFacility('ADAME'), w => w.kmke);
        const before = idents(props, 0);
        expect(await addTrudo1(unit, world)).toBeInstanceOf(SidStarMakeRoomPage);
        expect(pageRows(unit)).toEqual([' Delete 5 Wpts  ', ' to Make Room   ', 'in Flight Plan  ', '   CONTINUE?    ']);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual([...before.slice(5, 19), ...TRUDO1_01L, ...before.slice(19)]);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });

    it('CLR on the room question shows FPL 0 with nothing loaded', async () => {
        const {unit, props, world} = await fullUnit(() => testFacility('ADAME'), w => w.kmke);
        const before = idents(props, 0);
        await addTrudo1(unit, world);
        await press(unit, 'clr');
        expect(idents(props, 0)).toEqual(before);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });

    /** FPL 0 of 20 en route waypoints WP000 to WP019 and no KMKE, a Direct To to waypoint `target` (from 0) */
    async function twentyUnit(target: number) {
        const u = await worldUnit();
        const wpts = Array.from({length: 20}, (_, i) => intersection(`WP${String(i).padStart(3, '0')}`, 43 + i / 100, -88));
        u.props.memory.flightplans[0].loadLegs(wpts.map(wpt => ({wpt, type: KLNLegType.USER})));
        directTo(u.props, HOME, wpts[target]);
        await u.unit.ticks(CALCULATION);
        clearMessages(u.props);
        return {...u, before: wpts.map(w => w.icaoStruct.ident)};
    }

    it('TRUDO1 onto 20 en route waypoints without KMKE, the Direct To to waypoint 1: Fpl Is Full on the preview, no airport question', async () => {
        const {unit, props, world, before} = await twentyUnit(0);
        expect(await addTrudo1(unit, world)).toBeInstanceOf(SidStarPreviewPage);
        expect(scratchpad(unit)).toEqual(['Fpl Is', ' Full ']);
        expect(cursorMask(unit)[3]).toBe(underlined(9, 21));
        expect(idents(props, 0)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it('TRUDO1 onto 20 en route waypoints without KMKE: the airport question, then Delete 1 Wpt; ENT loads to 20 en route', async () => {
        const {unit, props, world, before} = await twentyUnit(19);
        expect(await addTrudo1(unit, world)).toBeInstanceOf(SidStarAirportPage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarMakeRoomPage);
        expect(pageRows(unit)).toEqual([' Delete 1 Wpt   ', ' to Make Room   ', 'in Flight Plan  ', '   CONTINUE?    ']);
        expect(idents(props, 0)).toEqual(before);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual([...before.slice(1), ...TRUDO1_01L, 'KMKE']);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });

    it('UGN7 onto 20 en route waypoints without KUGN: the airport question, then Delete 1 Wpt; ENT loads the airport and the SID at the start (a call of the design)', async () => {
        const {unit, props, world, before} = await twentyUnit(19);
        expect(await addByPanel(unit, world.kugn, 0, UGN7)).toBeInstanceOf(SidStarAirportPage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarMakeRoomPage);
        expect(pageRows(unit)).toEqual([' Delete 1 Wpt   ', ' to Make Room   ', 'in Flight Plan  ', '   CONTINUE?    ']);
        expect(idents(props, 0)).toEqual(before);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual(['KUGN', 'RW05', 'VOLON', 'KENOS', 'DUBOK', ...before.slice(1)]);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });

    it('CLR on the room question after the airport question shows FPL 0 with nothing loaded', async () => {
        const {unit, props, world, before} = await twentyUnit(19);
        await addTrudo1(unit, world);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarMakeRoomPage);
        await press(unit, 'clr');
        expect(idents(props, 0)).toEqual(before);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });

    //The trainer, 2027-01-01, KAUW and SIDAR1: the questions in this order, the airport counted among those that go
    it('a SID whose airport is waypoint 1 of a full FPL 0: the airport question, then the room one; the airport and the SID at the start (#739)', async () => {
        const {unit, props, world} = await fullUnit(w => w.kugn, w => w.kmke);
        const before = idents(props, 0);
        expect(await addByPanel(unit, world.kugn, 0, UGN7)).toBeInstanceOf(SidStarAirportPage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarMakeRoomPage);
        expect(pageRows(unit)[0]).toBe(' Delete 5 Wpts  ');
        expect(idents(props, 0)).toEqual(before);
        await press(unit, 'ent');
        expect(idents(props, 0)).toEqual(['KUGN', 'RW05', 'VOLON', 'KENOS', 'DUBOK', ...before.slice(5)]);
        expectFpl0(unit);
        expect(unit.errors).toEqual([]);
    });
});

describe('a load whose adjacent duplicate is the target of a pilot\'s Direct To (Review Focus 2 of the plan of session 20)', () => {
    afterEach(() => {
        coreSimEnv().magvar = () => 0;
    });

    async function dtoUnit() {
        const u = await worldUnit(w => [w.bae, w.trudo, w.kmke]);
        directTo(u.props, HOME, u.world.trudo);
        await u.unit.ticks(CALCULATION);
        expect(u.props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        clearMessages(u.props);
        return u;
    }

    it('the Direct To moves to the STAR\'s TRUDO and stays the pilot\'s; TRUDO Deleted (#544)', async () => {
        const {unit, props, world} = await dtoUnit();
        await loadSidStarByPanel(unit, world.kmke, KLNLegType.STAR, TRUDO1, RW01L);
        const active = props.memory.nav.activeWaypoint;
        expect(idents(props, 0)).toEqual(['BAE', ...TRUDO1_01L, 'KMKE']);
        expect(active.isDctNavigation()).toBe(true);
        expect(active.getActiveFplIdx()).toBe(1);
        expect(active.getActiveLeg()).toBe(props.memory.flightplans[0].getLegs()[1]);
        expect(active.getActiveLeg()!.type).toBe(KLNLegType.STAR);
        expect(isPilotDirectTo(active)).toBe(true);
        await unit.ticks(CALCULATION);
        expect(texts(props)).toEqual([DELETED_TRUDO]);
        expect(unit.errors).toEqual([]);
    });

    it('the load arms the course message, as an approach\'s: a DTK more than 5 degrees off the last posts GPS Course is', async () => {
        const {unit, props, world} = await dtoUnit();
        const legs = await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null);
        const planned = planSidStarLoad(props.memory.flightplans[0], props.memory.nav.activeWaypoint, world.kmke, KLNLegType.STAR, legs)!;
        //A variation of 10 E from now on: the DTK the course message last saw moves by 10 degrees, which posts only when armed
        coreSimEnv().magvar = () => 10;
        loadSidStar(props, KLNLegType.STAR, world.kmke, legs, planned);
        await unit.ticks(CALCULATION);
        expect(isPilotDirectTo(props.memory.nav.activeWaypoint)).toBe(true);
        //Not padded (`%u` of the program), computed here from the bearing and the variation
        const course = Math.round((((fromTo(HOME, world.trudo).bearing - 10) % 360) + 360) % 360) % 360;
        expect(texts(props)).toEqual([DELETED_TRUDO, `GPS Course is ${course}\u00B0`]);
        expect(unit.errors).toEqual([]);
    });
});

describe('a procedure without legs (ruling R2 of session 20)', () => {
    it('addSidStar with no legs changes nothing and asks nothing', async () => {
        const {unit, props, world} = await worldUnit(w => [w.bae]);
        const page = mainPage(unit).getPage();
        const proc = world.kmke.arrivals.find(p => p.name === 'TRUDO1')!;
        addSidStar(props, mainPage(unit), {airport: world.kmke, proc, type: KLNLegType.STAR, pageType: 'APT'}, []);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(page);
        expect(idents(props, 0)).toEqual(['BAE']);
        expect(unit.errors).toEqual([]);
    });
});

// #666, the KLN 89 trainer, 2027-01-01 (docs/kln89-trainer-record.md): the list of the waypoints keeps the entry of the moment it
// appeared; the load, at the last ENT, computes it again from the position of its own moment
describe('the entry of a DME arc that begins a STAR at the load (5-22, #666)', () => {
    /** RYDER4 by RBELL begins with the arc around BAE from the 90 to the 150 radial; 30 NM from BAE on its true bearing 100, the radial 98 */
    it('is on the radial of the last APPROVE?, while the preview keeps the one it was opened on', async () => {
        const world0 = sidStarWorld();
        const {unit, props, world} = await worldUnit();
        const flyTo = async (bearing: number) => {
            const to = pointFrom(positionOf(world0.bae), bearing, 30);
            moveAircraft(to.lat, to.lon);
            await unit.ticks(2 * CALCULATION);
        };
        await flyTo(100);
        await showApt7(unit, world.kmke, 1);
        await press(unit, 'crsr');
        await press(unit, 'ent'); // RYDER4
        await press(unit, 'ent'); // RBELL
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarPreviewPage);
        expect(pageRows(unit)[1]).toBe(' Waypts 1 D098T ');
        await flyTo(120);
        expect(pageRows(unit)[1]).toBe(' Waypts 1 D098T ');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarAirportPage);
        await flyTo(140);
        await press(unit, 'ent');
        expect(idents(props, 0).slice(0, 2)).toEqual(['D138T', 'D150K']);
        expect(unit.errors).toEqual([]);

        //Loaded again over itself: the replace question
        await showApt7(unit, world.kmke, 1);
        await press(unit, 'crsr');
        await press(unit, 'ent');
        await press(unit, 'ent');
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarReplacePage);
        await flyTo(110);
        await press(unit, 'ent');
        expect(idents(props, 0).slice(0, 2)).toEqual(['D108T', 'D150K']);
        expect(unit.errors).toEqual([]);
    });

    //The unit looks for the duplicate in front of the procedure after it has computed the entry (the trainer's program, 0x415EC0)
    it('the en route waypoint in front that is the start fix the radial has gone back to is deleted', async () => {
        const {unit, props, world} = await worldUnit(w => [w.rbellFix]);
        const flyTo = async (bearing: number) => {
            const to = pointFrom(positionOf(world.bae), bearing, 30);
            moveAircraft(to.lat, to.lon);
            await unit.ticks(2 * CALCULATION);
        };
        await flyTo(100);
        await showApt7(unit, world.kmke, 1);
        await press(unit, 'crsr');
        await press(unit, 'ent'); // RYDER4
        await press(unit, 'ent'); // RBELL
        expect(pageRows(unit)[1]).toBe(' Waypts 1 D098T ');
        await flyTo(200);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SidStarAirportPage);
        await press(unit, 'ent');
        expect(idents(props, 0).filter(ident => ident === 'RBELL')).toHaveLength(1);
        expect(props.memory.flightplans[0].getLegs()[0].type).toBe(KLNLegType.STAR);
        expect(texts(props)).toEqual(['RBELL Deleted/From FPL 0']);
        expect(unit.errors).toEqual([]);
    });
});
