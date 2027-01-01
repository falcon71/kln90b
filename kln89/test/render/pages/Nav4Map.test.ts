import {afterEach, describe, expect, it, vi} from 'vitest';
import {BoundaryFacility, BoundaryType, Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {intersection} from '@klncore/testing/navdata/builders';
import {moveArcEntry} from '@klncore/data/flightplan/ArcEntryMove';
import {HeadlessUnit} from '../../harness/boot';
import {mainPage, poweredUnit, poweredUnitWithoutFix, showTestPage} from '../../harness/pages';
import {PageProps} from '../../../src/pages/Page';
import {directTo, temporary, waypointAt} from '../../harness/navigation';
import {setFlightplan, idents} from '../../harness/flightplan';
import {CALC_TICK, moveAircraft} from '../../harness/nearest';
import {
    MAP_HOME, MAP_NEAREST_PIXELS, MAP_TENTH_PIXEL, mapPixelPoint, mapWaypoints, testDatabase,
} from '../../harness/navdata';
import {
    AIRPLANE, blankMap, center, column, DIAMOND, label, litBox, mapRows, part, PLUS, rowsOf, SQUARE, VOR_BOX,
} from '../../harness/render/map';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {Nav4Page} from '../../../src/pages/Nav4Page';
import {destination, fromTo, Position, SIM_EARTH_NM, positionOf as at} from '../../harness/geo';
import {approachWorld, setApproach} from '../../harness/approaches';
import {showPage} from '../../harness/waypointPages';
import {NavMode} from '@klncore/data/NavState';
import {ClearBox, Nav4Map} from '../../../src/controls/map/Nav4Map';
import type {Nav4Orientation} from '../../../src/settings/KLN89BUserSettings';

afterEach(() => {
    vi.restoreAllMocks();
    coreSimEnv().magvar = () => 0;
});

/*
 * NAV 4's map, dot by dot (KLN 89 3-40 to 3-45; the KLN 89 trainer, 2026-12-08,
 * docs/kln89-trainer-data/2026-12-08/report-session-12-nav4.md; design of session 12, sections 8.1 to 8.5). The map's
 * pixels are its own: column 0 is dot column 49 of the display. The waypoints lie on the pixels mapPixelPoint gives at
 * a range of 10 NM north up (test/harness/navdata.ts), where a pixel is 0.5 NM.
 */

/** A dark map row */
const DARK = '.'.repeat(112);

/**
 * The lit box of a label of two characters up-right of a symbol on (60, 8), V1's and A1's: the first lit column
 * cx + 3 and the rows cy - 7 to cy - 3 (the trainer, F1, L5, L6). Its right edge comes from the digit `1` of
 * map.glyphs, which the trainer never showed clean (report section 4): that column is a call
 */
const LABEL_UP_RIGHT_OF_60_8 = {left: 63, top: 1, right: 69, bottom: 5};

/** The facility of mapWaypoints() with the ident */
function wpt(ident: string): Facility {
    const found = mapWaypoints().find(facility => facility.icaoStruct.ident === ident);
    if (found === undefined) {
        throw new Error(`wpt: no map waypoint ${ident}`);
    }
    return found;
}

/** Two calculation ticks: the engine has computed, and the map has been computed after it */
async function settle(unit: HeadlessUnit): Promise<void> {
    await unit.ticks(2 * CALC_TICK);
}

interface Nav4Options {
    /** The range in NM, 0 for AUTO. Default 10 */
    range?: number;
    orientation?: Nav4Orientation;
    airspaces?: BoundaryFacility[];
    /** Boots the unit without a fix. Default false */
    noFix?: boolean;
    /** A panel.xml for the unit, for the heading input */
    panelXml?: string;
}

/** A powered unit at MAP_HOME with the map's waypoints, the range and orientation given, and NAV 4 shown */
async function nav4(options: Nav4Options = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const boot = options.noFix ? poweredUnitWithoutFix : poweredUnit;
    const booted = await boot({
        position: MAP_HOME, facilities: [...testDatabase(), ...mapWaypoints()], airspaces: options.airspaces ?? [], panelXml: options.panelXml,
    });
    const settings = booted.props.userSettings;
    settings.getSetting('nav4Range').set(options.range ?? 10);
    settings.getSetting('nav4Orientation').set(options.orientation ?? 'N');
    // NAV 1 counterclockwise to NAV 4
    booted.unit.panel.inner(-1);
    await settle(booted.unit);
    expect(mainPage(booted.unit).getPage()).toBeInstanceOf(Nav4Page);
    return booted;
}

/** FPL 0 with the map waypoints of the idents, and the map after the engine has followed it */
async function plan(unit: HeadlessUnit, props: PageProps, ...idents: string[]): Promise<void> {
    setFlightplan(props, 0, idents.map(wpt));
    await settle(unit);
}

/** The map with only the aircraft, north up */
function aircraftOnly(): string[][] {
    const map = blankMap();
    center(map, 56, 20, DIAMOND);
    return map;
}

describe('NAV 4: geometry (the KLN 89 trainer, 2026-12-08, report section 1)', () => {
    it('the diamond at column 56 row 20 north up (display column 105)', async () => {
        await nav4();
        expect(mapRows()).toEqual(rowsOf(aircraftOnly()));
    });

    it('a waypoint at R due north 20 rows up: its square on row 0, clipped (a call of the design, 8.4), its label above the map', async () => {
        const {unit, props} = await nav4();
        // One waypoint: nothing is active, no line
        await plan(unit, props, 'NB');
        const map = aircraftOnly();
        center(map, 56, 0, SQUARE);
        expect(mapRows()).toEqual(rowsOf(map));
    });

    it('due east 20 columns right; level with the aircraft, its label goes down-right (F1, FD4)', async () => {
        const {unit, props} = await nav4();
        await plan(unit, props, 'EB');
        const map = aircraftOnly();
        center(map, 76, 20, SQUARE);
        // The first lit column cx + 3, the rows cy + 3 to cy + 7 (dumps L5, L6)
        label(map, 79, 23, 'EB');
        expect(mapRows()).toEqual(rowsOf(map));
    });

    it('DTK up puts the aircraft at row 29, R is 29 rows, and the map turns by the true course (section 1, dump F)', async () => {
        // A variation of 5 east: the magnetic DTK is 85, the map turns by the true 90 (dump F: the waypoint straight up
        // while the DTK read magnetic)
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await nav4({orientation: 'DTK'});
        // A Direct To due east: the course is up, so the target stands straight above the aircraft
        directTo(props, MAP_HOME, wpt('EB'));
        await settle(unit);
        const map = blankMap();
        center(map, 56, 0, SQUARE);
        // The line from the aircraft, one dark pixel from the square and from the diamond (section 3)
        column(map, 56, 3, 25);
        center(map, 56, 29, DIAMOND);
        expect(mapRows()).toEqual(rowsOf(map));
    });
});

describe('NAV 4: DTK up', () => {
    it('labels face away from the aircraft at row 29, not from the middle of the map (F1)', async () => {
        const {unit, props} = await nav4({orientation: 'DTK'});
        // A Direct To to NC, 2.5 NM north: 7.25 rows above the aircraft at 29 rows to 10 NM, on row 22, below the
        // middle row 20
        directTo(props, MAP_HOME, wpt('NC'));
        await settle(unit);
        const rows = mapRows();
        expect(part(rows, 55, 21, 57, 23)).toEqual(SQUARE);
        expect(litBox(rows, (x, y) => y > 20 || x < 58)).toMatchObject({left: 59, top: 15, bottom: 19});
        expect(part(rows, 54, 27, 58, 31)).toEqual(DIAMOND);
    });

    it('nothing with nothing active, in Leg and in OBS mode, though FPL 0 has a waypoint (#626: the program of the KLN 89 trainer, 2026-12-27)', async () => {
        const {unit, props} = await nav4({orientation: 'DTK'});
        await plan(unit, props, 'NC');
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBe(null);
        expect(mapRows()).toEqual(Array(40).fill(DARK));

        // The unit has an OBS course, but nothing is active that it belongs to
        unit.panel.obs();
        await settle(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(mapRows()).toEqual(Array(40).fill(DARK));

        // A Direct To gives the OBS course its waypoint, and the map is there
        directTo(props, MAP_HOME, wpt('NC'));
        await settle(unit);
        expect(part(mapRows(), 54, 18, 58, 22)).toEqual(DIAMOND);
    });

    it('turns by the OBS course in OBS mode (3-41: the course line points up; 4-37)', async () => {
        const {unit, props} = await nav4({orientation: 'DTK'});
        directTo(props, MAP_HOME, wpt('EB'));
        await settle(unit);
        // The unit reads its course from the indicator it drives
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', true);
        coreSimEnv().sim.set('Nav OBS:1', 'degrees', 53);
        unit.panel.obs();
        await settle(unit);
        expect([props.modeController.isObsModeActive(), props.modeController.getObsMag()]).toEqual([true, 53]);
        // EB, 10 NM east, lies 37 degrees right of the course: 20 pixels away in OBS mode, 12 columns to the right and 16 rows up
        expect(part(mapRows(), 54, 18, 58, 22)).toEqual(DIAMOND);
        expect(part(mapRows(), 67, 3, 69, 5)).toEqual(SQUARE);
    });
});

describe('NAV 4: legs and lines (the KLN 89 trainer, 2026-12-08, report section 3)', () => {
    /** Row 10 from LA to LB: LA's square, a dark pixel, the leg, a dark pixel, LB's square */
    const LEG_ROW_10 = '.###.' + '#'.repeat(35) + '.###.';

    it('every leg of FPL 0 in Leg mode, the flown ones too (fly5-00)', async () => {
        const {unit, props} = await nav4();
        await plan(unit, props, 'LA', 'LB', 'LC');
        // The last leg active: LA to LB is flown
        const active = props.memory.nav.activeWaypoint;
        while (active.getActiveFplIdx() < 2) {
            active.sequenceToNextWaypoint();
        }
        await settle(unit);
        expect([active.isDctNavigation(), active.getActiveFplIdx()]).toEqual([false, 2]);
        const rows = mapRows();
        expect(rows[10].substring(24, 69)).toBe(LEG_ROW_10);
        // Column 66 from row 8 to 32: LB's square, the leg down to LC, LC's square, each square in its dark ring
        expect(rows.slice(8, 33).map(row => row[66]).join('')).toBe('.###.' + '#'.repeat(15) + '.###.');
    });

    it('a Direct To to a plan waypoint draws from its origin and the legs after it (plan-nav4-auto-0, dto-bae-auto)', async () => {
        const {unit, props} = await nav4();
        await plan(unit, props, 'LA', 'LB', 'LC');
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(MAP_HOME), 1);
        await settle(unit);
        const rows = mapRows();
        // Not the leg that ends at the target
        expect(rows[10].substring(29, 64)).toBe('.'.repeat(35));
        // The leg after it
        expect(rows.slice(13, 28).map(row => row[66]).join('')).toBe('#'.repeat(15));
        // The line from the aircraft's place at the Direct To to LB, between the dark rings
        expect([[59, 17], [60, 16], [61, 15], [62, 14], [63, 13]].map(([x, y]) => rows[y][x]).join('')).toBe('#####');
        // The target drawn once: up-left of LB, where a second label would flip to, is dark
        expect(part(rows, 50, 2, 64, 8)).toEqual(Array(7).fill('.'.repeat(15)));
    });

    it("a Direct To's line starts where the Direct To was made, not at the aircraft (section 3, fly3-39; F8)", async () => {
        const {unit, props} = await nav4();
        // Made 5 NM west of the aircraft, on (36, 20), to EB on (76, 20)
        directTo(props, mapPixelPoint(36, 20), wpt('EB'));
        await settle(unit);
        // The line from column 36 up to the diamond's dark ring
        expect(mapRows()[20].substring(30, 53)).toBe('......' + '#'.repeat(17));
    });

    it('a Direct To off the plan leaves the plan without legs (dto-offplan, 3-42)', async () => {
        const {unit, props} = await nav4();
        await plan(unit, props, 'LA', 'LB', 'LC');
        directTo(props, MAP_HOME, wpt('FA'));
        await settle(unit);
        const rows = mapRows();
        expect(rows[10].substring(29, 64)).toBe('.'.repeat(35));
        expect(rows.slice(13, 28).map(row => row[66]).join('')).toBe('.'.repeat(15));
        // The plan's squares stay, the target has its square, and its line runs from the aircraft
        for (const [x, y] of [[26, 10], [66, 10], [66, 30], [36, 30]]) {
            expect(part(rows, x - 1, y - 1, x + 1, y + 1), `the square at ${x}, ${y}`).toEqual(SQUARE);
        }
        expect(rows[25][46]).toBe('#');
    });

    it('a line stops one pixel short of a square and of the aircraft (section 3, dump A)', async () => {
        const {unit, props} = await nav4();
        directTo(props, MAP_HOME, wpt('EB'));
        await settle(unit);
        // The diamond, its dark ring, the line, the square's dark ring, the square
        expect(mapRows()[20]).toBe('.'.repeat(54) + '#####' + '.' + '#'.repeat(14) + '.' + '###' + '.'.repeat(34));
    });

    it('a symbol off the map is not drawn and its leg runs to the edge (section 4: "a symbol off the map is not drawn, its legs run to the edge")', async () => {
        const {unit, props} = await nav4();
        await plan(unit, props, 'HB', 'FF');
        const rows = mapRows();
        expect(rows[20]).toBe('.'.repeat(25) + '###' + '.' + '#'.repeat(24) + '.' + '#####' + '.' + '#'.repeat(52));
        // No square and no label of FF one pixel beyond the right edge: only its leg
        for (let y = 0; y < 40; y++) {
            expect(rows[y].substring(90), `row ${y}`).toBe(y === 20 ? '#'.repeat(22) : '.'.repeat(22));
        }
    });

    it('a symbol one pixel off the left, the top or the bottom edge is not drawn (section 4)', async () => {
        const {unit, props} = await nav4();
        // One waypoint at a time: nothing active, no line. Each label faces away from the aircraft, off the map too
        for (const ident of ['OL', 'OT', 'OB']) {
            await plan(unit, props, ident);
            expect(mapRows(), ident).toEqual(rowsOf(aircraftOnly()));
        }
    });
});

/** OBS pressed and the map after the engine has laid the course */
async function obsPressed(unit: HeadlessUnit): Promise<void> {
    unit.panel.obs();
    await settle(unit);
}

/** D-> over NAV 4 and ENT on its default, the active waypoint, which returns to NAV 4 (#728) */
async function directToDefault(unit: HeadlessUnit): Promise<void> {
    unit.panel.directTo();
    await unit.ticks();
    unit.panel.ent();
    await settle(unit);
    expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
}

/** The pixels of a map column from row `from` to row `to`, both included */
function columnOf(rows: readonly string[], x: number, from = 0, to = 39): string {
    return rows.slice(from, to + 1).map(row => row[x]).join('');
}

describe('NAV 4 in OBS mode (design of session 13, section 7.3; the trainer, 2026-12-08, report-session-13-obs.md, section 6)', () => {
    afterEach(() => {
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
    });

    it('one line through the active waypoint at the course, from edge to edge, and no leg of FPL 0; turning the course turns it (q6-nav4-obs, q6-nav4-330)', async () => {
        const {unit, props} = await nav4();
        await plan(unit, props, 'LA', 'LB', 'LC');
        const active = props.memory.nav.activeWaypoint;
        while (active.getActiveFplIdx() < 2) {
            active.sequenceToNextWaypoint();
        }
        await settle(unit);
        let rows = mapRows();
        // Leg mode: the legs LA - LB along row 10 and LB - LC down column 66, nothing beyond LC
        expect(rows[10].substring(29, 64)).toBe('#'.repeat(35));
        expect(columnOf(rows, 66)).toBe('.'.repeat(8) + '.###.' + '#'.repeat(15) + '.###.' + '.'.repeat(7));

        await obsPressed(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(unit.screen.text()[2].substring(3, 6)).toBe('180');
        rows = mapRows();
        // The course 180 through LC: column 66 from the top edge to the bottom edge, through LB's square and LC's, each
        // in its dark ring
        expect(columnOf(rows, 66)).toBe('#'.repeat(8) + '.###.' + '#'.repeat(15) + '.###.' + '#'.repeat(7));
        // No leg of FPL 0: LA - LB is gone, the squares stay
        expect(rows[10].substring(29, 64)).toBe('.'.repeat(35));
        for (const [x, y] of [[26, 10], [66, 10], [66, 30]]) {
            expect(part(rows, x - 1, y - 1, x + 1, y + 1), `the square at ${x}, ${y}`).toEqual(SQUARE);
        }

        // OBS put the cursor on the course: 90 clicks counterclockwise turn it to 090
        unit.panel.inner(-90);
        // The cursor off: Menu?, which shows while it is on, darkens map columns 0 to 34 of rows 22 to 30
        unit.panel.crsr();
        await settle(unit);
        expect(unit.screen.text()[2].substring(3, 6)).toBe('090');
        rows = mapRows();
        // Row 30 from the left edge to the right edge, through LC's square
        expect(rows[30]).toBe('#'.repeat(64) + '.###.' + '#'.repeat(43));
        // Column 66 holds only the two squares
        expect(columnOf(rows, 66)).toBe('.'.repeat(8) + '.###.' + '.'.repeat(15) + '.###.' + '.'.repeat(7));
        expect(unit.errors).toEqual([]);
    });

    it('after a Direct To in OBS mode, the course read from the indicator through the new waypoint, not the leg from the aircraft (4-39)', async () => {
        const {unit, props} = await nav4();
        directTo(props, MAP_HOME, wpt('EB'));
        await settle(unit);
        // The indicator's course, north, read: the GPS displayed
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', true);
        coreSimEnv().sim.set('NAV OBS:1', 'degrees', 0);
        await obsPressed(unit);
        expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        await directToDefault(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        const rows = mapRows();
        // Column 76 from edge to edge through EB, which stands on (76, 20)
        expect(columnOf(rows, 76)).toBe('#'.repeat(18) + '.###.' + '#'.repeat(17));
        // Nothing between the aircraft and EB: the Direct To's leg from the aircraft is not the course line
        expect(rows[20].substring(59, 74)).toBe('.'.repeat(15));
        expect(unit.errors).toEqual([]);
    });

    it('after a Direct To in OBS mode on the waypoint, the course held through it (#426)', async () => {
        const {unit, props} = await nav4();
        directTo(props, MAP_HOME, wpt('EB'));
        await settle(unit);
        await obsPressed(unit);
        expect(unit.screen.text()[2].substring(3, 6)).toBe('090');
        // The aircraft on EB: the map is centered on it, EB's square under the diamond
        const eb = wpt('EB');
        moveAircraft(eb.lat, eb.lon);
        await settle(unit);
        await directToDefault(unit);
        expect(unit.screen.text()[2].substring(3, 6)).toBe('090');
        // Row 20 from edge to edge through the diamond, in its dark ring
        expect(mapRows()[20]).toBe('#'.repeat(53) + '.' + '#####' + '.' + '#'.repeat(52));
        expect(unit.errors).toEqual([]);
    });
});

describe('NAV 4: symbols and labels (the KLN 89 trainer, 2026-12-08, report section 4 and F1)', () => {
    it('a waypoint twice in FPL 0 is drawn once (section 4)', async () => {
        const {unit, props} = await nav4();
        await plan(unit, props, 'LA', 'LB', 'LA');
        const rows = mapRows();
        // LA's label up-left (left of the aircraft, above it), and nothing up-right, where a second label would flip to
        expect(litBox(rows, (x, y) => x > 24 || y > 8)).toEqual({left: 18, top: 3, right: 24, bottom: 7});
        expect(part(rows, 27, 0, 50, 8)).toEqual(Array(9).fill('.'.repeat(24)));
    });

    it('labels face away from the aircraft: up-right, up-left, down-left, down-right, level, on its column (F1, FD1 to FD4)', async () => {
        const {unit, props} = await nav4();
        // The trainer's single targets by their offsets in dots, right and up, and the corner it showed
        const cases: [string, number, number, 'up' | 'down', 'right' | 'left'][] = [
            ['NE', 68, 7, 'up', 'right'],     // KMWC (+12, +13)
            ['NW', 44, 10, 'up', 'left'],     // KUES (-12, +10)
            ['SW', 47, 32, 'down', 'left'],   // 57C (-9, -12)
            ['SE', 65, 31, 'down', 'right'],  // Y78 (+9, -11)
            ['EL', 62, 20, 'down', 'right'],  // A (+6, 0): level goes down
            ['NC', 56, 15, 'up', 'right'],    // BAE (0, +5): on the column goes right
            ['NL', 55, 9, 'up', 'left'],      // 02C (-1, +11)
        ];
        for (const [ident, cx, cy, vertical, horizontal] of cases) {
            await plan(unit, props, ident);
            const rows = mapRows();
            // The label: what is lit outside the square with its ring and the diamond with its ring
            const box = litBox(rows, (x, y) => (Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2)
                || (Math.abs(x - 56) <= 3 && Math.abs(y - 20) <= 3))!;
            expect([box.top, box.bottom], ident).toEqual(vertical === 'up' ? [cy - 7, cy - 3] : [cy + 3, cy + 7]);
            expect(horizontal === 'right' ? box.left : box.right, ident).toBe(horizontal === 'right' ? cx + 3 : cx - 2);
        }
    });

    it("the aircraft is drawn last: its ring cuts a square it touches (F1, KMKE in fu-q-kmke-r40)", async () => {
        const {unit, props} = await nav4();
        await plan(unit, props, 'KE');
        const rows = mapRows();
        expect(part(rows, 54, 18, 58, 22)).toEqual(DIAMOND);
        // The square on (60, 21): its left column dark beside the diamond's right point
        expect(part(rows, 59, 20, 61, 22)).toEqual(['.##', '.##', '###']);
    });

    it("the later plan waypoint's label flips to the other side (FD6, KMWC and LJT)", async () => {
        const {unit, props} = await nav4();
        // WA and WB one pixel apart, both up-right of the aircraft: WA's label takes up-right, WB's flips to up-left
        await plan(unit, props, 'WA', 'WB');
        const rows = mapRows();
        const lit = (x: number) => rows.slice(3, 10).some(row => row[x] === '#');
        // WB's label ends at its cx - 2, WA's starts at its cx + 3, nothing between them
        expect([lit(63), lit(64), lit(65), lit(66), lit(67)]).toEqual([true, false, false, false, true]);
        expect(litBox(rows, (x, y) => y > 9 || x > 63)!.right).toBe(63);
        expect(litBox(rows, (x, y) => y > 9 || x < 64)!.left).toBe(67);
    });
});

describe('NAV 4: the nearest layers (the KLN 89 trainer, 2026-12-08, F2 and section 10)', () => {
    /** The 3 by 3 pixels at each of the nine nearest, and the 5 by 5 around the tenth */
    function nearestPictures(rows: string[]): string[][] {
        return MAP_NEAREST_PIXELS.map(([x, y]) => part(rows, x - 1, y - 1, x + 1, y + 1));
    }

    function tenth(rows: string[]): string[] {
        const [x, y] = MAP_TENTH_PIXEL;
        return part(rows, x - 2, y - 2, x + 2, y + 2);
    }

    it('VOR and APT show the nine nearest and the declutter hides them', async () => {
        const {unit, props} = await nav4();
        const settings = props.userSettings;
        settings.getSetting('nav4Vor').set(true);
        await settle(unit);
        expect(props.nearestLists.list('VOR')).toHaveLength(9);
        let rows = mapRows();
        expect(nearestPictures(rows)).toEqual(Array(9).fill(VOR_BOX));
        // The tenth VOR lies on the map, and is not drawn
        expect(tenth(rows)).toEqual(Array(5).fill('.....'));
        // Each with its label, away from the aircraft: V1 up-right of (60, 8)
        expect(litBox(rows, (x, y) => y > 6 || x < 62 || x > 75)).toEqual(LABEL_UP_RIGHT_OF_60_8);

        // The declutter hides the layer, the aircraft stays (section 10)
        props.memory.nav4.declutter = true;
        await settle(unit);
        expect(mapRows()).toEqual(rowsOf(aircraftOnly()));

        props.memory.nav4.declutter = false;
        settings.getSetting('nav4Vor').set(false);
        settings.getSetting('nav4Apt').set(true);
        await settle(unit);
        rows = mapRows();
        expect(nearestPictures(rows)).toEqual(Array(9).fill(PLUS));
        expect(tenth(rows)).toEqual(Array(5).fill('.....'));

        props.memory.nav4.declutter = true;
        await settle(unit);
        expect(mapRows()).toEqual(rowsOf(aircraftOnly()));
    });

    it('the nearest layers are drawn before the plan: its square cuts an airport, its label flips (a call of the design, 8.4)', async () => {
        const {unit, props} = await nav4();
        props.userSettings.getSetting('nav4Apt').set(true);
        // HF one pixel right of the airport A1 at (60, 8)
        setFlightplan(props, 0, [wpt('HF')]);
        await settle(unit);
        const rows = mapRows();
        // HF's square over the airport's, the airport's label up-right, HF's flipped to up-left: its last lit column
        // cx - 2
        const map = blankMap();
        label(map, 53, 1, 'HF');
        expect(part(rows, 53, 1, 59, 5)).toEqual(part(rowsOf(map), 53, 1, 59, 5));
        expect(part(rows, 60, 7, 62, 9)).toEqual(SQUARE);
        expect(rows[8][59]).toBe('.');
        expect(litBox(rows, (x, y) => y > 6 || x < 62 || x > 75)).toEqual(LABEL_UP_RIGHT_OF_60_8);
    });

    it("a VOR that is the Direct To's target off the plan only as a square, with one label (ruling 8: a call of the design)", async () => {
        const {unit, props} = await nav4();
        props.userSettings.getSetting('nav4Vor').set(true);
        directTo(props, MAP_HOME, wpt('V1'));
        await settle(unit);
        const rows = mapRows();
        expect(part(rows, 59, 7, 61, 9)).toEqual(SQUARE);
        expect(litBox(rows, (x, y) => y > 6 || x < 62 || x > 75)).toEqual(LABEL_UP_RIGHT_OF_60_8);
        expect(part(rows, 45, 0, 58, 6)).toEqual(Array(7).fill('.'.repeat(14)));
    });

    it("an airport of FPL 0 or the Direct To's target off it only as a square, with one label (ruling 9: a call of the design)", async () => {
        const {unit, props} = await nav4();
        props.userSettings.getSetting('nav4Apt').set(true);
        // A1 on (60, 8) is the plan's only waypoint
        setFlightplan(props, 0, [wpt('A1')]);
        await settle(unit);
        let rows = mapRows();
        expect(part(rows, 59, 7, 61, 9)).toEqual(SQUARE);
        expect(litBox(rows, (x, y) => y > 6 || x < 62 || x > 75)).toEqual(LABEL_UP_RIGHT_OF_60_8);
        expect(part(rows, 45, 0, 58, 6)).toEqual(Array(7).fill('.'.repeat(14)));

        // A Direct To to A2 on (60, 32), off the plan: its label down-right, nothing down-left
        directTo(props, MAP_HOME, wpt('A2'));
        await settle(unit);
        rows = mapRows();
        expect(part(rows, 59, 31, 61, 33)).toEqual(SQUARE);
        expect(litBox(rows, (x, y) => y < 34 || x < 62 || x > 75)).toMatchObject({left: 63, top: 35, bottom: 39});
        expect(part(rows, 45, 34, 58, 39)).toEqual(Array(6).fill('.'.repeat(14)));
    });

    it('a VOR of FPL 0 only as a square, with one label (dto-bae-auto)', async () => {
        const {unit, props} = await nav4();
        props.userSettings.getSetting('nav4Vor').set(true);
        // V1 at (60, 8) is the plan's only waypoint
        setFlightplan(props, 0, [wpt('V1')]);
        await settle(unit);
        const rows = mapRows();
        expect(part(rows, 59, 7, 61, 9)).toEqual(SQUARE);
        // Its label up-right; up-left, where a second label would flip to, is dark
        expect(litBox(rows, (x, y) => y > 6 || x < 62 || x > 75)).toEqual(LABEL_UP_RIGHT_OF_60_8);
        expect(part(rows, 45, 0, 58, 6)).toEqual(Array(7).fill('.'.repeat(14)));
    });
});

describe('NAV 4: SUA (3-43, 3-44)', () => {
    /** Two sectors of a Class B with one name, side by side: pixels 30 to 55 and 56 to 130 of rows 5 to 15 */
    function classB(): BoundaryFacility[] {
        const corner = (x: number, y: number): [number, number] => {
            const point = mapPixelPoint(x, y);
            return [point.lat, point.lon];
        };
        return [
            airspace('MAPTOWN', BoundaryType.ClassB, [corner(29.5, 4.5), corner(55.5, 4.5), corner(55.5, 15.5), corner(29.5, 15.5)]),
            airspace('MAPTOWN', BoundaryType.ClassB, [corner(55.5, 4.5), corner(130.5, 4.5), corner(130.5, 15.5), corner(55.5, 15.5)]),
        ];
    }

    it('a Class B outline without its inner sector borders, nor along the edge of the map (a mask: a call of the design, 8.4)', async () => {
        const {unit, props} = await nav4({airspaces: classB()});
        // The list has the area; SUA off draws nothing of it
        expect(props.nearestSua.list()).toHaveLength(1);
        expect(mapRows()).toEqual(rowsOf(aircraftOnly()));
        props.memory.nav4.sua = true;
        await settle(unit);
        expect(props.nearestSua.list().map(sua => sua.area.sectors.length)).toEqual([2]);
        // The area runs on beyond the right edge, where no outline is drawn
        const edge = '.'.repeat(30) + '#'.repeat(82);
        const side = '.'.repeat(30) + '#' + '.'.repeat(81);
        const expected = [DARK, DARK, DARK, DARK, DARK, edge, ...Array(9).fill(side), edge, DARK];
        expect(mapRows().slice(0, 17)).toEqual(expected);

        // Drawn before the plan: the ring of NE's square on (68, 7) cuts the outline (design 8.4)
        await plan(unit, props, 'NE');
        const rows = mapRows();
        expect(rows[5].substring(60, 71)).toBe('######.....');
        expect(part(rows, 67, 6, 69, 8)).toEqual(SQUARE);
    });

    it('outlines the sectors beyond 25 NM, without the border inside the area (#699)', async () => {
        const sector = (name: string, type: BoundaryType, west: number, east: number, south: number, north: number) => {
            const at = (e: number, n: number): [number, number] =>
                [MAP_HOME.lat + n / 60, MAP_HOME.lon + e / 60 / Math.cos(MAP_HOME.lat * Math.PI / 180)];
            return airspace(name, type, [at(west, south), at(east, south), at(east, north), at(west, north)]);
        };
        const {unit, props} = await nav4({
            range: 160, airspaces: [
                sector('BRAVO', BoundaryType.ClassB, 10, 42, -36, 36),
                sector('BRAVO', BoundaryType.ClassB, 42, 106, -36, 36),
                //With these four the list has five areas within 25 NM, so its circle does not grow to the second sector
                ...[-6, -2, 2, 6].map(n => sector(`R${n}`, BoundaryType.Restricted, -4, -3, n, n + 1)),
            ],
        });
        props.memory.nav4.sua = true;
        expect(props.nearestSua.list().map(sua => sua.area.sectors.length)).toEqual([1, 1, 1, 1, 1]);
        await unit.ticks(30 * CALC_TICK);

        // At 160 NM a pixel is 8 NM: the area covers columns 58 to 69 and rows 16 to 24, the border of its sectors lies
        // between columns 61 and 62
        const rows = mapRows();
        expect(rows[16].substring(58, 70)).toBe('#'.repeat(12));
        expect(rows[24].substring(58, 70)).toBe('#'.repeat(12));
        expect(rows.slice(16, 25).map(row => row[69]).join('')).toBe('#'.repeat(9));
        expect(rows.slice(17, 24).map(row => row.substring(61, 63))).toEqual(Array(7).fill('..'));
    });

    it('an area past all four edges of the map draws no outline on the map (a mask: a call of the design, 8.4)', async () => {
        // 60 NM east and west, 30 NM north and south of the aircraft: the map shows 28 and 10 NM
        const box = (east: number, north: number): [number, number] =>
            [MAP_HOME.lat + north / 60, MAP_HOME.lon + east / 60 / Math.cos(MAP_HOME.lat * Math.PI / 180)];
        const area = airspace('R-ALL', BoundaryType.Restricted, [box(-60, 30), box(60, 30), box(60, -30), box(-60, -30)]);
        const {unit, props} = await nav4({airspaces: [area]});
        props.memory.nav4.sua = true;
        await settle(unit);
        expect(props.nearestSua.list()).toHaveLength(1);
        expect(mapRows()).toEqual(rowsOf(aircraftOnly()));
    });

    it('SUA not drawn above 160 NM, whatever the altitude', async () => {
        // A restricted area far above the aircraft, 26 to 106 NM east, 36 NM north and south
        const box = (east: number, north: number): [number, number] =>
            [MAP_HOME.lat + north / 60, MAP_HOME.lon + east / 60 / Math.cos(MAP_HOME.lat * Math.PI / 180)];
        const area = airspace('R-MAP', BoundaryType.Restricted, [box(26, 36), box(106, 36), box(106, -36), box(26, -36)],
            {minFt: 30000, maxFt: 40000});
        const {unit, props} = await nav4({range: 160, airspaces: [area]});
        props.memory.nav4.sua = true;
        // The list's first search reaches 25 NM, the next one 50 NM
        await unit.ticks(4 * CALC_TICK);
        expect(props.nearestSua.list()).toHaveLength(1);
        // At 160 NM a pixel is 8 NM: the area covers columns 60 to 69 and rows 16 to 24
        const rows = mapRows();
        expect(rows[16].substring(60, 70)).toBe('#'.repeat(10));
        expect(rows[24].substring(60, 70)).toBe('#'.repeat(10));
        expect(rows.slice(16, 25).map(row => row[60] + row[69]).join('')).toBe('#'.repeat(18));

        props.userSettings.getSetting('nav4Range').set(240);
        await settle(unit);
        expect(mapRows()).toEqual(rowsOf(aircraftOnly()));

        // Decluttered, nothing at 160 either (3-45)
        props.userSettings.getSetting('nav4Range').set(160);
        props.memory.nav4.declutter = true;
        await settle(unit);
        expect(mapRows()).toEqual(rowsOf(aircraftOnly()));
    });
});

describe('NAV 4: no map', () => {
    it('nothing without a fix (a call of the design, 8.3)', async () => {
        const {unit, props} = await nav4({noFix: true});
        setFlightplan(props, 0, [wpt('NB')]);
        await settle(unit);
        expect(mapRows()).toEqual(Array(40).fill(DARK));
    });

    it('nothing in TK up without a track, the map north up (section 8, F7)', async () => {
        const {unit, props} = await nav4({orientation: 'TK'});
        await plan(unit, props, 'NB');
        expect(mapRows()).toEqual(Array(40).fill(DARK));

        props.userSettings.getSetting('nav4Orientation').set('N');
        await settle(unit);
        expect(mapRows()[20].substring(54, 59)).toBe('#####');
    });

    it('TK up draws the airplane at row 29 and turns the map by the track (section 8, tkup-1)', async () => {
        const {unit, props} = await nav4({orientation: 'TK'});
        // EB, 10 NM east, the only waypoint: nothing active, no DTK
        await plan(unit, props, 'EB');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        // East, a little every calculation tick, so that the track holds: EB is straight ahead, up
        for (let i = 1; i <= 4; i++) {
            moveAircraft(MAP_HOME.lat, MAP_HOME.lon + i * 0.01 / 60 / Math.cos(MAP_HOME.lat * Math.PI / 180));
            await unit.ticks(CALC_TICK);
        }
        const map = blankMap();
        center(map, 56, 0, SQUARE);
        center(map, 56, 29, AIRPLANE);
        expect(mapRows()).toEqual(rowsOf(map));
    });
});

describe('NAV 4: heading up (3-43; design of session 16, section 14)', () => {
    const panel = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><Airdata><IsInterfaced>true</IsInterfaced></Airdata>'
        + '<HeadingInput>true</HeadingInput></Input></Instrument></PlaneHTMLConfig>';

    it('turns the map by the true heading and draws the airplane at row 29: a waypoint ahead of the heading is straight up (3-43 for the airplane; the rotation by the made-true heading is a call of design 14)', async () => {
        // A variation of 5 east: the heading 85 magnetic is 90 true, due east, where EB lies at 10 NM
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await nav4({orientation: 'HDG', panelXml: panel});
        coreSimEnv().sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 85);
        await unit.ticks(4);
        await plan(unit, props, 'EB');
        const map = blankMap();
        center(map, 56, 0, SQUARE);
        center(map, 56, 29, AIRPLANE);
        expect(mapRows()).toEqual(rowsOf(map));
    });

    it('a heading 90 degrees off the waypoint puts it to the side, level with the airplane (independent geometry, a call of design 14)', async () => {
        // Heading 0 true: EB, 10 NM east, lies 29 columns right of the aircraft, level with the airplane at row 29
        const {unit, props} = await nav4({orientation: 'HDG', panelXml: panel});
        coreSimEnv().sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 0);
        await unit.ticks(4);
        await plan(unit, props, 'EB');
        // Only the symbols' boxes: EB's label stands beside its square
        const map = blankMap();
        center(map, 56, 29, AIRPLANE);
        expect(part(mapRows(), 50, 22, 62, 36)).toEqual(part(rowsOf(map), 50, 22, 62, 36));
        expect(part(mapRows(), 84, 28, 86, 30)).toEqual(['###', '###', '###']);
    });

    it('a lost heading leaves the map empty, and the setting stays HDG (#626: the program of the KLN 89 trainer, 2026-12-27, with HDG written into its memory, since it has no heading input)', async () => {
        const {unit, props} = await nav4({orientation: 'HDG', panelXml: panel});
        const sim = coreSimEnv().sim;
        sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 0);
        await unit.ticks(4);
        await plan(unit, props, 'EB');
        sim.set('L:KLN90B_HeadingInput', 'bool', false);
        await unit.advance(100);
        await settle(unit);
        expect(props.indicator.isHeadingAvailable()).toBe(false);
        expect(props.userSettings.getSetting('nav4Orientation').get()).toBe('HDG');
        expect(mapRows()).toEqual(Array(40).fill(DARK));
        // The heading returns, and the map with it
        sim.set('L:KLN90B_HeadingInput', 'bool', true);
        await unit.advance(100);
        await settle(unit);
        expect(part(mapRows(), 54, 27, 58, 31)).toEqual(AIRPLANE);
    });
});

