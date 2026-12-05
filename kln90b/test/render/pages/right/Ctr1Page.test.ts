import {describe, expect, it, vi} from 'vitest';
import {BoundaryType, Facility, FacilityType, FixTypeFlags, ICAO, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, settle} from '../../../harness/boot';
import {centerWorld} from '../../../harness/fixtures';
import {courseDeg} from '../../../harness/flight/geo';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {airspace} from '../../../harness/navdata/airspaces';
import {approach, Leg, withProcedures} from '../../../harness/navdata/procedures';
import {APR_ARM_SWITCH, panelXml} from '../../../harness/panelXml';
import {KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {CtrState} from '../../../../src/data/VolatileMemory';
import {savedFlightplan} from '../../../harness/storage';
import {Screen} from '../../../harness/render/screen';
import {fplIdents, userWaypoints} from '../../../harness/readers';
import {KLNFacilityRepository} from '../../../../src/data/navdata/KLNFacilityRepository';
import {MAX_USER_WAYPOINTS} from '../../../../src/settings/KLN90BUserWaypoints';

type CenterWorld = ReturnType<typeof centerWorld>;

const right = () => Screen.read().rows('R');

/** Boots with `plan` stored as FPL 1 (and `extra` facilities), FPL 1 on the left and CTR 1 on the right */
async function onCtr1(plan: (w: CenterWorld) => Facility[], extra: Facility[] = []) {
    const w = centerWorld();
    const unit = await bootUnit({
        facilities: [w.kaaa, w.kbbb, w.kccc, w.bgd, w.gck, ...extra],
        position: {lat: 39.0, lon: -100.0}, magvar: 0, airspaces: w.centers,
        storage: savedFlightplan(1, plan(w)),
    });
    await settle(unit);
    await unit.panel.selectPage('L', 'FPL 1');
    await unit.panel.selectPage('R', 'CTR 1');
    return unit;
}

/** ENT on CTR 1 and the time the route search needs (the boundary session builds its shapes on animation frames) */
async function ent(unit: HeadlessUnit) {
    await unit.panel.ent();
    await vi.advanceTimersByTimeAsync(3000);
}

describe('CTR 1 page, no new Center waypoint (#508)', () => {
    // A plan that stays inside one Center: KAAA to FA00 (41 N) crosses no boundary. The guide shows no count of 0; the
    // trainer shows NO NEW CTR WPTS FOUND, in column 0 like the other CTR texts, when nothing is new (the maintainer,
    // AVsoftech KLN 90B trainer, 2026-11-29), and ENT then does nothing. The right half only: the status line's ent keeps
    // the flashing inverse of the msg before it, which is the status line's business
    it('shows NO NEW CTR WPTS FOUND for a plan inside one Center (#508)', async () => {
        const fa00 = intersection('FA00', 41.0, -100.0);
        const unit = await onCtr1(w => [w.kaaa, fa00], [fa00]);
        await ent(unit);

        const s = Screen.read();
        expect(s.rows('R')).toEqual(NONE_NEW);
        expect(s.maskRows('R')).toEqual(Array(6).fill('...........'));
        await ent(unit);
        expect(right()).toEqual(NONE_NEW);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'FA00']);
    });
});

describe('CTR 1 page, the radial of a new waypoint (characterization)', () => {
    // CTR 1 is a 90B page without a counterpart in the KLN 89 trainer: the radial of a new waypoint is measured at its
    // reference VOR like the NAV 2 radial (#339, checked in the KLN 89 trainer, 2026-10-12, on NAV 2). The VOR OFF lies
    // 14 NM from the crossing at 42.75 N on the meridian and is not on it, so the initial bearing at the VOR and the final
    // one at the crossing differ by about 0.2 degrees (BGD is due north of the crossing, where both agree). The radial
    // is stored true
    it('characterization: stores the radial measured at the reference VOR (#339)', async () => {
        const off = vor('OFF', 42.85, -99.7);
        const unit = await onCtr1(w => [w.kaaa, w.kbbb], [off]);
        await ent(unit);

        const created = userWaypoints(unit, FacilityType.USR).filter(f => f.icaoStruct.ident === 'OFF00') as unknown as { lat: number, lon: number, reference1Radial: number }[];
        expect(created).toHaveLength(1);
        expect(created[0].reference1Radial).toBeCloseTo(courseDeg(off, created[0]), 2);
    });
});

describe('CTR 1 page, a plan of one waypoint (characterization)', () => {
    // The guide does not say what CTR 1 does beside a plan with a single waypoint, which has no leg to cross a Center
    // boundary on. The code does not compute: ENT is accepted and nothing changes, the page keeps offering the
    // computation
    it('keeps offering the computation after ENT for a plan of one waypoint (characterization)', async () => {
        const unit = await onCtr1(w => [w.kaaa]);
        await ent(unit);

        expect(right()).toEqual(['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           ']);
        expect(unit.errors).toEqual([]);
    });
});

