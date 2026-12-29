import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, MINIMAL_PANEL_XML, moveAircraft, moveUntilCalcTick, settle, untilCalcTick} from '../../../harness/boot';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {readRows, Screen} from '../../../harness/render/screen';
import {savedFlightplan} from '../../../harness/storage';
import {pointFrom} from '@klncore/testing/flight/geo';
import {NO_OBS, panelXml} from '../../../harness/panelXml';
import {activeIdent} from '../../../harness/readers';
import {hold} from '../../../harness/navState';
import {variationNear} from '../../../harness/fixtures';
import {NavMode} from '../../../../src/data/VolatileMemory';
import {Nav3Page} from '../../../../src/pages/left/Nav3Page';

describe('NAV 3 page', () => {
    // The same waypoint twice in a row (#19, #8) gives a route leg without length. The ESA is the highest MSA along the
    // rest of the route, so the page asks the MSA service for that leg too. 18100 is the value the shipped MSA grid gives
    // for this route (KAAA is at 46N 7E), copied once from the screen: characterization of the grid data.
    it('shows the ESA with the same waypoint twice in FPL 0 and raises no error (#8 4cbe2b5) (characterization)', async () => {
        const kaaa = airport('KAAA', 46, 7);
        const abc = vor('ABC', 47, 8);
        const kbbb = airport('KBBB', 48, 9);
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb],
            position: {lat: 46, lon: 7},
            storage: savedFlightplan(0, [kaaa, abc, abc, kbbb]),
        });
        // The FPL activates at the first calculation tick with a GPS fix
        await settle(unit);
        await unit.panel.selectPage('L', 'NAV 3');
        await vi.advanceTimersByTimeAsync(2000);

        // KAAA is the FROM waypoint and ABC the active one, followed by the duplicate and KBBB
        const activeWaypoint = unit.props.memory.navPage.activeWaypoint;
        expect(activeIdent(unit)).toBe('ABC');
        expect(activeWaypoint.getFutureLegs().map(l => l.wpt.icaoStruct.ident)).toEqual(['ABC', 'ABC', 'KBBB']);

        expect(unit.errors).toEqual([]);
        const rows = Screen.read().rows('L');
        expect(rows[0]).toBe('KAAA ›ABC  ');
        expect(rows[5]).toBe('ESA 18100ft');
    });
});

// An invented world: KDDD, KAAA 200 NM west of it on the great circle that leaves KDDD on 270 true, and KEEE 30 NM east
// of KDDD, so that the leg KAAA to KDDD is not the last one (the last leg: Nav3Esa.test.ts). FPL 0 is KAAA, KDDD, KEEE.
const KDDD = airport('KDDD', 47.0, 9.0);
const KAAA = airport('KAAA', pointFrom(KDDD, 270, 200).lat, pointFrom(KDDD, 270, 200).lon);
const KEEE = airport('KEEE', pointFrom(KDDD, 90, 30).lat, pointFrom(KDDD, 90, 30).lon);
const west = (nm: number) => pointFrom(KDDD, 270, nm);
// Without an OBS input there is no external course: DTK does not flash for a mismatch, and OBS can be entered
const OBS_SOURCE_OFF = panelXml(NO_OBS);

/**
 * Boots on the leg KAAA to KDDD, 30 NM west of KDDD, selects NAV 3 on the left and holds the position `rightNm` right of
 * the course (south of it, the leg is eastbound; a negative value is left of the course) at 120 kt with the track of
 * the leg
 */
async function nav3OnLeg(rightNm: number, xml = OBS_SOURCE_OFF, magvar: number | ((lat: number, lon: number) => number) = 0): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        facilities: [KAAA, KDDD, KEEE], position: west(30), panelXml: xml, magvar,
        storage: savedFlightplan(0, [KAAA, KDDD, KEEE]),
    });
    await settle(unit);
    await unit.panel.selectPage('L', 'NAV 3');
    await moveAircraft(unit, pointFrom(west(30), rightNm >= 0 ? 180 : 0, Math.abs(rightNm)), {groundspeedKt: 120, trackTrue: 90});
    expect(activeIdent(unit)).toBe('KDDD'); // Precondition
    await vi.advanceTimersByTimeAsync(1000);
    return unit;
}

