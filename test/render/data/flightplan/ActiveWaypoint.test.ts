import {describe, expect, it, vi} from 'vitest';
import {FixTypeFlags, FlightPlanner, FlightPlannerOptions, LegTurnDirection} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {approachWorld, standardRoute} from '../../../harness/fixtures';
import {airport, intersection, vor} from '../../../harness/navdata/builders';
import {approach, Leg, withProcedures} from '../../../harness/navdata/procedures';
import {savedFlightplan} from '../../../harness/storage';
import {APR_ARM_SWITCH, NO_OBS, panelXml} from '../../../harness/panelXml';
import {activeIdent, fplIdents} from '../../../harness/readers';
import {bootOnStandardRoute} from '../../../harness/worldBoot';
import {Screen} from '../../../harness/render/screen';
import {courseDeg, pointBefore, pointFrom} from '../../../harness/flight/geo';
import {NavMode} from '../../../../kln90b/data/VolatileMemory';

const kaaa = airport('KAAA', 47.0, 8.0);
const abc = vor('ABC', 47.2, 8.0);
const kbbb = airport('KBBB', 47.4, 8.0);

describe('ActiveWaypoint on FPL 0', () => {
    it('flags navigation and drops the FROM waypoint when deleting leaves fewer than two legs (0031c11, d8edd70)', async () => {
        const unit = await bootUnit({
            facilities: [kaaa, kbbb], position: {lat: 47.2, lon: 8.0}, storage: savedFlightplan(0, [kaaa, kbbb]),
        });
        await settle(unit);
        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition: KBBB is active, KAAA is FROM
        expect(aw.getFromWpt()).not.toBeNull();

        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1); // KBBB
        await unit.panel.clr();
        await unit.panel.ent(); // DEL KBBB ?
        await unit.panel.cursor('L');
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.errors).toEqual([]);
        expect(aw.getActiveWpt()).toBeNull();
        expect(aw.getActiveFplIdx()).toBe(-1);
        expect(aw.isDctNavigation()).toBe(false);
        expect(aw.getFromWpt()).toBeNull();
        expect(unit.props.memory.fplPage.flightplans[0].getLegs()).toHaveLength(1);
        // The remaining leg is neither active nor FROM, so its row has no arrow (4-1: FPL 0 with one waypoint is flagged)
        expect(Screen.read().rows('L')[1]).toBe('  1:KAAA   ');
    });

    /** FPL 0 is KAAA, ABC, KBBB with ABC active; a Direct To KBBB is typed on the DIR page and confirmed */
    async function typedDirectToKbbb() {
        const unit = await bootOnStandardRoute({position: {lat: 47.1, lon: 8.0}});
        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition: ABC is active

        // The boot right page is SUP without a facility, so the DIR page opens blank (not prefilled with ABC)
        await unit.panel.directTo('KBBB');
        return unit;
    }

    // 3-28: a typed Direct To target that is in FPL 0 takes its place in the plan (4-10)
    it('directTo reads the target leg, not the previous active index (43d472b)', async () => {
        const unit = await typedDirectToKbbb();
        const aw = unit.props.memory.navPage.activeWaypoint;

        expect(unit.errors).toEqual([]);
        expect(activeIdent(unit)).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.isDctNavigation()).toBe(true);
        // What the pilot sees: back on NAV 2 and NAV 1, flying to KBBB. The arrow and the ident are asserted without the
        // Direct To symbol in front of them: its place is the #227 test below
        const screen = Screen.read();
        expect(screen.status().left).toBe('NAV 2');
        expect(screen.status().right).toBe('NAV 1');
        expect(screen.rows('R')[0].slice(5)).toBe('›KBBB ');
    });

    // 3-31, figure 3-97: the Direct To symbol stands directly in front of the waypoint. Until #227 the code padded it to five
    // cells, so the d stood in cell 0, away from its arrow. The passing test above is the sibling.
    it('directTo shows the Direct To symbol right before KBBB on NAV 1 (3-31, figure 3-97, #227)', async () => {
        await typedDirectToKbbb();

        expect(Screen.read().rows('R')[0]).toBe('    d›KBBB ');
    });

    /** The same plan with a direct-to KBBB from FPL 0 (DCT on the KBBB leg), then KBBB deleted from the plan */
    async function deletedDirectToTarget() {
        const unit = await bootOnStandardRoute({position: {lat: 47.1, lon: 8.0}});
        const aw = unit.props.memory.navPage.activeWaypoint;

        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 2); // KBBB
        await unit.panel.dct();
        await unit.panel.ent();
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: direct to the last leg
        expect(aw.isDctNavigation()).toBe(true);

        await unit.panel.cursor('L'); // 4-11 figure 4-42: the approval turns the cursor off
        await unit.panel.cursorTo('L', 'KBBB');
        await unit.panel.clr();
        await unit.panel.ent(); // DEL KBBB ?
        await vi.advanceTimersByTimeAsync(1000);
        return unit;
    }

    it('keeps a deleted direct-to target as a random direct-to (#67)', async () => {
        // 4-10 to 4-11: a Direct To waypoint is flown on its own, the plan only resumes after it
        const unit = await deletedDirectToTarget();
        const aw = unit.props.memory.navPage.activeWaypoint;

        expect(unit.errors).toEqual([]);
        expect(activeIdent(unit)).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(-1);
        expect(aw.isDctNavigation()).toBe(true);
        expect(unit.props.memory.fplPage.flightplans[0].getLegs()).toHaveLength(2);
        // What the pilot sees: the leg is gone from FPL 0, NAV 1 still flies to KBBB (the symbol in front of it is the
        // #227 test below)
        const screen = Screen.read();
        expect(screen.rows('L').slice(1, 4)).toEqual(['  1:KAAA   ', '  2:ABC    ', '  3:       ']);
        expect(screen.rows('R')[0].slice(5)).toBe('›KBBB ');
    });

    // #544: FPL 0 KAAA, ABC, KBBB, ABC with a direct-to the second ABC from FPL 0, then the second ABC deleted: the
    // direct-to moves to the first ABC, and NAV 1 keeps the Direct To symbol (checked in the KLN 89 trainer, 2026-11-27)
    async function directToSecondAbc() {
        const {kaaa, abc, kbbb} = standardRoute();
        const unit = await bootOnStandardRoute({position: {lat: 47.1, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb, abc])});
        const aw = unit.props.memory.navPage.activeWaypoint;
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 3); // The second ABC
        await unit.panel.dct();
        await unit.panel.ent();
        expect(aw.getActiveFplIdx()).toBe(3); // Precondition
        return {unit, aw};
    }

    it('moves a deleted direct-to target to the remaining copy of the waypoint (#544)', async () => {
        const {unit, aw} = await directToSecondAbc();

        unit.props.memory.fplPage.flightplans[0].deleteLeg(3);
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.isDctNavigation()).toBe(true);
        expect(Screen.read().rows('R')[0].slice(4)).toBe('d›ABC  ');
    });

    it('keeps the OBS course and the deviation when the copy moves in OBS mode (#544)', async () => {
        const {unit, aw} = await directToSecondAbc();
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        const nav = unit.props.memory.navPage;
        expect(nav.navmode).toBe(NavMode.ENR_OBS); // Precondition
        const obs = unit.props.modeController.getObsTrue();
        const xtk = nav.xtkToActive!;

        unit.props.memory.fplPage.flightplans[0].deleteLeg(3);
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.errors).toEqual([]);
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(unit.props.modeController.getObsTrue()).toBeCloseTo(obs, 3);
        expect(nav.xtkToActive!).toBeCloseTo(xtk, 2);
    });

    // 3-31, figure 3-97: the same symbol directly in front of KBBB after its leg was deleted (4-10 to 4-11). The passing
    // test above is the sibling.
    it('a deleted direct-to target shows the Direct To symbol right before KBBB on NAV 1 (3-31, figure 3-97, #227)', async () => {
        await deletedDirectToTarget();

        expect(Screen.read().rows('R')[0]).toBe('    d›KBBB ');
    });
});

