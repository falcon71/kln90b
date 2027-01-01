import {describe, expect, it, onTestFinished, vi} from 'vitest';
import {FixTypeFlags, LegTurnDirection} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {approach, Leg, withProcedures} from '@klncore/testing/navdata/procedures';
import {countPaints, mapRows, mapText} from '../../../harness/render/canvas';
import {Screen} from '../../../harness/render/screen';
import {savedFlightplan, storedSetting} from '../../../harness/storage';
import {courseDeg, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {standardRoute} from '../../../harness/fixtures';
import {NavMode} from '../../../../src/data/VolatileMemory';
import {recordMap} from '../../../harness/render/mapRecorder';
import {APR_ARM_SWITCH, HEADING_INPUT, LEG_OBS_SWITCH, NO_OBS, panelXml} from '../../../harness/panelXml';
import {activeIdent} from '../../../harness/readers';
import {bootOnStandardRoute} from '../../../harness/worldBoot';
import {MAP_GRIDS} from '../../../../src/controls/Canvas';

const RNAV = ApproachType.APPROACH_TYPE_RNAV;

describe('NAV 5 page', () => {
    // The same waypoint twice in a row (#19, #8) gives a flight plan leg without length, and the map projects it to
    // two identical points. Drawing it threw before the map skipped such legs (9f0b7e1).
    it('draws FPL 0 with the same waypoint twice in a row without an error (#8 9f0b7e1, characterization)', async () => {
        const kaaa = airport('KAAA', 46, 7);
        const abc = vor('ABC', 46.05, 7.05);
        const kbbb = airport('KBBB', 46.1, 7.1);
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb],
            position: {lat: 46, lon: 7},
            storage: savedFlightplan(0, [kaaa, abc, abc, kbbb]),
        });
        // The FPL activates at the first calculation tick with a GPS fix
        await settle(unit);
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.memory.navPage.activeWaypoint.getFutureLegs().map(l => l.wpt.icaoStruct.ident)).toEqual(['ABC', 'ABC', 'KBBB']);
        expect(unit.errors).toEqual([]);
        expect(Screen.read().status().left).toBe('NAV 5');
    });
});

/**
 * A DME arc around ABC from the 180 to the 270 radial (right, clockwise) or from the 270 to the 180 radial (left,
 * counterclockwise), through the south-west quarter. `arcEndNm` places the arc's end fix on its radial (on the circle,
 * 10 NM, by default); the rest of the approach lies on that radial, away from the VOR, unless `rest` places it.
 */
function arcApproach(turn: LegTurnDirection, o: {
    arcEndNm?: number, rest?: { faf: LatLon, map: LatLon, kprc: LatLon }
} = {}) {
    const abc = vor('ABC', 47.3, 8.3);
    const at = (bearing: number, nm: number) => pointFrom(abc, bearing, nm);
    const [from, to] = turn === LegTurnDirection.Right ? [180, 270] : [270, 180];
    const rest = o.rest ?? {faf: at(to, 14), map: at(to, 18), kprc: at(to, 18)};
    const arcbg = intersection('ARCBG', at(from, 10).lat, at(from, 10).lon);
    const arcen = intersection('ARCEN', at(to, o.arcEndNm ?? 10).lat, at(to, o.arcEndNm ?? 10).lon);
    const fafaa = intersection('FAFAA', rest.faf.lat, rest.faf.lon);
    const mapaa = intersection('MAPAA', rest.map.lat, rest.map.lon);
    const kprc = withProcedures(airport('KPRC', rest.kprc.lat, rest.kprc.lon), {
        approaches: [approach({
            type: RNAV, runway: '27',
            transitions: [{
                name: 'ARCBG', legs: [
                    Leg.IF(arcbg, FixTypeFlags.IAF),
                    Leg.AF(arcen, abc, {radiusNm: 10, fromRadial: from, toRadial: to, turn}),
                    Leg.TF(fafaa, FixTypeFlags.FAF),
                ],
            }],
            final: [Leg.TF(mapaa, FixTypeFlags.MAP)],
        })],
    });
    return {abc, at, kprc, facilities: [kprc, abc, arcbg, arcen, fafaa, mapaa]};
}

// #236: 25 NM is not a map scale any more; the arc tests use 20 NM
const ARC_MAP_RANGE = 20;