describe('CTR 1 page (5-25 to 5-27)', () => {
    // 5-25, figure 5-89: without a flight plan page on the left, CTR 1 asks for one on rows 1 to 4
    it('asks for a flight plan page on the left (5-25, figure 5-89)', async () => {
        const unit = await bootUnit({magvar: 0});
        await unit.panel.selectPage('R', 'CTR 1');

        expect(right()).toEqual(['           ', 'DISPLAY    ', 'DESIRED    ', 'FPL ON     ', 'LEFT PAGE  ', '           ']);
    });

    // 5-25, figure 5-90: with a flight plan page on the left, CTR 1 offers the computation on rows 2 to 4, and the status
    // line shows ent
    it('offers the computation with a flight plan page on the left (5-25, figure 5-90)', async () => {
        await onCtr1(w => [w.kaaa, w.kbbb, w.kccc]);
        await vi.advanceTimersByTimeAsync(250); // the status line ticks before the page has seen the plan page once

        expect(right()).toEqual(['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           ']);
        expect(Screen.read().status().mode).toBe('enr-leg ent');
    });

    // 5-25, figure 5-91: after ENT the page shows how many Center waypoints were computed in the top row, and offers the
    // insertion on rows 2 to 4. KAAA to KCCC crosses FW to ABQ at 42.75 N and ABQ to DEN at 47.75 N
    it('shows the number of computed Center waypoints (5-25, figure 5-91)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb, w.kccc]);
        await ent(unit);

        expect(right()).toEqual([' 2 NEW WPTS', '           ', 'PRESS ENT  ', 'TO INSERT  ', 'INTO FPL   ', '           ']);
    });

    // Figure 5-96 shows one new waypoint as 1 NEW WPT, without the plural S. KAAA to KBBB crosses one boundary. The
    // passing siblings are the test above (the page and its count for two waypoints) and the naming test below (it
    // computes this same plan and holds that it yields exactly one waypoint, BGD01)
    it('shows one computed Center waypoint as 1 NEW WPT (5-27, figure 5-96) (#300)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        await ent(unit);

        expect(right()).toEqual([' 1 NEW WPT ', '           ', 'PRESS ENT  ', 'TO INSERT  ', 'INTO FPL   ', '           ']);
    });

    // 5-26, figure 5-93: a second ENT inserts the Center waypoints into the plan on the left in route order, and CTR 1
    // reports CTR WPT INSERTION COMPLETE on rows 2 to 4
    it('inserts the Center waypoints into the plan in route order (5-26, figure 5-93)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb, w.kccc]);
        await ent(unit);
        await ent(unit);

        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD00', 'KBBB', 'GCK00', 'KCCC']);
        expect(Screen.read().rows('L').slice(1, 6)).toEqual(['  1:KAAA   ', '  2:BGD00  ', '  3:KBBB   ', '  4:GCK00  ', '  5:KCCC   ']);
        expect(right()).toEqual(['           ', '           ', 'CTR WPT    ', 'INSERTION  ', 'COMPLETE   ', '           ']);
        expect(unit.errors).toEqual([]);
    });

    // 5-25 step 2: the plan on the left may be the active flight plan, FPL 0
    it('inserts the Center waypoints into the active flight plan FPL 0 (5-25)', async () => {
        const w = centerWorld();
        const unit = await bootUnit({
            facilities: [w.kaaa, w.kbbb, w.kccc, w.bgd, w.gck],
            position: {lat: 39.0, lon: -100.0}, magvar: 0, airspaces: w.centers,
            storage: savedFlightplan(0, [w.kaaa, w.kbbb, w.kccc]),
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'CTR 1');
        await ent(unit);
        await ent(unit);

        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'BGD00', 'KBBB', 'GCK00', 'KCCC']);
        expect(unit.errors).toEqual([]);
    });

    // 5-25: the identifier is the nearest VOR's followed by the first two-digit number that is still free. A database
    // intersection BGD00 far away takes 00, so the crossing near BGD becomes BGD01
    it('names the waypoint after the nearest VOR with the first free two-digit number (5-25)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb], [intersection('BGD00', 30.0, -80.0)]);
        await ent(unit);
        await ent(unit);

        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD01', 'KBBB']);
    });

    // 5-26: leaving the flight plan page on the left and returning to it reverts CTR 1 to the format of figure 5-90
    it('reverts to PRESS ENT TO COMPUTE when the plan page is left and selected again (5-26)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb, w.kccc]);
        await ent(unit);
        expect(right()[0]).toBe(' 2 NEW WPTS'); // Precondition: computed

        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('L', 'FPL 1');

        expect(right()).toEqual(['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           ']);
    });

    // 5-26: the Center waypoints are user waypoints of the supplemental kind, and those in a flight plan are listed on
    // OTH 3, with the type letter S and the plan number (5-20)
    it('lists the inserted Center waypoints on OTH 3 as supplemental waypoints (5-26, 5-20)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb, w.kccc]);
        await ent(unit);
        await ent(unit);
        await unit.panel.selectPage('L', 'OTH 3');

        expect(Screen.read().rows('L').slice(1, 3)).toEqual(['BGD00 S   1', 'GCK00 S   1']);
    });
});

/**
 * KAAA to KBBB, the one crossing computed and inserted as BGD00, then KCCC added at the end of FPL 1 with the knobs, and
 * the plan page left and selected again so that CTR 1 offers a new computation (5-26)
 */
async function extendedAfterInsertion() {
    const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
    await ent(unit);
    await ent(unit);
    await unit.panel.cursor('L');
    await unit.panel.outer('L', 5); // USE?, INVRT?, the three waypoints, then the blank entry after KBBB
    expect(unit.panel.focused('L').text).toBe('     '); // Precondition: the cursor is on the blank entry
    await unit.panel.enterIdent('L', 'KCCC');
    await unit.panel.ent(); // the waypoint page
    await unit.panel.ent();
    await unit.panel.cursor('L');
    await unit.panel.selectPage('L', 'FPL 2');
    await unit.panel.selectPage('L', 'FPL 1');
    return unit;
}

