import {afterEach, describe, expect, it, vi} from 'vitest';
import {Facility, FacilityType, FlightPlan, FlightPlanner, FlightPlannerOptions, ICAO} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {pointBefore} from '@klncore/testing/navdata/geometry';
import {efbRoute, FakeRouteManager} from '@klncore/testing/efb';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {poweredUnit, START_UP_MS} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {pageRows, showPage} from '../harness/waypointPages';
import {addUserWaypoint} from '../harness/userWaypoints';
import {savedFlightplan, setFlightplan} from '../harness/flightplan';
import {temporary} from '../harness/navigation';
import {sidStarWorld} from '../harness/sidStars';
import {PageProps} from '../../src/pages/Page';
import {DEFAULT_LVARS} from '../../src/LVars';

// The mirror of FPL 0 in the SDK flight planner "kln89" (design of session 21, sections 5.2 and 9): the window of FPL 0
// that the general RS-232 output sends (P891-2, KLN 89 IM 2-4, A-11 to A-13), written only with Output.WriteGPSSimVars,
// emptied while the unit is off, left alone while it is disabled for hot swapping

type World = ReturnType<typeof sidStarWorld>;

/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;

const NO_GPS_SIMVARS = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output></Instrument></PlaneHTMLConfig>';

afterEach(() => {
    vi.restoreAllMocks();
});

/** The unit's planner. The options only matter when the planner does not exist yet, and WTFlightplanSync made it */
function planner(unit: HeadlessUnit): FlightPlanner {
    return FlightPlanner.getPlanner('kln89', unit.core.bus, {} as FlightPlannerOptions);
}

function identsOf(plan: FlightPlan): string[] {
    return [...plan.legs()].map(l => l.leg.fixIcaoStruct.ident);
}

