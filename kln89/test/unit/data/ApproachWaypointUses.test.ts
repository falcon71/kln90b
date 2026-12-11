import {describe, expect, it} from 'vitest';
import {EventBus, Facility, GeoPoint} from '@microsoft/msfs-sdk';
import {Flightplan, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {SidStar} from '@klncore/data/navdata/SidStar';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {approachWorld, setApproach} from '../../harness/approaches';
import {testDatabase} from '../../harness/navdata';
import {PageProps} from '../../../src/pages/Page';
import {KLN89B_FLIGHTPLAN_SIZES} from '../../../src/data/flightplan/KLN89BFlightplanSizes';
import {KLN89B_PROCEDURE_NAMES} from '../../../src/data/navdata/ApproachTexts';
import {approachWaypointUses} from '../../../src/data/ApproachWaypointUses';

// The uses of a waypoint by FPL 0's approach, which the page that asks how an approach fix is used offers (KLN 89 3-33
// note; the KLN 89 trainer, 2026-12-10, report-session-19a-approaches.md, section 1; design of session 19a, section 9.2).
// The approaches are converted by the core's SidStar as the unit converts them, from the approach world of the trainer's
// Chicago geography

/** FPL 0 with the en route waypoints given, and the props setApproach needs: the plan and a converter near KUGN */
function plan(enRoute: Facility[]) {
    const world = approachWorld();
    const sidstar = new SidStar(new MemoryFacilityClient([...testDatabase(), ...world.facilities]) as any,
        {coords: new GeoPoint(42.3, -87.9)} as any, KLN89B_PROCEDURE_NAMES);
    const fpl0 = new Flightplan(0, enRoute.map(wpt => ({wpt, type: KLNLegType.USER})), new EventBus(), KLN89B_FLIGHTPLAN_SIZES);
    const props = {sidstar, memory: {flightplans: [fpl0]}} as unknown as PageProps;
    return {world, fpl0, props};
}

/** The idents of FPL 0, for the indices the expectations name */
function idents(fpl0: Flightplan): string[] {
    return fpl0.getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

describe('approachWaypointUses (the trainer, 2026-12-10, section 1)', () => {
    it('UG of KUGN NDB 23 is its IAF, its FAF and its MAHP, each with the index of its copy', async () => {
        const {world, fpl0, props} = plan([]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG');
        expect(idents(fpl0)).toEqual(['UG', 'UG', 'RW23', 'UG']);
        expect(approachWaypointUses(fpl0, world.ug)).toEqual([
            {label: 'IAF', fplIdx: 0},
            {label: 'FAF', fplIdx: 1},
            {label: 'MAHP', fplIdx: 3},
        ]);
    });

    it('UG also en route after the approach adds En Route last, with the index of the en route copy', async () => {
        const {world, fpl0, props} = plan([]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG');
        fpl0.insertLeg(4, {wpt: world.ug, type: KLNLegType.USER});
        expect(approachWaypointUses(fpl0, world.ug)).toEqual([
            {label: 'IAF', fplIdx: 0},
            {label: 'FAF', fplIdx: 1},
            {label: 'MAHP', fplIdx: 3},
            {label: 'En Route', fplIdx: 4},
        ]);
    });

    it('BAE of KMKE NDB 01L is its MAHP only: one use', async () => {
        const {world, fpl0, props} = plan([]);
        await setApproach(props, world.kmke, 'NDB 01L', 'MK');
        expect(idents(fpl0)).toEqual(['MK', 'MK', 'RW01L', 'BAE']);
        expect(approachWaypointUses(fpl0, world.bae)).toEqual([{label: 'MAHP', fplIdx: 3}]);
    });

    it('MK with no approach in FPL 0 has no use', () => {
        const {world, fpl0} = plan([]);
        expect(approachWaypointUses(fpl0, world.mk)).toEqual([]);
    });
});

describe('approachWaypointUses: the calls of the design (design of session 19a, section 9.2)', () => {
    it('an en route copy in front of the approach is En Route too, still listed last', async () => {
        const {world, fpl0, props} = plan([approachWorld().ug]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        expect(approachWaypointUses(fpl0, world.ug).map(use => [use.label, use.fplIdx])).toEqual([
            ['IAF', 1], ['FAF', 2], ['MAHP', 4], ['En Route', 0],
        ]);
    });

    it('UG twice en route: En Route names the first en route copy', async () => {
        const {world, fpl0, props} = plan([approachWorld().ug]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        fpl0.insertLeg(5, {wpt: world.ug, type: KLNLegType.USER});
        expect(idents(fpl0)).toEqual(['UG', 'UG', 'UG', 'RW23', 'UG', 'UG']);
        expect(approachWaypointUses(fpl0, world.ug).map(use => [use.label, use.fplIdx])).toEqual([
            ['IAF', 1], ['FAF', 2], ['MAHP', 4], ['En Route', 0],
        ]);
    });

    it('the runway fix RW23 is the MAP (a characterization: the trainer could not type RW23)', async () => {
        const {world, fpl0, props} = plan([]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG');
        expect(approachWaypointUses(fpl0, world.rw23)).toEqual([{label: 'MAP', fplIdx: 2}]);
    });

    it('MK en route only, with no approach, has no use', () => {
        const {world, fpl0} = plan([approachWorld().mk]);
        expect(approachWaypointUses(fpl0, world.mk)).toEqual([]);
    });

    it('a fix the approach does not use has no use, also when FPL 0 holds it en route', async () => {
        const {world, fpl0, props} = plan([testDatabase().find(f => f.icaoStruct.ident === 'BAE')!]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG');
        expect(approachWaypointUses(fpl0, world.bae)).toEqual([]);
        expect(approachWaypointUses(fpl0, world.mk)).toEqual([]);
    });
});

// The SID and STAR copies are uses of their own: the labels are the program's table (0x60EE0 to 0x60F1F, design of
// session 20, section 9.1), their place after the approach's uses and before En Route is a call of the design (no
// trainer reading shows it)
describe('approachWaypointUses: a SID\'s and a STAR\'s copy (a call of the design, design of session 20, section 9.1)', () => {
    /** KMKE NDB 01L in FPL 0, whose IAF and FAF are MK, with the legs given in front of it */
    async function kmkePlan(front: { wpt: Facility, type: KLNLegType.SID | KLNLegType.STAR }[]) {
        const {world, fpl0, props} = plan([]);
        await setApproach(props, world.kmke, 'NDB 01L', 'MK');
        front.forEach((leg, i) => fpl0.insertLeg(i, leg));
        return {world, fpl0};
    }

    it('a STAR ending at the approach\'s IAF: IAF, FAF and STAR, with the index of the STAR copy', async () => {
        const {world, fpl0} = await kmkePlan([{wpt: approachWorld().mk, type: KLNLegType.STAR}]);
        expect(idents(fpl0)).toEqual(['MK', 'MK', 'MK', 'RW01L', 'BAE']);
        expect(approachWaypointUses(fpl0, world.mk).map(use => [use.label, use.fplIdx])).toEqual([
            ['IAF', 1], ['FAF', 2], ['STAR', 0],
        ]);
    });

    it('a SID copy is SID, listed before STAR; each type names its first copy', async () => {
        const mk = approachWorld().mk;
        const {world, fpl0} = await kmkePlan([
            {wpt: mk, type: KLNLegType.SID}, {wpt: mk, type: KLNLegType.SID},
            {wpt: mk, type: KLNLegType.STAR}, {wpt: mk, type: KLNLegType.STAR},
        ]);
        expect(approachWaypointUses(fpl0, world.mk).map(use => [use.label, use.fplIdx])).toEqual([
            ['IAF', 4], ['FAF', 5], ['SID', 0], ['STAR', 2],
        ]);
    });

    it('an en route copy after the STAR: IAF, FAF, STAR and En Route last', async () => {
        const {world, fpl0} = await kmkePlan([{wpt: approachWorld().mk, type: KLNLegType.STAR}]);
        fpl0.insertLeg(5, {wpt: world.mk, type: KLNLegType.USER});
        expect(approachWaypointUses(fpl0, world.mk).map(use => [use.label, use.fplIdx])).toEqual([
            ['IAF', 1], ['FAF', 2], ['STAR', 0], ['En Route', 5],
        ]);
    });

    it('a STAR fix the approach does not use has no use', async () => {
        const {world, fpl0} = await kmkePlan([{wpt: approachWorld().ug, type: KLNLegType.STAR}]);
        expect(approachWaypointUses(fpl0, world.ug)).toEqual([]);
    });

    it('a SID or STAR copy of another fix is no use of MK', async () => {
        const world = approachWorld();
        const {fpl0} = await kmkePlan([{wpt: world.ug, type: KLNLegType.SID}, {wpt: world.ug, type: KLNLegType.STAR}]);
        expect(approachWaypointUses(fpl0, world.mk).map(use => [use.label, use.fplIdx])).toEqual([['IAF', 2], ['FAF', 3]]);
    });

    it('a STAR copy with no approach in FPL 0 has no use (the trigger is the approach)', () => {
        const {world, fpl0} = plan([]);
        fpl0.insertLeg(0, {wpt: world.mk, type: KLNLegType.STAR});
        expect(approachWaypointUses(fpl0, world.mk)).toEqual([]);
    });
});