describe('NAV 5 page with a DME arc', () => {
    /**
     * Lit pixels of the NAV 5 map (99 x 78 pixels) in the four quarters around its center, less a margin of 2 pixels,
     * and `onRing(from, to)`: the lit pixels within 1.5 pixels of the 10 NM ring around ABC between two radials. The map
     * is north up with the aircraft in the middle and its range is the distance from the aircraft to the top of the
     * screen (Pilot's Guide 3-35), so the 20 NM of ARC_MAP_RANGE are half the map's height (1.95 pixels per NM) and the
     * 10 NM ring has a radius of 19.5 pixels. ABC is 0.5 NM west of the aircraft, which is the center of the map.
     */
    function readMap() {
        const rows = mapRows(document.querySelector('canvas'));
        const width = rows[0].length, height = rows.length;
        const cx = Math.floor(width / 2), cy = Math.floor(height / 2);
        const lit = (x0: number, x1: number, y0: number, y1: number) => {
            let n = 0;
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (rows[y][x] === '#') n++;
            return n;
        };
        const pxPerNm = (height / 2) / ARC_MAP_RANGE;
        const onRing = (fromRadial: number, toRadial: number) => {
            let n = 0;
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    if (rows[y][x] !== '#') continue;
                    const dx = x + 0.5 - (width / 2 - 0.5 * pxPerNm), dy = y + 0.5 - height / 2;
                    const radial = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
                    if (Math.abs(Math.hypot(dx, dy) - 10 * pxPerNm) <= 1.5 && radial >= fromRadial && radial <= toRadial) n++;
                }
            }
            return n;
        };
        return {
            ne: lit(cx + 2, width, 0, cy - 2), sw: lit(0, cx - 2, cy + 2, height),
            nw: lit(0, cx - 2, 0, cy - 2), se: lit(cx + 2, width, cy + 2, height), onRing,
        };
    }

    // Spec: Pilot's Guide 6-17 (the arc is flown, and so drawn, in the direction of the procedure, here through the
    // south-west quarter from the 180 to the 270 radial). 15d9b35 reverses the circle for right-hand arcs; without it
    // the right arc is drawn the long way round, through the other three quarters, and fills the north-east quarter.
    // (Reverting all of 15d9b35 only moved the arrowhead, so it is the SidStar line that the break removes.)
    // The map is north up and 20 NM, centered on the aircraft 0.5 NM east of the VOR; the rest of the plan lies far
    // south-west, so nothing but the arc can reach the north-east quarter. The north-west quarter holds labels.
    it.each([
        ['right', LegTurnDirection.Right, 240, 254],
        ['left', LegTurnDirection.Left, 196, 208],
    ] as const)('draws a %s arc through the south-west quarter only (#18)', async (_name, turn, fromRadial, toRadial) => {
        const w = arcApproach(turn);
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(225, 10),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [w.kprc]), nav5MapOrientation: 0, nav5MapRange: ARC_MAP_RANGE},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(activeIdent(unit)).toBe('ARCEN');
        // Not exactly onto the VOR: the unit throws there
        await moveAircraft(unit, pointFrom(w.abc, 90, 0.5), {groundspeedKt: 0});
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(2000);

        const map = readMap();
        expect(unit.errors).toEqual([]);
        // Nothing the long way round, in the north-east quarter
        expect(map.ne).toBe(0);
        // The solid arc itself, in a window of the sector between the entry (225) and the arc's end that holds no labels
        // or other lines (right 240 to 254, left 196 to 208). The line is one pixel wide, so a full line is the window's
        // length on the 19.5 pixel ring and at least half of it must be lit (measured 5 and 5 of about 4.8 and 4.1). The
        // dashed arc from the beginning to the entry lies on the other side of the entry. Without the solid arc (a map
        // that stops drawing it) no pixel is left in the window.
        const fullLine = (toRadial - fromRadial) * Math.PI / 180 * 19.5;
        expect(map.onRing(fromRadial, toRadial)).toBeGreaterThan(fullLine / 2);
    });

    // characterization: pins what NAV 5 draws today, and claims nothing about the real unit.
    // e290ea4: the arrow of the active arc ends at the point of the circle closest to the end fix, `arcData.endPoint`.
    // The map used the end fix itself, which is not on the circle when the procedure puts it off the arc, and the
    // GeoCircle threw "the specified point does not lie on this circle". The fix is 3 NM outside the circle on purpose:
    // an offset of 0.3 or 1 NM draws the same pixels with the end fix instead of the end point, so only 3 NM lets the
    // snapshot see the line to the wrong point. The rest of the approach is the one of the procedure tests.
    it('draws the arrow of an arc whose end fix is off the circle to its end point (#17, characterization)', async () => {
        const w = arcApproach(LegTurnDirection.Right, {
            arcEndNm: 13,
            rest: {faf: {lat: 47.1, lon: 7.9}, map: {lat: 47.0, lon: 8.0}, kprc: {lat: 47.0, lon: 8.0}},
        });
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(225, 10),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [w.kprc]), nav5MapRange: 10},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        // Precondition: ARCEN is active, so the map draws the arc with its arrow
        expect(activeIdent(unit)).toBe('ARCEN');
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.errors).toEqual([]);
        expect(unit.consoleErrors).toEqual([]);
        await expect(mapText(document.querySelector('canvas')))
            .toMatchFileSnapshot('./__snapshots__/nav5ArcEndOffCircle.txt');
    });
});

/** The standard route KAAA, ABC, KBBB in FPL 0, the aircraft at KAAA, NAV 5 on the left. */
async function nav5OnRoute(o: { storage?: Record<string, unknown>, panelXml?: string, magvar?: number } = {}) {
    const w = standardRoute();
    const map = recordMap({KAAA: w.kaaa, ABC: w.abc, KBBB: w.kbbb});
    const unit = await bootOnStandardRoute({storage: o.storage, panelXml: o.panelXml, magvar: o.magvar});
    await unit.panel.selectPage('L', 'NAV 5');
    await vi.advanceTimersByTimeAsync(1000);
    return {unit, map, w};
}