describe('NAV 3 page (characterization)', () => {
    it('shows the leg, DTK, TK, the cross track, MSA and ESA on an FPL 0 leg', async () => {
        await nav3OnLeg(0.3);

        expect(Screen.read().rows('L')).toEqual([
            'KAAA ›KDDD ',
            'DTK    089°',
            'TK     090°',
            'FLY L0.30nm',
            'MSA 16400ft',
            'ESA 16400ft',
        ]);
    });
});

describe('NAV 3 page in OBS mode (characterization, #371)', () => {
    // The NAV 3 track is the 90B's own page; by analogy with the NAV 1 bearing of the KLN 89 trainer (2026-10-25) the
    // track is magnetic with the variation of the active waypoint in OBS mode. The variation is 10 E within 1 NM of
    // KDDD and 0 elsewhere, the track 090 true: 090 in LEG mode (the aircraft's variation, 0), 080 in OBS mode
    it('characterization: shows the track with the variation of the waypoint in OBS mode, 080 for 090 true', async () => {
        const unit = await nav3OnLeg(0, OBS_SOURCE_OFF, variationNear(KDDD, 10));
        expect(Screen.read().rows('L')[2]).toBe('TK     090°'); // Precondition: LEG mode

        await unit.panel.obsMode(); // The OBS key shows MOD 2 on the left
        await unit.panel.selectPage('L', 'NAV 3');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(Screen.read().rows('L')[2]).toBe('TK     080°');
    });
});

describe('NAV 3 page, the cross track below 1 NM (#231)', () => {
    // A photo of a real unit (TCAS,_GPS_and_Altitude_Alerter_(250504914).jpg) shows FLY R0.09NM: hundredths with a zero
    // in front and no blank after R. Figure 3-105 (3-32) shows tenths; the maintainer ruled for the photo (#231)
    it('reads FLY R0.09nm 0.09 NM left of the course (#231)', async () => {
        await nav3OnLeg(-0.09);

        expect(Screen.read().rows('L')[3]).toBe('FLY R0.09nm');
    });

    it('reads FLY L0.30nm 0.3 NM right of the course (#231)', async () => {
        await nav3OnLeg(0.3);

        expect(Screen.read().rows('L')[3]).toBe('FLY L0.30nm');
    });
});

// A real unit's Super NAV 5 changes its cross track with its other fields (the CV580 video, 15:22), and the KLN 89 trainer's NAV 4 changes its
// once a second (2026-12-29), so the text shows the calculated value and only the bar of NAV 1 the carried one (#643)
describe('NAV 3 page, the cross track between two calculations (#643)', () => {
    it('stands still until the next calculation', async () => {
        const unit = await nav3OnLeg(0.3);
        const at = pointFrom(west(30), 180, 0.3);
        await moveUntilCalcTick(unit, at, {groundspeedKt: 360, trackTrue: 135});
        await vi.advanceTimersByTimeAsync(250);
        const carried = unit.props.memory.navPage.xtkCarried!;
        expect(Screen.read().rows('L')[3]).toBe('FLY L0.30nm');
        await vi.advanceTimersByTimeAsync(250);
        expect(Screen.read().rows('L')[3]).toBe('FLY L0.30nm');
        expect(unit.props.memory.navPage.xtkCarried! - carried).toBeGreaterThan(0.01); // Precondition: it would show in the hundredths

        const next = pointFrom(at, 135, 0.1);
        unit.env.sim.set('PLANE LATITUDE', 'degrees', next.lat);
        unit.env.sim.set('PLANE LONGITUDE', 'degrees', next.lon);
        await untilCalcTick(unit);
        await vi.advanceTimersByTimeAsync(250);
        expect(Screen.read().rows('L')[3]).toBe('FLY L0.37nm');
    });
});

