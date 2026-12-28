import {afterEach, describe, expect, it, vi} from 'vitest';
import {Facility, FlightPlanRoute, ReadonlyFlightPlanRoute} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {efbRoute, EfbRouteSpec, FakeRouteManager} from '@klncore/testing/efb';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {TEMPORARY_WAYPOINT, USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {OneTimeMessage} from '@klncore/data/MessageHandler';
import {BootOptions, bootUnit, HeadlessUnit} from '../harness/boot';
import {HOME, mainPage, poweredUnit, START_UP_MS, startedUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {pageRows, showPage} from '../harness/waypointPages';
import {setFlightplan} from '../harness/flightplan';
import {clearMessages} from '../harness/navigation';
import {addUserWaypoint} from '../harness/userWaypoints';
import {sidStarWorld} from '../harness/sidStars';
import {PageProps} from '../../src/pages/Page';
import {Fpl0Page} from '../../src/pages/FplPage';
import {DirectToPage} from '../../src/pages/DirectToPage';
import {Nav1Page} from '../../src/pages/Nav1Page';
import {MessagePage} from '../../src/pages/MessagePage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {DEFAULT_LVARS} from '../../src/LVars';

// The EFB route (design of session 21, sections 6, 7, 9 and 11): a route the EFB syncs loads into FPL 0 with the KLN 89's
// sizes, texts and pages, and the EFB's route request is answered from FPL 0. Both stand for the flight plan of the
// general RS-232 output (P891-2, KLN 89 IM 2-4, A-8 to A-13)

type World = ReturnType<typeof sidStarWorld>;

/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;

const NO_GPS_SIMVARS = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output></Instrument></PlaneHTMLConfig>';
const EN_ROUTE_APPROVAL = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Approval>EnRoute</Approval></Instrument></PlaneHTMLConfig>';

/** The SID's header with the cursor off: the name right-aligned in cells 8 to 13, `-SID` from 14 (FplSidStar.test.ts) */
const UGN7_HEADER = '   UGN7-SID     ';
/** The STAR's header (the trainer, 2026-12-11, section 7 and F4) */
const TRUDO1_HEADER = ' TRUDO1-STAR    ';
/** The approach's header (the trainer, F4) */
const NDB_01L_HEADER = ' NDB   01L  KMKE';

/** UGN7 from KUGN 05 by DUBOK (sidStarWorld) */
const UGN7_DUBOK = ['RW05', 'VOLON', 'KENOS', 'DUBOK'];
/** TRUDO1 to RW01L (the trainer, section 1) */
const TRUDO1_01L = ['TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY'];
/** NDB 01L of KMKE: MKi MKf RW01Lm BAEh (approachWorld) */
const NDB01L = ['MK', 'MK', 'RW01L', 'BAE'];

afterEach(() => {
    vi.restoreAllMocks();
});

/** The facilities of the test database and the SID/STAR world */
function facilities(world: World): Facility[] {
    return [...testDatabase(), ...world.facilities];
}

/** A powered unit at HOME on the SID/STAR world with an EFB attached; FPL 0 empty, no message listed */
async function efbUnit(options: BootOptions = {}) {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const world = sidStarWorld();
    const manager = new FakeRouteManager();
    const {unit, props} = await poweredUnit({facilities: facilities(world), routeManager: manager, ...options});
    await unit.ticks(CALCULATION);
    clearMessages(props);
    return {unit, props, world, manager};
}

/** Syncs the route as the EFB does and waits until the import is done */
async function sync(unit: HeadlessUnit, manager: FakeRouteManager, route: ReadonlyFlightPlanRoute | null): Promise<void> {
    manager.sync(route);
    await unit.ticks(2);
}

/** KUGN, UGN7 05 DUBOK, RYDER, TRUDO1 01L, NDB 01L by MK, KMKE; the en route fixes given replace RYDER */
function fullRoute(world: World, enroute: EfbRouteSpec['enroute'] = [world.ryder]): FlightPlanRoute {
    return efbRoute({
        departure: world.kugn,
        sid: 'UGN7', departureRunway: '05', departureTransition: 'DUBOK',
        enroute,
        arrival: 'TRUDO1', destinationRunway: '01L',
        approach: {type: ApproachType.APPROACH_TYPE_NDB, runway: '01L'}, approachTransition: 'MK',
        destination: world.kmke,
    });
}

function idents(props: PageProps): string[] {
    return props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

function types(props: PageProps): KLNLegType[] {
    return props.memory.flightplans[0].getLegs().map(leg => leg.type);
}

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
}

/** The scratchpad: cells 0 to 5 of status rows 2 and 3 */
function scratchpad(unit: HeadlessUnit): string[] {
    return unit.screen.text().slice(2).map(row => row.substring(0, 6));
}

/** The waypoints of the repository in the region given: USER_WAYPOINT or TEMPORARY_WAYPOINT */
function repositoryIdents(props: PageProps, region: string): string[] {
    const found: string[] = [];
    props.facilityRepository.forEach(fac => {
        if (fac.icaoStruct.region === region) {
            found.push(fac.icaoStruct.ident);
        }
    });
    return found;
}

/** Every row FPL 0's cursor walks past, from CRSR to the end, with the cursor off at the end */
async function fpl0Rows(unit: HeadlessUnit, stops: number): Promise<string[]> {
    const seen = new Set<string>(pageRows(unit));
    unit.panel.crsr();
    await unit.ticks();
    for (let i = 0; i < stops; i++) {
        unit.panel.outer(1);
        await unit.ticks();
        pageRows(unit).forEach(row => seen.add(row));
    }
    unit.panel.crsr();
    await unit.ticks();
    return [...seen];
}

/** Takes the unit out by L:KLN90B_Disabled or puts it back; the poll of SimVarSync reads it every 100 ms */
async function setDisabled(unit: HeadlessUnit, disabled: boolean): Promise<void> {
    coreSimEnv().sim.set(DEFAULT_LVARS.DISABLE, 'bool', disabled);
    await unit.advance(100);
}

describe('the import of an EFB route (design of session 21, section 6)', () => {
    it('a route loads into FPL 0 with its SID, STAR and approach', async () => {
        const {unit, props, world, manager} = await efbUnit();
        await sync(unit, manager, fullRoute(world));

        expect(idents(props)).toEqual(['KUGN', ...UGN7_DUBOK, 'RYDER', ...TRUDO1_01L, ...NDB01L, 'KMKE']);
        expect(types(props)).toEqual([
            KLNLegType.USER, ...UGN7_DUBOK.map(() => KLNLegType.SID), KLNLegType.USER, ...TRUDO1_01L.map(() => KLNLegType.STAR),
            ...NDB01L.map(() => KLNLegType.APP), KLNLegType.USER,
        ]);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        const rows = await fpl0Rows(unit, 20);
        expect(rows).toContain(UGN7_HEADER);
        expect(rows).toContain(TRUDO1_HEADER);
        expect(rows).toContain(NDB_01L_HEADER);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('a route loads with Output.WriteGPSSimVars false', async () => {
        // Design 9: the import loads whatever Output.WriteGPSSimVars says; only the answer to a route request needs it
        const {unit, props, world, manager} = await efbUnit({panelXml: NO_GPS_SIMVARS});
        await sync(unit, manager, fullRoute(world));

        expect(idents(props)).toEqual(['KUGN', ...UGN7_DUBOK, 'RYDER', ...TRUDO1_01L, ...NDB01L, 'KMKE']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(unit.errors).toEqual([]);
    });

    it('the approach is not loaded on an en route approval and its waypoints are reported', async () => {
        const {unit, props, world, manager} = await efbUnit({panelXml: EN_ROUTE_APPROVAL});
        await sync(unit, manager, fullRoute(world));

        // APT 7 is on every approval: the SID and the STAR load
        expect(idents(props)).toEqual(['KUGN', ...UGN7_DUBOK, 'RYDER', ...TRUDO1_01L, 'KMKE']);
        expect(texts(props)).toEqual(['WPT    MK Deleted', 'WPT    MK Deleted', 'WPT RW01L Deleted', 'WPT   BAE Deleted']);
        unit.panel.msg();
        await unit.ticks();
        expect(unit.screen.text().join('\n')).toContain('WPT    MK Deleted');
        expect(unit.errors).toEqual([]);
    });

    it('a route of 22 en route waypoints keeps 19 and the destination', async () => {
        const {unit, props, world, manager} = await efbUnit();
        const fixes = [
            world.trudo, world.veena, world.matru, world.bukki, world.cappy, world.bonot, world.teels, world.rusen,
            world.heman, world.rbellFix, world.keepr, world.ryder, world.geebo, world.pewak, world.hartl, world.briwy,
            world.daren, world.morde, world.kenos, world.volon, world.dubok, world.leesr,
        ];
        expect(fixes.length).toBe(22);
        await sync(unit, manager, efbRoute({enroute: fixes, destination: world.kmke}));

        expect(idents(props)).toEqual([...fixes.slice(0, 19).map(f => f.icaoStruct.ident), 'KMKE']);
        expect(texts(props)).toEqual(['WPT VOLON Deleted', 'WPT DUBOK Deleted', 'WPT LEESR Deleted']);
        expect(unit.errors).toEqual([]);
    });

    it('FPL 0 shows after an import, with a pushed page closed', async () => {
        const {unit, props, world, manager} = await efbUnit();
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);

        await sync(unit, manager, fullRoute(world));
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('FPL 0 ');
                expect(idents(props)[0]).toBe('KUGN');
        expect(unit.errors).toEqual([]);
    });

    it('a route while the message page shows puts FPL 0 beneath it', async () => {
        const {unit, props, world, manager} = await efbUnit();
        props.messageHandler.addMessage(new OneTimeMessage(['Test']));
        unit.panel.msg();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage);

        await sync(unit, manager, fullRoute(world));
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage);
        unit.panel.msg();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(unit.errors).toEqual([]);
    });

    it('a route during the start-up pages loads FPL 0 and leaves the page', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const world = sidStarWorld();
        const manager = new FakeRouteManager();
        const {unit, props} = await startedUnit({fastGps: false, facilities: facilities(world), routeManager: manager});
        const main = mainPage(unit);
        const selfTest = main.getOverlayPage();
        expect(selfTest).toBeInstanceOf(SelfTestPage);
        const screen = unit.screen.text();

        await sync(unit, manager, fullRoute(world));
        expect(idents(props)).toEqual(['KUGN', ...UGN7_DUBOK, 'RYDER', ...TRUDO1_01L, ...NDB01L, 'KMKE']);
        expect(main.getOverlayPage()).toBe(selfTest);
        expect(unit.screen.text()).toEqual(screen);

        // The start-up closed with ENT on the Self Test, Initialization and Data Base pages: the frame shows its first
        // page, NAV 1, not FPL 0, and FPL 0's page has the new plan
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        expect(main.getOverlayPage()).toBeNull();
        expect(main.getPage()).toBeInstanceOf(Nav1Page);
        await showPage(unit, 'FPL', 0);
        expect(pageRows(unit).slice(0, 2)).toEqual(['  1:KUGN    >Dis', UGN7_HEADER]);
        expect(unit.errors).toEqual([]);
    });

    it('a route while the unit is off loads FPL 0 and loses its procedures at the first power-on of a session', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const world = sidStarWorld();
        const manager = new FakeRouteManager();
        const unit = await bootUnit({facilities: facilities(world), routeManager: manager, position: HOME, almanac: true});
        expect(unit.core.pageManager.getMainPage()).toBeNull();

        await sync(unit, manager, fullRoute(world));
        expect(idents(unit.props())).toEqual(['KUGN', ...UGN7_DUBOK, 'RYDER', ...TRUDO1_01L, ...NDB01L, 'KMKE']);
        expect(unit.core.pageManager.getMainPage()).toBeNull();

        //The decided behavior of the KLN 90B's EFB design (kln90b/docs/superpowers/specs/2026-10-24-efb-route-import-design.md,
        //section 2, non-goals, and section 9), which the KLN 89 follows: a fresh sim session counts as a long interruption,
        //so the first power-on deletes the procedures as after more than 5 minutes off (KLN 89 5-7). The en route part and
        //the airports stay
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expect(unit.core.pageManager.getMainPage()).not.toBeNull();
        expect(idents(unit.props())).toEqual(['KUGN', 'RYDER', 'KMKE']);
        expect(unit.errors).toEqual([]);
    });

    it('a route while the unit is disabled is dropped', async () => {
        const {unit, props, world, manager} = await efbUnit();
        setFlightplan(props, 0, [world.kugn, world.ryder, world.kmke]);
        await setDisabled(unit, true);

        await sync(unit, manager, fullRoute(world, [world.trudo]));
        expect(idents(props)).toEqual(['KUGN', 'RYDER', 'KMKE']);

        // Not loaded later: the route is dropped, not kept for the resume
        await setDisabled(unit, false);
        await unit.ticks(CALCULATION);
        expect(idents(props)).toEqual(['KUGN', 'RYDER', 'KMKE']);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('a full store shows USR DB / Full', async () => {
        const {unit, props, world, manager} = await efbUnit();
        for (let i = 0; repositoryIdents(props, USER_WAYPOINT).length < 500; i++) {
            addUserWaypoint(props, `W${String(i).padStart(4, '0')}`, 40 + i / 100, 5);
        }
        await sync(unit, manager, efbRoute({enroute: [world.ryder, {lat: 42.7, lon: -88.3}], destination: world.kmke}));

        expect(scratchpad(unit)).toEqual(['USR DB', ' Full ']);
        expect(idents(props)).toEqual(['RYDER', 'KMKE']);
        expect(repositoryIdents(props, TEMPORARY_WAYPOINT)).toEqual([]);
        expect(texts(props)).toEqual(['WPT  CUST Deleted']);
        expect(unit.errors).toEqual([]);
    });
});

describe('the answer to the EFB\'s route request (design of session 21, section 7)', () => {
    it('the route request is answered from FPL 0', async () => {
        const {unit, props, world, manager} = await efbUnit();
        setFlightplan(props, 0, [world.kugn, world.ryder, world.trudo, world.kmke]);
        await unit.ticks();

        const id = manager.request();
        expect(manager.replies.length).toBe(1);
        const reply = manager.replies[0];
        expect(reply.requestId).toBe(id);
        expect(reply.route.departureAirport.ident).toBe('KUGN');
        expect(reply.route.destinationAirport.ident).toBe('KMKE');
        expect(reply.route.enroute.map(leg => leg.fixIcao.ident)).toEqual(['RYDER', 'TRUDO']);
        expect(unit.errors).toEqual([]);
    });

    it('the route request is not answered without Output.WriteGPSSimVars', async () => {
        const {props, world, manager} = await efbUnit({panelXml: NO_GPS_SIMVARS});
        setFlightplan(props, 0, [world.kugn, world.ryder, world.kmke]);

        manager.request();
        expect(manager.replies).toEqual([]);
    });

    it('the route request is not answered while the unit is disabled', async () => {
        const {unit, props, world, manager} = await efbUnit();
        setFlightplan(props, 0, [world.kugn, world.ryder, world.kmke]);
        await setDisabled(unit, true);

        manager.request();
        expect(manager.replies).toEqual([]);
    });

    it('a route sent and read back is the same route (Review Focus 5)', async () => {
        const {unit, props, world, manager} = await efbUnit();
        const synced = fullRoute(world, [world.ryder, {lat: 42.7, lon: -88.3}]);
        await sync(unit, manager, synced);
        const temporaries = repositoryIdents(props, TEMPORARY_WAYPOINT);
        expect(temporaries).toEqual(['CUST']);
        const loaded = idents(props);
        expect(loaded).toEqual(['KUGN', ...UGN7_DUBOK, 'RYDER', 'CUST', ...TRUDO1_01L, ...NDB01L, 'KMKE']);

        manager.request();
        const reply = manager.replies[0].route;
        expect(reply.departureAirport).toEqual(synced.departureAirport);
        expect(reply.destinationAirport).toEqual(synced.destinationAirport);
        expect([reply.departure, reply.departureTransition, reply.departureRunway.number, reply.departureRunway.designator])
            .toEqual(['UGN7', 'DUBOK', '05', '']);
        expect([reply.arrival, reply.arrivalTransition, reply.destinationRunway.number, reply.destinationRunway.designator])
            .toEqual(['TRUDO1', '', '01', 'L']);
        expect([reply.approach.type, reply.approach.runway.number, reply.approach.runway.designator, reply.approach.suffix, reply.approachTransition])
            .toEqual([synced.approach.type, '01', 'L', '', 'MK']);
        expect(reply.enroute.length).toBe(2);
        expect(reply.enroute[0].fixIcao).toEqual(world.ryder.icaoStruct);
        expect(reply.enroute[0].hasLatLon).toBe(false);
        // The temporary waypoint as a lat/lon leg that names it with the type U (#187)
        expect(reply.enroute[1].hasLatLon).toBe(true);
        expect([reply.enroute[1].fixIcao.type, reply.enroute[1].fixIcao.region, reply.enroute[1].fixIcao.ident]).toEqual(['U', TEMPORARY_WAYPOINT, 'CUST']);
        expect(reply.enroute[1].lat).toBeCloseTo(42.7, 6);
        expect(reply.enroute[1].lon).toBeCloseTo(-88.3, 6);

        // The EFB syncs the reply back: the same plan, over the same temporary waypoint, no second temporary waypoint (CUSTA)
        await sync(unit, manager, reply);
        expect(idents(props)).toEqual(loaded);
        expect(repositoryIdents(props, TEMPORARY_WAYPOINT)).toEqual(['CUST']);
        expect(unit.errors).toEqual([]);
    });
});