function fpl0Idents(props: PageProps): string[] {
    return props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

/** The plan of five, KUGN KEEPR GEEBO BRIWY KMKE */
function planOfFive(world: World): Facility[] {
    return [world.kugn, world.keepr, world.geebo, world.briwy, world.kmke];
}

/** 4 NM before GEEBO on the leg from KEEPR: the engine activates that leg, index 2 (#551) */
function onLegToGeebo(world: World) {
    return pointBefore(world.keepr, world.geebo, 4);
}

/**
 * A powered unit on the SID/STAR world 4 NM before GEEBO, with the plan of five in FPL 0 and its leg to GEEBO active
 * after a calculation tick
 */
async function unitOnPlan(options: BootOptions = {}) {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const world = sidStarWorld();
    const manager = new FakeRouteManager();
    const {unit, props} = await poweredUnit({
        facilities: [...testDatabase(), ...world.facilities], routeManager: manager, position: onLegToGeebo(world), ...options,
    });
    setFlightplan(props, 0, planOfFive(world));
    await unit.ticks(CALCULATION);
    return {unit, props, world, manager};
}

/** Sets an LVar the poll of SimVarSync reads every 100 ms, and waits for the poll */
async function setLVar(unit: HeadlessUnit, name: string, value: boolean): Promise<void> {
    coreSimEnv().sim.set(name, 'bool', value);
    await unit.advance(100);
}

/** Plan 0 empty, plan 1 deleted, plan 0 the active plan */
function expectEmpty(p: FlightPlanner): void {
    expect(identsOf(p.getFlightPlan(0))).toEqual([]);
    expect(p.hasFlightPlan(1)).toBe(false);
    expect(p.activePlanIndex).toBe(0);
}

describe('the planner kln89 (design of session 21, section 5.2)', () => {
    it('plan 0 holds FPL 0 with the active leg', async () => {
        const {unit, props} = await unitOnPlan();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2); // Precondition

        const p = planner(unit);
        expect(p.activePlanIndex).toBe(0);
        expect(p.hasFlightPlan(1)).toBe(false);
        const plan = p.getFlightPlan(0);
        expect(identsOf(plan)).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']);
        expect(plan.activeLateralLeg).toBe(2);
        expect(plan.directToData).toEqual({segmentIndex: -1, segmentLegIndex: -1});
        expect(unit.errors).toEqual([]);
    });

    it('FPL 0 of more than 25 legs sends a window of 25', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const world = sidStarWorld();
        const manager = new FakeRouteManager();
        // KUGN, UGN7 05 DUBOK, 14 en route fixes, TRUDO1 01L, NDB 01L by MK, KMKE: 29 legs, the MAP RW01L at index 26.
        // 2 NM before HARTL, index 14, on the leg from PEWAK
        const {unit, props} = await poweredUnit({
            facilities: [...testDatabase(), ...world.facilities], routeManager: manager,
            position: pointBefore(world.pewak, world.hartl, 2),
        });
        manager.sync(efbRoute({
            departure: world.kugn,
            sid: 'UGN7', departureRunway: '05', departureTransition: 'DUBOK',
            enroute: [
                world.ryder, world.bonot, world.teels, world.rusen, world.heman, world.rbellFix, world.keepr,
                world.geebo, world.pewak, world.hartl, world.briwy, world.daren, world.morde, world.leesr,
            ],
            arrival: 'TRUDO1', destinationRunway: '01L',
            approach: {type: ApproachType.APPROACH_TYPE_NDB, runway: '01L'}, approachTransition: 'MK',
            destination: world.kmke,
        }));
        await unit.ticks(CALCULATION);
        const fpl0 = fpl0Idents(props);
        expect(fpl0).toEqual([
            'KUGN', 'RW05', 'VOLON', 'KENOS', 'DUBOK',
            'RYDER', 'BONOT', 'TEELS', 'RUSEN', 'HEMAN', 'RBELL', 'KEEPR', 'GEEBO', 'PEWAK', 'HARTL', 'BRIWY', 'DAREN',
            'MORDE', 'LEESR',
            'TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY', 'MK', 'MK', 'RW01L', 'BAE', 'KMKE',
        ]); // Precondition
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(14); // Precondition
        expect(active.isDctNavigation()).toBe(false);

        // 27 legs up to the MAP: the front loses two, the active leg's first waypoint PEWAK stays
        const plan = planner(unit).getFlightPlan(0);
        expect(identsOf(plan)).toEqual([
            'VOLON', 'KENOS', 'DUBOK',
            'RYDER', 'BONOT', 'TEELS', 'RUSEN', 'HEMAN', 'RBELL', 'KEEPR', 'GEEBO', 'PEWAK', 'HARTL', 'BRIWY', 'DAREN',
            'MORDE', 'LEESR',
            'TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY', 'MK', 'MK', 'RW01L',
        ]);
        expect(plan.length).toBe(25);
        const lateral = plan.activeLateralLeg;
        expect(plan.getLeg(lateral).leg.fixIcaoStruct.ident).toBe(fpl0[active.getActiveFplIdx()]);
        expect(plan.getLeg(lateral - 1).leg.fixIcaoStruct.ident).toBe('PEWAK');
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To makes plan 1 active with the target and the waypoints after it', async () => {
        const {unit, props, world} = await unitOnPlan();
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(onLegToGeebo(world)), 3);
        await unit.ticks(CALCULATION);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true); // Precondition

        const p = planner(unit);
        expect(p.activePlanIndex).toBe(1);
        const dto = p.getFlightPlan(1);
        // The from point without an ident, then the target BRIWY and the waypoint after it
        expect(identsOf(dto)).toEqual(['', 'BRIWY', 'KMKE']);
        expect(dto.activeLateralLeg).toBe(1);
        const plan0 = p.getFlightPlan(0);
        expect(identsOf(plan0)).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']);
        expect(plan0.directToData).toEqual({segmentIndex: 0, segmentLegIndex: 3});
        expect(unit.errors).toEqual([]);
    });

    it('OBS mode empties the planner and Leg mode fills it again', async () => {
        const {unit, props} = await unitOnPlan();
        expect(identsOf(planner(unit).getFlightPlan(0))).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']); // Precondition

        // At the press itself, no tick in between: the mode is set first, then the course laid through the active
        // waypoint publishes activeWaypointChanged, at which the planner is written (design of session 21, section 5.2)
        unit.panel.obs();
        expect(props.modeController.isObsModeActive()).toBe(true); // Precondition
        expectEmpty(planner(unit));

        // Back to Leg the mode is set first, then the active copy is made active again by a Direct To (KLN 89 4-36)
        unit.panel.obs();
        expect(props.modeController.isObsModeActive()).toBe(false); // Precondition
        const p = planner(unit);
        expect(p.activePlanIndex).toBe(1);
        expect(identsOf(p.getFlightPlan(1))).toEqual(['', 'GEEBO', 'BRIWY', 'KMKE']);
        expect(identsOf(p.getFlightPlan(0))).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']);
        expect(p.getFlightPlan(0).directToData).toEqual({segmentIndex: 0, segmentLegIndex: 2});
        expect(unit.errors).toEqual([]);
    });

    it('the hidden OBS mode without an active waypoint empties the planner, and Leg mode fills it again', async () => {
        // #537: OBS without an active waypoint enters the hidden OBS mode. FPL 0 of one waypoint has no active leg
        const {unit, props, world} = await unitOnPlan();
        setFlightplan(props, 0, [world.kugn]);
        await unit.ticks(CALCULATION);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull(); // Precondition
        expect(identsOf(planner(unit).getFlightPlan(0))).toEqual(['KUGN']); // Precondition

        unit.panel.obs();
        await unit.ticks(CALCULATION);
        expect(props.modeController.isObsModeActive()).toBe(true); // Precondition
        expectEmpty(planner(unit));

        unit.panel.obs();
        await unit.ticks(CALCULATION);
        expect(props.modeController.isObsModeActive()).toBe(false); // Precondition
        expect(identsOf(planner(unit).getFlightPlan(0))).toEqual(['KUGN']);
        expect(unit.errors).toEqual([]);
    });

    // The boot's power event writes the planner: a unit started with the engine running holds the stored FPL 0 in it at
    // once, not only after the first calculation activates a leg
    it('a start holds the stored FPL 0 before any calculation', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const world = sidStarWorld();
        const {unit, props} = await poweredUnit({
            facilities: [...testDatabase(), ...world.facilities], position: onLegToGeebo(world),
            storage: savedFlightplan(0, planOfFive(world)),
        });
        expect(fpl0Idents(props)).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']); // Precondition: restored
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(-1); // Precondition: no calculation yet

        expect(identsOf(planner(unit).getFlightPlan(0))).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']);
        expect(unit.errors).toEqual([]);
    });

    it('a power-off empties the planner, a power-on fills it', async () => {
        const {unit} = await unitOnPlan();
        expect(identsOf(planner(unit).getFlightPlan(0))).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']); // Precondition

        unit.panel.power();
        await unit.ticks();
        expectEmpty(planner(unit));

        unit.panel.power();
        await unit.advance(START_UP_MS);
        const plan = planner(unit).getFlightPlan(0);
        expect(identsOf(plan)).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']);
        expect(plan.activeLateralLeg).toBe(2);
        expect(unit.errors).toEqual([]);
    });

    it('without Output.WriteGPSSimVars the planner is never written', async () => {
        const {unit, props, world} = await unitOnPlan({panelXml: NO_GPS_SIMVARS});
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2); // Precondition: FPL 0 is flown

        expectEmpty(planner(unit));
        // Not at an edit, a Direct To, a power cycle or a mode change either
        setFlightplan(props, 0, [world.kugn, world.keepr, world.geebo, world.kmke]);
        await unit.ticks(CALCULATION);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(onLegToGeebo(world)), 3);
        await unit.ticks(CALCULATION);
        unit.panel.obs();
        await unit.ticks(CALCULATION);
        unit.panel.power();
        await unit.ticks();
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expectEmpty(planner(unit));
        expect(unit.errors).toEqual([]);
    });

    it('the override switched on writes it', async () => {
        const {unit} = await unitOnPlan({panelXml: NO_GPS_SIMVARS});
        expectEmpty(planner(unit)); // Precondition

        await setLVar(unit, DEFAULT_LVARS.GPS_SIMVARS, true);
        const plan = planner(unit).getFlightPlan(0);
        expect(identsOf(plan)).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']);
        expect(plan.activeLateralLeg).toBe(2);
        expect(unit.errors).toEqual([]);
    });

    it('a unit put back after hot swapping writes it', async () => {
        const {unit, props, world} = await unitOnPlan();
        await setLVar(unit, DEFAULT_LVARS.DISABLE, true);

        // An edit behind the active leg while the unit is out: the planner keeps what it had
        setFlightplan(props, 0, [world.kugn, world.keepr, world.geebo, world.briwy, world.hartl, world.kmke]);
        await unit.ticks(CALCULATION);
        expect(identsOf(planner(unit).getFlightPlan(0))).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'KMKE']);

        await setLVar(unit, DEFAULT_LVARS.DISABLE, false);
        const plan = planner(unit).getFlightPlan(0);
        expect(identsOf(plan)).toEqual(['KUGN', 'KEEPR', 'GEEBO', 'BRIWY', 'HARTL', 'KMKE']);
        expect(plan.activeLateralLeg).toBe(2);
        expect(unit.errors).toEqual([]);
    });

    it('the planner kln90b is not created', async () => {
        const getPlanner = vi.spyOn(FlightPlanner, 'getPlanner');
        await unitOnPlan();

        expect(getPlanner.mock.calls.map(call => call[0])).not.toContain('kln90b');
        // The SDK keeps its planners by id (klncore/testing/sim/staticCaches.ts clears the same map)
        expect([...(FlightPlanner as any).instances.keys()]).toEqual(['kln89']);
    });
});

