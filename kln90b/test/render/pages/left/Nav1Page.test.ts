import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, moveAircraft, moveUntilCalcTick, settle} from '../../../harness/boot';
import {airport} from '@klncore/testing/navdata/builders';
import {readRows, Screen} from '../../../harness/render/screen';
import {MainPage} from '../../../../src/pages/MainPage';
import {Nav1Page} from '../../../../src/pages/left/Nav1Page';
import {savedFlightplan} from '../../../harness/storage';
import {pointFrom} from '@klncore/testing/flight/geo';
import {activeIdent} from '../../../harness/readers';
import {hold} from '../../../harness/navState';
import {NO_OBS, panelXml} from '../../../harness/panelXml';
import {variationNear} from '../../../harness/fixtures';
import {NavMode, TO} from '../../../../src/data/VolatileMemory';

// An invented world: KDDD, with KAAA 200 NM west of it on the great circle that leaves KDDD on 270 true, so every point
// west(nm) lies on the leg KAAA to KDDD (no cross track). FPL 0 is KAAA, KDDD; KDDD is active.
const KDDD = airport('KDDD', 47.0, 9.0);
const KAAA = airport('KAAA', pointFrom(KDDD, 270, 200).lat, pointFrom(KDDD, 270, 200).lon);
/** The point `nm` west of KDDD, on the leg from KAAA */
const west = (nm: number) => pointFrom(KDDD, 270, nm);

/**
 * Boots on the leg 5 NM further west, selects NAV 1 on the left, then holds the position `nm` west of KDDD at
 * `groundspeedKt` with the track of the leg. The page is selected first, because selectPage reads the screen, and a
 * screen that overflows its half page (the DIS test of #226) cannot be read.
 */
async function onLeg(nm: number, groundspeedKt: number, magvar: number | ((lat: number, lon: number) => number) = 0, xml?: string): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        facilities: [KAAA, KDDD], position: west(nm + 5), magvar, panelXml: xml,
        storage: savedFlightplan(0, [KAAA, KDDD]),
    });
    await settle(unit);
    await unit.panel.selectPage('L', 'NAV 1');
    await moveAircraft(unit, west(nm), {groundspeedKt, trackTrue: 90});
    expect(activeIdent(unit)).toBe('KDDD'); // Precondition
    await vi.advanceTimersByTimeAsync(1000);
    return unit;
}

/** The raw text of a row of the left half page, read without the width check of Screen */
const rawLeftRow = (i: number) => readRows(document.querySelector('.left-page')!).map(r => r.map(c => c.ch).join(''))[i];

describe('NAV 1 page (characterization)', () => {
    it('shows the leg, the deviation bar, DIS, GS, ETE and BRG on an FPL 0 leg', async () => {
        await onLeg(64.8, 145);

        expect(Screen.read().half('L')).toMatchInlineSnapshot(`
          "KAAA ›KDDD 
          ηηηηηΟηηηηη
          DIS  64.8nm
          GS    145kt
          ETE     :27
          BRG    089°"
        `);
    });
});

