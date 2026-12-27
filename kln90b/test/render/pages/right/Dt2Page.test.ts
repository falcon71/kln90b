import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit} from '../../../harness/boot';
import {airport} from '@klncore/testing/navdata/builders';
import {dtWorld} from '../../../harness/fixtures';
import {savedFlightplan, storedSetting} from '../../../harness/storage';
import {bootOnDtWorld} from '../../../harness/worldBoot';
import {Screen} from '../../../harness/render/screen';
import {hold} from '../../../harness/navState';
import {Dt2OtherPage} from '../../../../src/pages/right/Dt2OtherPage';

// The world of the D/T tests is dtWorld() (see Dt1Page.test.ts): along 10 E, the aircraft 0.1 degree north of KAAA at 120
// kt due north; ABC 24.04 NM (12.0 min), DEF 54.10 NM (27.1 min), KBBB 84.15 NM (42.1 min). The fake clock starts at
// 12:00:00 UTC (DEFAULT_START), and the page is read a few seconds later, so the ETAs are 12:12, 12:27 and 12:42.

async function show(unit: HeadlessUnit, left: 'FPL 0' | 'FPL 3' | 'NAV 2'): Promise<string[]> {
    await unit.panel.selectPage('L', left);
    return unit.panel.show('R', 'D/T 2');
}