/** The VOR of the test database with the ident */
function vorOf(ident: string): Facility {
    return testDatabase().find(f => f.icaoStruct.type === 'V' && f.icaoStruct.ident === ident)!;
}

/** The stored user waypoint ZQA, N 47 10.00 E 8 20.00, as in TemporaryWaypoints.test.ts */
const ZQA = {lat: 47 + 10 / 60, lon: 8 + 20 / 60};

/**
 * A powered unit at HOME with the stored user waypoint ZQA as the first waypoint of FPL 0, ZQA KLO TRA, taken as an
 * entry on the FPL pages takes it, through the loader; ZQA is not the active waypoint after a calculation tick
 */
async function unitWithUserWaypoint() {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
    const zqa = await props.facilityLoader.getFacility(FacilityType.USR, ICAO.value('U', USER_WAYPOINT, '', 'ZQA'));
    setFlightplan(props, 0, [zqa, vorOf('KLO'), vorOf('TRA')]);
    await unit.ticks(CALCULATION);
    return {unit, props};
}

/** Shows ZQA on USR 1 and enters the latitude N 44 with ENT, as TemporaryWaypoints.test.ts moves a waypoint */
async function moveZqaToNorth44(unit: HeadlessUnit): Promise<void> {
    await showPage(unit, 'USR', 1);
    await unit.ticks(2);
    expect(pageRows(unit)[0]).toBe(' ZQA            '); // No arrow: ZQA is not the active waypoint
    unit.panel.crsr();
    unit.panel.outer(5); //from the first ident cell past the other four to the latitude
    await unit.ticks();
    unit.panel.inner(1); //N
    unit.panel.outer(1);
    unit.panel.inner(5); //4
    unit.panel.outer(1);
    unit.panel.inner(5); //4
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
    unit.panel.crsr();
    await unit.ticks(CALCULATION);
}

