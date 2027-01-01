import {afterEach, describe, expect, it} from 'vitest';
import {AirportFacility, Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {pointBefore, pointFrom} from '@klncore/testing/navdata/geometry';
import {KLNFixType, KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {HeadlessUnit} from '../harness/boot';
import {flashLooks, HOME, mainPage, poweredUnit, showTestPage} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {pageRows, showPage, testFacility} from '../harness/waypointPages';
import {setFlightplan, idents} from '../harness/flightplan';
import {clearMessages, directTo, temporary} from '../harness/navigation';
import {fromTo, Position, positionOf as at} from '../harness/geo';
import {approachLegs, approachWorld, setApproach} from '../harness/approaches';
import {PageProps} from '../../src/pages/Page';
import {ApproachLoadPlan, loadApproach, planApproachLoad} from '../../src/data/ApproachLoad';
import {ApproachMakeRoomPage} from '../../src/pages/ApproachMakeRoomPage';
import {isPilotDirectTo} from '../../src/data/PilotDirectTo';

// The load of an approach into FPL 0 (design of session 18, section 7; the KLN 89 trainer, 2026-12-10, report sections 2
// and 3 and its follow-up A). Texts and cells are the trainer's

/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;
const ARROW = '\u25B6';
const ENT_PROMPT = '\uE010\uE011';

/** The messages of a load as the handler lists them, their lines joined by a slash */
const DELETED_UG = 'UG    Deleted/From FPL 0';
const REDUNDANT = 'Redundant WPTs In FPL/Edit Enroute WPTs/As Necessary';

type World = ReturnType<typeof approachWorld>;

/** A unit at the position (HOME by default) on the test database and the approach world, FPL 0 holding the waypoints */
async function loadUnit(enRoute: (w: World) => Facility[], position?: Position) {
    const world = approachWorld();
    const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], ...(position ? {position} : {})});
    setFlightplan(props, 0, enRoute(world));
    await unit.ticks(CALCULATION);
    clearMessages(props);
    return {unit, props, world};
}

/** The plan of loading the approach, as APT 8 makes it */
async function plan(props: PageProps, airport: AirportFacility, name: string, transition: string | null) {
    const legs = await approachLegs(props, airport, name, transition);
    return {legs, plan: planApproachLoad(props.memory.flightplans[0], props.memory.nav.activeWaypoint, airport, legs)};
}

/** Plans and loads the approach, then a calculation tick */
async function load(unit: HeadlessUnit, props: PageProps, airport: AirportFacility, name: string, transition: string | null): Promise<ApproachLoadPlan> {
    const planned = await plan(props, airport, name, transition);
    expect(planned.plan).not.toBeNull();
    loadApproach(props, planned.legs, planned.plan!);
    await unit.ticks(CALCULATION);
    return planned.plan!;
}

/** The idents of FPL 0 with the suffixes of the approach's waypoints, computed from the legs here, not by the unit */
function shapes(props: PageProps): string[] {
    const suffix: Record<number, string> = {[KLNFixType.IAF]: 'i', [KLNFixType.FAF]: 'f', [KLNFixType.MAP]: 'm', [KLNFixType.MAHP]: 'h'};
    return props.memory.flightplans[0].getLegs().map(leg =>
        leg.wpt.icaoStruct.ident + (leg.type === KLNLegType.APP && leg.fixType !== undefined ? suffix[leg.fixType] : ''));
}

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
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

/** FPL 0 shown with the cursor off, its rows' cells 7 to 17: the mark, the number, the ident and its suffix, no value */
async function fpl0Rows(unit: HeadlessUnit): Promise<string[]> {
    await showPage(unit, 'FPL', 0);
    await unit.ticks(CALCULATION);
    return pageRows(unit).map(r => r.substring(0, 11));
}

