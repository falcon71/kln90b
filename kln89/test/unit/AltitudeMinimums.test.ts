import {describe, expect, it} from 'vitest';
import {ICAO, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {fakeNav, FakeNav} from '@klncore/testing/nav/fakeNav';
import {intersection} from '@klncore/testing/navdata/builders';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {MSA} from '@klncore/services/MSA';
import {AltitudeMinimums} from '../../src/data/AltitudeMinimums';

/*
 * ALT 1's MSA and ESA (3-59, figure 3-172; design of session 14, section 8.2): the KLN 90B's rule of NAV 3 (#502) over a
 * test grid. The grid is 1000 ft everywhere but the 1-degree sectors named below, so that each expectation is the
 * value of the one sector that decides it. The aircraft is at N 0.5 E 0.5, in the sector (0, 0) of 1000 ft.
 *
 * FPL 0 is WEST (sector 0/-1, 9000 ft), BRAVO (0/2), CHRLY (0/4), DELTA (0/5), with the leg WEST to BRAVO active: the
 * aircraft lies on it. The present position to BRAVO crosses the sectors 0/0, 0/1 and 0/2 (3000 at most); BRAVO to
 * CHRLY crosses 0/2 to 0/4, and only it crosses 0/3 (5000); CHRLY to DELTA crosses 0/4 and 0/5 (6000 at DELTA, the
 * highest). XRAY lies north in sector 1/0 (4000), off the plan.
 */

/** The grid as msa.json holds it: a row per degree of latitude from S 56, a column per degree of longitude from W 180 */
function testGrid(sectors: Record<string, number>): number[][] {
    const grid: number[][] = [];
    for (let lat = -56; lat < 75; lat++) {
        const row: number[] = [];
        for (let lon = -180; lon <= 180; lon++) {
            row.push(sectors[`${lat}/${lon}`] ?? 1000);
        }
        grid.push(row);
    }
    return grid;
}

const SECTORS: Record<string, number> = {'0/-1': 9000, '0/1': 2000, '0/2': 3000, '0/3': 5000, '0/4': 4500, '0/5': 6000, '1/0': 4000};

const WEST = intersection('WEST', 0.5, -0.5);
const BRAVO = intersection('BRAVO', 0.5, 2.5);
const CHRLY = intersection('CHRLY', 0.5, 4.5);
const DELTA = intersection('DELTA', 0.5, 5.5);
const XRAY = intersection('XRAY', 1.5, 0.5);

interface Rig {
    nav: FakeNav;
    minimums: AltitudeMinimums;
    /** The receiver's fix, which the test takes away */
    fix: { valid: boolean };
}

/** The minimums over the test grid, loaded, with FPL 0 WEST, BRAVO, CHRLY, DELTA active on the leg to BRAVO */
function rig(plan: boolean = true, sectors: Record<string, number> = SECTORS): Rig {
    const nav = fakeNav({lat: 0.5, lon: 0.5, groundspeed: 0, trackTrue: 90});
    const msa = new MSA();
    // The grid msa.json would give, set where MSA.init puts it
    (msa as unknown as { msaTable: number[][] }).msaTable = testGrid(sectors);
    const fpl0 = nav.state.activeWaypoint.fpl0;
    if (plan) {
        [WEST, BRAVO, CHRLY, DELTA].forEach((wpt, idx) => fpl0.insertLeg(idx, {wpt, type: KLNLegType.USER}));
        nav.state.activeWaypoint.activateFpl0();
    }
    const fix = {valid: true};
    const gps = {coords: nav.gps.coords, isValid: () => fix.valid};
    const minimums = new AltitudeMinimums(msa, gps, nav.state, nav.modeController, fpl0);
    minimums.onMsaLoaded();
    return {nav, minimums, fix};
}

/** What ALT 1's display tick reads after a calculation tick that followed its first look */
function shown(r: Rig): { msa: number | null, esa: number | null } {
    r.minimums.msa();
    r.minimums.esa();
    r.minimums.tick();
    return {msa: r.minimums.msa(), esa: r.minimums.esa()};
}

describe('AltitudeMinimums (3-59; design of session 14, section 8.2)', () => {
    it('is on the leg to BRAVO, which the expectations below assume', () => {
        const r = rig();
        expect(r.nav.state.activeWaypoint.getActiveWpt()).toBe(BRAVO);
        expect(r.nav.state.activeWaypoint.getActiveFplIdx()).toBe(1);
    });

    it('gives the MSA of the present position and, in Leg mode on FPL 0, the ESA on to the last waypoint', () => {
        expect(shown(rig())).toEqual({msa: 1000, esa: 6000});
    });

    it('takes the leg out of the active waypoint', () => {
        // 0/3 the highest: only the leg BRAVO to CHRLY crosses it
        expect(shown(rig(true, {...SECTORS, '0/3': 7000})).esa).toBe(7000);
    });

    it('takes no leg of FPL 0 before the active waypoint', () => {
        // WEST's 9000 ft lie behind: the ESA starts at the present position (#502)
        expect(shown(rig()).esa).toBe(6000);
    });

    it('gives the ESA to the active waypoint only in OBS mode', () => {
        const r = rig();
        r.nav.modeController.setExternalObsMode(true);
        expect(shown(r)).toEqual({msa: 1000, esa: 3000});
    });

    it('gives the ESA to the active waypoint only on a Direct To off the plan', () => {
        const r = rig();
        r.nav.state.activeWaypoint.directTo(UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', 'd'), 0.5, 0.5, true), XRAY);
        expect(shown(r)).toEqual({msa: 1000, esa: 4000});
    });

    it('dashes the ESA with nothing active and keeps the MSA', () => {
        expect(shown(rig(false))).toEqual({msa: 1000, esa: null});
    });

    it('dashes both without a fix', () => {
        const r = rig();
        r.fix.valid = false;
        expect(shown(r)).toEqual({msa: null, esa: null});
    });

    it('dashes both until the grid has loaded', () => {
        const nav = fakeNav({lat: 0.5, lon: 0.5, groundspeed: 0, trackTrue: 90});
        // An MSA without its grid throws on every lookup: the minimums must not ask it
        const minimums = new AltitudeMinimums(new MSA(), {coords: nav.gps.coords, isValid: () => true}, nav.state, nav.modeController, nav.state.activeWaypoint.fpl0);
        minimums.msa();
        minimums.tick();
        expect({msa: minimums.msa(), esa: minimums.esa()}).toEqual({msa: null, esa: null});
    });

    it('computes nothing before it is asked, and stops two calculation ticks after the last look', () => {
        const r = rig();
        r.minimums.tick();
        // Not asked: the first look finds nothing computed
        expect({msa: r.minimums.msa(), esa: r.minimums.esa()}).toEqual({msa: null, esa: null});
        r.minimums.tick();
        expect(r.minimums.esa()).toBe(6000);
        // Each look asks again: two more ticks compute, the third forgets
        r.minimums.tick();
        r.minimums.tick();
        expect(r.minimums.esa()).toBe(6000);
        r.minimums.tick();
        r.minimums.tick();
        r.minimums.tick();
        expect({msa: r.minimums.msa(), esa: r.minimums.esa()}).toEqual({msa: null, esa: null});
    });

    it('follows the state at every tick while asked', () => {
        const r = rig();
        expect(shown(r).esa).toBe(6000);
        r.nav.modeController.setExternalObsMode(true);
        r.minimums.tick();
        expect(r.minimums.esa()).toBe(3000);
    });
});