// #555: a Direct To to a waypoint outside FPL 0 is linked to the copy of its target that an FPL 0 edit adds, wherever the
// edit puts it, in Leg and in OBS mode; an edit that adds another waypoint links nothing (checked in the KLN 89 trainer,
// 2026-11-30: a STAR load, hand inserts and appends, docs/kln89-trainer-record.md). 4-10, 4-11: a Direct To to a
// waypoint of FPL 0 resumes the plan after it
describe('a Direct To outside FPL 0 whose target an edit adds to the plan (4-10, #555)', () => {
    const xyz = vor('XYZ', 47.6, 8.6);
    const qrs = vor('QRS', 47.3, 8.3);

    /** FPL 0 KAAA, ABC, KBBB with ABC active, then a Direct To XYZ, which is in no plan */
    async function directToXyzOutsidePlan(storage: Record<string, unknown> = {}) {
        const unit = await bootOnStandardRoute({position: {lat: 47.1, lon: 8.0}, facilities: [xyz, qrs], storage});
        const aw = unit.props.memory.navPage.activeWaypoint;
        await unit.panel.directTo('XYZ');
        await vi.advanceTimersByTimeAsync(1000);
        expect(aw.getActiveFplIdx()).toBe(-1); // Precondition: outside FPL 0
        expect(aw.isDctNavigation()).toBe(true);
        return {unit, aw};
    }

    /** Inserts `ident` on FPL 0 in front of the waypoint `before`, or appends it behind the last waypoint for null */
    async function insertByHand(unit: HeadlessUnit, before: string | null, ident: string) {
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        if (before === null) {
            await unit.panel.cursorTo('L', 'KBBB');
            await unit.panel.outer('L', 1); // the blank row behind the last waypoint
        } else {
            await unit.panel.cursorTo('L', before);
        }
        await unit.panel.enterIdent('L', ident);
        await unit.panel.ent(); // the waypoint page
        await unit.panel.ent(); // approved
        await unit.panel.cursor('L');
        await vi.advanceTimersByTimeAsync(2000);
    }

    it('links to the copy inserted by hand in the middle of FPL 0 (#555)', async () => {
        const {unit, aw} = await directToXyzOutsidePlan();
        const from = aw.getFromWpt()!;
        expect(from.lat).toBeCloseTo(47.1, 4); // Precondition: the Direct To starts at the boot position
        expect(from.lon).toBeCloseTo(8.0, 4);
        // The aircraft moves off the direct path before the edit, so that a path laid again from the present position
        // would differ from the kept one
        await moveAircraft(unit, {lat: 47.1, lon: 8.4}, {groundspeedKt: 120});
        const nav = unit.props.memory.navPage;
        const xtk = nav.xtkToActive!;
        expect(Math.abs(xtk)).toBeGreaterThan(5); // Precondition: well off the direct path

        await insertByHand(unit, 'KBBB', 'XYZ');

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit)).toEqual(['KAAA', 'ABC', 'XYZ', 'KBBB']); // Precondition
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.isDctNavigation()).toBe(true);
        expect(activeIdent(unit)).toBe('XYZ');
        expect(aw.getFromWpt()!.lat).toBeCloseTo(47.1, 4); // the from point is kept (the design's call)
        expect(aw.getFromWpt()!.lon).toBeCloseTo(8.0, 4);
        expect(nav.xtkToActive!).toBeCloseTo(xtk, 2); // and so is the path
        const screen = Screen.read();
        expect(screen.rows('R')[0]).toBe('    d›XYZ  '); // NAV 1 keeps the Direct To symbol
        expect(screen.rows('L').slice(1, 5)).toEqual(['  1:KAAA   ', '  2:ABC    ', '› 3:XYZ    ', '  4:KBBB   ']);
    });

    it('links to the copy appended at the end of FPL 0 (#555)', async () => {
        const {unit, aw} = await directToXyzOutsidePlan();

        await insertByHand(unit, null, 'XYZ');

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit)).toEqual(['KAAA', 'ABC', 'KBBB', 'XYZ']); // Precondition
        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.isDctNavigation()).toBe(true);
    });

    it('stays outside the plan when the edit adds another waypoint (#555, the trainer control run)', async () => {
        const {unit, aw} = await directToXyzOutsidePlan();

        await insertByHand(unit, 'KBBB', 'QRS');

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit)).toEqual(['KAAA', 'ABC', 'QRS', 'KBBB']); // Precondition
        expect(aw.getActiveFplIdx()).toBe(-1);
        expect(activeIdent(unit)).toBe('XYZ');
        expect(aw.isDctNavigation()).toBe(true);
    });

    it('stays on its copy when a second copy is inserted in front of it (#555)', async () => {
        const {unit, aw} = await directToXyzOutsidePlan();
        await insertByHand(unit, 'KBBB', 'XYZ');
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: linked

        await insertByHand(unit, 'ABC', 'XYZ');

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit)).toEqual(['KAAA', 'XYZ', 'ABC', 'XYZ', 'KBBB']); // Precondition
        expect(aw.getActiveFplIdx()).toBe(3); // the arrow follows its copy, not the new first copy
        expect(aw.isDctNavigation()).toBe(true);
    });

    it('links the OBS waypoint and keeps the course, and Leg mode then goes on to the plan copy (#555, #495)', async () => {
        const {unit, aw} = await directToXyzOutsidePlan();
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        const nav = unit.props.memory.navPage;
        expect(nav.navmode).toBe(NavMode.ENR_OBS); // Precondition
        const obs = unit.props.modeController.getObsTrue();
        // Off the course line before the edit, so that a course line laid again through the present position would show
        await moveAircraft(unit, {lat: 47.1, lon: 8.4}, {groundspeedKt: 120});
        const xtk = nav.xtkToActive!;
        expect(Math.abs(xtk)).toBeGreaterThan(5); // Precondition

        await insertByHand(unit, 'KBBB', 'XYZ');

        expect(unit.errors).toEqual([]);
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(unit.props.modeController.getObsTrue()).toBeCloseTo(obs, 3);
        expect(nav.xtkToActive!).toBeCloseTo(xtk, 2); // the course line and the deviation are kept

        // 5-36: back to Leg on MOD 1
        await unit.panel.selectPage('L', 'MOD 1');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.errors).toEqual([]);
        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(activeIdent(unit)).toBe('XYZ');
        expect(Screen.read().rows('R')[0]).toBe('     ›XYZ  '); // #495: no Direct To symbol in front of the arrow
    });

    it('links the OBS waypoint when USE? brings it into FPL 0 (#555, #503)', async () => {
        const {kaaa, kbbb} = standardRoute();
        const {unit, aw} = await directToXyzOutsidePlan(savedFlightplan(1, [kaaa, xyz, kbbb]));
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS); // Precondition
        const obs = unit.props.modeController.getObsTrue();

        // FPL 1 USE? (4-4): FPL 0 is replaced, and in OBS mode the active waypoint stays (#503)
        const fpls = unit.props.memory.fplPage.flightplans;
        fpls[0].load(fpls[1]);
        unit.props.modeController.onFpl0Replaced();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit)).toEqual(['KAAA', 'XYZ', 'KBBB']); // Precondition
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(unit.props.modeController.getObsTrue()).toBeCloseTo(obs, 3);
    });

    it('links when an approach load adds the target airport (#555, #536)', async () => {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(40), storage: savedFlightplan(0, [w.enraa]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        const aw = unit.props.memory.navPage.activeWaypoint;
        await unit.panel.directTo('KPRC');
        await vi.advanceTimersByTimeAsync(1000);
        expect(aw.getActiveFplIdx()).toBe(-1); // Precondition: outside FPL 0

        await unit.panel.selectPage('R', 'APT 8'); // KPRC, the nearest airport
        await unit.panel.cursor('R');
        await unit.panel.ent(); // RNAV 18
        await unit.panel.ent(); // LOAD IN FPL
        expect(Screen.read().rows('R').slice(2, 4)).toEqual(['TO ADD KPRC', 'AND APPR TO']); // Precondition (6-4 step 7)
        await unit.panel.ent(); // APPROVE?
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.errors).toEqual([]);
        const kprcIdx = fplIdents(unit).indexOf('KPRC');
        expect(kprcIdx).toBeGreaterThan(0); // Precondition: the load added KPRC
        expect(aw.getActiveFplIdx()).toBe(kprcIdx);
        expect(aw.isDctNavigation()).toBe(true);
    });
});