describe('NAV 4: the boxes of its text (the KLN 89 trainer, 2026-12-08, sections 9 and 11, F4)', () => {
    /** NAV 4 with the box of the scan field, which Task 12's scan hands to the map: cells 17 to 22 of shifted row 3 */
    class BoxedNav4Page extends Nav4Page {
        protected override clearBoxes(): readonly ClearBox[] {
            return [[70, 31, 42, 9]];
        }
    }

    it("the scan field's box is dark: map columns 70 to 111, dot rows 31 to 39", async () => {
        const {unit, props} = await nav4();
        // A Direct To made on (70, 10) to BOX on (70, 38): its line runs down the box's first column
        directTo(props, mapPixelPoint(70, 10), wpt('BOX'));
        await settle(unit);
        let rows = mapRows();
        expect(rows.slice(11, 36).map(row => row[70]).join('')).toBe('#'.repeat(25));
        expect(part(rows, 69, 37, 71, 39)).toEqual(SQUARE);

        await showTestPage(unit, new BoxedNav4Page(props));
        await settle(unit);
        rows = mapRows();
        expect(part(rows, 70, 31, 111, 39)).toEqual(Array(9).fill('.'.repeat(42)));
        // The line outside the box stays, down to the box's first row
        expect(rows.slice(11, 31).map(row => row[70]).join('')).toBe('#'.repeat(20));
    });
});

