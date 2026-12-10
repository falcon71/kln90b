import {afterEach, describe, expect, it, vi} from 'vitest';
import {BoundaryFacility, BoundaryType, Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {HeadlessUnit} from '../../harness/boot';
import {mainPage, poweredUnit, poweredUnitWithoutFix, showTestPage} from '../../harness/pages';
import {PageProps} from '../../../src/pages/Page';
import {directTo, temporary} from '../../harness/navigation';
import {setFlightplan} from '../../harness/flightplan';
import {CALC_TICK, moveAircraft} from '../../harness/nearest';
import {
    MAP_HOME, MAP_NEAREST_PIXELS, MAP_TENTH_PIXEL, mapPixelPoint, mapWaypoints, testDatabase,
} from '../../harness/navdata';
import {
    AIRPLANE, blankMap, center, column, DIAMOND, label, litBox, mapRows, part, PLUS, rowsOf, SQUARE, VOR_BOX,
} from '../../harness/render/map';
import {Nav4Page} from '../../../src/pages/Nav4Page';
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
    // NAV 1 counterclockwise to NAV 4, north up: TK up at rest has no track and takes NAV 4 out of the page cycle
    // (Nav4Page.isAvailable); a NAV 4 shown stays shown when the orientation changes
    settings.getSetting('nav4Orientation').set('N');
    booted.unit.panel.inner(-1);
    await settle(booted.unit);
    expect(mainPage(booted.unit).getPage()).toBeInstanceOf(Nav4Page);
    settings.getSetting('nav4Orientation').set(options.orientation ?? 'N');
    await settle(booted.unit);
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
    it('labels face away from the aircraft at row 29, not from the middle of the map (F1; with nothing active north is up: a call of the design, 8.3)', async () => {
        const {unit, props} = await nav4({orientation: 'DTK'});
        // NC, 2.5 NM north: 7.25 rows above the aircraft at 29 rows to 10 NM, on row 22, below the middle row 20
        await plan(unit, props, 'NC');
        const rows = mapRows();
        expect(part(rows, 55, 21, 57, 23)).toEqual(SQUARE);
        expect(litBox(rows, (x, y) => y > 20 || x < 58)).toMatchObject({left: 59, top: 15, bottom: 19});
        expect(part(rows, 54, 27, 58, 31)).toEqual(DIAMOND);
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

/** D-> over NAV 4 and ENT on its default, the active waypoint, which shows NAV 1; then back to NAV 4 */
async function directToDefault(unit: HeadlessUnit): Promise<void> {
    unit.panel.directTo();
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
    expect(mainPage(unit).getPage()).not.toBeInstanceOf(Nav4Page);
    unit.panel.inner(-1);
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

    it('a lost heading draws exactly as north up, with the diamond, and the setting stays HDG (a call of design 14)', async () => {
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
        const heldRows = mapRows();
        // North up: EB 10 NM east is 20 columns right of the diamond at row 20
        expect(part(heldRows, 50, 14, 62, 26)).toEqual(part(rowsOf(aircraftOnly()), 50, 14, 62, 26));
        expect(part(heldRows, 75, 19, 77, 21)).toEqual(['###', '###', '###']);
    });
});

describe('NAV 4: the boxes of its text (the KLN 89 trainer, 2026-12-08, sections 9 and 11, F4)', () => {
    /** NAV 4 with the box of the scan field, which Task 12's scan hands to the map: cells 17 to 22 of shifted row 3 */
    class BoxedNav4Page extends Nav4Page {
        protected clearBoxes(): readonly ClearBox[] {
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
        // 10 NM east: 5 is the smallest range with it within 2.15 R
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

        // A new Direct To, 10 NM north: within 0.9 R up from 12 (a call of the design)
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

describe('NAV 4: the page (the KLN 89 trainer, 2026-12-04 section 6 and 2026-12-08; design of session 12, section 7)', () => {
    it('has no page bar, no page id and nothing in its page area; the canvas lies in the lit layer', async () => {
        const {unit} = await nav4();
        // Row 3 of the status column is the page's field (Nav4Page.test.ts)
        expect(unit.screen.text()).toEqual(['--.-nm|', '------|', '   Leg|', '>  0kt|'].map(row => row.padEnd(23, ' ')));
        expect(unit.screen.pageBarColumn()).toBeNull();
        const canvases = document.querySelectorAll('canvas');
        expect(canvases).toHaveLength(1);
        const canvas = canvases[0];
        expect([canvas.className, canvas.getAttribute('width'), canvas.getAttribute('height')]).toEqual(['nav4-map', '560', '240']);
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