describe('NAV 1 page', () => {
    // 5-7, figures 5-21 and 5-22: 64.8 NM from the active waypoint at 145 kt NAV 1 shows DIS 64.8nm, GS 145kt and an ETE
    // of :27 (26.8 minutes, so the minutes are rounded and a time under an hour has no hour digit). 3-31: BRG is the
    // bearing to the active waypoint. The aircraft is on the great circle west of KDDD, so the bearing to KDDD is the
    // course from the aircraft to KDDD: 088.8 true (the textbook course formula of geo.ts, worked by hand), 089 at
    // magvar 0.
    it('shows DIS, GS and ETE as in the manual\'s VNAV example (5-7, 3-31)', async () => {
        await onLeg(64.8, 145);

        expect(Screen.read().rows('L').slice(2)).toEqual([
            'DIS  64.8nm',
            'GS    145kt',
            'ETE     :27',
            'BRG    089°',
        ]);
    });

    // 3-31, figure 3-97: from 100 NM on DIS shows whole nautical miles, and an ETE of an hour or more is hours:minutes.
    // 150.4 NM at 145 kt is 62.2 minutes.
    it('shows whole NM from 100 NM on and an ETE in hours and minutes (3-31)', async () => {
        await onLeg(150.4, 145);

        const rows = Screen.read().rows('L');
        expect(rows[2]).toBe('DIS   150nm');
        expect(rows[4]).toBe('ETE    1:02');
    });

    // 3-31, figure 3-97: the whole-NM display starts at 100 NM, so 101.4 NM shows 101 and not 101.4 (five cells)
    it('shows whole NM just above 100 NM (3-31)', async () => {
        await onLeg(101.4, 145);

        expect(Screen.read().rows('L')[2]).toBe('DIS   101nm');
    });

    // 5-7, 3-31: an ETE under an hour has no hour digit and shows the minutes to the cell. 60 NM at 80 kt is 45 minutes,
    // which an hour taken by rounding would turn into 1:45
    it('shows an ETE of 45 minutes without an hour digit (5-7, 3-31)', async () => {
        await onLeg(60, 80);

        expect(Screen.read().rows('L').slice(2, 5)).toEqual(['DIS  60.0nm', 'GS     80kt', 'ETE     :45']);
    });

    // 3-31 gives BRG as the bearing to the active waypoint, and 5-44 says everything is referenced to true north only
    // outside the coverage area, so inside it the bearing is magnetic. At a variation of 10 degrees east the 088.8 true
    // bearing of the example reads 079
    it('shows BRG magnetic (3-31, 5-44)', async () => {
        await onLeg(64.8, 145, 10);

        expect(Screen.read().rows('L')[5]).toBe('BRG    079°');
    });

    // The setup sibling of the #223 test below: 99.5 NM at 100 kt is 59.7 minutes
    it('reaches an ETE of 59.7 minutes (3-31)', async () => {
        const unit = await onLeg(99.5, 100);

        expect(unit.props.memory.navPage.eteToActive! / 60).toBeCloseTo(59.7, 3);
        const rows = Screen.read().rows('L');
        expect(rows[2]).toBe('DIS  99.5nm');
        expect(rows[3]).toBe('GS    100kt');
        expect(rows[4].startsWith('ETE ')).toBe(true);
    });

    // 3-31, 5-7: the unit rounds the minutes (the figures of 5-7), and the hour rolls over, so the minutes run from 00
    // to 59: 59.7 minutes are 1:00. The 89's NAV 1 truncates instead (the KLN 89 trainer, 2026-10-12); the 90B keeps
    // rounding.
    it('never shows 60 minutes in the ETE (3-31, 5-7, #223)', async () => {
        await onLeg(99.5, 100);

        expect(Screen.read().rows('L')[4]).toBe('ETE    1:00');
    });

    // The setup sibling of the DIS test of #226: 99.97 NM from KDDD
    it('reaches a distance of 99.97 NM (3-31)', async () => {
        const unit = await onLeg(99.97, 145);

        expect(unit.props.memory.navPage.distToActive!).toBeCloseTo(99.97, 3);
        expect(unit.errors).toEqual([]);
        // NAV 1 is on the left (asserted as the row's label only, so that no passing test claims the value is right)
        expect((unit.props.pageManager.getCurrentPage() as MainPage).getLeftPage()).toBeInstanceOf(Nav1Page);
        expect(rawLeftRow(2).startsWith('DIS ')).toBe(true);
    });

    // 3-31: DIS fills four cells, tenths below 100 NM and whole NM above (figures 3-97, 5-21). Just below 100 NM the
    // tenths round up to 100.0, five cells, which runs past the edge of the half page (Screen.read() throws on it).
    // Expected: 100 (rounded) or 99.9 (truncated), in the four cells.
    it('keeps DIS in its four cells just below 100 NM (3-31, #226)', async () => {
        await onLeg(99.97, 145);

        expect(['DIS   100nm', 'DIS  99.9nm']).toContain(Screen.read().rows('L')[2]);
    });
});