describe('OBS mode on a flight plan with the same waypoint twice (3415417, #67)', () => {
    // The default ObsSource 1 would take the course from Nav OBS:1 and never reach the fallback line of the fix
    const OBS_SOURCE_OFF = panelXml(NO_OBS);

    async function enterObsOnDuplicatedPlan() {
        // Five NM west of KAAA, so the bearing to KAAA is about 090
        const position = pointFrom(kaaa, 270, 5);
        const unit = await bootUnit({
            facilities: [kaaa], position, panelXml: OBS_SOURCE_OFF,
            storage: savedFlightplan(0, [kaaa, kaaa]),
        });
        await settle(unit);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(3000);
        return {unit, position};
    }

    // 5-36: switching to OBS keeps the active waypoint. Before the fix the unit used a desired track that does not exist
    // when TO and FROM are the same waypoint. No exception shows (the OBS course stays blank and the deviation is the
    // whole distance), so the assertions are on the state and the screen, not on unit.errors alone.
    it('enters OBS with a defined course and zero deviation, the waypoint stays active (#67)', async () => {
        const {unit} = await enterObsOnDuplicatedPlan();
        const nav = unit.props.memory.navPage;

        expect(nav.navmode).toBe(NavMode.ENR_OBS);
        expect(activeIdent(unit)).toBe('KAAA');
        expect(Number.isFinite(unit.props.modeController.getObsMag())).toBe(true);
        // The aircraft stands on the OBS course, which is the bearing to the waypoint, so only rounding remains
        expect(Math.abs(nav.xtkToActive!)).toBeLessThan(0.01);
        // Under the break the OBS course on the left half is blank (OBS:°)
        expect(Screen.read().rows('L')[3]).toMatch(/^OBS:\d{3}°/);
        expect(unit.errors).toEqual([]);
    });

    // The Pilot's Guide does not say which course OBS takes when the plan has no desired track. The unit takes the
    // bearing to the waypoint, which leaves the deviation at zero (under the break it is the 5 NM to the waypoint).
    it('takes the bearing to the waypoint as the OBS course (characterization, #67)', async () => {
        const {unit, position} = await enterObsOnDuplicatedPlan();

        expect(Math.abs(unit.props.memory.navPage.xtkToActive!)).toBeLessThan(0.05);
        expect(Math.abs(unit.props.modeController.getObsMag() - courseDeg(position, kaaa))).toBeLessThan(0.5);
        expect(Screen.read().rows('L')[3]).toBe('OBS:090°   ');
    });

    // #426: with the aircraft exactly on the waypoint there is no bearing to it either, so OBS keeps the course the unit
    // holds; before, the course became NaN, which a knob click could not recover. The course held is set in memory, as
    // from an earlier OBS session: setting it on the unit in LEG mode would lay it as a direct-to
    it('keeps the course it holds with the aircraft exactly on the waypoint (#426)', async () => {
        const unit = await bootUnit({
            facilities: [kaaa], position: {lat: kaaa.lat, lon: kaaa.lon}, panelXml: OBS_SOURCE_OFF,
            storage: savedFlightplan(0, [kaaa, kaaa]),
        });
        await settle(unit);
        const nav = unit.props.memory.navPage;
        nav.obsTrue = 123;

        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(3000);

        expect(nav.navmode).toBe(NavMode.ENR_OBS);
        expect(activeIdent(unit)).toBe('KAAA');
        expect(unit.props.modeController.getObsTrue()).toBe(123);
        expect(unit.errors).toEqual([]);
    });
});