describe('CTR 1 page, a plan modified after the insertion (5-27)', () => {
    // The setup of the pin below: the plan holds the inserted BGD00 and the added KCCC, and CTR 1 offers a new
    // computation (5-26)
    it('offers a new computation for the extended plan (5-26, 5-27)', async () => {
        const unit = await extendedAfterInsertion();

        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD00', 'KBBB', 'KCCC']);
        expect(right().slice(2, 5)).toEqual(['PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ']);
        expect(unit.errors).toEqual([]);
    });

    // 5-27, figures 5-95 to 5-97: the recomputation treats the inserted Center waypoint like any other waypoint of the
    // plan. CTR 2 then lists it without the new label, and the new crossing ABQ to DEN with it. This is the second
    // computation in one unit (the sibling is the test above). Before #102 was fixed, the shared search session dropped
    // the ABQ Center, which the first computation saw: the old crossing was missing and the new one read FW-DEN. The
    // test asserts the whole recomputed state, so that it shows the right result and not just a result: both CTR 2
    // pages in full (the existing waypoint without new, the new one with it, a page each), CTR 1 offering
    // the insertion (row 0, the count, is left out: the tests above hold it), and ENT inserting only the new
    // waypoint
    it('lists the existing Center waypoint without new and the new one with new (5-27, figure 5-97) (#102)', async () => {
        const unit = await extendedAfterInsertion();
        await ent(unit);
        await unit.panel.inner('R', 1);
        const first = right();
        const status = Screen.read().status().right;
        await unit.panel.inner('R', 1);
        const second = right();
        await unit.panel.inner('R', -1);
        await unit.panel.inner('R', -1); // CTR 1
        const ctr1 = right();
        await ent(unit);

        expect(status).toBe('CTR+2');
        expect(first).toEqual([' BGD00     ', 'FW -ABQ CTR', 'BGD    180°', '     30.1nm', 'N 42°45.00\'', 'W100°00.00\'']);
        expect(second).toEqual([' GCK00  new', 'ABQ-DEN CTR', 'GCK    180°', '     30.1nm', 'N 47°45.00\'', 'W100°00.00\'']);
        expect(ctr1.slice(2, 5)).toEqual(['PRESS ENT  ', 'TO INSERT  ', 'INTO FPL   ']);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD00', 'KBBB', 'GCK00', 'KCCC']);
        expect(unit.errors).toEqual([]);
    });
});

const COMPUTE = ['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           '];
const COMPLETE = ['           ', '           ', 'CTR WPT    ', 'INSERTION  ', 'COMPLETE   ', '           '];
// #508, the AVsoftech KLN 90B trainer (2026-11-29): a computation without a new crossing
const NONE_NEW = ['           ', '           ', 'NO NEW CTR ', 'WPTS FOUND ', '           ', '           '];

/** Adds KCCC at the end of FPL 1 (KAAA, a Center waypoint, KBBB) with the knobs, up to the waypoint page */
async function addKcccUpToWaypointPage(unit: HeadlessUnit) {
    await unit.panel.cursor('L');
    await unit.panel.outer('L', 5); // USE?, INVRT?, the three waypoints, then the blank entry after KBBB
    expect(unit.panel.focused('L').text).toBe('     '); // Precondition: the cursor is on the blank entry
    await unit.panel.enterIdent('L', 'KCCC');
    await unit.panel.ent(); // the waypoint page
}

/**
 * A world of slanted Center boundaries and slanted legs: KZFW (south of the line from a1 at 102 W to a2 at 98 W), KZAB,
 * KZDV (north of the line from b1 to b2). A recomputed crossing comes out of the flat line math a hair from the stored
 * waypoint, which the level boundaries of centerWorld never show (#508)
 */
async function onCtr1Slanted(a1: number, a2: number, b1: number, b2: number) {
    const kaaa = airport('KAAA', 40.123, -101.37), kbbb = airport('KBBB', 45.071, -99.213), kccc = airport('KCCC', 50.317, -100.851);
    const centers = [
        airspace('KZFW TEST', BoundaryType.Center, [[a1, -102], [a2, -98], [38, -98], [38, -102]], {frequencyMHz: 120.0}),
        airspace('KZAB TEST', BoundaryType.Center, [[b1, -102], [b2, -98], [a2, -98], [a1, -102]], {frequencyMHz: 121.0}),
        airspace('KZDV TEST', BoundaryType.Center, [[52, -102], [52, -98], [b2, -98], [b1, -102]], {frequencyMHz: 122.0}),
    ];
    const unit = await bootUnit({
        facilities: [kaaa, kbbb, kccc, vor('BGD', 43.25, -100.0), vor('GCK', 48.25, -100.0)],
        position: {lat: 39.0, lon: -100.0}, magvar: 0, airspaces: centers,
        storage: savedFlightplan(1, [kaaa, kbbb, kccc]),
    });
    await settle(unit);
    await unit.panel.selectPage('L', 'FPL 1');
    await unit.panel.selectPage('R', 'CTR 1');
    return unit;
}

describe('CTR 1 page, a computation on a plan that holds its Center waypoints (5-27, #508)', () => {
    // 5-27: the waypoints the plan holds are listed without new and not inserted again. The trainer shows NO NEW CTR
    // WPTS FOUND for such a plan (the maintainer, AVsoftech KLN 90B trainer, 2026-11-29). The two geometries are ones
    // in which the recomputation offered a second waypoint at the place of GCK00 (the first) or did not list GCK00 (the
    // second)
    it.each([
        [42.233, 41.662, 47.773, 47.239],
        [43.057, 43.318, 47.64, 47.072],
    ])('finds both inserted Center waypoints again on slanted boundaries (%s %s %s %s)', async (a1, a2, b1, b2) => {
        const unit = await onCtr1Slanted(a1, a2, b1, b2);
        await ent(unit);
        await ent(unit);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD00', 'KBBB', 'GCK00', 'KCCC']); // Precondition
        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('L', 'FPL 1');
        await ent(unit);

        const waypoints = unit.props.memory.ctrPage.waypoints.map(w => [w.wpt.icaoStruct.ident, w.isNew, w.airspaceFrom.facility.name, w.airspaceTo.facility.name]);
        expect(waypoints).toEqual([['BGD00', false, 'KZFW TEST', 'KZAB TEST'], ['GCK00', false, 'KZAB TEST', 'KZDV TEST']]);
        expect(right()).toEqual(NONE_NEW);
        await ent(unit);
        expect(right()).toEqual(NONE_NEW);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD00', 'KBBB', 'GCK00', 'KCCC']);
        expect(unit.errors).toEqual([]);
    });
});

