import {afterEach, beforeEach, describe, expect, it, Mock, vi} from 'vitest';
import {EventBus, Facility, FlightPlan, FlightPlanner, FlightPlannerOptions, ICAO, LegType} from '@microsoft/msfs-sdk';
import {PlannerContent, PlannerGates, PlannerPlans, WTFlightplanSync} from '../../../src/services/WTFlightplanSync';
import {ActiveWaypointChangedEvents} from '../../../src/data/flightplan/ActiveWaypoint';
import {KLNLegType} from '../../../src/data/flightplan/Flightplan';
import {PowerEvent} from '../../../src/PowerEvent';
import {fakeNav, FakeNav} from '../../../testing/nav/fakeNav';
import {airport, intersection} from '../../../testing/navdata/builders';
import {MemoryFacilityClient} from '../../../testing/navdata/MemoryFacilityClient';
import {clearStaticCaches} from '../../../testing/sim/staticCaches';
import {FacilityRepositorySyncType, KLNFacilityRepository} from '../../../src/data/navdata/KLNFacilityRepository';

/** An id no unit uses */
const ID = 'test-planner';

const kaaa = airport('KAAA', 47.0, 8.0);
const abc = intersection('ABC', 47.5, 8.9);
const kbbb = airport('KBBB', 48.2, 9.2);
const xray = intersection('XRAY', 47.2, 8.7);

const identsOf = (plan: FlightPlan): string[] => [...plan.legs()].map(l => l.leg.fixIcaoStruct.ident);

/** ABC moved in place, as a user waypoint's page moves it: the same waypoint at a new position */
const abcMoved = intersection('ABC', 47.6, 9.0);

/** Plan 0 of the given waypoints with the second active, no Direct To */
const legPlans = (plan0: Facility[]): PlannerPlans => ({plan0, plan0Lateral: 1, plan0DirectTo: -1, directTo: null});