describe('NAV 3 page, a cross track of exactly 0 (characterization)', () => {
    // #393: 0 is a cross track, not a missing one. The form is #231's; the AVsoftech trainer (unreliable) shows FLY L0.00NM
    // on the course
    it('characterization: reads FLY L0.00nm with a cross track of exactly 0 (#393)', async () => {
        const unit = await nav3OnLeg(0.3);
        hold(unit.props.memory.navPage, 'xtkToActive', 0);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[3]).toBe('FLY L0.00nm');
    });

    // #393: the first frame after NAV 3 is selected. The page takes the cross track when it is built, but the selection also
    // runs a display tick, which redraws it, so this test does not isolate the constructor site (see the test below)
    it('characterization: reads FLY L0.00nm on the first frame of a cross track of exactly 0 (#393)', async () => {
        const unit = await bootUnit({
            facilities: [KAAA, KDDD, KEEE], position: west(30), panelXml: OBS_SOURCE_OFF,
            storage: savedFlightplan(0, [KAAA, KDDD, KEEE]),
        });
        await settle(unit);
        hold(unit.props.memory.navPage, 'xtkToActive', 0);
        await unit.panel.selectPage('L', 'NAV 3');

        expect(Screen.read().rows('L')[3]).toBe('FLY L0.00nm');
    });

    // #393, the constructor site read directly: a selection runs a display tick after the page is built (CLICK_MS is 250 ms),
    // which would redraw the value, so this builds the page with the held cross track and reads its FLY distance child
    it('characterization: builds the FLY distance of a cross track of exactly 0 (#393)', async () => {
        const unit = await bootUnit({
            facilities: [KAAA, KDDD, KEEE], position: west(30), panelXml: OBS_SOURCE_OFF,
            storage: savedFlightplan(0, [KAAA, KDDD, KEEE]),
        });
        await settle(unit);
        hold(unit.props.memory.navPage, 'xtkToActive', 0);
        const page = new Nav3Page(unit.props);

        expect(page.children.get('flyDist').distance).toBe(0);
    });
});

describe('NAV 3 page, direct-to', () => {
    // 3-32, figure 3-104: the leg row has the same layout as on NAV 1 (3-31, figure 3-97), so on a direct-to the Direct To
    // symbol stands directly in front of the waypoint (#227)
    it('draws the Direct To symbol directly in front of the waypoint (3-32, figure 3-104, #227)', async () => {
        const unit = await bootUnit({
            facilities: [KAAA, KDDD, KEEE], position: west(30), panelXml: OBS_SOURCE_OFF,
            storage: savedFlightplan(0, [KAAA, KDDD, KEEE]),
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'NAV 3');
        await unit.panel.directTo('KDDD');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);
        expect(Screen.read().rows('L')[0]).toBe('    d›KDDD ');
    });
});