/** The latitude and longitude of plan 0's first leg */
function firstLegPosition(unit: HeadlessUnit): (number | undefined)[] {
    const leg = [...planner(unit).getFlightPlan(0).legs()][0].leg;
    return [leg.lat, leg.lon];
}

// #594: the writer hears only flightplanChanged, activeWaypointChanged and the power event, and a move of a user waypoint
// on USR 1 publishes none of them. FPL 0's leg follows the move, since it holds the repository's own object, which the
// move changes in place; the planner's DF leg copied the position when it was written
describe('the planner kln89 after a user waypoint of FPL 0 is moved on USR 1', () => {
    it('FPL 0 follows the move and the planner held the waypoint before it (precondition of the #594 pin)', async () => {
        const {unit, props} = await unitWithUserWaypoint();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBeGreaterThan(0);
        expect(identsOf(planner(unit).getFlightPlan(0))).toEqual(['ZQA', 'KLO', 'TRA']);
        expect(firstLegPosition(unit)).toEqual([ZQA.lat, ZQA.lon]);

        await moveZqaToNorth44(unit);
        const leg = props.memory.flightplans[0].getLegs()[0].wpt;
        expect([leg.icaoStruct.ident, leg.lat, leg.lon]).toEqual(['ZQA', 44, ZQA.lon]);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBeGreaterThan(0);
        expect(unit.errors).toEqual([]);
    });

    it.fails('the planner\'s leg follows the move (#594)', async () => {
        const {unit} = await unitWithUserWaypoint();
        await moveZqaToNorth44(unit);

        expect(firstLegPosition(unit)).toEqual([44, ZQA.lon]);
    });
});