const HEADING_INPUT_XML = panelXml(HEADING_INPUT);

describe('NAV 5 page (characterization)', () => {
    it('shows FPL 0 north up at 40 NM with the aircraft 10 NM along the first leg', async () => {
        const w = standardRoute();
        const unit = await bootOnStandardRoute({position: pointFrom(w.kaaa, courseDeg(w.kaaa, w.abc), 10)});
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(1000);

        const screen = Screen.read();
        const blank = ' '.repeat(11);
        expect(screen.rows('L')).toEqual([blank, blank, blank, blank, blank, 'N^       40']);
        expect(screen.maskRows('L')).toEqual(Array(6).fill('.'.repeat(11)));
        await expect(mapText(document.querySelector('canvas')))
            .toMatchFileSnapshot('./__snapshots__/nav5Route.txt');
    });

    // 3-35 gives only the end points, 1 and 1000 NM. The steps between them are those of the AVsoftech trainer
    // (unreliable), as the maintainer reported them on #236 and adopted them. This pins the list the inner knob offers,
    // in its order, and claims nothing about the real unit.
    it('NAV 5 range scales (characterization)', async () => {
        const {unit} = await nav5OnRoute({storage: {nav5MapRange: 1}});
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', '1');

        const seen: string[] = [];
        for (let i = 0; i < 20; i++) {
            seen.push(unit.panel.focused('L').text.trim());
            await unit.panel.inner('L', 1);
        }
        expect(seen).toEqual([
            '1', '2', '3', '5', '7', '10', '15', '20', '30', '40', '60', '80', '120', '160', '240', '320', '480', '640', '1000',
            '1',
        ]);
    });

    // #236, the maintainer's ruling: a saved range that is not in the list (an earlier version offered 25 and 100 NM)
    // loads as the default, 40 NM, and is saved so
    it('loads a saved range of 25 NM, which the list does not have, as 40 NM (#236)', async () => {
        const {unit} = await nav5OnRoute({storage: {nav5MapRange: 25}});

        expect(Screen.read().rows('L')[5]).toBe('N^       40'); // before: 'N^       25'
        await vi.advanceTimersByTimeAsync(2000);
        expect(storedSetting(unit, 'nav5MapRange')).toBe(40);
    });
});

// The design of session 12, 6.3 (#577): the canvas is painted from the map's grid when the grid changed, a clear and
// one square of 4 by 4 canvas pixels per lit pixel; an unchanged map is not painted again. happy-dom has no 2D context,
// so this test gives the canvas a fake one. A call of the design
describe('NAV 5 map painting (#577, a call of the design)', () => {
    it('paints when the map changed, not while it stays the same, and clears it without a fix', async () => {
        const canvas = {clearRect: vi.fn(), fillRect: vi.fn(), fillStyle: ''};
        const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
            .mockImplementation(((type: string) => type === '2d' ? canvas : null) as unknown as typeof HTMLCanvasElement.prototype.getContext);
        onTestFinished(() => getContext.mockRestore());
        const {unit} = await nav5OnRoute();

        const el = document.querySelector('canvas')!;
        const grid = MAP_GRIDS.get(el);
        const lit = mapRows(el).join('').split('').filter(c => c === '#').length;
        expect(lit).toBeGreaterThan(20); // Precondition: the route and the aircraft
        expect(canvas.clearRect).toHaveBeenCalledTimes(1);
        expect(canvas.fillRect).toHaveBeenCalledTimes(lit);
        expect(canvas.fillStyle).toBe('#00D109');

        // Eight more redraws of the same map paint nothing, and draw into the same grid
        canvas.clearRect.mockClear();
        canvas.fillRect.mockClear();
        await vi.advanceTimersByTimeAsync(2000);
        expect(canvas.clearRect).not.toHaveBeenCalled();
        expect(canvas.fillRect).not.toHaveBeenCalled();
        expect(MAP_GRIDS.get(el)).toBe(grid);

        // Without a fix the map is empty: one clear, nothing filled
        vi.spyOn(unit.props.sensors.in.gps, 'isValid').mockReturnValue(false);
        await vi.advanceTimersByTimeAsync(1000);
        expect(canvas.clearRect).toHaveBeenCalledTimes(1);
        expect(canvas.fillRect).not.toHaveBeenCalled();
        expect(mapRows(el).join('')).not.toContain('#');
    });

    // A page closed over NAV 5 (here the Direct To page: D->, CLR and ENT, 3-29) renders NAV 5 again with a new canvas element. The
    // map is the same as before, parked, so the grid does not change: the new element is painted all the same, within
    // the display tick that renders it, and its grid is registered. Before the fix it stayed blank until the map changed
    // (the final review of session 12)
    it('paints the new canvas of NAV 5 rendered again after a page over it closes, though the map did not change', async () => {
        const paints = countPaints();
        const {unit} = await nav5OnRoute();
        const before = document.querySelector('canvas')!;
        expect(paints(before)).toBe(1); // Precondition: the first map

        await unit.panel.dct();
        expect(Screen.read().status().left).not.toBe('NAV 5'); // Precondition: the Direct To page covers NAV 5
        await unit.panel.clr();
        await unit.panel.ent(); // closes the Direct To page; one display tick

        const after = document.querySelector('canvas')!;
        expect(Screen.read().status().left).toBe('NAV 5');
        expect(after).not.toBe(before);
        expect(paints(after)).toBe(1);
        expect(mapRows(after).join('')).toBe(mapRows(before).join(''));
        expect(mapRows(after).join('')).toContain('#');
    });
});