describe('NAV 3 page on an FPL 0 leg', () => {
    // 3-32, 5-35: in OBS mode the selected course replaces DTK; the colon after OBS says it can be entered on the unit,
    // which it can without an external indicator. 5-36: switching to OBS without an external indicator keeps the
    // deviation, so the unit lays the leg's own course through KDDD: finalCourseDeg of KAAA - KDDD is 90.00 (KAAA lies
    // due west of KDDD by construction, see legWorld), with the variation of 0 that is 090 (#151). The DTK at the
    // aircraft, 089, is not the course.
    it('shows OBS: with the course in OBS mode without an external indicator (3-32, 5-35, 5-36)', async () => {
        const unit = await nav3OnLeg(0);
        await unit.panel.obsMode();
        await unit.panel.selectPage('L', 'NAV 3');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(Screen.read().rows('L')[1]).toBe('OBS:   090°');
    });

    // 5-35: with an external indicator the course is set there, and OBS shows without the colon. The indicator is set to
    // 100 (Nav OBS:1, the default ObsSource).
    it('shows OBS without the colon when the course comes from the external indicator (5-35)', async () => {
        const unit = await nav3OnLeg(0, MINIMAL_PANEL_XML);
        unit.env.sim.set('Nav OBS:1', 'degrees', 100);
        await unit.panel.obsMode();
        await unit.panel.selectPage('L', 'NAV 3');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(Screen.read().rows('L')[1]).toBe('OBS    100°');
    });

    // 5-35 steps b and c (figures 5-113, 5-114): with the colon shown the cursor goes over the OBS course and the inner
    // knob changes it, one degree per click. The unit starts from the leg's course at KDDD, 090 (finalCourseDeg of
    // KAAA - KDDD is 90.00, #151), so two clicks up are 092 and three down from there 089
    it('changes the OBS course with the inner knob under the cursor (5-35)', async () => {
        const unit = await nav3OnLeg(0);
        await unit.panel.obsMode();
        await unit.panel.selectPage('L', 'NAV 3');
        await unit.panel.cursor('L');
        expect(unit.panel.focused('L')).toEqual({row: 1, col: 7, text: '090°'});

        await unit.panel.inner('L', 2);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('L')[1]).toBe('OBS:   092°');

        await unit.panel.inner('L', -3);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('L')[1]).toBe('OBS:   089°');
    });

    // 5-35: with an indicator the unit reads and drives (ObsSource 1 by default, ObsTarget 1) the course turned on NAV 3
    // stays and the indicator is slewed to it. The assertions are relative to the course the unit shows before the
    // clicks, which the unit chooses on the switch to OBS
    it('keeps a course turned on NAV 3 and slews a driven indicator to it (5-35, #261)', async () => {
        const unit = await nav3OnLeg(0, panelXml({'Output.ObsTarget': 1}));
        unit.env.sim.applyObsKeyEvents = true;
        await unit.panel.obsMode();
        await unit.panel.selectPage('L', 'NAV 3');
        await vi.advanceTimersByTimeAsync(2000);
        await unit.panel.cursor('L');
        expect(unit.panel.focused('L').text).toMatch(/^\d{3}°$/); // The cursor is on the OBS course of NAV 3
        const start = unit.props.modeController.getObsMag();

        await unit.panel.inner('L', 3);
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.modeController.getObsMag()).toBeCloseTo(start + 3, 3);
        expect(Math.abs(unit.env.sim.get('Nav OBS:1', 'degrees') - (start + 3))).toBeLessThan(0.5);
    });

    // 3-32 (figure 3-104): FLY L or R is the direction to fly back to the course, and the distance follows. 2.7 NM right
    // of the course reads FLY L 2.7nm
    it('reads FLY L 2.7nm 2.7 NM right of the course (3-32)', async () => {
        await nav3OnLeg(2.7);

        expect(Screen.read().rows('L')[3]).toBe('FLY L 2.7nm');
    });

    // 3-32 (figure 3-105): 2.7 NM left of the course reads FLY R 2.7nm
    it('reads FLY R 2.7nm 2.7 NM left of the course (3-32)', async () => {
        await nav3OnLeg(-2.7);

        expect(Screen.read().rows('L')[3]).toBe('FLY R 2.7nm');
    });

    // 3-32 and 5-44: DTK and TK are magnetic, like every direction inside the coverage area. At a variation of 10 degrees
    // east the 088.8 true course from the aircraft to KDDD reads 079 and the 090 true track reads 080.
    it('shows DTK and TK magnetic (3-32, 5-44)', async () => {
        await nav3OnLeg(0, OBS_SOURCE_OFF, 10);

        const rows = Screen.read().rows('L');
        expect(rows[1]).toBe('DTK    079°');
        expect(rows[2]).toBe('TK     080°');
    });

    // The setup sibling of the #226 test: 9.97 NM right of the course, NAV 3 on the left
    it('reaches 9.97 NM right of the course (3-32)', async () => {
        const unit = await nav3OnLeg(9.97);

        expect(unit.props.memory.navPage.xtkToActive!).toBeCloseTo(9.97, 2);
        const row = readRows(document.querySelector('.left-page')!).map(r => r.map(c => c.ch).join(''))[3];
        expect(row.startsWith('FLY L ')).toBe(true);
    });

    // 3-32 (figures 3-104, 3-105): the cross track has three cells. Just below 10 NM the tenths round up to 10.0, four
    // cells, which runs past the edge of the half page. Expected: 10 (rounded) or 9.9 (truncated) in the three cells.
    it('keeps the cross track in its three cells just below 10 NM (3-32, #226)', async () => {
        await nav3OnLeg(9.97);

        expect(['FLY L  10nm', 'FLY L 9.9nm']).toContain(Screen.read().rows('L')[3]);
    });
});