describe('D/T 2 page', () => {
    // 4-12, figure 4-47: beside FPL 0 the distances as on D/T 1 and the ETA of each waypoint, the time zone at the top right
    it('shows the distance and ETA of each waypoint beside FPL 0 (4-12)', async () => {
        const unit = await bootOnDtWorld();

        expect(await show(unit, 'FPL 0')).toEqual([
            'DIS     UTC',
            '           ',
            ' 24   12:12',
            ' 54   12:27',
            ' 84   12:42',
            '           ',
        ]);
    });

    // 4-12, figure 4-48: the right cursor goes to the time zone and the inner knob selects another one; the change applies
    // to the other pages that show a time (D/T 4). GST is three hours behind UTC (the zone after UTC in the list)
    it('changes the time zone of the ETAs and of the whole unit with the right cursor (4-12)', async () => {
        const unit = await bootOnDtWorld();
        await show(unit, 'FPL 0');

        await unit.panel.cursor('R');
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('R').slice(0, 3)).toEqual(['DIS     GST', '           ', ' 24   09:12']);
        await unit.panel.cursor('R');
        await unit.panel.selectPage('R', 'D/T 4');
        expect(Screen.read().rows('R')[0].slice(8)).toBe('GST');
        expect(Screen.read().rows('R')[2]).toBe('TIME  09:00');
        await vi.advanceTimersByTimeAsync(2000);
        expect(storedSetting(unit, 'timezone')).toBe(1);
    });

    // 4-12, figure 4-49: beside a numbered plan, no ETAs
    it('shows no ETA beside a numbered plan (4-12)', async () => {
        const unit = await bootOnDtWorld();

        expect(await show(unit, 'FPL 3')).toEqual([
            'DIS     UTC',
            '           ',
            ' 30        ',
            ' 60        ',
            ' 90        ',
            '           ',
        ]);
    });

    // 4-12, figure 4-50: beside any other page, the active and the last waypoint, each with DIS and the ETA with its zone
    it('shows the active and the last waypoint beside a page that is not a flight plan (4-12)', async () => {
        const unit = await bootOnDtWorld();

        expect(await show(unit, 'NAV 2')).toEqual([
            ' › 2 ABC   ',
            'DIS    24nm',
            '   12:12UTC',
            '   4 KBBB  ',
            'DIS    84nm',
            '   12:42UTC',
        ]);
    });

    /** A Direct To KCCC, an airport outside FPL 0, from the DIRECT TO page; FPL 0 then shown on the left */
    async function directToOutsidePlan(): Promise<HeadlessUnit> {
        const {kaaa, abc, def, kbbb} = dtWorld();
        const unit = await bootOnDtWorld({facilities: [kaaa, abc, def, kbbb, airport('KCCC', 47.1, 10.5)]});
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await show(unit, 'FPL 0');
        return unit;
    }

    // The setup sibling of the pin below: 4-12 says D/T 2 uses the distances of D/T 1, so it keeps its titles beside FPL 0
    // during a Direct To outside the plan (4-11, figure 4-44)
    it('keeps its titles beside FPL 0 during a Direct To to a waypoint outside the plan (4-12)', async () => {
        const unit = await directToOutsidePlan();

        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1);
        expect(Screen.read().status().left).toBe('FPL 0');
        expect(Screen.read().rows('R')[0]).toBe('DIS     UTC');
    });

    // 4-12: the distances are those of D/T 1, which is blank beside FPL 0 during a Direct To to a waypoint outside the
    // plan (4-11, figure 4-44), and so are the ETAs
    it('is blank beside FPL 0 during a Direct To to a waypoint outside the plan (4-12, #296)', async () => {
        await directToOutsidePlan();

        expect(Screen.read().rows('R')).toEqual([
            'DIS     UTC',
            '           ',
            '           ',
            '           ',
            '           ',
            '           ',
        ]);
    });

    // The KLN 89 trainer, 2026-12-27: with one waypoint in FPL 0 the flight plan page is as during a Direct To outside the plan
    it('is blank beside FPL 0 during a Direct To to the only waypoint of the plan (#633)', async () => {
        const {kaaa} = dtWorld();
        const unit = await bootOnDtWorld({legs: [kaaa], moving: false});
        await unit.panel.directTo('KAAA', {waitMs: 2000});

        const rows = await show(unit, 'FPL 0');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(0);
        expect(Screen.read().rows('L')[1]).toBe('  1:KAAA   '); // precondition: the row beside it
        expect(rows).toEqual(['DIS     UTC', ...Array(5).fill('           ')]);
    });

    // 4-12: a Direct To to the first waypoint of FPL 0 makes leg 1 the active one, and every row from there on shows
    // its distance. The aircraft at rest 6.0 NM north of KAAA: KAAA, ABC, DEF and KBBB are 6.0, 36.1, 66.1 and 96.2 NM
    // away (0.1 degree of latitude is 6.01 NM, each further 0.5 degree 30.05 NM)
    it('shows the distances beside FPL 0 during a Direct To to its first waypoint (4-12)', async () => {
        const unit = await bootOnDtWorld({moving: false});
        await unit.panel.directTo('KAAA', {waitMs: 2000});

        const rows = await show(unit, 'FPL 0');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(0);
        expect(rows[0]).toBe('DIS     UTC');
        expect(rows.slice(1, 5).map(r => r.slice(0, 4))).toEqual(['  6 ', ' 36 ', ' 66 ', ' 96 ']);
    });

    // 4-12: the distances are those of D/T 1, which shows dashes beside the waypoints of FPL 0 until the unit navigates
    // (4-16, figure 4-56)
    it('shows dashes for the distances beside FPL 0 before the unit navigates (4-12)', async () => {
        const {kaaa, abc} = dtWorld();
        const unit = await bootUnit({
            facilities: [kaaa, abc], position: {lat: 47.1, lon: 10.0}, coldGps: true, storage: savedFlightplan(0, [kaaa, abc]),
        });

        const rows = await show(unit, 'FPL 0');
        expect(rows[0]).toBe('DIS     UTC');
        expect(rows[1]).toBe('           '); // KAAA, the first waypoint: blank (figure 4-56 by analogy)
        expect(rows[2].slice(0, 4)).toBe('----');
        expect(rows[2].slice(6)).toBe('--:--');
    });

    // 4-16, figure 4-56: flagged, the rows before the active waypoint stay blank, the others show dashes in DIS and ETA
    it('shows dashes in the active and later rows while the navigation is flagged (4-16, figure 4-56, #506)', async () => {
        const unit = await bootOnDtWorld();
        unit.props.sensors.in.gps.reset();
        await vi.advanceTimersByTimeAsync(1500);
        expect(unit.props.memory.navPage.distToActive).toBeNull(); // precondition: flagged, ABC still active
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(1);

        expect(await show(unit, 'FPL 0')).toEqual([
            'DIS     UTC',
            '           ',
            '----  --:--',
            '----  --:--',
            '----  --:--',
            '           ',
        ]);
    });
});