describe('WTFlightplanSync', () => {
    let nav: FakeNav;
    let bus: EventBus;
    let gates: { writes: boolean, sending: boolean, disabled: boolean };
    let plans: PlannerPlans;
    let content: Mock<PlannerContent>;
    let sync: WTFlightplanSync;

    const planner = (): FlightPlanner => FlightPlanner.getPlanner(ID, bus, {} as FlightPlannerOptions);
    /** The repository's sync event of KLNFacilityRepository.update (#594) */
    const repositoryUpdate = (...facs: Facility[]) => bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, {type: FacilityRepositorySyncType.Update, facs}, false, false);
    const legPosition = (planIndex: number, legIndex: number): number[] => {
        const leg = planner().getFlightPlan(planIndex).getLeg(legIndex).leg;
        return [leg.lat!, leg.lon!];
    };
    const powerEvent = (isPowered: boolean) => bus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered, timeSincePowerChange: 0}, false, false);

    beforeEach(() => {
        clearStaticCaches();
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        nav = fakeNav({lat: 47, lon: 8, groundspeed: 0, trackTrue: 0});
        bus = nav.bus;
        gates = {writes: true, sending: true, disabled: false};
        plans = legPlans([kaaa, abc, kbbb]);
        content = vi.fn<PlannerContent>(() => plans);
        const plannerGates: PlannerGates = {
            writesGpsSimVars: () => gates.writes,
            isSending: () => gates.sending,
            isDisabled: () => gates.disabled,
        };
        //Only the SDK's path calculator would ask the client, and no test calculates the path
        sync = new WTFlightplanSync(bus, new MemoryFacilityClient([kaaa, abc, kbbb, xray]) as any, ID, nav.state.activeWaypoint, plannerGates, content);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        clearStaticCaches();
    });

    it('writes plan 0 from the content', () => {
        expect(identsOf(planner().getFlightPlan(0))).toEqual([]); // Precondition: nothing written at the construction

        sync.sync();

        const p = planner();
        const plan = p.getFlightPlan(0);
        expect(identsOf(plan)).toEqual(['KAAA', 'ABC', 'KBBB']);
        expect([...plan.legs()].map(l => l.leg.type)).toEqual([LegType.DF, LegType.DF, LegType.DF]);
        expect([...plan.legs()].map(l => [l.leg.lat, l.leg.lon])).toEqual([[47, 8], [47.5, 8.9], [48.2, 9.2]]);
        // Only the struct is given; the SDK derives the deprecated string as a V1 string
        expect(plan.getLeg(1).leg.fixIcao).toBe(ICAO.valueToStringV1(abc.icaoStruct));
        expect(plan.activeLateralLeg).toBe(1);
        expect(plan.directToData).toEqual({segmentIndex: -1, segmentLegIndex: -1});
        expect(p.activePlanIndex).toBe(0);
        expect(p.hasFlightPlan(1)).toBe(false);
    });

    // An FPL 0 emptied while the unit sends, as by deleting it in flight: plan 0 must not keep the old waypoints
    it('empties plan 0 when the content has no waypoints', () => {
        sync.sync();
        expect(identsOf(planner().getFlightPlan(0))).toEqual(['KAAA', 'ABC', 'KBBB']); // Precondition

        plans = legPlans([]);
        sync.sync();

        expect(identsOf(planner().getFlightPlan(0))).toEqual([]);
    });

    it('passes the active index it was told of to the content, and follows a change of FPL 0', () => {
        sync.sync();
        bus.getPublisher<ActiveWaypointChangedEvents>().pub('activeWaypointChanged', 2, false, false);
        expect(content).toHaveBeenLastCalledWith(2);

        plans = {plan0: [kaaa, xray], plan0Lateral: 1, plan0DirectTo: 1, directTo: null};
        nav.state.activeWaypoint.fpl0.insertLeg(0, {wpt: xray, type: KLNLegType.USER});

        const plan = planner().getFlightPlan(0);
        expect(identsOf(plan)).toEqual(['KAAA', 'XRAY']);
        expect(plan.directToData).toEqual({segmentIndex: 0, segmentLegIndex: 1});
    });

    it('a Direct To makes plan 1 active with an IF without an ident', () => {
        plans = {...legPlans([kaaa, abc, kbbb]), directTo: {from: {lat: 46.9, lon: 7.9}, legs: [abc, kbbb]}};

        sync.sync();

        const p = planner();
        expect(p.activePlanIndex).toBe(1);
        const dto = p.getFlightPlan(1);
        expect(identsOf(dto)).toEqual(['', 'ABC', 'KBBB']);
        expect([...dto.legs()].map(l => l.leg.type)).toEqual([LegType.IF, LegType.DF, LegType.DF]);
        expect([dto.getLeg(0).leg.lat, dto.getLeg(0).leg.lon]).toEqual([46.9, 7.9]);
        expect(dto.activeLateralLeg).toBe(1);
        expect(dto.directToData).toEqual({segmentIndex: 0, segmentLegIndex: 1});
        expect(identsOf(p.getFlightPlan(0))).toEqual(['KAAA', 'ABC', 'KBBB']);

        plans = legPlans([kaaa, abc, kbbb]);
        sync.sync();

        expect(p.hasFlightPlan(1)).toBe(false);
        expect(p.activePlanIndex).toBe(0);
    });

    it('a power-off empties plan 0 and deletes plan 1', () => {
        plans = {...legPlans([kaaa, abc, kbbb]), directTo: {from: {lat: 46.9, lon: 7.9}, legs: [xray]}};
        powerEvent(true);
        expect(planner().activePlanIndex).toBe(1); // Precondition: written at the power-on

        gates.sending = false;
        powerEvent(false);

        const p = planner();
        expect(identsOf(p.getFlightPlan(0))).toEqual([]);
        expect(p.hasFlightPlan(1)).toBe(false);
        expect(p.activePlanIndex).toBe(0);
    });

    it('writes nothing while disabled', () => {
        gates.disabled = true;

        sync.sync();
        powerEvent(true);

        expect(identsOf(planner().getFlightPlan(0))).toEqual([]);
        expect(content).not.toHaveBeenCalled();
    });

    it('writes nothing without writesGpsSimVars', () => {
        sync.sync();
        expect(identsOf(planner().getFlightPlan(0))).toEqual(['KAAA', 'ABC', 'KBBB']); // Precondition
        content.mockClear();
        gates.writes = false;

        // Not emptied by a power-off nor by sync() ...
        gates.sending = false;
        powerEvent(false);
        sync.sync();
        expect(identsOf(planner().getFlightPlan(0))).toEqual(['KAAA', 'ABC', 'KBBB']);

        // ... and not rewritten by a change, though the unit sends
        gates.sending = true;
        plans = legPlans([xray]);
        powerEvent(true);
        nav.state.activeWaypoint.fpl0.insertLeg(0, {wpt: xray, type: KLNLegType.USER});
        bus.getPublisher<ActiveWaypointChangedEvents>().pub('activeWaypointChanged', 0, false, false);

        expect(identsOf(planner().getFlightPlan(0))).toEqual(['KAAA', 'ABC', 'KBBB']);
        expect(content).not.toHaveBeenCalled();
    });
    // #594: a user waypoint moved on its page changes the repository's facility in place, which FPL 0 holds, and fires
    // no event of the plan; the planner's DF leg copied the position when it was written
    it('an update of a waypoint of plan 0 writes its new position (#594)', () => {
        sync.sync();
        expect(legPosition(0, 1)).toEqual([47.5, 8.9]); // Precondition
        plans = legPlans([kaaa, abcMoved, kbbb]);

        repositoryUpdate(abcMoved);

        expect(legPosition(0, 1)).toEqual([47.6, 9.0]);
    });

    it('an update of the Direct To target off the plan writes plan 1 (#594)', () => {
        const from = {lat: 46.9, lon: 7.9};
        plans = {...legPlans([kaaa, abc, kbbb]), directTo: {from, legs: [xray]}};
        sync.sync();
        expect(legPosition(1, 1)).toEqual([47.2, 8.7]); // Precondition
        const xrayMoved = intersection('XRAY', 47.3, 8.8);
        plans = {...legPlans([kaaa, abc, kbbb]), directTo: {from, legs: [xrayMoved]}};

        repositoryUpdate(xrayMoved);

        expect(legPosition(1, 1)).toEqual([47.3, 8.8]);
    });

    it('an update of a waypoint the planner does not hold writes nothing (#594)', () => {
        sync.sync();
        plans = legPlans([xray]);

        repositoryUpdate(intersection('ZZZ', 46, 7));

        expect(identsOf(planner().getFlightPlan(0))).toEqual(['KAAA', 'ABC', 'KBBB']);
    });

    it.each([
        ['without writesGpsSimVars', () => gates.writes = false],
        ['while the unit does not send', () => gates.sending = false],
        ['while disabled', () => gates.disabled = true],
    ])('an update writes nothing %s (#594)', (_name, gate) => {
        sync.sync();
        plans = legPlans([kaaa, abcMoved, kbbb]);
        gate();

        repositoryUpdate(abcMoved);

        expect(legPosition(0, 1)).toEqual([47.5, 8.9]);
    });

    it('an add or a removal in the repository writes nothing (#594)', () => {
        sync.sync();
        plans = legPlans([kaaa, abcMoved, kbbb]);

        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, {type: FacilityRepositorySyncType.Add, facs: [abcMoved]}, false, false);
        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, {type: FacilityRepositorySyncType.Remove, facs: [abcMoved.icaoStruct]}, false, false);

        expect(legPosition(0, 1)).toEqual([47.5, 8.9]);
    });
});