/** Adds the pilot's user waypoint `ident` at `lat` on the 100 W meridian of centerWorld and inserts it into FPL 1 at `idx` */
async function insertUserWpt(unit: HeadlessUnit, idx: number, ident: string, lat: number) {
    // noinspection JSDeprecatedSymbols
    const wpt: UserFacility = {
        icao: `UXX        ${ident.padEnd(8)}`,
        icaoStruct: ICAO.value('U', 'XX', '', ident),
        name: '', lat, lon: -100.0, region: 'XX', city: '', isTemporary: false,
        userFacilityType: UserFacilityType.LAT_LONG,
    };
    KLNFacilityRepository.getRepository(unit.props.bus, MAX_USER_WAYPOINTS).add(wpt);
    unit.props.memory.fplPage.flightplans[1].insertLeg(idx, {wpt, type: KLNLegType.USER});
    await vi.advanceTimersByTimeAsync(250);
}

/** The ident and the new flag of each Center waypoint of the last computation */
const matched = (unit: HeadlessUnit) => unit.props.memory.ctrPage.waypoints.map(w => [w.wpt.icaoStruct.ident, w.isNew]);

describe('CTR 1 page, a plan that crosses one boundary point twice (#549)', () => {
    // 5-27: KAAA, KBBB, KAAA crosses the FW-ABQ boundary twice at the same point; the first computation makes BGD00 and
    // BGD01 there. Computed again, each crossing finds its own waypoint at an end of its own leg (#549)
    it('lists each existing Center waypoint of an out-and-back plan once (#549)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb, w.kaaa]);
        await ent(unit);
        await ent(unit);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD00', 'KBBB', 'BGD01', 'KAAA']); // Precondition
        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('L', 'FPL 1');
        await ent(unit);

        const waypoints = unit.props.memory.ctrPage.waypoints.map(w => [w.wpt.icaoStruct.ident, w.isNew, w.airspaceFrom.facility.name, w.airspaceTo.facility.name]);
        expect(waypoints).toEqual([['BGD00', false, 'KZFW TEST', 'KZAB TEST'], ['BGD01', false, 'KZAB TEST', 'KZFW TEST']]);
    });

    // The match uses the plan as it is now, not the positions of an earlier computation: a waypoint added in front moves
    // every index, and each Center waypoint is still an end of its crossing's leg. FA00 lies inside KZFW, so its leg
    // crosses nothing (#549)
    it('matches the Center waypoints again after a waypoint is added in front of the plan (#549)', async () => {
        const fa00 = intersection('FA00', 39.0, -100.0);
        const unit = await onCtr1(w => [w.kaaa, w.kbbb, w.kaaa], [fa00]);
        await ent(unit);
        await ent(unit);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD00', 'KBBB', 'BGD01', 'KAAA']); // Precondition
        unit.props.memory.fplPage.flightplans[1].insertLeg(0, {wpt: fa00, type: KLNLegType.USER});
        await vi.advanceTimersByTimeAsync(250);
        await ent(unit);

        const waypoints = unit.props.memory.ctrPage.waypoints.map(w => [w.wpt.icaoStruct.ident, w.isNew, w.airspaceFrom.facility.name, w.airspaceTo.facility.name]);
        expect(waypoints).toEqual([['BGD00', false, 'KZFW TEST', 'KZAB TEST'], ['BGD01', false, 'KZAB TEST', 'KZFW TEST']]);
        expect(right()).toEqual(NONE_NEW);
        expect(fplIdents(unit, 1)).toEqual(['FA00', 'KAAA', 'BGD00', 'KBBB', 'BGD01', 'KAAA']);
        expect(unit.errors).toEqual([]);
    });

    // A pilot's user waypoint 0.3 NM from the crossing, but on no end of the crossing's leg KAAA-KBBB, is not that
    // crossing's Center waypoint: the path does not pass it, so a new one is made (#549)
    it('does not take a user waypoint off the crossing\'s leg for that crossing (#549)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        await insertUserWpt(unit, 2, 'NEAR', 42.755);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'KBBB', 'NEAR']); // Precondition
        await ent(unit);

        expect(matched(unit)).toEqual([['BGD00', true]]);
        expect(unit.errors).toEqual([]);
    });

    // USTRT lies 0.8 NM south of the boundary, so the crossing is on the leg USTRT-KBBB that starts there:
    // route[legIdx - 1] is the waypoint (#549)
    it('matches a user waypoint at the start of the crossing\'s leg (#549)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        await insertUserWpt(unit, 1, 'USTRT', 42.75 - 0.8 / 60);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'USTRT', 'KBBB']); // Precondition
        await ent(unit);

        expect(matched(unit)).toEqual([['USTRT', false]]);
        expect(right()).toEqual(NONE_NEW);
        expect(unit.errors).toEqual([]);
    });

    // Both ends of the leg U1-U2 lie within 1 NM of its crossing, U1 0.36 NM south and U2 0.12 NM north: the nearer
    // one, U2, is the crossing's waypoint (#549)
    it('takes the nearer end when both ends of the crossing\'s leg are near it (#549)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        await insertUserWpt(unit, 1, 'U1', 42.744);
        await insertUserWpt(unit, 2, 'U2', 42.752);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'U1', 'U2', 'KBBB']); // Precondition
        await ent(unit);

        expect(matched(unit)).toEqual([['U2', false]]);
        expect(unit.errors).toEqual([]);
    });

    // KAAA, UTURN, KAAA turns 0.8 NM north of the boundary: two crossings 1.6 NM apart along the route, both within
    // 1 NM of UTURN. The first takes it, the second gets a new waypoint of its own (#549)
    it('does not give one user waypoint to two crossings (#549)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        await insertUserWpt(unit, 1, 'UTURN', 42.75 + 0.8 / 60);
        unit.props.memory.fplPage.flightplans[1].deleteLeg(2);
        unit.props.memory.fplPage.flightplans[1].insertLeg(2, {wpt: unit.props.memory.fplPage.flightplans[1].getLegs()[0].wpt, type: KLNLegType.USER});
        await vi.advanceTimersByTimeAsync(250);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'UTURN', 'KAAA']); // Precondition
        await ent(unit);

        expect(matched(unit)).toEqual([['UTURN', false], ['BGD00', true]]);
        expect(unit.errors).toEqual([]);
    });

    // The pilot's own boundary waypoint UBND used twice, out and back: each crossing has it at an end of its own leg, at
    // its own place in the plan, so both match it and nothing is new, however the plan holds the two entries (#549)
    it('matches a user waypoint that the plan holds twice to each of its crossings (#549)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb, w.kaaa]);
        await insertUserWpt(unit, 1, 'UBND', 42.75);
        const fpl = unit.props.memory.fplPage.flightplans[1];
        fpl.insertLeg(3, {wpt: fpl.getLegs()[1].wpt, type: KLNLegType.USER});
        await vi.advanceTimersByTimeAsync(250);
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'UBND', 'KBBB', 'UBND', 'KAAA']); // Precondition
        await ent(unit);

        expect(matched(unit)).toEqual([['UBND', false], ['UBND', false]]);
        expect(right()).toEqual(NONE_NEW);
        expect(unit.errors).toEqual([]);
    });
});