describe('NAV 1 page in OBS mode (#371)', () => {
    // 5-37; checked in the KLN 89 trainer, 2026-10-25 (OBS model block): in OBS mode the NAV 1 bearing is the bearing at
    // the active waypoint, with the variation of the waypoint. The variation is 10 E within 1 NM of KDDD and 0
    // elsewhere, the aircraft 64.8 NM west of KDDD on the 270 great circle: the bearing to KDDD is 088.8 true at the
    // aircraft and 090.0 at KDDD. The unit chooses the OBS course (ObsSource 0): 090 true at KDDD, 080 magnetic. The
    // bearing shows 080: the initial bearing with the variation of the waypoint would give 079, the bearing at the
    // waypoint with the variation of the aircraft 090.
    it('shows the bearing at the waypoint with the variation of the waypoint (checked in the KLN 89 trainer, 2026-10-25)', async () => {
        const unit = await onLeg(64.8, 145, variationNear(KDDD, 10), panelXml(NO_OBS));
        expect(Screen.read().rows('L')[5]).toBe('BRG    089°'); // Precondition: LEG mode, the initial bearing 088.8 less 0

        await unit.panel.obsMode(); // The OBS key shows MOD 2 on the left
        await unit.panel.selectPage('L', 'NAV 1');
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[5]).toBe('BRG    080°');
    });

    // 3-31, figure 3-101: without a usable GPS NAV 1 shows dashes for BRG, in OBS mode too: the bearing at the waypoint
    // must not stay on the screen as a stale value
    it('shows dashes for BRG when the GPS is lost in OBS mode (3-31, figure 3-101)', async () => {
        const unit = await onLeg(64.8, 145, variationNear(KDDD, 10), panelXml(NO_OBS));
        await unit.panel.obsMode();
        await unit.panel.selectPage('L', 'NAV 1');
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('L')[5]).toBe('BRG    080°'); // Precondition: OBS mode, the bearing at KDDD

        unit.props.sensors.in.gps.reset();
        await vi.advanceTimersByTimeAsync(1500);

        expect(unit.props.sensors.in.gps.isValid()).toBe(false); // the fast acquisition takes 10 s
        expect(Screen.read().rows('L')[5]).toBe('BRG    ---°');
    });

    // 3-31: BRG shows dashes where there is no bearing (figure 3-101). With the aircraft on the waypoint there is no
    // course at the waypoint, as there is no bearing to it, in OBS mode too (#426)
    it('shows dashes for BRG with the aircraft exactly on the active waypoint in OBS mode (3-31, #426)', async () => {
        const unit = await onLeg(64.8, 145, variationNear(KDDD, 10), panelXml(NO_OBS));
        await unit.panel.obsMode();
        await unit.panel.selectPage('L', 'NAV 1');
        await moveAircraft(unit, {lat: KDDD.lat, lon: KDDD.lon}, {groundspeedKt: 145, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(unit.errors).toEqual([]);
        expect(rawLeftRow(5)).toBe('BRG    ---°');
    });
});

describe('NAV 1 page with the aircraft on the active waypoint', () => {
    /** On the leg 64.8 NM west of KDDD in LEG mode, then exactly at KDDD on track 090, the last waypoint of FPL 0 */
    async function onKddd(): Promise<HeadlessUnit> {
        const unit = await onLeg(64.8, 145);
        await moveAircraft(unit, {lat: KDDD.lat, lon: KDDD.lon}, {groundspeedKt: 145, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(1000);
        return unit;
    }

    // The sibling of the #426 tests below, which holds their preconditions: KDDD stays active in LEG mode, the page
    // shows NAV 1 without an error, and row 5 is the BRG field
    it('characterization: KDDD stays active and NAV 1 shows its BRG field with the aircraft on KDDD', async () => {
        const unit = await onKddd();

        expect(activeIdent(unit)).toBe('KDDD');
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        expect(unit.errors).toEqual([]);
        expect(rawLeftRow(5)).toMatch(/^BRG {4}/);
    });

    // 3-31: BRG is the bearing to the active waypoint, or dashes where there is none (figure 3-101). On the waypoint
    // there is no bearing to it (#426)
    it('shows dashes for BRG with the aircraft exactly on the active waypoint (3-31, #426)', async () => {
        await onKddd();

        expect(rawLeftRow(5)).toBe('BRG    ---°');
    });

    // #426: without a bearing the bearing outputs write their null value, as with the GPS lost (Sensors.setWpBearing),
    // not NaN. The default panel.xml writes the GPS SimVars
    it('writes the null value to the bearing outputs with the aircraft exactly on the active waypoint (#426)', async () => {
        const unit = await onKddd();

        expect(unit.env.sim.get('L:KLN90B_GPS_WP_BEARING', 'degrees')).toBe(0);
        expect(unit.env.sim.get('GPS WP BEARING', 'degrees')).toBe(0);
        expect(unit.env.sim.get('GPS WP TRUE BEARING', 'degrees')).toBe(0);
    });

    // #426: on the waypoint the aircraft is on the line between TO and FROM, which the TO/FROM comparison counts as TO;
    // the waypoint is reached, not passed, so the alert of the last waypoint is still on (#372)
    it('is TO with the alert on with the aircraft exactly on the active waypoint (#426)', async () => {
        const unit = await onKddd();
        const nav = unit.props.memory.navPage;

        expect(nav.toFrom).toBe(TO);
        expect(unit.env.sim.get('L:KLN90B_HSI_TF_FLAGS', 'enum')).toBe(1);
        expect(nav.waypointAlert).toBe(true);
    });
});

/** Boots on the leg 30 NM west of KDDD and makes a direct-to KDDD from the DIR page; NAV 1 comes up on the right */
async function directToKddd(): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        facilities: [KAAA, KDDD], position: west(30), storage: savedFlightplan(0, [KAAA, KDDD]),
    });
    await settle(unit);
    // The boot right page is SUP without a facility, so the DIR page opens blank
    await unit.panel.directTo('KDDD');
    return unit;
}