describe('NAV 4: AUTO (the KLN 89 trainer, 2026-12-08, section 2 and F3; design 8.2)', () => {
    it('takes its range when the active waypoint changes, and keeps it at rest', async () => {
        const {unit, props} = await nav4({range: 0});
        // 10 NM east: 5 by the trainer's rule (2027-01-01, #662), 40 pixels right
        directTo(props, MAP_HOME, wpt('EB'));
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(5);
        expect(part(mapRows(), 95, 19, 97, 21)).toEqual(SQUARE);

        // At rest, without a change of the active waypoint, AUTO is not computed again
        props.memory.nav4.autoRangeNm = 7;
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(7);
        // 10 NM at 7 NM: 28.6 pixels right
        expect(part(mapRows(), 84, 19, 86, 21)).toEqual(SQUARE);

        // A new Direct To, 10 NM north: 12 is the first range greater than 10
        directTo(props, MAP_HOME, wpt('NB'));
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(12);

        // While the aircraft moves, it is computed at every redraw
        props.memory.nav4.autoRangeNm = 7;
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(12);
    });
});

describe('NAV 4: AUTO shows the waypoint in every orientation (the KLN 89 trainer, 2027-01-01, #662)', () => {
    /** NAV 4 in AUTO with a Direct To 50 NM away at the bearing; the aircraft flies the true track at 60 kt */
    async function flying(orientation: Nav4Orientation, bearing: number, track: number): Promise<PageProps> {
        const {unit, props} = await nav4({range: 0, orientation});
        const far = destination(MAP_HOME, bearing, 50);
        directTo(props, MAP_HOME, intersection('FAR', far.lat, far.lon));
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        for (let i = 1; i <= 4; i++) {
            const here = destination(MAP_HOME, track, i / 60);
            moveAircraft(here.lat, here.lon);
            await unit.ticks(CALC_TICK);
        }
        return props;
    }

    it.each<[string, Nav4Orientation, number, number, number, [number, number]]>([
        // the bearing of the waypoint, the track, the range, and the pixel of the waypoint: [56, 29] and 29 pixels a range, north up [56, 20] and 20
        ['behind in TK up', 'TK', 0, 180, 240, [56, 35]],
        ['ahead in TK up', 'TK', 0, 0, 60, [56, 5]],
        // 30 would show it too, but coming down from 500, with nothing active, the rule stops at 40 and keeps it
        ['abeam on the right in TK up', 'TK', 90, 0, 40, [92, 29]],
        ['abeam on the left in TK up', 'TK', 270, 0, 40, [20, 29]],
        ['to the south in north up, on a track of 0', 'N', 180, 0, 60, [56, 37]],
        ['to the north in north up, on a track of 180', 'N', 0, 180, 60, [56, 3]],
    ])('%s', async (_, orientation, bearing, track, range, pixel) => {
        const props = await flying(orientation, bearing, track);
        expect(props.memory.nav4.autoRangeNm).toBe(range);
        const map = mapRows();
        expect(part(map, pixel[0] - 1, pixel[1] - 1, pixel[0] + 1, pixel[1] + 1)).toEqual(SQUARE);
    });

    it('behind in DTK up, past the target of a Direct To', async () => {
        const {unit, props} = await nav4({range: 0, orientation: 'DTK'});
        const target = destination(MAP_HOME, 0, 10);
        directTo(props, MAP_HOME, intersection('FAR', target.lat, target.lon));
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        const past = destination(MAP_HOME, 0, 60);
        moveAircraft(past.lat, past.lon);
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(240);
        expect(part(mapRows(), 55, 34, 57, 36)).toEqual(SQUARE);
    });

    it('takes a larger range in OBS mode', async () => {
        const {unit, props} = await nav4({range: 0});
        directTo(props, MAP_HOME, wpt('NB'));
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(12);
        await obsPressed(unit);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        await settle(unit);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_OBS);
        // 10 NM north needs 13 NM there
        expect(props.memory.nav4.autoRangeNm).toBe(15);
    });

    /** NAV 4 north up at rest with a Direct To 24.2 NM north, whose AUTO came down from 500 to 30 and holds it, though 25 fits */
    async function holding30(): Promise<{unit: HeadlessUnit, props: PageProps}> {
        const {unit, props} = await nav4({range: 0});
        const north = destination(MAP_HOME, 0, 24.2);
        directTo(props, MAP_HOME, intersection('NN', north.lat, north.lon));
        await settle(unit);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        await settle(unit);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(30);
        return {unit, props};
    }

    it('takes the smaller range that fits when NAV 4 comes back after NAV 1, at rest', async () => {
        const {unit, props} = await holding30();
        unit.panel.inner(1);
        await settle(unit);
        unit.panel.inner(-1);
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(25);
    });

    it('takes the smaller range that fits when the orientation changes, at rest', async () => {
        const {unit, props} = await holding30();
        props.userSettings.getSetting('nav4Orientation').set('DTK');
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(25);
    });

    it('takes the smaller range that fits when AUTO is chosen again, at rest', async () => {
        const {unit, props} = await holding30();
        props.userSettings.getSetting('nav4Range').set(40);
        await settle(unit);
        props.userSettings.getSetting('nav4Range').set(0);
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(25);
    });

    it.each<Nav4Orientation>(['N', 'DTK'])('keeps its range while the fix is lost, %s', async orientation => {
        const {unit, props} = await nav4({range: 0, orientation});
        directTo(props, MAP_HOME, wpt('NB'));
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(12);
        const valid = vi.spyOn(props.gps, 'isValid').mockReturnValue(false);
        await settle(unit);
        expect(mapRows()).toEqual(Array(40).fill(DARK));
        expect(props.memory.nav4.autoRangeNm).toBe(12);
        valid.mockRestore();
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(12);
    });

    it('counts the waypoint after the active one in OBS mode too', async () => {
        const {unit, props} = await nav4({range: 0});
        const at = (ident: string, from: Position, bearing: number, nm: number) => {
            const position = destination(from, bearing, nm);
            return intersection(ident, position.lat, position.lon);
        };
        // The aircraft in the middle of the leg WW to EE; NN 40 NM north of EE: 52 NM needed in OBS mode, EE alone 2.7 NM
        setFlightplan(props, 0, [at('WW', MAP_HOME, 270, 5), at('EE', MAP_HOME, 90, 5), at('NN', destination(MAP_HOME, 90, 5), 0, 40)]);
        await settle(unit);
        await obsPressed(unit);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        await settle(unit);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('EE');
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(props.memory.nav4.autoRangeNm).toBe(60);
    });

    it('shows 500 NM with nothing active', async () => {
        const {props} = await nav4({range: 0});
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        expect(props.memory.nav4.autoRangeNm).toBe(500);
    });
});