describe('CTR 1 page, the plan edited after the insertion (#508)', () => {
    // The trainer (the maintainer, AVsoftech KLN 90B trainer, 2026-11-29): with CTR WPT INSERTION COMPLETE shown, adding
    // or deleting a waypoint of the plan goes back to PRESS ENT TO COMPUTE; cancelling the waypoint page does not
    it('goes back to the computation when a waypoint is added after the insertion (#508)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        await ent(unit);
        await ent(unit);
        expect(right()).toEqual(COMPLETE); // Precondition
        await addKcccUpToWaypointPage(unit);
        await unit.panel.ent();

        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD00', 'KBBB', 'KCCC']);
        expect(right()).toEqual(COMPUTE);
        expect(unit.errors).toEqual([]);
    });

    it('goes back to the computation when a Center waypoint is deleted after the insertion (#508)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        await ent(unit);
        await ent(unit);
        expect(right()).toEqual(COMPLETE); // Precondition
        unit.props.memory.fplPage.flightplans[1].deleteLeg(1);
        await vi.advanceTimersByTimeAsync(250);

        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'KBBB']);
        expect(right()).toEqual(COMPUTE);
        expect(unit.errors).toEqual([]);
    });

    it('stays at INSERTION COMPLETE when the waypoint page of an added waypoint is cancelled (#508)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        await ent(unit);
        await ent(unit);
        await addKcccUpToWaypointPage(unit);
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(250);

        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'BGD00', 'KBBB']);
        expect(right()).toEqual(COMPLETE);
        expect(unit.errors).toEqual([]);
    });

    it('goes back to the computation when the plan is edited while NO NEW CTR WPTS FOUND is shown (#508)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        await ent(unit);
        await ent(unit);
        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('L', 'FPL 1');
        await ent(unit);
        expect(right()).toEqual(NONE_NEW); // Precondition
        unit.props.memory.fplPage.flightplans[1].deleteLeg(1);
        await vi.advanceTimersByTimeAsync(250);

        expect(right()).toEqual(COMPUTE);
        expect(unit.errors).toEqual([]);
    });
});

// The FA cluster lies around 40 N, more than 75 NM from the next Center, so its short legs never return it; the long
// legs FA26 to KBBB and KBBB to KCCC cross the two boundaries as in centerWorld()
const cluster = (n: number) => Array.from({length: n}, (_, i) => intersection(`FA${String(i).padStart(2, '0')}`, 40.0 + i * 0.01, -100.0));