describe('D/T 2 page (characterization)', () => {
    // The cells beside the distances of the test in 4-12 above: the aircraft at rest, so the times have no ground speed
    // to come from. The DTK of KAAA is the Direct To course from the aircraft, 6 NM north of it, the others lie due north
    it('characterization: shows the full rows beside FPL 0 during a Direct To to its first waypoint', async () => {
        const unit = await bootOnDtWorld({moving: false});
        await unit.panel.directTo('KAAA', {waitMs: 2000});

        expect((await show(unit, 'FPL 0')).slice(1, 5)).toEqual(['  6   --:--', ' 36   --:--', ' 66   --:--', ' 96   --:--']);
    });

    // The aircraft at rest: the distances are there, the ETAs have no ground speed to come from
    it('shows the distances and no ETAs beside FPL 0 with the aircraft at rest', async () => {
        const unit = await bootOnDtWorld({moving: false});

        expect(await show(unit, 'FPL 0')).toMatchInlineSnapshot(`
          [
            "DIS     UTC",
            "           ",
            " 24   --:--",
            " 54   --:--",
            " 84   --:--",
            "           ",
          ]
        `);
    });

    it('shows dashes beside NAV 2 before the GPS has a fix', async () => {
        const {kaaa, abc} = dtWorld();
        const unit = await bootUnit({
            facilities: [kaaa, abc], position: {lat: 47.1, lon: 10.0}, coldGps: true, storage: savedFlightplan(0, [kaaa, abc]),
        });

        expect(await show(unit, 'NAV 2')).toMatchInlineSnapshot(`
          [
            "           ",
            "DIS  ----nm",
            "   --:--UTC",
            "           ",
            "           ",
            "           ",
          ]
        `);
    });
});

// #393: an ETE of exactly 0 is a value, so the ETA of the active waypoint is the current time. The clock starts at 12:00:00
// UTC and the page is read within the first minute, so the ETA shows 12:00
describe('D/T 2 page, an ETE of exactly 0 (#393)', () => {
    it('characterization: shows the current time as the ETA of an ETE of exactly 0 (#393)', async () => {
        const unit = await bootOnDtWorld();
        hold(unit.props.memory.navPage, 'eteToActive', 0);

        expect((await show(unit, 'NAV 2'))[2]).toBe('   12:00UTC');
    });

    // The first frame after D/T 2 is selected beside NAV 2. The page takes the ETE when it is built, but the selection also
    // runs a display tick, which redraws it, so this test does not isolate the constructor site (see the test below)
    it('characterization: shows the current time on the first frame of an ETE of exactly 0 (#393)', async () => {
        const unit = await bootOnDtWorld();
        await unit.panel.selectPage('L', 'NAV 2');
        await unit.panel.selectPage('R', 'D/T 1');
        hold(unit.props.memory.navPage, 'eteToActive', 0);
        await unit.panel.selectPage('R', 'D/T 2');

        expect(Screen.read().rows('R')[2]).toBe('   12:00UTC');
    });

    // The constructor site read directly, for the reason of the NAV 3 test: a selection runs a display tick after the page
    // is built. The screen shows UTC, so the ETA child is read in UTC
    it('characterization: builds the ETA of an ETE of exactly 0 as the current time (#393)', async () => {
        const unit = await bootOnDtWorld();
        hold(unit.props.memory.navPage, 'eteToActive', 0);
        const page = new Dt2OtherPage(unit.props);

        const eta = page.children.get('activeEta').time;
        expect(eta).not.toBeNull();
        expect([eta!.getHours(), eta!.getMinutes()]).toEqual([12, 0]);
    });

    // The FPL 0 page (Dt2FplPage): the active leg, ABC, takes the ETE of the active waypoint, so its ETA is the current time.
    // The row is the third one, the ABC row of the FPL 0 test above (24 NM, 12:12 at 120 kt)
    it('characterization: shows the current time as the ETA of the active leg of an ETE of exactly 0 beside FPL 0 (#393)', async () => {
        const unit = await bootOnDtWorld();
        hold(unit.props.memory.navPage, 'eteToActive', 0);

        expect((await show(unit, 'FPL 0'))[2]).toBe(' 24   12:00');
    });

    // The redraw site of the destination ETA: beside NAV 2 the last waypoint, KBBB, is the fifth row (its ETA is 12:42 above)
    it('characterization: shows the current time as the ETA of the destination of an ETE of exactly 0 (#393)', async () => {
        const unit = await bootOnDtWorld();
        hold(unit.props.memory.navPage, 'eteToDest', 0);

        expect((await show(unit, 'NAV 2'))[5]).toBe('   12:00UTC');
    });

    // The constructor site of the destination ETA, read directly for the reason of the active ETA test above
    it('characterization: builds the ETA of the destination of an ETE of exactly 0 as the current time (#393)', async () => {
        const unit = await bootOnDtWorld();
        hold(unit.props.memory.navPage, 'eteToDest', 0);
        const page = new Dt2OtherPage(unit.props);

        const eta = page.children.get('destEta').time;
        expect(eta).not.toBeNull();
        expect([eta!.getHours(), eta!.getMinutes()]).toEqual([12, 0]);
    });
});