describe('NAV 5 page map', () => {
    // 3-34, 3-35: FPL 0 waypoints are drawn with their number on the FPL 0 page, lines connect them, and the leg to the
    // active waypoint ends in an arrowhead. 3-35: north up and DTK up draw the aircraft as a diamond ("$" in the map
    // font). The aircraft is at KAAA, so the first leg is active and ABC is the active waypoint.
    it('draws the FPL 0 waypoints by number, the active leg as an arrow and the next leg as a line (3-34, 3-35)', async () => {
        const {unit, map} = await nav5OnRoute();
        expect(activeIdent(unit)).toBe('ABC');

        expect(map.drawn).toEqual([
            'arrow KAAA ABC',
            'line ABC KBBB',
            'icon 1 KAAA',
            'icon 2 ABC',
            'icon 3 KBBB',
            'icon $ KAAA', // the diamond
        ]);
    });

    // 3-34: the lines connect all waypoints of FPL 0, also the legs behind the aircraft. With the aircraft past ABC the
    // second leg is the active one: the first leg is a plain line, the second one carries the arrow.
    it('draws the legs before the active leg as lines (3-34)', async () => {
        const {unit, map, w} = await nav5OnRoute({storage: {turnAnticipation: false}});
        const course = courseDeg(w.kaaa, w.abc);
        await moveAircraft(unit, pointFrom(w.abc, course, 0.3), {groundspeedKt: 120, trackTrue: course});
        await vi.advanceTimersByTimeAsync(1000);
        expect(activeIdent(unit)).toBe('KBBB');

        expect(map.drawn.filter(d => d.startsWith('arrow') || d.startsWith('line'))).toEqual([
            'line KAAA ABC',
            'arrow ABC KBBB',
        ]);
    });

    // 3-34 (figure 3-109): a Direct To waypoint that is not in FPL 0 is marked with a star ("%" in the map font), and the
    // arrow runs to it from where the Direct To started. The FPL 0 waypoints stay numbered. Whether the route lines stay
    // during such a Direct To is not asserted.
    it('marks an off-plan Direct To waypoint with the star and draws the arrow to it (3-34)', async () => {
        const w = standardRoute();
        const xyz = vor('XYZ', 47.2, 8.0);
        const map = recordMap({KAAA: w.kaaa, ABC: w.abc, KBBB: w.kbbb, XYZ: xyz});
        const unit = await bootOnStandardRoute({facilities: [xyz]});
        await unit.panel.directTo('XYZ', {waitMs: 2000}); // two calculation ticks
        expect(activeIdent(unit)).toBe('XYZ');
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(1000);

        expect(map.drawn).toContain('arrow KAAA XYZ');
        expect(map.drawn.filter(d => d.startsWith('icon'))).toEqual([
            'icon % XYZ', // the star
            'icon 1 KAAA',
            'icon 2 ABC',
            'icon 3 KBBB',
            'icon $ KAAA',
        ]);
    });

    // 3-35 (figure 3-117): with NAV 5 on the left and a waypoint page on the right, the waypoint of that page is marked
    // with a small plus ("+" in the map font)
    it('marks the waypoint of the page on the right with "+" (3-35)', async () => {
        const w = standardRoute();
        const xyz = vor('XYZ', 47.2, 8.0);
        const map = recordMap({KAAA: w.kaaa, ABC: w.abc, KBBB: w.kbbb, XYZ: xyz});
        const unit = await bootOnStandardRoute({facilities: [xyz]});
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'XYZ');
        await unit.panel.cursor('R');
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('R')[0].slice(0, 5)).toBe(' XYZ ');

        expect(map.drawn.filter(d => d.startsWith('icon'))[0]).toBe('icon + XYZ');
    });

    // The design of session 12, 6.2 (#577): every line before the first symbol, so that the ring of the + cuts the lines
    // of FPL 0 and not the other way round. A call of the design: the real unit's order of drawing is not known
    it('draws the + of the waypoint page after the lines of FPL 0 (#577, a call of the design)', async () => {
        const w = standardRoute();
        const xyz = vor('XYZ', 47.2, 8.0);
        const map = recordMap({KAAA: w.kaaa, ABC: w.abc, KBBB: w.kbbb, XYZ: xyz});
        const unit = await bootOnStandardRoute({facilities: [xyz]});
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'XYZ');
        await unit.panel.cursor('R');
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(1000);

        expect(map.drawn).toEqual([
            'arrow KAAA ABC', 'line ABC KBBB', 'icon + XYZ', 'icon 1 KAAA', 'icon 2 ABC', 'icon 3 KBBB', 'icon $ KAAA',
        ]);
    });

    // The design of session 12, 6.2 (#577): the lines of a Direct To or an OBS course to a waypoint outside FPL 0 come
    // before every symbol, the star of that waypoint included. A call of the design
    it.each([
        ['an off-plan Direct To', false],
        ['the OBS course of an off-plan waypoint', true],
    ] as const)('draws the line of %s before the star and every other symbol (#577, a call of the design)', async (_name, obs) => {
        const w = standardRoute();
        const xyz = vor('XYZ', 47.2, 8.0);
        const map = recordMap({KAAA: w.kaaa, ABC: w.abc, KBBB: w.kbbb, XYZ: xyz});
        const unit = await bootOnStandardRoute({facilities: [xyz]});
        await unit.panel.directTo('XYZ', {waitMs: 2000});
        if (obs) {
            await unit.panel.obsMode();
        }
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(1000);

        const isLine = (d: string) => /^(plain|arrow|line) /.test(d);
        // Preconditions: the arrow or the two halves of the course through XYZ, and the star
        expect(map.drawn.filter(d => isLine(d) && d.includes('XYZ'))).toHaveLength(obs ? 2 : 1);
        expect(map.drawn).toContain('icon % XYZ');
        const firstSymbol = map.drawn.findIndex(d => !isLine(d));
        expect(map.drawn.slice(firstSymbol).filter(isLine)).toEqual([]);
    });

    // 3-35: the range is the distance from the aircraft to the top of the map. North up the aircraft is in the middle
    // of the map (99 x 78 map pixels, center 49.5, 39), so at 10 NM a point 8 NM north is 8/10 of the 39 pixels above
    // it, at y = 39 - 31.2 = 7.8, and a point 8 NM east is 31.2 pixels right of it, at x = 80.7.
    it('draws north up with the range from the aircraft to the top (3-35)', async () => {
        const w = standardRoute();
        const n = pointFrom(w.kaaa, 0, 8), e = pointFrom(w.kaaa, 90, 8);
        const north = intersection('NORTH', n.lat, n.lon);
        const east = intersection('EAST', e.lat, e.lon);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [w.kaaa, north, east], position: {lat: w.kaaa.lat, lon: w.kaaa.lon},
            storage: {...savedFlightplan(0, [w.kaaa, north, east]), nav5MapRange: 10, nav5MapOrientation: 0},
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(1000);

        const at = (sym: string) => map.pixels.find(p => p[0] === sym)!;
        expect(Math.abs(at('$')[1] - 49.5)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('$')[2] - 39)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('2')[1] - 49.5)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('2')[2] - 7.8)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('3')[1] - 80.7)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('3')[2] - 39)).toBeLessThanOrEqual(1);
    });

    // 3-34, 3-35: desired track up turns the map so that the course points up, and 3-35: the range is the distance from
    // the aircraft to the top of the map. Where the aircraft sits on the map is the layout of the code, not a statement
    // of those pages: three quarters down (y = 58.5 of 78). With it, at 10 NM a waypoint 8 NM ahead on the desired
    // track of 060 is 8/10 of the 58.5 pixels above the aircraft, at x = 49.5, y = 11.7.
    it('draws desired track up with the course pointing up (3-34, 3-35)', async () => {
        const w = standardRoute();
        const ahead = pointFrom(w.kaaa, 60, 8);
        const wpt = intersection('AHEAD', ahead.lat, ahead.lon);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [w.kaaa, wpt], position: {lat: w.kaaa.lat, lon: w.kaaa.lon},
            storage: {...savedFlightplan(0, [w.kaaa, wpt]), nav5MapRange: 10, nav5MapOrientation: 1},
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(1000);

        const at = (sym: string) => map.pixels.find(p => p[0] === sym)!;
        expect(Math.abs(at('$')[1] - 49.5)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('$')[2] - 58.5)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('2')[1] - 49.5)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('2')[2] - 11.7)).toBeLessThanOrEqual(1);
    });

    // #431: the aircraft of a shaking parked airplane moves by a centimeter, far less than a map pixel at any range. The
    // map centered on a half pixel (x = 49.5, and y = 58.5 except north up), where such a move rounded the symbol one
    // pixel to either side. The aircraft now sits on that point rounded to a whole pixel, a half pixel toward the top
    // left, so that north up column 49 has 49 columns on either side (#446). Track up needs 2 kt (3-35), so there the
    // aircraft taxis north at 3 kt (1.39e-5 degrees a second) while it shakes.
    for (const [orientation, name, symbol, pixel] of [
        [0, 'north up', '$', [49, 39]],
        [1, 'desired track up', '$', [49, 58]],
        [2, 'actual track up', '#', [49, 58]],
        [3, 'heading up', '#', [49, 58]],
    ] as const) {
        it(`keeps the aircraft on one pixel while the aircraft shakes, ${name} (#431)`, async () => {
            const w = standardRoute();
            const ahead = pointFrom(w.kaaa, 60, 8);
            const wpt = intersection('AHEAD', ahead.lat, ahead.lon);
            const map = recordMap();
            const unit = await bootUnit({
                facilities: [w.kaaa, wpt], position: {lat: w.kaaa.lat, lon: w.kaaa.lon},
                storage: {...savedFlightplan(0, [w.kaaa, wpt]), nav5MapRange: 1000, nav5MapOrientation: orientation},
                panelXml: orientation === 3 ? HEADING_INPUT_XML : undefined,
            });
            unit.env.sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 123);
            await settle(unit);
            await unit.panel.selectPage('L', 'NAV 5');
            await vi.advanceTimersByTimeAsync(1000);

            const taxi = orientation === 2 ? 1.39e-5 : 0;
            const seen: number[][] = [];
            for (const [i, [dLat, dLon]] of [[1, 1], [-1, -1], [1, -1], [-1, 1], [0, 0]].entries()) {
                await moveAircraft(unit, {lat: w.kaaa.lat + (i + 1) * taxi + dLat * 1e-7, lon: w.kaaa.lon + dLon * 1e-7},
                    {groundspeedKt: taxi === 0 ? 0 : 3});
                const [, x, y] = map.pixels.find(p => p[0] === symbol)!;
                seen.push([x, y]);
            }
            expect(seen).toEqual([pixel, pixel, pixel, pixel, pixel]);
        });
    }

    // 3-35: actual track up and heading up draw the aircraft symbol instead of the diamond ("#" in the map font)
    it('draws the aircraft symbol track up (3-35)', async () => {
        const {unit, map} = await nav5OnRoute({storage: {nav5MapOrientation: 2}});
        await moveAircraft(unit, {lat: 47.05, lon: 8.05}, {groundspeedKt: 120, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(500);

        expect(map.drawn.filter(d => d.startsWith('icon $') || d.startsWith('icon #'))).toEqual(['icon # 47.0500,8.0500']);
    });

    // 3-35, 3-38: the track up map can only be shown when the aircraft moves at 2 kt or more. Standing still, nothing
    // is drawn, and the orientation field has no track to show.
    it('draws nothing track up while the aircraft stands still (3-35, 3-38)', async () => {
        const {map} = await nav5OnRoute({storage: {nav5MapOrientation: 2}});
        map.reset();
        await vi.advanceTimersByTimeAsync(1000);

        expect(map.drawn).toEqual([]);
        expect(mapRows(document.querySelector('canvas')).join('')).not.toContain('#');
        expect(Screen.read().rows('L')[5].slice(0, 4)).toBe('---°');
    });

    // 3-34, 3-35: away from the orientation field, DTK, TK and HDG up show their value with the degree sign in the
    // lower left; North up shows N with the up arrow. The DTK of the first leg is the course KAAA to ABC, 049.6 by
    // geo.ts, so 050.
    it.each([
        ['north up', 0, 'N^  '],
        ['desired track up', 1, '050°'],
    ] as const)('shows %s as the orientation value (3-34, 3-35)', async (_name, orientation, text) => {
        await nav5OnRoute({storage: {nav5MapOrientation: orientation}});

        expect(Screen.read().rows('L')[5].slice(0, 4)).toBe(text);
    });

    // 3-35 (figure 3-115): track up shows the actual track, here the 090 the aircraft moves on
    it('shows the actual track as the orientation value track up (3-35)', async () => {
        const {unit} = await nav5OnRoute({storage: {nav5MapOrientation: 2}});
        await moveAircraft(unit, {lat: 47.05, lon: 8.05}, {groundspeedKt: 120, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(500);

        expect(Screen.read().rows('L')[5].slice(0, 4)).toBe('090°');
    });

    // 3-35: the value is a magnetic bearing. With a variation of 10 degrees east, magnetic = true - 10: the true track
    // 090 shows as 080 and the DTK of the first leg (049.6 true) as 040 (039.6).
    it.each([
        ['actual track', 2, '080°'],
        ['desired track', 1, '040°'],
    ] as const)('shows the %s orientation value in magnetic degrees (3-35)', async (_name, orientation, text) => {
        const {unit} = await nav5OnRoute({storage: {nav5MapOrientation: orientation}, magvar: 10});
        await moveAircraft(unit, {lat: 47.0, lon: 8.0}, {groundspeedKt: 120, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(500);

        expect(Screen.read().rows('L')[5].slice(0, 4)).toBe(text);
    });

    // 3-35: heading up shows the heading, here the gyro's 123
    it('shows the heading as the orientation value heading up (3-35)', async () => {
        const {unit} = await nav5OnRoute({storage: {nav5MapOrientation: 3}, panelXml: HEADING_INPUT_XML});
        unit.env.sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 123);
        await vi.advanceTimersByTimeAsync(1500);

        expect(Screen.read().rows('L')[5].slice(0, 4)).toBe('123°');
    });

    // 3-34, 3-35: on the orientation field the inner knob offers N, DTK and TK up, and HDG up only with a heading
    // input. While the cursor is on the field it shows the choice with the up arrow.
    it.each([
        ['without', undefined, ['N^  ', 'DTK^', 'TK^ ']],
        ['with', HEADING_INPUT_XML, ['N^  ', 'DTK^', 'TK^ ', 'HDG^']],
    ] as const)('offers the orientations %s a heading input (3-34, 3-35)', async (_name, panelXml, choices) => {
        const {unit} = await nav5OnRoute({panelXml});
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'N^');

        const seen: string[] = [];
        for (let i = 0; i < choices.length + 1; i++) {
            seen.push(unit.panel.focused('L').text);
            await unit.panel.inner('L', 1);
        }
        expect(seen).toEqual([...choices, 'N^  ']);
    });

    // 3-34: the cursor first lands on the range scale, also after it was left on the orientation and turned off and on
    // (the unit does not remember the field, checked in the KLN 89 trainer, 2026-10-11, #355)
    it('puts the cursor on the range scale again when it is turned off and on (3-34, #355)', async () => {
        const {unit} = await nav5OnRoute();
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -1);
        expect(unit.panel.focused('L')).toMatchObject({row: 5, col: 0}); // Precondition: the orientation

        await unit.panel.cursor('L');
        await unit.panel.cursor('L');

        expect(unit.panel.focused('L')).toEqual({row: 5, col: 7, text: '  40'});
    });

    // 3-34: the left cursor on NAV 5 visits two fields, the range scale and the orientation counterclockwise from it,
    // and stops at the orientation (4-3, #218). This is the sibling of the #232 test below.
    it('visits the orientation and the range scale with the cursor (3-34)', async () => {
        const {unit} = await nav5OnRoute();
        await unit.panel.cursor('L');
        expect(Screen.read().status().left).toBe('CRSR');

        const seen = [unit.panel.focused('L')];
        await unit.panel.outer('L', -1);
        seen.push(unit.panel.focused('L'));
        await unit.panel.outer('L', -1);
        seen.push(unit.panel.focused('L'));

        expect(new Set(seen.slice(0, 2).map(f => `${f.row},${f.col},${f.text}`))).toEqual(new Set(['5,0,N^  ', '5,7,  40']));
        expect(seen[2]).toEqual(seen[1]);
    });

    // 3-34 (figure 3-110): the cursor first lands on the range scale; the orientation is one step counterclockwise
    it('puts the cursor on the range scale first (3-34, #232)', async () => {
        const {unit} = await nav5OnRoute();
        await unit.panel.cursor('L');

        expect(unit.panel.focused('L')).toEqual({row: 5, col: 7, text: '  40'});

        await unit.panel.outer('L', -1);
        expect(unit.panel.focused('L')).toMatchObject({row: 5, col: 0});
    });

    // 3-35 (figures 3-110, 3-116): range scales from 1 to 1000 NM with the inner knob on the range scale; the figures
    // show 40 and 15 among them
    it('offers range scales from 1 to 1000 NM (3-35)', async () => {
        const {unit} = await nav5OnRoute();
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', '40');

        const seen = new Set<number>();
        for (let i = 0; i < 40; i++) {
            seen.add(Number(unit.panel.focused('L').text));
            await unit.panel.inner('L', 1);
        }
        expect(Math.min(...seen)).toBe(1);
        expect(Math.max(...seen)).toBe(1000);
        expect(seen.has(15)).toBe(true);
        expect(seen.has(40)).toBe(true);
        // The scale picked with the knob is the scale the map takes: the saved setting is the number shown
        await vi.advanceTimersByTimeAsync(1000);
        expect(storedSetting(unit, 'nav5MapRange')).toBe(Number(unit.panel.focused('L').text));
    });
});

// 3-34, 5-34: in OBS mode the course line that points up is the OBS course. AHEAD lies 8 NM from the aircraft on the bearing
// 060, so with the course 150 it stands to the left of the aircraft, level with it: 8/10 of the 58.5 pixels, at x = 2.7
describe('NAV 5 desired track up in OBS mode with an active waypoint (#627)', () => {
    it('turns the map by the OBS course and shows the course as the value', async () => {
        const w = standardRoute();
        const ahead = pointFrom(w.kaaa, 60, 8);
        const wpt = intersection('AHEAD', ahead.lat, ahead.lon);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [w.kaaa, wpt], position: {lat: w.kaaa.lat, lon: w.kaaa.lon}, panelXml: panelXml(NO_OBS),
            storage: {...savedFlightplan(0, [w.kaaa, wpt]), nav5MapRange: 10, nav5MapOrientation: 1},
        });
        await settle(unit);
        await unit.panel.obsMode();
        unit.props.modeController.setObsOnUnit(150);
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.modeController.isObsModeActive()).toBe(true); // Preconditions
        expect(activeIdent(unit)).toBe('AHEAD');

        const at = (sym: string) => map.pixels.find(p => p[0] === sym)!;
        expect(Math.abs(at('$')[1] - 49.5)).toBeLessThanOrEqual(1);
        //#738: in OBS mode the aircraft is in the middle (figures 6-20 and 6-22), with 39 pixels a range
        expect(Math.abs(at('$')[2] - 39)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('2')[1] - (49.5 - 0.8 * 39))).toBeLessThanOrEqual(1);
        expect(Math.abs(at('2')[2] - 39)).toBeLessThanOrEqual(1);
        expect(Screen.read().rows('L')[5].slice(0, 4)).toBe('150\u00b0');
    });

    it.each([['track up', 2], ['heading up', 3]])('%s in OBS mode the aircraft is in the middle too, and low in Leg mode (#738)', async (_, orientation) => {
        const at = {lat: 47.0, lon: 8.0};
        const wpt = intersection('NORTH', pointFrom(at, 0, 5).lat, at.lon);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [wpt], position: at, panelXml: panelXml({...NO_OBS, 'Input.HeadingInput': true}),
            storage: {nav5MapRange: 10, nav5MapOrientation: orientation},
        });
        unit.env.sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 0);
        await settle(unit);
        await unit.panel.directTo('NORTH', {waitMs: 2000});
        await unit.panel.selectPage('L', 'NAV 5');
        await moveAircraft(unit, at, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(1000);
        const row = () => map.pixels.find(p => p[0] === '#')![2];
        expect(Math.abs(row() - 58.5)).toBeLessThanOrEqual(1);
        unit.props.modeController.switchToEnrObsMode();
        await vi.advanceTimersByTimeAsync(1000);
        expect(Math.abs(row() - 39)).toBeLessThanOrEqual(1);
    });

    it('track up in OBS mode with nothing active the aircraft stays three quarters down (the KLN 89 trainer, 2027-01-01, #738)', async () => {
        const at = {lat: 47.0, lon: 8.0};
        const map = recordMap();
        const unit = await bootUnit({facilities: [], position: at, storage: {nav5MapRange: 10, nav5MapOrientation: 2}});
        await settle(unit);
        unit.props.memory.navPage.navmode = NavMode.ENR_OBS;
        await unit.panel.selectPage('L', 'NAV 5');
        await moveAircraft(unit, at, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.modeController.isObsModeActive()).toBe(true);
        expect(Math.abs(map.pixels.find(p => p[0] === '#')![2] - 58.5)).toBeLessThanOrEqual(1);
    });

    it('draws the OBS line to both edges of the map (#738)', async () => {
        const w = standardRoute();
        const east = pointFrom(w.kaaa, 90, 1);
        const wpt = intersection('EAST', east.lat, east.lon);
        const unit = await bootUnit({
            facilities: [w.kaaa, wpt], position: {lat: w.kaaa.lat, lon: w.kaaa.lon}, panelXml: panelXml(NO_OBS),
            storage: {...savedFlightplan(0, [w.kaaa, wpt]), nav5MapRange: 10, nav5MapOrientation: 0},
        });
        await settle(unit);
        await unit.panel.obsMode();
        unit.props.modeController.setObsOnUnit(90);
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(2000);
        expect(activeIdent(unit)).toBe('EAST');
        const row = mapRows(document.querySelector('canvas'))[39];
        expect(row.slice(0, 40)).toBe('#'.repeat(40));
        expect(row.slice(-35)).toBe('#'.repeat(35));
    });
});