describe('CTR 1 page, the 30 waypoint limit (5-26)', () => {
    // 5-26: the limit is 30 waypoints. 28 plus the two Center waypoints make 30, which still fits: the guard against a
    // limit that is off by one. It is the sibling of the test below
    it('inserts two Center waypoints into a plan of 28 waypoints (5-26)', async () => {
        const fa = cluster(26);
        const unit = await onCtr1(w => [...fa, w.kbbb, w.kccc], fa);
        await ent(unit);
        expect(right()[0]).toBe(' 2 NEW WPTS'); // Precondition: computed
        await ent(unit);

        expect(fplIdents(unit, 1).length).toBe(30);
        expect(fplIdents(unit, 1).slice(25)).toEqual(['FA25', 'BGD00', 'KBBB', 'GCK00', 'KCCC']);
    });

    // 5-26: when the Center waypoints would make the plan exceed 30 waypoints, none are offered and CTR 1 says NOT
    // ENOUGH ROOM IN FPL. 29 plus two make 31. The guide gives the words, not the rows, so the rows are joined. ENT is
    // then not answered, and nothing is stored or inserted
    it('says NOT ENOUGH ROOM IN FPL for a plan of 29 waypoints and two crossings (5-26) (#161)', async () => {
        const fa = cluster(27);
        const unit = await onCtr1(w => [...fa, w.kbbb, w.kccc], fa);
        await ent(unit);

        expect(right().map(r => r.trim()).filter(r => r !== '').join(' ')).toBe('NOT ENOUGH ROOM IN FPL');
        await ent(unit);
        expect(right().map(r => r.trim()).filter(r => r !== '').join(' ')).toBe('NOT ENOUGH ROOM IN FPL');
        expect(fplIdents(unit, 1).length).toBe(29);
        expect(userWaypoints(unit, FacilityType.USR)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    // 5-26: a plan with one slot left takes one Center waypoint (KBBB is 300 NM from FA27, so one boundary is crossed),
    // and a plan that is exactly full takes none: the boundary of the limit on both sides
    it('takes one Center waypoint into a plan of 29 waypoints (5-26)', async () => {
        const fa = cluster(28);
        const unit = await onCtr1(w => [...fa, w.kbbb], fa);
        await ent(unit);
        expect(right()[0]).toBe(' 1 NEW WPT '); // Precondition: computed
        await ent(unit);

        expect(fplIdents(unit, 1).length).toBe(30);
        expect(fplIdents(unit, 1).slice(27)).toEqual(['FA27', 'BGD00', 'KBBB']);
        expect(unit.errors).toEqual([]);
    });

    it('says NOT ENOUGH ROOM IN FPL for a full plan and one crossing (5-26, #161)', async () => {
        const fa = cluster(29);
        const unit = await onCtr1(w => [...fa, w.kbbb], fa);
        await ent(unit);

        expect(right().map(r => r.trim()).filter(r => r !== '').join(' ')).toBe('NOT ENOUGH ROOM IN FPL');
        await ent(unit);
        expect(fplIdents(unit, 1).length).toBe(30);
        expect(fplIdents(unit, 1)[0]).toBe('FA00');
        expect(unit.errors).toEqual([]);
    });

    // 5-26: the limit counts the waypoints that would be inserted. A Center waypoint that the plan already holds from an
    // earlier insertion takes no new slot, so a full plan of the two inserted Center waypoints and 28 others is not
    // refused for the crossings it already has, and ENT inserts nothing. (Before #102 was fixed, the second computation saw
    // only one of the two crossings; every crossing it saw was an existing one, so the assertions held either way.)
    it('does not count a Center waypoint that the plan already holds (5-26)', async () => {
        const fa = cluster(26);
        const unit = await onCtr1(w => [...fa, w.kbbb, w.kccc], fa);
        await ent(unit);
        await ent(unit);
        expect(fplIdents(unit, 1).length).toBe(30); // Precondition: the plan is full
        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('L', 'FPL 1');
        await ent(unit);

        const isNew = unit.props.memory.ctrPage.waypoints.map(w => w.isNew);
        expect(isNew).toContain(false); // Precondition: the plan's own Center waypoint is found again
        expect(isNew).not.toContain(true);
        // #508: nothing is new, so NO NEW CTR WPTS FOUND, and ENT does nothing
        expect(right()).toEqual(NONE_NEW);
        await ent(unit);
        expect(right()).toEqual(NONE_NEW);
        expect(fplIdents(unit, 1).length).toBe(30);
        expect(unit.errors).toEqual([]);
    });

    // The first waypoint of a full FPL 0 that is part of the active leg: the insertion used to throw (insertLegIntoFpl)
    // when it was offered, on the ENT path
    it('says NOT ENOUGH ROOM IN FPL for a full FPL 0 whose first leg is active (5-26, #161)', async () => {
        const w = centerWorld();
        const fa = cluster(29);
        const unit = await bootUnit({
            facilities: [w.kaaa, w.kbbb, w.kccc, w.bgd, w.gck, ...fa], position: {lat: 39.0, lon: -100.0}, magvar: 0,
            airspaces: w.centers, storage: savedFlightplan(0, [...fa, w.kbbb]),
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'CTR 1');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(1); // Precondition: the first leg is active
        await ent(unit);

        expect(right().map(r => r.trim()).filter(r => r !== '').join(' ')).toBe('NOT ENOUGH ROOM IN FPL');
        await ent(unit);
        expect(fplIdents(unit, 0).length).toBe(30);
        expect(unit.errors).toEqual([]);
    });
});

// 5-27 describes a recomputation after the plan changed. That the offer goes back to the computation, and that the
// insertion never works on a plan other than the computed one, is a characterization that follows the AVsoftech trainer
describe('CTR 1 page, a plan edited after the computation (characterization)', () => {
    // The plan grows between the computation and the insertion (on the left page, or on APT 7). The computed indices
    // belong to the old plan, so ENT must not insert at them (#348); it offers the computation again. Nothing is
    // inserted, and there is no insert-time room check any more (#161): the plan is the computed one, which passed it
    it('characterization: offers the computation again when the plan has grown since the computation (#348)', async () => {
        const fa = cluster(26);
        const unit = await onCtr1(w => [...fa, w.kbbb, w.kccc], fa);
        await ent(unit);
        expect(right()[0]).toBe(' 2 NEW WPTS'); // Precondition: computed, 28 plus 2 fits
        unit.props.memory.fplPage.flightplans[1].insertLeg(0, {wpt: intersection('FB00', 41.0, -99.0), type: KLNLegType.USER});
        await ent(unit);

        expect(right()).toEqual(['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           ']);
        expect(fplIdents(unit, 1).length).toBe(29);
        expect(unit.errors).toEqual([]);
    });

    // The edit comes before the next display tick, so ENT is the first to see it: the insertion used to take the
    // computed index 1 of the old plan and put BGD00 between FB00 and KAAA (#348)
    it('characterization: offers the computation again when the plan is edited between the two ENTs (#348)', async () => {
        const fb00 = intersection('FB00', 41.0, -99.0);
        const unit = await onCtr1(w => [w.kaaa, w.kbbb], [fb00]);
        await ent(unit);
        expect(right()[0]).toBe(' 1 NEW WPT '); // Precondition: one Center waypoint computed
        unit.props.memory.fplPage.flightplans[1].insertLeg(0, {wpt: fb00, type: KLNLegType.USER});
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(3000);

        expect(fplIdents(unit, 1)).toEqual(['FB00', 'KAAA', 'KBBB']);
        expect(right()).toEqual(['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           ']);
        expect(unit.errors).toEqual([]);
    });

    // The same edit followed by a display tick: CTR 1 is back at the computation before any ENT
    it('characterization: goes back to the computation in the display tick after the plan was edited (#348)', async () => {
        const fb00 = intersection('FB00', 41.0, -99.0);
        const unit = await onCtr1(w => [w.kaaa, w.kbbb], [fb00]);
        await ent(unit);
        expect(right()[0]).toBe(' 1 NEW WPT '); // Precondition: one Center waypoint computed
        unit.props.memory.fplPage.flightplans[1].insertLeg(0, {wpt: fb00, type: KLNLegType.USER});
        await vi.advanceTimersByTimeAsync(250);

        expect(right()).toEqual(['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           ']);
        expect(fplIdents(unit, 1)).toEqual(['FB00', 'KAAA', 'KBBB']);
        expect(unit.errors).toEqual([]);
    });

    // The count alone does not tell an edit: a waypoint replaced by another leaves the same number of legs, and the
    // computed indices still belong to the old plan
    it('characterization: goes back to the computation when a waypoint of the plan was replaced (#348)', async () => {
        const fb00 = intersection('FB00', 41.0, -99.0);
        const unit = await onCtr1(w => [w.kaaa, w.kbbb], [fb00]);
        await ent(unit);
        expect(right()[0]).toBe(' 1 NEW WPT '); // Precondition: one Center waypoint computed
        const fpl1 = unit.props.memory.fplPage.flightplans[1];
        fpl1.deleteLeg(0);
        fpl1.insertLeg(0, {wpt: fb00, type: KLNLegType.USER});
        await vi.advanceTimersByTimeAsync(250);

        expect(fplIdents(unit, 1)).toEqual(['FB00', 'KBBB']); // the same number of legs as before
        expect(right()).toEqual(['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           ']);
        expect(unit.errors).toEqual([]);
    });

    // NOT ENOUGH ROOM IN FPL belongs to the plan as it was as well: when the plan is edited, the computation is offered
    // again and may fit now
    it('characterization: goes back to the computation when the plan was edited after NOT ENOUGH ROOM (#348)', async () => {
        const fa = cluster(27);
        const unit = await onCtr1(w => [...fa, w.kbbb, w.kccc], fa);
        await ent(unit);
        expect(right().map(r => r.trim()).filter(r => r !== '').join(' ')).toBe('NOT ENOUGH ROOM IN FPL'); // Precondition
        unit.props.memory.fplPage.flightplans[1].deleteLeg(0);
        await vi.advanceTimersByTimeAsync(250);

        expect(right()).toEqual(['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           ']);
        expect(unit.errors).toEqual([]);
    });
});

/**
 * Replaces `method` of `target` by a version that waits for the returned release before it does its work, so that a
 * test can act while the computation of CTR 1 waits at that call
 */
function hold<T extends object>(target: T, method: keyof T & string) {
    const original = (target[method] as unknown as (...args: unknown[]) => unknown).bind(target);
    let release: () => void = () => undefined;
    const gate = new Promise<void>(resolve => release = resolve);
    const spy = vi.spyOn(target, method as never).mockImplementation((async (...args: unknown[]) => {
        await gate;
        return original(...args);
    }) as never);
    return {spy, release};
}

// A computation is asynchronous. When the plan page is left and selected again while it runs, CTR 1 is reset, and the
// finished computation must not bring back its Center waypoints (#301, #348). Each test holds one of the awaits of the
// computation until the page was left. The state itself is read after 1 ms, before the next display tick, because a
// display tick would also clear a state that was wrongly written
describe('CTR 1 page, a computation that finishes after the plan page was left (characterization)', () => {
    async function leaveAndReturn(unit: HeadlessUnit, release: () => void) {
        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('L', 'FPL 1');
        release();
        await vi.advanceTimersByTimeAsync(1);
    }

    function expectReset(unit: HeadlessUnit) {
        expect(unit.props.memory.ctrPage.state).toBe(CtrState.FPL);
        expect(unit.props.memory.ctrPage.waypoints).toEqual([]);
    }

    it('characterization: discards a computation that finishes after the plan page was left, at the nearest VOR search (#348)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        const {spy, release} = hold(unit.props.nearestUtils, 'getNearestVor');
        await ent(unit);
        expect(spy).toHaveBeenCalled(); // Precondition: the computation waits for the search
        await leaveAndReturn(unit, release);

        expectReset(unit);
        await vi.advanceTimersByTimeAsync(3000);
        expect(right()).toEqual(['           ', '           ', 'PRESS ENT  ', 'TO COMPUTE ', 'CTR WPTS   ', '           ']);
        expect(unit.errors).toEqual([]);
    });

    // The route search is the first await. A computation that notices the reset there creates no user waypoint at all
    it('characterization: discards a computation that finishes after the plan page was left, at the route search (#348)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb]);
        const {spy, release} = hold(unit.props.nearestUtils, 'getAirspaces');
        await ent(unit);
        expect(spy).toHaveBeenCalled(); // Precondition: the computation waits for the route search
        await leaveAndReturn(unit, release);

        expectReset(unit);
        expect(userWaypoints(unit, FacilityType.USR)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    // The plan is edited while the computation waits, with no page left and no display tick in between: the
    // computation compares the plan with its own snapshot and writes nothing
    it('characterization: discards a computation of a plan that was edited while it ran (#348)', async () => {
        const fb00 = intersection('FB00', 41.0, -99.0);
        const unit = await onCtr1(w => [w.kaaa, w.kbbb], [fb00]);
        const {spy, release} = hold(unit.props.nearestUtils, 'getAirspaces');
        await unit.panel.ent();
        expect(spy).toHaveBeenCalled(); // Precondition: the computation waits for the route search
        unit.props.memory.fplPage.flightplans[1].insertLeg(0, {wpt: fb00, type: KLNLegType.USER});
        release();
        await vi.advanceTimersByTimeAsync(1);

        expectReset(unit);
        expect(userWaypoints(unit, FacilityType.USR)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    // The reference VOR of a waypoint the plan already holds is loaded at the end of the computation (the setup of 'does
    // not count a Center waypoint that the plan already holds': a second computation that sees an existing crossing)
    it('characterization: discards a computation that finishes after the plan page was left, at the reference VOR (#348)', async () => {
        const fa = cluster(26);
        const unit = await onCtr1(w => [...fa, w.kbbb, w.kccc], fa);
        await ent(unit);
        await ent(unit); // the two Center waypoints are inserted
        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('L', 'FPL 1');
        const {spy, release} = hold(unit.props.facilityLoader, 'tryGetFacility');
        await ent(unit);
        expect(spy).toHaveBeenCalled(); // Precondition: the computation waits for the reference VOR of the existing waypoint
        await leaveAndReturn(unit, release);

        expectReset(unit);
        expect(unit.errors).toEqual([]);
    });
});

describe('CTR 1 page, the 30 waypoint limit and the approach legs of FPL 0 (characterization)', () => {
    // 5-26 counts the waypoints of a plan; how it counts procedure legs is not said. FPL 0 holds procedure legs on top of
    // its 30 en-route waypoints (#221), so the Center waypoint goes in while the legs of the plan pass 30
    it('counts only the en-route waypoints of FPL 0 against 30 (characterization, #221)', async () => {
        const w = centerWorld();
        // The approach lies north of the Center boundary at 42.75 N, so the only crossing is the leg to its IAF
        const iafdd = intersection('IAFDD', 44.0, -100.0);
        const fafdd = intersection('FAFDD', 44.5, -100.0);
        const mapdd = intersection('MAPDD', 44.7, -100.0);
        const kddd = withProcedures(airport('KDDD', 44.8, -100.0), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '36',
                transitions: [{name: 'IAFDD', legs: [Leg.IF(iafdd, FixTypeFlags.IAF)]}],
                final: [Leg.IF(iafdd), Leg.TF(fafdd, FixTypeFlags.FAF), Leg.TF(mapdd, FixTypeFlags.MAP)],
            })],
        });
        const fa = cluster(28);
        const unit = await bootUnit({
            facilities: [kddd, iafdd, fafdd, mapdd, w.bgd, w.gck, ...fa],
            position: {lat: 39.0, lon: -100.0}, magvar: 0, airspaces: w.centers,
            storage: savedFlightplan(0, [...fa, kddd]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8', {ident: 'KDDD'});
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'CTR 1');
        // Preconditions: 28 fixes and KDDD are 29 en-route waypoints, the approach adds three legs, so the legs pass 30
        // with the Center waypoint while the en-route waypoints do not
        const fpl0 = unit.props.memory.fplPage.flightplans[0];
        expect(fpl0.getLegs().filter(l => l.type === KLNLegType.USER)).toHaveLength(29);
        expect(fpl0.getLegs()).toHaveLength(32);
        await ent(unit);
        expect(right()[0]).toBe(' 1 NEW WPT '); // Precondition: one crossing, the leg of FA27 to IAFDD

        await ent(unit);

        expect(right()).toEqual(['           ', '           ', 'CTR WPT    ', 'INSERTION  ', 'COMPLETE   ', '           ']);
        expect(fplIdents(unit, 0)).toHaveLength(33);
        expect(fplIdents(unit, 0).slice(27)).toEqual(['FA27', 'BGD00', 'IAFDD', 'FAFDD', 'MAPDD', 'KDDD']);
        expect(unit.errors).toEqual([]);
    });
});

describe('CTR 1 page, a crossing inside an approach (6-7)', () => {
    // 6-7: no waypoint is added between two waypoints of an approach. The Center boundary at 42.75 N crosses only the leg
    // from IAFDD (41.0 N) to FAFDD (44.5 N) of the RNAV 36 approach to KDDD; the leg from KAAA to IAFDD and the leg from
    // MAPDD to KDDD cross no boundary
    it('inserts no Center waypoint between two approach waypoints (6-7, #349)', async () => {
        const w = centerWorld();
        const iafdd = intersection('IAFDD', 41.0, -100.0);
        const fafdd = intersection('FAFDD', 44.5, -100.0);
        const mapdd = intersection('MAPDD', 44.7, -100.0);
        const kddd = withProcedures(airport('KDDD', 44.8, -100.0), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '36',
                transitions: [{name: 'IAFDD', legs: [Leg.IF(iafdd, FixTypeFlags.IAF)]}],
                final: [Leg.IF(iafdd), Leg.TF(fafdd, FixTypeFlags.FAF), Leg.TF(mapdd, FixTypeFlags.MAP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [w.kaaa, kddd, iafdd, fafdd, mapdd, w.bgd, w.gck],
            position: {lat: 39.0, lon: -100.0}, magvar: 0, airspaces: w.centers,
            storage: savedFlightplan(0, [w.kaaa, kddd]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8', {ident: 'KDDD'});
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'CTR 1');

        await ent(unit);
        expect(right().slice(2, 4)).toEqual(['NO NEW CTR ', 'WPTS FOUND ']); // #508

        await ent(unit);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'IAFDD', 'FAFDD', 'MAPDD', 'KDDD']);
    });
});

describe('CTR 1 page, Center waypoints at the power-off (5-26)', () => {
    /** The user waypoints in the facility repository, as "ident region", sorted */
    const centerWaypoints = (unit: HeadlessUnit): string[] =>
        userWaypoints(unit, FacilityType.USR).map(f => `${f.icaoStruct.ident} ${f.icaoStruct.region}`).sort();

    // 5-26: switching the unit off purges every Center waypoint that no plan holds from the user waypoint list. CTR 1
    // stores a waypoint at the computation (first ENT), and without the second ENT no plan ever receives it
    it('deletes computed Center waypoints that were never inserted when the unit is turned off (5-26)', async () => {
        const unit = await onCtr1(w => [w.kaaa, w.kbbb, w.kccc]);
        await ent(unit);
        expect(right()[0]).toBe(' 2 NEW WPTS'); // Precondition: computed, not inserted
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'KBBB', 'KCCC']);
        expect(centerWaypoints(unit).map(w => w.split(' ')[0])).toEqual(['BGD00', 'GCK00']); // Precondition: stored

        await unit.panel.powerOff();

        expect(centerWaypoints(unit)).toEqual([]);
    });
});