describe('sequencing after a direct-to to a waypoint of FPL 0 (748151c, #70)', () => {
    async function directToAbc() {
        // The final course KAAA - ABC is about 51.0 degrees
        const {kaaa: stdKaaa, abc: stdAbc, kbbb: stdKbbb} = standardRoute();
        const position = pointBefore(stdKaaa, stdAbc, 5);
        const unit = await bootUnit({
            facilities: [stdKaaa, stdAbc, stdKbbb], position,
            storage: savedFlightplan(0, [stdKaaa, stdAbc, stdKbbb]),
        });
        await settle(unit);
        const aw = unit.props.memory.navPage.activeWaypoint;
        await unit.panel.selectPage('R', 'CTR 1'); // So DCT pre-fills the active waypoint (3-27) instead of opening blank
        await unit.panel.dct();
        await unit.panel.ent();
        // Preconditions of the bug: the direct-to makes the SDK planner leave plan 0 for its own direct-to plan
        expect(aw.isDctNavigation()).toBe(true);
        expect(aw.getActiveFplIdx()).toBe(1);
        // The SDK keeps one planner per id and ignores the options of a later call, so this is the unit's own planner
        const planner = FlightPlanner.getPlanner('kln90b', unit.core.bus, {} as FlightPlannerOptions);
        expect(planner.activePlanIndex).toBe(1);
        expect(planner.hasFlightPlan(1)).toBe(true);
        return {unit, aw, planner};
    }

    // 4-10: a direct-to to a waypoint of FPL 0 resumes the plan when the waypoint is reached.
    // 748151c published activeWaypointChanged before the leg data was set, which threw here after a direct-to.
    it('sequences to the next leg of FPL 0 without an error (#70)', async () => {
        const {unit, aw} = await directToAbc();

        expect(() => aw.sequenceToNextWaypoint()).not.toThrow();

        expect(activeIdent(unit)).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.isDctNavigation()).toBe(false); // 4-10: the plan is resumed
    });

    // Public contract (CLAUDE.md, the SDK FlightPlanner id "kln90b" mirrored from FPL 0): the planner follows the sequence.
    // Deleting the publish does not throw, the planner just stays on the direct-to plan.
    it('mirrors the sequence in the SDK flight planner (#70)', async () => {
        const {aw, planner} = await directToAbc();

        aw.sequenceToNextWaypoint();

        expect(planner.activePlanIndex).toBe(0);
        expect(planner.hasFlightPlan(1)).toBe(false);
        expect(planner.getFlightPlan(0).activeLateralLeg).toBe(2);
        expect(planner.getFlightPlan(0).getLeg(2).leg.fixIcaoStruct.ident).toBe('KBBB');
        // The direct-to of the planner is cleared; a stale one is the symptom of #70
        expect(planner.getFlightPlan(0).directToData).toEqual({segmentIndex: -1, segmentLegIndex: -1});
    });
});