describe('NAV 1 page, direct-to', () => {
    // The setup sibling of the #227 test below: a direct-to KDDD, NAV 1 on the right, the arrow before KDDD in cell 5
    it('shows the active waypoint after the arrow on a direct-to (3-31)', async () => {
        const unit = await directToKddd();

        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);
        const screen = Screen.read();
        expect(screen.status().right).toBe('NAV 1');
        expect(screen.rows('R')[0].slice(5)).toBe('›KDDD ');
    });

    // 3-31, figure 3-97 (and the Super NAV 1 of figure 5-21): on a direct-to the leg is the Direct To symbol followed by
    // the waypoint, the symbol (the font's d plus the arrow, docs/architecture.md) directly in front of the ident; a
    // photo of a real unit (reference-photos-index.md, the approach select page) shows it the same way. Until #227 the
    // code padded the "d" FROM ident to five cells like a waypoint ident, four cells away from its arrow.
    it('draws the Direct To symbol directly in front of the waypoint (3-31, figure 3-97, #227)', async () => {
        await directToKddd();

        expect(Screen.read().rows('R')[0]).toBe('    d›KDDD ');
    });
});

describe('NAV 1 deviation bar', () => {
    /** On the leg 30 NM west of KDDD, then `nm` north of it (left of the eastbound course) */
    async function leftOfCourse(nm: number): Promise<HeadlessUnit> {
        const unit = await onLeg(30, 120);
        await moveAircraft(unit, pointFrom(west(30), 0, nm), {groundspeedKt: 120, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(500);
        return unit;
    }

    /** On the leg 30 NM west of KDDD, then `nm` away from the course on `bearingTrue` (0 is left of the eastbound course) */
    async function offCourse(bearingTrue: number, nm: number): Promise<HeadlessUnit> {
        const unit = await onLeg(30, 120);
        await moveAircraft(unit, pointFrom(west(30), bearingTrue, nm), {groundspeedKt: 120, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(500);
        return unit;
    }

    // 3-31: the CDI has five dots each side with 1 NM a dot, and the bar moves like the needle of a CDI: the aircraft
    // left of the course puts the bar right of the center. The triangle in the center points up for TO. 2 NM left is two
    // dots right of the center. The bar sits on a dot, which the font draws as the dot glyph with the bar through its middle.
    it('draws the bar two dots right of the center 2 NM left of the course flying TO (3-31)', async () => {
        const unit = await offCourse(0, 2);

        expect(unit.props.memory.navPage.toFrom).toBe(true);
        expect(Screen.read().rows('L')[1]).toBe('ηηηηηθηΕηηη');
    });

    // 3-31: the same 2 NM on the other side puts the bar two dots left of the center
    it('draws the bar two dots left of the center 2 NM right of the course flying TO (3-31)', async () => {
        await offCourse(180, 2);

        expect(Screen.read().rows('L')[1]).toBe('ηηηΕηθηηηηη');
    });

    // 3-31: the bar stops at the outer dot, 5 NM off the course, on either side
    it('stops the bar at the outer dot on the right 7 NM left of the course (3-31)', async () => {
        await offCourse(0, 7);
        expect(Screen.read().rows('L')[1]).toBe('ηηηηηθηηηηΕ');
    });

    it('stops the bar at the outer dot on the left 7 NM right of the course (3-31)', async () => {
        await offCourse(180, 7);
        expect(Screen.read().rows('L')[1]).toBe('Εηηηηθηηηηη');
    });

    /** 3 NM past KDDD, `nm` left of the course (the great circle of the leg continues through KDDD) */
    async function pastWaypoint(nm: number): Promise<HeadlessUnit> {
        const unit = await onLeg(30, 120);
        await moveAircraft(unit, pointFrom(pointFrom(KDDD, 90, 3), 0, nm), {groundspeedKt: 120, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(500);
        return unit;
    }

    // 3-31: past the waypoint the triangle in the center points down for FROM; the bar moves the same way
    it('shows the FROM triangle past the waypoint with the bar two dots right of the center (3-31)', async () => {
        const unit = await pastWaypoint(2);

        expect(unit.props.memory.navPage.toFrom).toBe(false);
        expect(Screen.read().rows('L')[1]).toBe('ηηηηηιηΕηηη');
    });

    // 3-31: on the course the bar sits in the triangle, which the font draws as the FROM triangle with the bar through it
    it('draws the bar in the FROM triangle on the course past the waypoint (3-31)', async () => {
        const unit = await pastWaypoint(0);

        expect(unit.props.memory.navPage.toFrom).toBe(false);
        expect(Screen.read().rows('L')[1]).toBe('ηηηηηαηηηηη');
    });

    // 3-31: the same band, 0.55 NM left of the course, past the waypoint (FROM). The bar sits between the FROM triangle
    // and the first dot right of it, which the font draws with two glyphs: the triangle with the bar at its right edge
    // (ζ) and the dot with the bar at its left edge (Α). Worked by hand from the display's rules: 0.55 NM of the 5 NM
    // scale is 5.55 of the 10 steps, the fraction .55 selects the second glyph pair and the step rounds to 6.
    it('draws the whole bar next to the FROM triangle 0.55 NM left of the course (3-31)', async () => {
        const unit = await pastWaypoint(0.55);

        expect(unit.props.memory.navPage.toFrom).toBe(false);
        expect(Screen.read().rows('L')[1]).toBe('ηηηηηζΑηηηη');
    });

    // The setup sibling of the #225 test: 0.55 NM left of the course, TO the active waypoint, on the 5 NM scale
    it('reaches 0.55 NM left of the course flying TO (3-31)', async () => {
        const unit = await leftOfCourse(0.55);

        const nav = unit.props.memory.navPage;
        expect(nav.xtkToActive!).toBeCloseTo(-0.55, 2);
        expect(nav.toFrom).toBe(true);
        expect(nav.xtkScale).toBe(5);
        expect(Screen.read().rows('L')[1].length).toBe(11);
    });

    // 3-31: the bar works like the needle of a CDI, the center triangle shows TO or FROM only. 0.55 NM left of the course
    // puts the bar between the triangle and the first dot right of it, which the font draws with two glyphs: the
    // triangle with the bar at its right edge (TO: Υ, FROM: ζ) and the dot with the bar at its left edge (Α). The FROM
    // case draws both, and so does the TO case (until #225 it dropped the second glyph: an operator precedence slip).
    it('draws the whole bar next to the TO triangle (3-31, #225)', async () => {
        await leftOfCourse(0.55);

        expect(Screen.read().rows('L')[1]).toBe('ηηηηηΥΑηηηη');
    });
});

// #643: the KLN 89 trainer carries the cross track of NAV 1 forward ten times a second between the calculations (2026-12-29); the KLN 90B has the
// same by analogy (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 4.3). At 360 kt and 45 degrees across the leg it
// changes by 0.07 NM a second, more than one of the bar's ten steps on the 0.3 NM scale
describe('NAV 1, the deviation bar between two calculations (#643)', () => {
    const bar = () => Screen.read().rows('L')[1];
    const dis = () => Screen.read().rows('L')[2];

    async function crossingLeg(): Promise<HeadlessUnit> {
        const unit = await onLeg(30, 360);
        const scale = unit.props.memory.navPage.cdiScale;
        scale.click(true);
        scale.click(true);
        expect(unit.props.memory.navPage.xtkScale).toBe(0.3); // Precondition
        await moveUntilCalcTick(unit, west(30), {groundspeedKt: 360, trackTrue: 135});
        return unit;
    }

    it('moves with every display tick, while DIS stands still', async () => {
        await crossingLeg();
        await vi.advanceTimersByTimeAsync(250);
        const [bar1, dis1] = [bar(), dis()];
        await vi.advanceTimersByTimeAsync(250);
        const [bar2, dis2] = [bar(), dis()];

        expect(dis2).toBe(dis1); // Precondition: no calculation between the two
        expect(bar2).not.toBe(bar1);
        // Right of the course and flying away from it: the bar goes left
        expect(bar2.search(/[^η]/)).toBeLessThanOrEqual(bar1.search(/[^η]/));
        expect(bar2.search(/[^η]/)).toBeLessThan(5);
    });

    // The position held and the ground speed kept is a paused sim
    it('stands still in a paused sim', async () => {
        await crossingLeg();
        await vi.advanceTimersByTimeAsync(2000);
        const shown = new Set<string>();
        for (let i = 0; i < 12; i++) {
            await vi.advanceTimersByTimeAsync(250);
            shown.add(bar());
        }
        expect(shown.size).toBe(1);
    });

    // A selection runs a display tick after the page is built, which would redraw the value, so the page is built here
    it('is built with the carried cross track', async () => {
        const unit = await onLeg(30, 360);
        hold(unit.props.memory.navPage, 'xtkToActive', 0.2);
        hold(unit.props.memory.navPage, 'xtkCarried', 0.1);

        expect(new Nav1Page(unit.props).children.get('cdi').deviation).toBe(0.1);
    });
});

// Figures 5-113, 5-115 and 5-119: NAV 1 in OBS mode shows only the arrow and the active waypoint. The KLN 89 trainer
// showed the same on 2026-11-25, also after a Direct To in OBS mode, and after OBS back to LEG on the TO side it showed
// `→ GRB` with nothing before the arrow (3 times): 5-36 item 3 keeps the Direct To behavior then, but not the Direct To
// symbol (#495). The first row is read across the whole screen, because NAV 1 on both sides is Super NAV 1 (3-32)
describe('NAV 1 in OBS mode and after OBS back to LEG (figures 5-113, 5-115, 5-119; checked in the KLN 89 trainer, 2026-11-25, #495)', () => {
    /** What stands before the arrow and after it in the first row */
    const leg = () => {
        const [before, after] = Screen.read().row(0).split('›');
        return {before: before.trim(), after: after.trim().split(' ')[0]};
    };

    async function onLegInObs(): Promise<HeadlessUnit> {
        const unit = await onLeg(30, 120, 0, panelXml(NO_OBS));
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS); // Precondition
        return unit;
    }

    async function showNav1(unit: HeadlessUnit) {
        await unit.panel.selectPage('L', 'NAV 1');
        await vi.advanceTimersByTimeAsync(2000);
    }

    it('shows only the arrow and KDDD in OBS mode on a plan leg (#495)', async () => {
        const unit = await onLegInObs();

        await showNav1(unit);

        expect(leg()).toEqual({before: '', after: 'KDDD'});
    });

    it('shows only the arrow and KDDD after a Direct To in OBS mode (#495)', async () => {
        const unit = await onLegInObs();
        await unit.panel.directTo('KDDD');

        await showNav1(unit);

        expect(leg()).toEqual({before: '', after: 'KDDD'});
    });

    it('shows only the arrow and KDDD after OBS back to LEG on the TO side (5-36, #495)', async () => {
        const unit = await onLegInObs();
        await unit.panel.selectPage('L', 'MOD 1');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(2000);
        const nav = unit.props.memory.navPage;
        expect(nav.navmode).toBe(NavMode.ENR_LEG); // Preconditions: Leg mode, a Direct To by 5-36 item 3
        expect(nav.activeWaypoint.isDctNavigation()).toBe(true);

        await showNav1(unit);

        expect(leg()).toEqual({before: '', after: 'KDDD'});
    });
});