// The guide (3-34, 3-35) says nothing about desired track up without a desired track. The KLN 89 trainer, 2026-12-27: with
// nothing active its program draws no map and dashes the orientation value, in Leg mode and in the OBS mode it enters without
// an active waypoint. The KLN 90B enters that mode only by the external switch (3-7)
describe('NAV 5 desired track up without an active waypoint (checked in the KLN 89 trainer, 2026-12-27, #627)', () => {
    const lit = () => mapRows(document.querySelector('canvas')).join('').includes('#');
    const orientationValue = () => Screen.read().rows('L')[5].slice(0, 4);

    /** NAV 5 north up without a plan, its map drawn, then desired track up chosen */
    async function dtkUp(unit: HeadlessUnit): Promise<void> {
        await unit.panel.selectPage('L', 'NAV 5');
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveWpt()).toBeNull(); // Preconditions
        expect(lit()).toBe(true);
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'N^');
        await unit.panel.inner('L', 1);
        await unit.panel.cursor('L');
        await vi.advanceTimersByTimeAsync(1000);
        expect(storedSetting(unit, 'nav5MapOrientation')).toBe(1);
    }

    it('draws no map and dashes the value in LEG mode', async () => {
        const unit = await bootUnit({});
        await settle(unit);
        await dtkUp(unit);

        expect(lit()).toBe(false);
        expect(orientationValue()).toBe('---\u00b0');
    });

    it('draws no map and dashes the value in OBS mode, not the OBS course', async () => {
        const unit = await bootUnit({panelXml: panelXml({...LEG_OBS_SWITCH, ...NO_OBS})});
        await settle(unit);
        unit.env.sim.set('GPS OBS ACTIVE', 'bool', true);
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.modeController.isObsModeActive()).toBe(true); // Precondition
        unit.props.modeController.setObsOnUnit(70);
        await dtkUp(unit);

        expect(lit()).toBe(false);
        expect(orientationValue()).toBe('---\u00b0');
    });
});