// 42099f3: ActiveWaypoint.findClosestLegIdx picks the leg of FPL 0 that is closest to the aircraft when a plan becomes
// active. The Pilot's Guide has no page for how the unit picks the leg after a load, so this pins what the unit does
// (characterization): it takes the leg whose segment, between its two waypoints, is closest.
describe('the active leg after loading an approach with a missed approach to its FAF (characterization, #41, 42099f3)', () => {
    /**
     * VOR 36 of KDST: the VOR VVV is the FAF 5 NM south of the MAP and the missed approach holding point. IFAAA is the IF
     * 10 NM from VVV on bearing 210, so the leg IFAAA - VVV (course 030) is not on the final course. The aircraft is 2 NM
     * before VVV on that leg and 1 NM to the right of it.
     */
    async function loadVorApproachAbeamFinal() {
        const kdst = airport('KDST', 47.0, 8.0);
        const mapaa = intersection('MAPAA', 47.0, 8.0);
        const vvvPos = pointFrom(mapaa, 180, 5);
        const vvv = vor('VVV', vvvPos.lat, vvvPos.lon);
        const ifPos = pointFrom(vvv, 210, 10);
        const ifaaa = intersection('IFAAA', ifPos.lat, ifPos.lon);
        const enrPos = pointFrom(ifaaa, 240, 30);
        const enraa = intersection('ENRAA', enrPos.lat, enrPos.lon);
        const apt = withProcedures(kdst, {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_VOR, runway: '36',
                transitions: [{name: 'IFAAA', legs: [Leg.IF(ifaaa, FixTypeFlags.IAF)]}],
                final: [Leg.IF(ifaaa), Leg.TF(vvv, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
                missed: [Leg.DF(vvv), Leg.HM(vvv, 0, LegTurnDirection.Right, FixTypeFlags.MAHP)],
            })],
        });
        const position = pointFrom(pointFrom(vvv, 210, 2), 120, 1);
        const unit = await bootUnit({
            facilities: [apt, vvv, ifaaa, enraa, mapaa], position, storage: savedFlightplan(0, [enraa, apt]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await vi.advanceTimersByTimeAsync(2000);
        return unit;
    }

    it('activates the leg to the FAF, not the missed approach leg back to the VOR (#41)', async () => {
        const unit = await loadVorApproachAbeamFinal();
        const idents = fplIdents(unit);
        const aw = unit.props.memory.navPage.activeWaypoint;

        expect(idents).toEqual(['ENRAA', 'IFAAA', 'VVV', 'MAPAA', 'VVV', 'KDST']); // Precondition
        expect(unit.errors).toEqual([]);
        // By hand (flat earth): the aircraft is 0.13 NM west of the final course and 2.23 NM south of VVV, beyond it. Its
        // closest point on the circle of the legs VVV - MAPAA and MAPAA - VVV is not between their waypoints, so those
        // legs count by the distance to their nearer end, VVV for both (2.23 NM, #554). The leg IFAAA - VVV passes 1.0 NM away,
        // its closest point is between its waypoints, and it wins. Without the between check the legs on the final course
        // count 0.13 NM (index 3 wins); the old rule of 42099f3 gives index 4.
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(activeIdent(unit)).toBe('VVV');
    });
});