describe('where the approach goes (design 7.1)', () => {
    it('in front of the last occurrence of the airport', async () => {
        const {unit, props, world} = await loadUnit(w => [w.kugn, w.bae, w.kugn]);
        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(shapes(props)).toEqual(['KUGN', 'BAE', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('appended without the airport when the airport is not in FPL 0 (#536)', async () => {
        const {unit, props, world} = await loadUnit(w => [w.bae, w.c29]);
        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(shapes(props)).toEqual(['BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh']);
        expect(texts(props)).toEqual([]);
    });

    it('onto an empty FPL 0, the approach alone, no message (report 3)', async () => {
        const {unit, props, world} = await loadUnit(() => []);
        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(shapes(props)).toEqual(['UGi', 'UGf', 'RW23m', 'UGh']);
        expect(texts(props)).toEqual([]);
    });

    it('a replace removes the old approach; the old airport stays and the new approach is appended (Review Focus 2)', async () => {
        const {unit, props, world} = await loadUnit(w => [w.c29, w.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        await unit.ticks(CALCULATION);
        expect(shapes(props)).toEqual(['C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        const loaded = await load(unit, props, world.kmke, 'NDB 01L', 'MK');
        expect(shapes(props)).toEqual(['C29', 'KUGN', 'MKi', 'MKf', 'RW01Lm', 'BAEh']);
        expect(loaded.redundant).toBe(false);
        expect(texts(props)).toEqual([]);
    });

    it('the plan publishes once for the whole load', async () => {
        const {unit, props, world} = await loadUnit(w => [w.bae, w.c29, w.ug, w.kugn]);
        await setApproach(props, world.kmke, 'NDB 01L', 'MK');
        let published = 0;
        props.bus.getSubscriber<{ flightplanChanged: unknown }>().on('flightplanChanged').handle(() => published++);
        //The bus hands a new subscriber the last publish at once
        published = 0;
        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(published).toBe(1);
    });

    it('a load that throws on a stale plan leaves FPL 0 publishing its later edits', async () => {
        const {props, world} = await loadUnit(w => [w.bae, w.c29, w.ug, w.kugn]);
        const planned = await plan(props, world.kugn, 'NDB 23', 'UG');
        expect(planned.plan!.adjacentDuplicate).toBe(2);
        const fpl0 = props.memory.flightplans[0];
        for (let i = 0; i < 3; i++) {
            fpl0.deleteLeg(0);
        }
        expect(() => loadApproach(props, planned.legs, planned.plan!)).toThrow();
        let published = 0;
        props.bus.getSubscriber<{ flightplanChanged: unknown }>().on('flightplanChanged').handle(() => published++);
        published = 0;
        fpl0.insertLeg(0, {wpt: world.c29, type: KLNLegType.USER});
        expect(published).toBe(1);
    });
});

describe('the duplicates of a load (design 7.2; report 3)', () => {
    it('the en route IAF right before the airport is deleted, the approach\'s copy stays, and the message names it', async () => {
        const {unit, props, world} = await loadUnit(w => [w.bae, w.c29, w.ug, w.kugn]);
        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(shapes(props)).toEqual(['BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(texts(props)).toEqual([DELETED_UG]);
        //The ident in cells 1 to 5, Deleted from cell 7 (report 3a)
        expect(await messagePage(unit)).toEqual([row('*UG    Deleted'), row(' From FPL 0'), row(''), row('')]);
    });

    it('a five-letter ident fills the five cells', async () => {
        const {unit, props, world} = await loadUnit(w => [w.bae, w.leesr, w.kugn]);
        await load(unit, props, world.kugn, 'RNAV 05', 'LEESR');
        expect(shapes(props)).toEqual(['BAE', 'LEESRi', 'FF05f', 'RW05m', 'WAUKEh', 'KUGN']);
        expect(texts(props)).toEqual(['LEESR Deleted/From FPL 0']);
    });

    it('an earlier en route copy stays, and Redundant WPTs is posted', async () => {
        const {unit, props, world} = await loadUnit(w => [w.ug, w.bae, w.c29, w.kugn]);
        const loaded = await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(loaded.adjacentDuplicate).toBeNull();
        expect(shapes(props)).toEqual(['UG', 'BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(texts(props)).toEqual([REDUNDANT]);
        //Report 3b: Redundant from cell 1, the other lines from cell 1
        expect(await messagePage(unit)).toEqual([row('*Redundant WPTs In FPL'), row(' Edit Enroute WPTs'), row(' As Necessary'), row('')]);
    });

    it('a STAR waypoint that is a waypoint of the approach is not redundant: only en route waypoints count (B-5)', async () => {
        const {unit, props, world} = await loadUnit(() => []);
        props.memory.flightplans[0].loadLegs([
            {wpt: world.c29, type: KLNLegType.USER},
            {wpt: world.mk, type: KLNLegType.STAR, parentFacility: world.kmke},
            {wpt: world.kmke, type: KLNLegType.USER},
        ]);
        await unit.ticks(CALCULATION);
        clearMessages(props);
        const loaded = await load(unit, props, world.kmke, 'NDB 01L', 'MK');
        expect(loaded.redundant).toBe(false);
        expect(shapes(props)).toEqual(['C29', 'MK', 'MKi', 'MKf', 'RW01Lm', 'BAEh', 'KMKE']);
        expect(texts(props)).toEqual([]);
    });

    it('the MAHP\'s fix after the airport is not adjacent: it stays and is redundant (report 3c)', async () => {
        const {unit, props, world} = await loadUnit(w => [w.bae, w.c29, w.kugn, w.ug]);
        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(shapes(props)).toEqual(['BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN', 'UG']);
        expect(texts(props)).toEqual([REDUNDANT]);
    });
});

describe('the adjacent duplicate while it is active (design 7.2; the trainer, 2026-12-10, follow-up A)', () => {
    it.each([
        ['typed on the Direct To page', (props: PageProps, world: World) => directTo(props, HOME, world.ug)],
        ['from its FPL 0 row', (props: PageProps) => props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 2)],
    ])('a Direct To to it, %s, becomes a Direct To to the approach\'s first waypoint', async (_, dto) => {
        const {unit, props, world} = await loadUnit(w => [w.bae, w.c29, w.ug, w.kugn]);
        dto(props, world);
        await unit.ticks(CALCULATION);
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(2);
        const dtk = props.memory.nav.desiredTrack;
        clearMessages(props);

        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(shapes(props)).toEqual(['BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(active.isDctNavigation()).toBe(true);
        expect(active.getActiveFplIdx()).toBe(2);
        expect(active.getActiveLeg()).toBe(props.memory.flightplans[0].getLegs()[2]);
        expect(active.getActiveLeg()!.fixType).toBe(KLNFixType.IAF);
        //Still the pilot's Direct To, which NAV 1 marks with the Direct To symbol (follow-up A: the symbol, the arrow, UGi)
        expect(isPilotDirectTo(active)).toBe(true);
        //FPL 0: one arrow, on 3 UGi
        const rows = await fpl0Rows(unit);
        expect(rows.filter(r => r.startsWith(ARROW))).toEqual([`${ARROW} 3 UGi    `]);
        //The trainer posted GPS Course is here with a DTK 7 degrees off the old one, but its plan leg ADAME to UG changed by the
        //same 7 degrees to UGi without a move of either fix (follow-up A, case 2): its approach waypoint has another DTK than
        //the same fix en route, which this unit does not model. Here the fix and its course stay, so B-3 (more than 5
        //degrees) posts nothing
        expect(props.memory.nav.desiredTrack).toBeCloseTo(dtk!, 6);
        expect(texts(props)).toEqual([DELETED_UG]);
        expect(unit.errors).toEqual([]);
    });

    it('a plan leg to it stays a plan leg from the same from waypoint to the approach\'s first waypoint, without GPS Course is', async () => {
        const adame = testFacility('ADAME', 'W');
        const world0 = approachWorld();
        //10 NM before UG on the leg from ADAME: the engine activates that leg (#551)
        const position = pointBefore(at(adame), at(world0.ug), 10);
        const {unit, props, world} = await loadUnit(w => [adame, w.ug, w.kugn], position);
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(1);
        expect(active.isDctNavigation()).toBe(false);

        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(shapes(props)).toEqual(['ADAME', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(active.isDctNavigation()).toBe(false);
        expect(active.getActiveFplIdx()).toBe(1);
        expect(active.getActiveLeg()!.fixType).toBe(KLNFixType.IAF);
        expect(active.getFromWpt()!.icaoStruct.ident).toBe('ADAME');
        //No GPS Course is. The aircraft is within 30 NM of KUGN, so the load arms the approach, which asks for the
        //barometer (5-10; design of session 19a, section 7)
        expect(texts(props)).toEqual([DELETED_UG, 'Press ALT To Set Baro']);
        expect(unit.errors).toEqual([]);
    });
});

describe('the course message of a load that moves a pilot\'s Direct To (design of session 19a, section 8; ruling R4 of session 18)', () => {
    afterEach(() => {
        coreSimEnv().magvar = () => 0;
    });

    /**
     * The world's variation, east positive: a tenth of the longitude, so that near KUGN it changes by a fraction of a
     * degree and between HOME and KUGN by more than 5 degrees. The approach's variation is the one at its airport (the
     * maintainer's call of 2026-12-10), computed here from this function
     */
    const VARIATION = (lat: number, lon: number): number => lon / 10;

    it('near the airport the approach\'s variation is within a fraction of a degree of the aircraft\'s: no GPS Course is', async () => {
        coreSimEnv().magvar = VARIATION;
        const world0 = approachWorld();
        //15 NM north east of UG, within 30 NM of KUGN
        const position = pointFrom(at(world0.ug), 45, 15);
        const {unit, props, world} = await loadUnit(w => [w.bae, w.c29, w.ug, w.kugn], position);
        directTo(props, position, world.ug);
        await unit.ticks(CALCULATION);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        clearMessages(props);

        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(props.memory.nav.activeWaypoint.getActiveLeg()!.fixType).toBe(KLNFixType.IAF);
        expect(isPilotDirectTo(props.memory.nav.activeWaypoint)).toBe(true);
        await unit.ticks(CALCULATION);
        expect(texts(props)).toEqual([DELETED_UG, 'Press ALT To Set Baro']);
        expect(unit.errors).toEqual([]);
    });

    it('far from it, with the approach\'s variation more than 5 degrees from the aircraft\'s, it posts GPS Course is with the approach\'s course', async () => {
        coreSimEnv().magvar = VARIATION;
        const {unit, props, world} = await loadUnit(w => [w.bae, w.c29, w.ug, w.kugn]);
        directTo(props, HOME, world.ug);
        await unit.ticks(CALCULATION);
        clearMessages(props);
        const kugn = VARIATION(world.kugn.lat, world.kugn.lon);
        expect(Math.abs(kugn - VARIATION(HOME.lat, HOME.lon))).toBeGreaterThan(5);

        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        expect(props.memory.nav.activeWaypoint.getActiveLeg()!.fixType).toBe(KLNFixType.IAF);
        expect(isPilotDirectTo(props.memory.nav.activeWaypoint)).toBe(true);
        await unit.ticks(CALCULATION);
        //Not padded (`%u` of the program), computed here from the bearing and the variation at KUGN
        const course = Math.round((((fromTo(HOME, at(world.ug)).bearing - kugn) % 360) + 360) % 360) % 360;
        expect(texts(props)).toEqual([DELETED_UG, `GPS Course is ${course}\u00B0`]);
        expect(unit.errors).toEqual([]);
    });

    it('a plan leg the load moves to the approach\'s copy posts nothing, also when the approach\'s variation moves its DTK by more than 5 degrees', async () => {
        //10 E at KUGN itself, 0 everywhere else: the approach's variation differs from the aircraft's by 10 degrees
        const step = (lat: number, lon: number): number => lat === world0.kugn.lat && lon === world0.kugn.lon ? 10 : 0;
        const world0 = approachWorld();
        coreSimEnv().magvar = step;
        const adame = testFacility('ADAME', 'W');
        //10 NM before UG on the leg from ADAME: the engine activates that leg (#551)
        const position = pointBefore(at(adame), at(world0.ug), 10);
        const {unit, props, world} = await loadUnit(w => [adame, w.ug, w.kugn], position);
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(1);
        expect(active.isDctNavigation()).toBe(false);
        const before = props.modeController.getDtkOrObsMagnetic()!;

        await load(unit, props, world.kugn, 'NDB 23', 'UG');
        await unit.ticks(CALCULATION);
        expect(active.getActiveLeg()!.fixType).toBe(KLNFixType.IAF);
        expect(active.isDctNavigation()).toBe(false);
        //The DTK moved by the difference of the variations, computed from the function: more than 5 degrees
        const moved = props.modeController.getDtkOrObsMagnetic()!;
        const diff = ((moved - before) % 360 + 540) % 360 - 180;
        expect(diff).toBeCloseTo(step(position.lat, position.lon) - step(world.kugn.lat, world.kugn.lon), 1);
        expect(Math.abs(diff)).toBeGreaterThan(5);
        expect(texts(props)).toEqual([DELETED_UG, 'Press ALT To Set Baro']);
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

describe('room for the approach (design 7.3; report 2)', () => {
    async function overflowUnit(rows: number, dtoTo: (w: World) => Facility) {
        const world = approachWorld();
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities]});
        overflowPlan(props, world, rows);
        directTo(props, HOME, dtoTo(world));
        await unit.ticks(CALCULATION);
        clearMessages(props);
        return {unit, props, world};
    }

    //BAE, waypoint 2, is the approach's MAHP too: redundant while it stays
    it('32 rows and four: waypoint 1 must go (run 1)', async () => {
        const {props, world} = await overflowUnit(32, w => w.kmke);
        expect((await plan(props, world.kmke, 'NDB 01L', 'MK')).plan).toMatchObject({insertAt: 30, adjacentDuplicate: null, room: {length: 1}, redundant: true});
    });

    it('33 rows and four: waypoints 1 and 2 must go, and nothing is redundant without BAE (run 3; the trainer, 2027-01-01)', async () => {
        const {props, world} = await overflowUnit(33, w => w.kmke);
        expect((await plan(props, world.kmke, 'NDB 01L', 'MK')).plan).toMatchObject({insertAt: 30, adjacentDuplicate: null, room: {length: 2}, redundant: false});
    });

    it('31 rows and four fit: nothing goes', async () => {
        const {props, world} = await overflowUnit(31, w => w.kmke);
        expect((await plan(props, world.kmke, 'NDB 01L', 'MK')).plan?.room).toEqual([]);
    });

    it('a Direct To to waypoint 2 with two to go: Fpl Is Full (run 2), and nothing changed', async () => {
        const {props, world} = await overflowUnit(33, w => w.bae);
        const before = idents(props, 0);
        expect((await plan(props, world.kmke, 'NDB 01L', 'MK')).plan).toBeNull();
        expect(idents(props, 0)).toEqual(before);
    });

    it('the room question\'s ENT deletes ADAME and BAE and loads to exactly 35; no Redundant for the BAE that went (run 3; the trainer, 2027-01-01)', async () => {
        const {unit, props, world} = await overflowUnit(33, w => w.kmke);
        const before = idents(props, 0);
        const planned = await plan(props, world.kmke, 'NDB 01L', 'MK');
        let canceled = false;
        await showTestPage(unit, new ApproachMakeRoomPage(props, planned.plan!.room.length,
            () => loadApproach(props, planned.legs, planned.plan!), () => canceled = true));
        unit.panel.ent();
        await unit.ticks(CALCULATION);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(ApproachMakeRoomPage);
        expect(canceled).toBe(false);
        expect(idents(props, 0)).toEqual([...before.slice(2, 32), 'MK', 'MK', 'RW01L', 'BAE', 'KMKE']);
        expect(props.memory.flightplans[0].getLegs().length).toBe(35);
        expect(texts(props)).not.toContain(REDUNDANT);
        expect(texts(props).filter(t => t.includes('Deleted'))).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('the room question\'s CLR loads nothing', async () => {
        const {unit, props, world} = await overflowUnit(33, w => w.kmke);
        const before = idents(props, 0);
        const planned = await plan(props, world.kmke, 'NDB 01L', 'MK');
        let canceled = false;
        await showTestPage(unit, new ApproachMakeRoomPage(props, planned.plan!.room.length,
            () => loadApproach(props, planned.legs, planned.plan!), () => canceled = true));
        unit.panel.clr();
        await unit.ticks(CALCULATION);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(ApproachMakeRoomPage);
        expect(canceled).toBe(true);
        expect(idents(props, 0)).toEqual(before);
        expect(texts(props)).toEqual([]);
    });
});

describe('the room question (report 2)', () => {
    async function questionUnit(count: number) {
        const {unit, props} = await poweredUnit();
        const calls: string[] = [];
        const page = new ApproachMakeRoomPage(props, count, () => calls.push('continue'), () => calls.push('cancel'));
        await showTestPage(unit, page);
        return {unit, props, calls};
    }

    it.each([
        [1, ' Delete 1 Wpt   '],
        [2, ' Delete 2 Wpts  '],
    ])('%i: Delete in cell 8, the count in 15, Wpt or Wpts from 17; CONTINUE? a prompt in cells 10 to 18', async (count, row0) => {
        const {unit} = await questionUnit(count);
        const looks = await flashLooks(unit);
        expect(looks.text.map(r => r.substring(7))).toEqual([row0, ' to Make Room   ', 'in Flight Plan  ', '   CONTINUE?    ']);
        expect(looks.lit[3].substring(7)).toBe('...UUUUUUUUU....');
        expect(looks.dark[3].substring(7)).toBe('...BBBBBBBBB....');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(unit.screen.pageBarColumn()).toBeNull();
    });

    it.each([
        ['ENT continues', 'ent', ['continue']],
        ['CLR cancels', 'clr', ['cancel']],
        ['CRSR cancels', 'crsr', ['cancel']],
    ] as const)('%s and the page closes', async (_, key, expected) => {
        const {unit, calls} = await questionUnit(2);
        unit.panel[key]();
        await unit.ticks();
        expect(calls).toEqual(expected);
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(ApproachMakeRoomPage);
    });

    it('the knobs do nothing and keep the page', async () => {
        const {unit, calls} = await questionUnit(2);
        for (const turn of [() => unit.panel.inner(1), () => unit.panel.inner(-1), () => unit.panel.outer(1), () => unit.panel.outer(-1)]) {
            turn();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(ApproachMakeRoomPage);
            expect(unit.screen.mask()[3].substring(7)).toMatch(/^\.\.\.[UuB]{9}\.\.\.\.$/);
        }
        expect(calls).toEqual([]);
    });
});

describe('a DME arc approach loaded away from the arc (Review Focus 5)', () => {
    it.each([
        ['on a radial the arc spans: the entry abeam the aircraft', 20, 'D020U'],
        ['on a radial the arc does not span: the entry at the published beginning', 180, 'D104U'],
    ])('%s', async (_, radial, ident) => {
        const world0 = approachWorld();
        const position = pointFrom(at(world0.auw), radial, 40);
        const {unit, props, world} = await loadUnit(() => [], position);
        await load(unit, props, world.kauw, 'VOR/D 12', 'D104U');
        const entry = props.memory.flightplans[0].getLegs()[0];
        expect(entry.arcData).toBeDefined();
        //The conversion's terminal waypoint of KAUW, not the database's intersection D104U
        expect(entry.wpt.icaoStruct.airport).toBe('KAUW');
        expect(shapes(props)).toEqual([`${ident}i`, 'CF12', 'HENNIf', 'MA12m', 'AUWh']);
        //A Direct To to the entry, so that FPL 0 with the cursor off shows its row
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(position), 0);
        const rows = await fpl0Rows(unit);
        expect(rows.map(r => r.substring(1, 10))).toContain(` 1 ${ident}i`);
    });
});