describe('NAV 4: the aircraft in the middle of the map in OBS mode (the KLN 89 trainer, 2027-01-01, #738)', () => {
    /** The aircraft at 60 kt on a true track of 90, over some calculation ticks */
    async function flyEast(unit: HeadlessUnit): Promise<void> {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        for (let i = 1; i <= 4; i++) {
            moveAircraft(MAP_HOME.lat, MAP_HOME.lon + i * 0.01 / 60 / Math.cos(MAP_HOME.lat * Math.PI / 180));
            await unit.ticks(CALC_TICK);
        }
    }

    it('DTK up: the diamond at row 20, R is 20 rows, and the course points up; back in Leg mode row 29', async () => {
        const {unit, props} = await nav4({orientation: 'DTK'});
        // EB 10 NM east: the course 090 points up
        directTo(props, MAP_HOME, wpt('EB'));
        await settle(unit);
        expect(part(mapRows(), 54, 27, 58, 31)).toEqual(DIAMOND);
        await obsPressed(unit);
        unit.panel.crsr(); // Menu? covers cells of the map while the cursor is on
        await settle(unit);
        let rows = mapRows();
        expect(part(rows, 54, 18, 58, 22)).toEqual(DIAMOND);
        expect(columnOf(rows, 56, 3, 16)).toBe('#'.repeat(14)); // the OBS line up to EB at the top edge
        expect(rows[0].substring(55, 58)).toBe('###');
        unit.panel.obs();
        await settle(unit);
        rows = mapRows();
        expect(part(rows, 54, 27, 58, 31)).toEqual(DIAMOND);
    });

    it('TK up: the airplane at row 20, a waypoint behind at R on the bottom edge', async () => {
        const {unit, props} = await nav4({orientation: 'TK'});
        // 9 NM west of the aircraft, which flies east: 18 rows below it
        const west = destination(MAP_HOME, 270, 9);
        directTo(props, MAP_HOME, intersection('WB', west.lat, west.lon));
        await obsPressed(unit);
        unit.panel.crsr();
        await flyEast(unit);
        const rows = mapRows();
        expect(part(rows, 54, 18, 58, 22)).toEqual(AIRPLANE);
        expect(part(rows, 55, 37, 57, 39)).toEqual(SQUARE);
    });

    it('stays at row 29 with nothing active, where OBS lays no course', async () => {
        const {unit, props} = await nav4({orientation: 'TK'});
        unit.panel.obs();
        await flyEast(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        expect(part(mapRows(), 54, 27, 58, 31)).toEqual(AIRPLANE);
    });

    it('AUTO is computed again at rest when OBS is pressed, for the map with the aircraft in the middle', async () => {
        const {unit, props} = await nav4({range: 0, orientation: 'DTK'});
        // 15.3 NM ahead: 17 in Leg mode, and 19.9 NM needed in OBS mode (the trainer showed 17 and 20 for 15.6 NM, at rest)
        const ahead = destination(MAP_HOME, 90, 15.3);
        directTo(props, MAP_HOME, intersection('AHEAD', ahead.lat, ahead.lon));
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(17);
        await obsPressed(unit);
        await settle(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(20);
    });

    it('AUTO counts a waypoint behind no more than one ahead in OBS mode', async () => {
        const {unit, props} = await nav4({range: 0, orientation: 'TK'});
        const west = destination(MAP_HOME, 270, 9);
        directTo(props, MAP_HOME, intersection('WB', west.lat, west.lon));
        await flyEast(unit);
        expect(props.memory.nav4.autoRangeNm).toBe(40);
        await obsPressed(unit);
        await flyEast(unit);
        // 9 NM times 1.3 is 11.7, but coming down from 40 the rule stops at 15 and keeps it
        expect(props.memory.nav4.autoRangeNm).toBe(15);
    });
});

describe('NAV 4: the page (the KLN 89 trainer, 2026-12-04 section 6 and 2026-12-08; design of session 12, section 7)', () => {
    it('has no page bar, no page id and nothing in its page area; the canvas lies in the lit layer', async () => {
        const {unit} = await nav4();
        // Row 3 of the status column is the page's field (Nav4Page.test.ts)
        expect(unit.screen.text()).toEqual(['--.-nm|', '------|', '   Leg|', '>  0kt|'].map(row => row.padEnd(23, ' ')));
        expect(unit.screen.pageBarColumn()).toBeNull();
        const canvases = document.querySelectorAll('canvas');
        expect(canvases).toHaveLength(1);
        const canvas = canvases[0];
        expect([canvas.className, canvas.getAttribute('width'), canvas.getAttribute('height')]).toEqual(['nav4-map', '560', '200']);
        expect(canvas.closest('.glow > .screen')).not.toBeNull();
        expect(canvas.textContent).toBe('');
    });

    it('paints the canvas only when the map changed, and a canvas rendered anew (design 6.3)', async () => {
        // happy-dom has no 2D context: a recording one for every canvas, the map's and the painter's dot
        const calls: string[] = [];
        const context = new Proxy({}, {
            get: (_target, name) => (...args: unknown[]) => calls.push(`${String(name)} ${args.length > 0 && typeof args[0] === 'number' ? args.join(',') : ''}`.trim()),
            set: () => true,
        });
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
        const {unit, props} = await nav4();
        const clears = () => calls.filter(call => call.startsWith('clearRect')).length;
        // The first map, with the diamond: one paint of its five lines of dots
        expect(clears()).toBe(1);
        expect(calls.filter(call => call.startsWith('drawImage'))).toHaveLength(13);

        // Unchanged, nothing is painted
        await unit.ticks(4 * CALC_TICK);
        expect(clears()).toBe(1);

        directTo(props, MAP_HOME, wpt('EB'));
        await settle(unit);
        expect(clears()).toBe(2);

        // Another page over NAV 4 and back: a new canvas, painted though the map is the same
        const other = new Nav4Page(props);
        const nav4Page = mainPage(unit).getPage();
        mainPage(unit).pushPage(other);
        await unit.ticks();
        mainPage(unit).popPage(other);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBe(nav4Page);
        expect(clears()).toBe(4);
    });

    it('computes the map once per calculation tick, in a display tick (design 8.5)', async () => {
        const {unit} = await nav4();
        const redraw = vi.spyOn(Nav4Map.prototype, 'redraw');
        await unit.ticks(4 * CALC_TICK);
        expect(redraw).toHaveBeenCalledTimes(4);
    });
});

/*
 * NAV 4 with an approach (KLN 89 3-41, 5-13 to 5-27; the KLN 89 trainer, 2026-12-11, report-session-19b.md, A1 to A6 and
 * F2; design of session 19b, section 7): KAUW VOR/D 12 via D104U, whose DME arc of 21 NM around AUW turns left from the
 * 104 radial through 000 to CF12 on the 300 radial. The expected pixels are computed here from the waypoints by geo.ts,
 * north up: a point's bearing and distance from the aircraft, R = 20 pixels, independent of the map's projection. The
 * views are chosen so that no label covers what a test reads.
 */
describe('NAV 4 with an approach (the KLN 89 trainer, 2026-12-11; design of session 19b, section 7)', () => {
    afterEach(() => {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
    });

    const RAD = Math.PI / 180;
    const ARC_NM = 21;
    const RANGE = 10;
    /** A gap of two dark pixels or more along the circle; a line's neighbors are at most a diagonal, 1.41, apart */
    const GAP = 1.9;
    const fromAuw = (radial: number, nm: number): Position => destination(at(approachWorld().auw), radial, nm);
    /** The aircraft's position, as the receiver gives it to the map */
    const here = (props: PageProps): Position => ({lat: props.gps.coords.lat, lon: props.gps.coords.lon});

    /** The pixel of a point on the map north up at the range, 10 NM by default, the aircraft on (56, 20) */
    function pixelOf(aircraft: Position, point: Position, range = RANGE): [number, number] {
        const {bearing, nm} = fromTo(aircraft, point, SIM_EARTH_NM);
        const perPixel = range / 20;
        return [56 + nm * Math.sin(bearing * RAD) / perPixel, 20 - nm * Math.cos(bearing * RAD) / perPixel];
    }

    /** Whether a pixel of the 3 by 3 around the point is lit */
    function litNear(rows: readonly string[], [x, y]: [number, number]): boolean {
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const row = rows[Math.round(y) + dy];
                if (row !== undefined && row[Math.round(x) + dx] === '#') {
                    return true;
                }
            }
        }
        return false;
    }

    /** Whether the pixel of the point is lit */
    function litAt(rows: readonly string[], [x, y]: [number, number]): boolean {
        return rows[Math.round(y)]?.[Math.round(x)] === '#';
    }

    /** Points of a line from `a` to `b`, by default its middle, from 30 to 70 percent */
    function middle(a: [number, number], b: [number, number], ts: readonly number[] = [0.3, 0.4, 0.5, 0.6, 0.7]): [number, number][] {
        return ts.map(t => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] as [number, number]);
    }

    /**
     * The lit pixels within 1.5 pixels of the arc's circle between two radials, clockwise from `from` to `to`, as their
     * radials from AUW in the order of the walk
     */
    function arcPixels(rows: readonly string[], aircraft: Position, from: number, to: number, range = RANGE): number[] {
        const [cx, cy] = pixelOf(aircraft, at(approachWorld().auw), range);
        const radius = ARC_NM / (range / 20);
        const span = (to - from + 360) % 360;
        const found: number[] = [];
        rows.forEach((row, y) => {
            for (let x = 0; x < row.length; x++) {
                const dx = x - cx;
                const dy = y - cy;
                if (row[x] !== '#' || Math.abs(Math.hypot(dx, dy) - radius) > 1.5) {
                    continue;
                }
                const radial = (Math.atan2(dx, -dy) / RAD + 360) % 360;
                if ((radial - from + 360) % 360 <= span) {
                    found.push(radial);
                }
            }
        });
        return found.sort((a, b) => ((a - from + 360) % 360) - ((b - from + 360) % 360));
    }

    /** The gaps between neighbors of arcPixels and at both ends of the sector, in pixels along the circle */
    function gaps(radials: readonly number[], from: number, to: number, range = RANGE): number[] {
        const radius = ARC_NM / (range / 20);
        const along = [0, ...radials.map(radial => (radial - from + 360) % 360), (to - from + 360) % 360];
        return along.slice(1).map((value, i) => (value - along[i]) * RAD * radius);
    }

    /**
     * A unit at the position, KAUW VOR/D 12 via D104U loaded there into FPL 0 (the entry where the load puts it, the
     * nearest leg active), NAV 4 north up at the range, 10 NM by default, D104U at the distance from AUW, on the arc's
     * circle by default
     */
    async function approachMap(loadAt: Position, range = RANGE, d104uNm = ARC_NM): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const world = approachWorld();
        const start = intersection('D104U', fromAuw(104, d104uNm).lat, fromAuw(104, d104uNm).lon, {airport: 'KAUW'});
        const facilities = world.facilities.map(f => f === world.d104u ? start : f);
        const {unit, props} = await poweredUnit({position: loadAt, facilities: [...testDatabase(), ...facilities]});
        props.userSettings.getSetting('nav4Range').set(range);
        props.userSettings.getSetting('nav4Orientation').set('N');
        await setApproach(props, world.kauw, 'VOR/D 12', 'D104U');
        await settle(unit);
        await showPage(unit, 'NAV', 4);
        await settle(unit);
        return {unit, props};
    }

    /** The aircraft moved there, and the map after it */
    async function moveTo(unit: HeadlessUnit, position: Position): Promise<void> {
        moveAircraft(position.lat, position.lon);
        await settle(unit);
    }

    /** The plan flown to MA12, the MAP: two sequencings from the arc leg the load activated */
    async function toMap(unit: HeadlessUnit, props: PageProps): Promise<void> {
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(1);
        active.sequenceToNextWaypoint();
        active.sequenceToNextWaypoint();
        await settle(unit);
        expect([active.isDctNavigation(), active.getActiveWpt()!.icaoStruct.ident]).toEqual([false, 'MA12']);
    }

    /** The center of the square nearest to the point, within a pixel; throws without one */
    function squareAt(rows: readonly string[], [x, y]: [number, number]): [number, number] {
        for (const dy of [0, -1, 1]) {
            for (const dx of [0, -1, 1]) {
                const cx = Math.round(x) + dx;
                const cy = Math.round(y) + dy;
                if (part(rows, cx - 1, cy - 1, cx + 1, cy + 1).join('') === SQUARE.join('')) {
                    return [cx, cy];
                }
            }
        }
        throw new Error(`squareAt: no square at ${x}, ${y}`);
    }

    const nmFromAuw = (point: Position) => fromTo(at(approachWorld().auw), at(point), SIM_EARTH_NM).nm;
    /** On the arc's 350 radial, between the entry and CF12: the entry on the map at the right */
    const ON_SOLID = () => fromAuw(350, ARC_NM);
    /** On the 060 radial, on the dashed part */
    const ON_DASHED = () => fromAuw(60, ARC_NM);
    /** On the 120 radial, past D104U */
    const PAST_START = () => fromAuw(120, ARC_NM);
    /** The final course, HENNI to MA12, true */
    const finalCourse = () => fromTo(at(approachWorld().henni), at(approachWorld().ma12), SIM_EARTH_NM).bearing;

    it('draws the arc solid from the entry to CF12, a curve and not its chord (A2, high)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        expect(idents(props, 0)).toEqual(['D020U', 'CF12', 'HENNI', 'MA12', 'AUW']);
        await moveTo(unit, ON_SOLID());
        const rows = mapRows();
        const aircraft = here(props);
        // From the left edge to the diamond's ring, and from it to the entry's square's ring: no gap of a pixel
        for (const [from, to] of [[318, 345], [355, 15]]) {
            expect(Math.max(...gaps(arcPixels(rows, aircraft, from, to), from, to)), `${from} to ${to}`).toBeLessThan(1.5);
        }
        for (const radial of [320, 330, 340, 0, 5, 10, 15]) {
            expect(litNear(rows, pixelOf(aircraft, fromAuw(radial, ARC_NM))), `radial ${radial}`).toBe(true);
        }
        // The chord from the entry to CF12 lies up to 4 pixels inside the arc: dark below the aircraft, where the entry's
        // label does not reach
        const entry = pixelOf(aircraft, fromAuw(20, ARC_NM));
        const cf12 = pixelOf(aircraft, fromAuw(300, ARC_NM));
        expect(middle(entry, cf12, [0.5, 0.6, 0.7]).filter(point => litNear(rows, point))).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('draws the arc as a curve again after the range changed from 250 to 2 NM (the arcs are resampled by the range)', async () => {
        // The first map at 250 NM, where the arc's samples lie about 25 NM apart, then 2 NM on the arc
        const {unit, props} = await approachMap(fromAuw(20, 45), 250);
        await moveTo(unit, ON_SOLID());
        props.userSettings.getSetting('nav4Range').set(2);
        await settle(unit);
        const rows = mapRows();
        const aircraft = here(props);
        // Left and right of the diamond and its ring: no gap of a pixel, and a lit pixel at every point of the circle
        for (const [from, to] of [[342, 347.5], [352.5, 358]]) {
            expect(Math.max(...gaps(arcPixels(rows, aircraft, from, to, 2), from, to, 2)), `${from} to ${to}`).toBeLessThan(1.5);
        }
        for (const radial of [342, 344, 346, 354, 356, 358]) {
            expect(litNear(rows, pixelOf(aircraft, fromAuw(radial, ARC_NM), 2)), `radial ${radial}`).toBe(true);
        }
        expect(unit.errors).toEqual([]);
    });

    it('darkens the box of ARC: only ARC is lit there, the dashes beyond the entry run under it (A1, A5: the field clips labels)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        await moveTo(unit, ON_SOLID());
        expect(props.memory.nav.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('CF12');
        const rows = mapRows();
        // The dashes reach the box's top row from above: the 040 radial lies just above it, the 050 radial in it
        const [, top] = pixelOf(here(props), fromAuw(40, ARC_NM));
        const [, inside] = pixelOf(here(props), fromAuw(50, ARC_NM));
        expect([top < 31, inside > 31 && inside < 39]).toEqual([true, true]);
        expect(arcPixels(rows, here(props), 30, 42).length).toBeGreaterThan(0);
        // In the box, cells 17 to 22 of shifted row 3: ARC alone, its A as the trainer's, its lit dots in columns 70 to 81
        expect(litBox(rows, (x, y) => x < 70 || y < 31)).toEqual({left: 70, top: 33, right: 81, bottom: 37});
        expect(part(rows, 70, 33, 72, 37)).toEqual(['.#.', '#.#', '#.#', '###', '#.#']);
        expect(unit.errors).toEqual([]);
    });

    it('dashes the arc from the entry back to D104U (A2, high; the dashes are the core\'s, design 7.2)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        await moveTo(unit, ON_DASHED());
        const rows = mapRows();
        // From the entry's square's ring to the diamond's, and from it down to the bottom edge: lit dashes and dark gaps
        const sectors = [[28, 54], [66, 85]];
        const lit = sectors.flatMap(([from, to]) => arcPixels(rows, here(props), from, to));
        const dark = sectors.flatMap(([from, to]) => gaps(arcPixels(rows, here(props), from, to), from, to).slice(1, -1).filter(gap => gap > GAP));
        expect(lit.length).toBeGreaterThan(15);
        expect(dark.length).toBeGreaterThanOrEqual(3);
        expect(unit.errors).toEqual([]);
    });

    it('draws nothing beyond D104U, which has no symbol (A2, high)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        await moveTo(unit, PAST_START());
        const rows = mapRows();
        const aircraft = here(props);
        // The dashes reach toward D104U, and nothing is lit on the circle past it, but for the diamond on the 120 radial
        expect(arcPixels(rows, aircraft, 90, 103).length).toBeGreaterThan(0);
        expect(arcPixels(rows, aircraft, 106, 114)).toEqual([]);
        expect(arcPixels(rows, aircraft, 126, 160)).toEqual([]);
        const [x, y] = pixelOf(aircraft, fromAuw(104, ARC_NM)).map(Math.round);
        expect(part(rows, x - 2, y - 2, x + 2, y + 2).join('').split('#').length - 1).toBeLessThanOrEqual(3);
        expect(unit.errors).toEqual([]);
    });

    it('draws no dashed part when the entry is the published start (Review Focus 4: the aircraft outside the radials, 5-23)', async () => {
        // South of AUW, outside the arc's radials: the load puts the entry on D104U itself
        const {unit, props} = await approachMap(fromAuw(180, 3));
        expect(idents(props, 0)[0]).toBe('D104U');
        await moveTo(unit, ON_DASHED());
        let rows = mapRows();
        // Where the dashes were, the solid arc
        for (const [from, to] of [[28, 54], [66, 85]]) {
            expect(Math.max(...gaps(arcPixels(rows, here(props), from, to), from, to)), `${from} to ${to}`).toBeLessThan(1.5);
        }
        // D104U has its square now, as the entry; nothing on the circle beyond it
        await moveTo(unit, PAST_START());
        rows = mapRows();
        squareAt(rows, pixelOf(here(props), fromAuw(104, ARC_NM)));
        expect(arcPixels(rows, here(props), 108, 114)).toEqual([]);
        expect(arcPixels(rows, here(props), 126, 160)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('draws no dashed part and no error with a published start 0.2 NM off the arc\'s circle (#603)', async () => {
        const {unit, props} = await approachMap(fromAuw(180, 3), RANGE, ARC_NM + 0.2);
        expect(idents(props, 0)[0]).toBe('D104U');
        expect(nmFromAuw(props.memory.flightplans[0].getLegs()[0].wpt)).toBeCloseTo(21.2, 2);
        await moveTo(unit, ON_DASHED());
        const rows = mapRows();
        for (const [from, to] of [[28, 54], [66, 85]]) {
            expect(Math.max(...gaps(arcPixels(rows, here(props), from, to), from, to)), `${from} to ${to}`).toBeLessThan(1.5);
        }
        expect(unit.errors).toEqual([]);
    });

    it('dashes the arc from a published start 0.2 NM off the circle to the entry that MOVE? made of it (#603)', async () => {
        const {unit, props} = await approachMap(fromAuw(180, 3), RANGE, ARC_NM + 0.2);
        // Toward AUW on the 020 radial at 120 knots: the track meets the arc there
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await moveTo(unit, fromAuw(20, 45));
        await moveTo(unit, fromAuw(20, 44.5));
        const {flightplans, nav} = props.memory;
        expect(moveArcEntry(flightplans[0], 0, nav.activeWaypoint, props.gps)).toBe('moved');
        expect(idents(props, 0)[0]).toBe('D020U');
        await moveTo(unit, ON_DASHED());
        const sectors = [[28, 54], [66, 85]];
        const rows = mapRows();
        const dark = sectors.flatMap(([from, to]) => gaps(arcPixels(rows, here(props), from, to), from, to).slice(1, -1).filter(gap => gap > GAP));
        expect(dark.length).toBeGreaterThanOrEqual(3);
        await moveTo(unit, ON_SOLID());
        expect(Math.max(...gaps(arcPixels(mapRows(), here(props), 318, 345), 318, 345))).toBeLessThan(1.5);
        expect(unit.errors).toEqual([]);
    });

    it('draws no line from the MAP on, before and after it is passed; HENNI to MA12 is drawn (A3, high)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        await toMap(unit, props);
        const world = approachWorld();
        for (const [name, nm] of [['before', -1.5], ['after', 3]] as const) {
            await moveTo(unit, destination(at(world.ma12), finalCourse(), nm));
            expect(props.memory.nav.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('MA12');
            const rows = mapRows();
            const aircraft = here(props);
            const henni = pixelOf(aircraft, at(world.henni));
            const ma12 = pixelOf(aircraft, at(world.ma12));
            const auw = pixelOf(aircraft, at(world.auw));
            expect(middle(henni, ma12).filter(point => !litNear(rows, point)), `${name}: HENNI to MA12`).toEqual([]);
            // The pixels themselves: MA12's label may stand one column beside the leg
            expect(middle(ma12, auw, [0.4, 0.5, 0.6, 0.7]).filter(point => litAt(rows, point)), `${name}: MA12 to AUW`).toEqual([]);
            // The MAHP's square
            squareAt(rows, auw);
        }
        expect(unit.errors).toEqual([]);
    });

    it('draws no line past the MAP to a waypoint that follows the missed approach (the stop is the MAP, not the leg)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        const world = approachWorld();
        // An en route waypoint after the MAHP: its leg from AUW is not the approach's and is not drawn either
        const after = destination(at(world.auw), 250, 5);
        const fpl = props.memory.flightplans[0];
        fpl.insertLeg(fpl.getLegs().length, {wpt: waypointAt('AFTER', after), type: KLNLegType.USER});
        await settle(unit);
        expect(idents(props, 0)).toEqual(['D020U', 'CF12', 'HENNI', 'MA12', 'AUW', 'AFTER']);
        await toMap(unit, props);
        await moveTo(unit, destination(at(world.ma12), finalCourse(), -1.5));
        const rows = mapRows();
        const aircraft = here(props);
        const auw = pixelOf(aircraft, at(world.auw));
        const end = pixelOf(aircraft, after);
        expect(end[0]).toBeGreaterThan(0);
        expect(middle(auw, end, [0.3, 0.4, 0.5, 0.6, 0.7]).filter(point => litAt(rows, point))).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it("draws the MAHP's square and its bare label, AUW (A1, A3, high)", async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        await toMap(unit, props);
        await moveTo(unit, destination(at(approachWorld().ma12), finalCourse(), 1.5));
        const rows = mapRows();
        const [x, y] = squareAt(rows, pixelOf(here(props), at(approachWorld().auw)));
        // Below the aircraft and right of it: the label down-right, from cx + 3, rows cy + 3 to cy + 7, and nothing after it
        const expected = blankMap();
        label(expected, x + 3, y + 3, 'AUW');
        expect(part(rows, x + 3, y + 3, x + 15 + 3, y + 7)).toEqual(part(rowsOf(expected), x + 3, y + 3, x + 15 + 3, y + 7));
        expect(unit.errors).toEqual([]);
    });

    it('labels the approach waypoints with their bare idents: HENNI, not HENNIf (A1, high)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        // South-east of HENNI: its label up-left, away from the aircraft, and MA12's up-right
        await moveTo(unit, destination(at(approachWorld().henni), 120, 3));
        const rows = mapRows();
        const [x, y] = squareAt(rows, pixelOf(here(props), at(approachWorld().henni)));
        // Up-left: the last lit column cx - 2 (I of three columns), rows cy - 7 to cy - 3; H, E, N and N as the trainer's
        // letters before it, and nothing left of the H, where a longer label would begin
        const width = 3 + 1 + 3 + 1 + 4 + 1 + 4 + 1 + 3;
        const left = x - 2 - width + 1;
        expect(litBox(rows, (px, py) => px < left - 1 || px > x - 2 || py < y - 7 || py > y - 3)).toEqual({left, top: y - 7, right: x - 2, bottom: y - 3});
        const expected = blankMap();
        label(expected, left, y - 7, 'HENN');
        expect(part(rows, left, y - 7, left + 16, y - 3)).toEqual(part(rowsOf(expected), left, y - 7, left + 16, y - 3));
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To to CF12: its line from where it was made, the legs from CF12 up to the MAP, no arc (F2, high)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        await moveTo(unit, ON_SOLID());
        const made = here(props);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(made), 1);
        await settle(unit);
        let rows = mapRows();
        // No solid arc right of the diamond; the entry keeps its square
        expect(arcPixels(rows, made, 356, 15)).toEqual([]);
        squareAt(rows, pixelOf(made, fromAuw(20, ARC_NM)));
        // No dashed part either
        await moveTo(unit, ON_DASHED());
        rows = mapRows();
        expect(arcPixels(rows, here(props), 66, 85)).toEqual([]);
        // From near HENNI: the Direct To's line, CF12 to HENNI, HENNI to MA12, and nothing from MA12 to AUW
        const world = approachWorld();
        await moveTo(unit, destination(at(world.henni), 255, 2));
        rows = mapRows();
        const aircraft = here(props);
        const [cf12, henni, ma12, auw] = [world.cf12, world.henni, world.ma12, world.auw].map(wpt => pixelOf(aircraft, at(wpt)));
        expect(middle(cf12, henni).filter(point => !litNear(rows, point)), 'CF12 to HENNI').toEqual([]);
        expect(middle(henni, ma12).filter(point => !litNear(rows, point)), 'HENNI to MA12').toEqual([]);
        expect(middle(ma12, auw, [0.4, 0.5, 0.6, 0.7]).filter(point => litAt(rows, point)), 'MA12 to AUW').toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To to the MAP draws its line and no leg (a call of the design, 7.1: one rule for every target)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        const world = approachWorld();
        // Made 5 NM north of MA12: the line straight down to its square
        await moveTo(unit, destination(at(world.ma12), 0, 5));
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), 3);
        await settle(unit);
        const rows = mapRows();
        const aircraft = here(props);
        const [x, y] = squareAt(rows, pixelOf(aircraft, at(world.ma12)));
        expect(x).toBe(56);
        // Between the diamond's ring and the square's
        expect(columnOf(rows, 56, 24, y - 3)).toBe('#'.repeat(y - 3 - 24 + 1));
        const [henni, ma12, auw] = [world.henni, world.ma12, world.auw].map(wpt => pixelOf(aircraft, at(wpt)));
        expect(litNear(rows, [(henni[0] + ma12[0]) / 2, (henni[1] + ma12[1]) / 2]), 'HENNI to MA12').toBe(false);
        expect(litNear(rows, [(ma12[0] + auw[0]) / 2, (ma12[1] + auw[1]) / 2]), 'MA12 to AUW').toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('AUTO takes no more than 30 NM in approach arm (the KLN 89 trainer, 2027-01-01, #662)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        props.userSettings.getSetting('nav4Range').set(0);
        await toMap(unit, props);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 90);
        try {
            // 25 NM past MA12 on the final course, DTK up: MA12 lies behind, where 100 would be needed
            props.userSettings.getSetting('nav4Orientation').set('DTK');
            await moveTo(unit, destination(at(approachWorld().ma12), finalCourse(), 25));
            expect(props.memory.nav.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('MA12');
            expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
            expect(props.memory.nav4.autoRangeNm).toBe(30);
        } finally {
            coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        }
    });

    it('AUTO picks 1 NM near the MAP and keeps it past the MAP, the MAHP left out (A6, high; design 7.3)', async () => {
        const {unit, props} = await approachMap(fromAuw(20, 45));
        props.userSettings.getSetting('nav4Range').set(0);
        await toMap(unit, props);
        const ma12 = at(approachWorld().ma12);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 90);
        try {
            await moveTo(unit, destination(ma12, finalCourse(), -0.9));
            expect(props.memory.nav4.autoRangeNm).toBe(1);
            await moveTo(unit, destination(ma12, finalCourse(), 0.5));
            expect(props.memory.nav.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('MA12');
            expect(props.memory.nav4.autoRangeNm).toBe(1);
        } finally {
            coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        }
        expect(unit.errors).toEqual([]);
    });
});
