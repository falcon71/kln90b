import {describe, expect, it, vi} from 'vitest';
import {Facility, FixTypeFlags, VorClass} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, moveAircraft, NEAREST_SEARCH_WAIT_MS, settle} from '../../../harness/boot';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {approach, Leg, withProcedures} from '@klncore/testing/navdata/procedures';
import {countPaints, mapRows, mapText} from '../../../harness/render/canvas';
import {APR_ARM_SWITCH, HEADING_INPUT, LEG_OBS_SWITCH, NO_OBS, panelXml} from '../../../harness/panelXml';
import {activeIdent} from '../../../harness/readers';
import {showSuperNav5, SuperNav5, superNav5OnArc, superNav5OnLeg} from '../../../harness/render/superNav5';
import {recordMap} from '../../../harness/render/mapRecorder';
import {Screen} from '../../../harness/render/screen';
import {savedFlightplan, storedSetting} from '../../../harness/storage';
import {arcWorld, legWorld, standardRoute, variationNear} from '../../../harness/fixtures';
import {courseDeg, pointFrom} from '@klncore/testing/flight/geo';
import {bootOnStandardRoute} from '../../../harness/worldBoot';
import {SuperNav5Page} from '../../../../src/pages/left/SuperNav5Page';
import {NavMode} from '../../../../src/data/VolatileMemory';
import {KLNFixType, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {SuperNav5Field2, SuperNav5Field3} from '../../../../src/settings/KLN90BUserSettings';
import {MainPage} from '../../../../src/pages/MainPage';
import {EVT_CLR, EVT_DCT, EVT_R_SCAN, EVT_R_SCAN_LEFT, EVT_R_SCAN_RIGHT} from '../../../../src/HEvents';

const HEADING_INPUT_XML = panelXml(HEADING_INPUT);

/** The text of the field the cursor is on, in the left column or the right menu: the inverted span other than msg */
function focusedIn(selector: string): string[] {
    return [...document.querySelectorAll(`#pageContainer ${selector} .inverted`)]
        .filter(e => e.closest('.d-none') === null && e.textContent !== 'msg')
        .map(e => e.textContent!.replace(/ /g, ' '));
}

const focusedLeft = () => focusedIn('.super-nav5-left-controls');
const focusedRight = () => focusedIn('.super-nav5-right-controls');

/**
 * The standard route KAAA, ABC, KBBB in FPL 0, the aircraft at KAAA, plus a low altitude VOR LOW, a high altitude VOR
 * HIG, the NDB AB and the airport KAAB near it, so that every layer of the map has something to draw.
 */
function world() {
    const w = standardRoute();
    const low = vor('LOW', 47.1, 7.9, {vorClass: VorClass.LowAlt});
    const hig = vor('HIG', 46.9, 8.1);
    const ab = ndb('AB', 47.05, 8.15);
    const kaab = airport('KAAB', 46.95, 7.85);
    return {...w, low, hig, ab, kaab, facilities: [w.kaaa, w.abc, w.kbbb, low, hig, ab, kaab] as Facility[]};
}

async function superNav5OnRoute(o: { storage?: Record<string, unknown>, panelXml?: string } = {}) {
    const w = world();
    const map = recordMap({KAAA: w.kaaa, ABC: w.abc, KBBB: w.kbbb, LOW: w.low, HIG: w.hig, AB: w.ab, KAAB: w.kaab});
    const unit = await bootOnStandardRoute({
        facilities: [w.low, w.hig, w.ab, w.kaab], panelXml: o.panelXml, storage: o.storage,
    });
    await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
    await showSuperNav5(unit);
    return {unit, map, w};
}

const ALL_LAYERS = {superNav5Vor: 3, superNav5Ndb: true, superNav5Apt: true}; // 3 = TLH

/** The labels of the last frame, in the order drawn */
const labels = (drawn: string[]) => drawn.filter(d => d.startsWith('label ')).map(d => d.split(' ')[1]);

describe('Super NAV 5 page (characterization)', () => {
    // The middle waypoint is an intersection where the VOR ABC of the other tests lies: a VOR of FPL 0 is labeled twice
    // with the VORs on (#233), and the snapshot must not hold that
    it('shows FPL 0 with every layer on, the aircraft 10 NM along the first leg at 120 kt', async () => {
        const w = world();
        const mid = intersection('ABCDE', w.abc.lat, w.abc.lon);
        const unit = await bootUnit({
            facilities: [...w.facilities.filter(f => f !== w.abc), mid], position: {lat: w.kaaa.lat, lon: w.kaaa.lon},
            storage: {...savedFlightplan(0, [w.kaaa, mid, w.kbbb]), ...ALL_LAYERS, superNav5MapRange: 15},
        });
        await settle(unit);
        const course = courseDeg(w.kaaa, mid);
        await moveAircraft(unit, pointFrom(w.kaaa, course, 10), {groundspeedKt: 120, trackTrue: course});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await showSuperNav5(unit);

        expect(SuperNav5.read()).toMatchInlineSnapshot(`
          {
            "directTo": null,
            "left": [
              "37.5 È",
              "ABCDE",
              "Ê-Ë",
              " 120 É",
              "Ð0:19",
              "Ó051°",
              "Ö050°",
            ],
            "msg": "msg",
            "range": "15  ",
            "right": null,
          }
        `);
        await expect(mapText(document.querySelector('canvas.canvas-fullpage'))).toMatchFileSnapshot('./__snapshots__/superNav5Route.txt');
    });

    // 3-35 gives only the end points, 1 and 1000 NM. The steps between them are those of the AVsoftech trainer
    // (unreliable), as the maintainer reported them on #236 and adopted them; the list has the 7 NM scale that figure
    // 6-15 shows. This pins the list the inner knob offers, in its order, and claims nothing about the real unit.
    it('Super NAV 5 range scales (characterization)', async () => {
        const {unit} = await superNav5OnRoute({storage: {superNav5MapRange: 0}});
        await unit.panel.cursor('L');

        const seen: string[] = [];
        for (let i = 0; i < 21; i++) {
            seen.push(focusedLeft().join('').trim());
            await unit.panel.inner('L', 1);
        }
        expect(seen).toEqual([
            'AUTO', '1', '2', '3', '5', '7', '10', '15', '20', '30', '40', '60', '80', '120', '160', '240', '320', '480', '640', '1000',
            'AUTO',
        ]);
    });

    // #236, the maintainer's ruling: a saved range that is not in the list loads as 40 NM
    it('loads a saved range of 100 NM, which the list does not have, as 40 NM (#236)', async () => {
        const {unit} = await superNav5OnRoute({storage: {superNav5MapRange: 100}});

        expect(SuperNav5.read().range.trim()).toBe('40');
        await vi.advanceTimersByTimeAsync(2000);
        expect(storedSetting(unit, 'superNav5MapRange')).toBe(40);
    });

    // The fourth row of the right menu shows 000 and N^ with north up. The menu figures only show a track value there,
    // so this is what the code shows, not what the real unit shows.
    it('shows the north-up menu row as 000° N^ (characterization)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.cursor('R');

        expect(SuperNav5.read().right![3]).toBe(' 000° N^');
    });

    // 3-37 shows a route VOR only; an NDB of FPL 0 is drawn once by analogy (#233). No trainer drew one
    it('labels an NDB of FPL 0 once with the NDBs on (characterization, #233)', async () => {
        const w = world();
        const map = recordMap({KAAA: w.kaaa, AB: w.ab, KBBB: w.kbbb});
        const unit = await bootUnit({
            facilities: w.facilities, position: {lat: w.kaaa.lat, lon: w.kaaa.lon},
            storage: {...savedFlightplan(0, [w.kaaa, w.ab, w.kbbb]), superNav5Ndb: true},
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await showSuperNav5(unit);

        expect(labels(map.drawn).filter(l => l === 'AB')).toEqual(['AB']);
        expect(map.drawn).not.toContain('icon ( AB');
    });

    // By analogy with the KLN 89's NAV 4 map, checked in the KLN 89 trainer, 2026-10-17 (#233): with the VORs on, a VOR
    // of FPL 0 gets no VOR symbol, only the route's square. No Super NAV 5 page shows it
    it('characterization: draws no VOR symbol at a VOR of FPL 0 with VOR: H (#233)', async () => {
        const {map} = await superNav5OnRoute({storage: {superNav5Vor: 1}}); // 1 = H, which selects ABC

        expect(map.drawn).toContain('icon ) HIG'); // Precondition: the VORs are drawn
        expect(map.drawn).not.toContain('icon ) ABC');
        expect(map.drawn).toContain('icon @ ABC');
    });

    // #233: the plan's waypoint is skipped by its ICAO, which holds the facility type, not by its identifier, so an NDB
    // named like the route VOR ABC is another facility and is drawn. No manual page shows it
    it('draws an NDB named like a VOR of FPL 0 (characterization, #233)', async () => {
        const w = standardRoute();
        const ndbAbc = ndb('ABC', 47.05, 8.1);
        const map = recordMap({ABC: ndbAbc, VORABC: w.abc});
        const unit = await bootOnStandardRoute({facilities: [ndbAbc], storage: {superNav5Ndb: true}});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await showSuperNav5(unit);

        expect(map.drawn).toContain('icon ( ABC');
        expect(map.drawn).toContain('label ABC ABC');
        expect(map.drawn).toContain('label ABC VORABC'); // the route's label of the VOR
    });
});

describe('Super NAV 5 page', () => {
    // 3-36: the left cursor lands on the map scale every time it is turned on, also after it was left on a line above
    // (the unit does not remember the field, checked in the KLN 89 trainer, 2026-10-11, #355)
    it('puts the left cursor on the map scale again when it is turned off and on (3-36, #355)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -3);
        expect(focusedLeft()).toEqual(['ETE   ']); // Precondition: the top line

        await unit.panel.cursor('L');
        await unit.panel.cursor('L');

        expect(focusedLeft()).toEqual(['40  ']);
    });

    // 3-36: the left cursor first lands on the map scale at the bottom left of the map; turning the left outer knob
    // counterclockwise moves it up over the three lines the pilot can configure, and it stops at the top one (4-3,
    // #218). Distance, ident, mode and ground speed are not fields.
    it('visits the map scale and the three configurable lines with the left cursor (3-36)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.cursor('L');

        const seen = [focusedLeft()];
        for (let i = 0; i < 4; i++) {
            await unit.panel.outer('L', -1);
            seen.push(focusedLeft());
        }

        expect(seen).toEqual([['40  '], [' TK   '], ['DTK   '], ['ETE   '], ['ETE   ']]);
        expect(SuperNav5.read().left[0]).toBe('47.5 È');
    });

    // 3-36: the fifth line offers ETE, XTK or VNAV, the sixth DTK, BRG or the radial, the seventh TK, BRG or the radial
    it.each([
        ['fifth', 3, ['ETE', 'XTK', 'VNAV']],
        ['sixth', 2, ['DTK', 'BRG', 'RAD']],
        ['seventh', 1, ['TK', 'BRG', 'RAD']],
    ] as const)('offers the choices of the %s line (3-36)', async (_name, clicks, choices) => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -clicks);

        const seen: string[] = [];
        for (let i = 0; i < choices.length + 1; i++) {
            seen.push(focusedLeft().join('').trim());
            await unit.panel.inner('L', 1);
        }
        expect(seen).toEqual([...choices, choices[0]]);
    });

    // 3-36: the map scales are those of NAV 5 plus AUTO, which lies between the 1 and the 1000 NM scale
    it('puts AUTO between the 1 and the 1000 NM scale (3-36)', async () => {
        const {unit} = await superNav5OnRoute({storage: {superNav5MapRange: 1}});
        await unit.panel.cursor('L');
        const seen = [focusedLeft()];
        await unit.panel.inner('L', -1);
        seen.push(focusedLeft());
        await unit.panel.inner('L', -1);
        seen.push(focusedLeft());

        expect(seen.map(s => s.join('').trim())).toEqual(['1', 'AUTO', '1000']);
        // The scale picked with the knob is the scale the map takes: the saved setting is the number shown
        await vi.advanceTimersByTimeAsync(1000);
        expect(storedSetting(unit, 'superNav5MapRange')).toBe(1000);
    });

    // 3-37: the right cursor opens the menu with the cursor on the VOR selection; the right outer knob moves it over
    // NDB, APT and the orientation on the bottom line, where it stops (4-3, #218); the right cursor again removes the
    // menu
    it('opens the menu on the VOR selection and closes it with the right cursor (3-37)', async () => {
        // Every field shows a different value, so that the order of the visit is visible: VOR: LH, NDB: ON, APT: OFF
        const {unit} = await superNav5OnRoute({storage: {superNav5Vor: 2, superNav5Ndb: true}});
        expect(SuperNav5.read().right).toBeNull();
        await unit.panel.cursor('R');

        const seen = [focusedRight()];
        for (let i = 0; i < 4; i++) {
            await unit.panel.outer('R', 1);
            seen.push(focusedRight());
        }
        expect(seen).toEqual([[' LH'], [' ON'], ['OFF'], [' N^'], [' N^']]);
        // The fourth row, the orientation, is left to the characterization above
        expect(SuperNav5.read().right!.slice(0, 3)).toEqual(['ÜVOR: LH', 'ÝNDB: ON', 'ŸAPT:OFF']);

        await unit.panel.cursor('R');
        expect(SuperNav5.read().right).toBeNull();
    });

    // 3-37: the VOR selection is TLH, LH, H or OFF; NDB and APT are ON or OFF; the orientations are those of NAV 5
    // (3-34), N, DTK and TK up, and HDG up only with a heading input
    it.each([
        ['without', undefined, ['N^', 'Ó^', 'Ö^']], // north up, then the DTK and TK glyphs of the map font
        ['with', HEADING_INPUT_XML, ['N^', 'Ó^', 'Ö^', 'Ú^']],
    ] as const)('offers the menu choices %s a heading input (3-37, 3-34)', async (_name, xml, orientations) => {
        const {unit} = await superNav5OnRoute({panelXml: xml});
        await unit.panel.cursor('R');
        const choices = async (n: number) => {
            const seen = new Set<string>();
            for (let i = 0; i < n; i++) {
                seen.add(focusedRight().join('').trim());
                await unit.panel.inner('R', 1);
            }
            return seen;
        };

        expect(await choices(8)).toEqual(new Set(['OFF', 'H', 'LH', 'TLH']));
        await unit.panel.outer('R', 1);
        expect(await choices(4)).toEqual(new Set(['OFF', 'ON']));
        await unit.panel.outer('R', 1);
        expect(await choices(4)).toEqual(new Set(['OFF', 'ON']));
        await unit.panel.outer('R', 1);
        expect(await choices(8)).toEqual(new Set(orientations));
    });

    // 3-37: H draws only high altitude VORs, LH low and high altitude VORs, OFF none. (TLH and terminal VORs: #204 in
    // NearestList.test.ts.) The VOR symbol is ")" in the map font (a circle with a dot), and each VOR is labeled with
    // its identifier. ABC, a VOR of FPL 0, is left to the route (the characterization of #233 above).
    it.each([
        ['OFF', 0, []],
        ['H', 1, ['HIG']],
        ['LH', 2, ['HIG', 'LOW']],
    ] as const)('draws the VORs of the class VOR: %s selects (3-37)', async (_name, setting, idents) => {
        const {map} = await superNav5OnRoute({storage: {superNav5Vor: setting}});

        const vors = map.drawn.filter(d => d.startsWith('icon )')).map(d => d.split(' ')[2]).sort();
        expect(vors).toEqual([...idents].sort());
    });

    // 3-37: NDB: ON draws the nearest NDBs (the smaller circle, "(" in the map font) and APT: ON the nearest airports
    // (the small diamond, "&"), each with its identifier. An airport of FPL 0 is drawn once, as a flight plan waypoint.
    it('draws the nearest NDBs and airports with their identifiers (3-37)', async () => {
        const {map} = await superNav5OnRoute({storage: {superNav5Ndb: true, superNav5Apt: true}});

        expect(map.drawn.filter(d => d.startsWith('icon (') || d.startsWith('icon &'))).toEqual(['icon ( AB', 'icon & KAAB']);
        expect(labels(map.drawn)).toEqual(['AB', 'KAAB', 'KAAA', 'ABC', 'KBBB']);
    });

    // 3-37: unlike NAV 5, Super NAV 5 labels the waypoints of the route with their identifiers. The route waypoints are
    // the square ("@" in the map font), the aircraft the diamond ("$").
    it('labels the FPL 0 waypoints with their identifiers (3-37)', async () => {
        const {map} = await superNav5OnRoute();

        expect(map.drawn).toEqual([
            'arrow KAAA ABC',
            'line ABC KBBB',
            'icon @ KAAA', 'label KAAA KAAA',
            'icon @ ABC', 'label ABC ABC',
            'icon @ KBBB', 'label KBBB KBBB',
            'icon $ KAAA',
        ]);
    });

    // 3-34, 3-35: desired track up turns the map so that the course points up, and 3-35: the range is the distance from
    // the aircraft to the top of the map. Where the aircraft sits on the map is the layout of the code, not a statement
    // of those pages: three quarters down. The map is 148 x 91 map pixels, so the aircraft is at (74, 68.25) and, at
    // 10 NM, a waypoint 8 NM ahead on the desired track of 060 is 8/10 of the 68.25 pixels above it, at (74, 13.65).
    it('draws desired track up with the course pointing up (3-34, 3-35)', async () => {
        const w = world();
        const ahead = pointFrom(w.kaaa, 60, 8);
        const wpt = intersection('AHEAD', ahead.lat, ahead.lon);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [w.kaaa, wpt], position: {lat: w.kaaa.lat, lon: w.kaaa.lon},
            storage: {...savedFlightplan(0, [w.kaaa, wpt]), superNav5MapRange: 10, superNav5MapOrientation: 1},
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await showSuperNav5(unit);

        const at = (sym: string) => map.pixels.find(p => p[0] === sym)!;
        expect(Math.abs(at('$')[1] - 74)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('$')[2] - 68.25)).toBeLessThanOrEqual(1);
        const squares = map.pixels.filter(p => p[0] === '@'); // KAAA, then the waypoint ahead
        expect(squares).toHaveLength(2);
        expect(Math.abs(squares[1][1] - 74)).toBeLessThanOrEqual(1);
        expect(Math.abs(squares[1][2] - 13.65)).toBeLessThanOrEqual(1);
    });

    // The KLN 89 trainer, 2026-12-08 (F1): a label faces away from the aircraft, above its symbol when the symbol is at
    // least one row above the aircraft. Desired track up the aircraft is three quarters down the map, not in its middle:
    // a waypoint 3 NM ahead lies 3/10 of the 68.25 pixels above it, at row 47.8, below the middle row 45, and its label
    // goes above it, as it would not if the labels faced away from the middle (#577)
    it('puts a label above a waypoint ahead, away from the aircraft, desired track up (the trainer, 2026-12-08)', async () => {
        const w = world();
        const ahead = pointFrom(w.kaaa, 60, 3);
        const wpt = intersection('AHEAD', ahead.lat, ahead.lon);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [w.kaaa, wpt], position: {lat: w.kaaa.lat, lon: w.kaaa.lon},
            storage: {...savedFlightplan(0, [w.kaaa, wpt]), superNav5MapRange: 10, superNav5MapOrientation: 1},
        });
        await settle(unit);
        await showSuperNav5(unit);

        const [, x, y] = map.pixels.filter(p => p[0] === '@')[1];
        expect([Math.abs(x - 74) <= 1, Math.abs(y - 47.8) <= 1]).toEqual([true, true]); // Precondition
        // Right of the square (x - 1 to x + 1) and of the active leg's arrowhead below it, which reaches column x + 3; the
        // label starts at column x + 3
        const litIn = (rows: string[]) => rows.map(row => row.slice(x + 5, x + 40)).join('').includes('#');
        const rows = mapRows(document.querySelector('canvas.canvas-fullpage'));
        expect(litIn(rows.slice(y - 9, y - 2))).toBe(true); // rows y - 9 to y - 3, its bottom row two rows above the square's top
        expect(litIn(rows.slice(y - 2, y + 10))).toBe(false);
    });

    // #431: the aircraft of a shaking parked airplane moves by a centimeter, far less than a map pixel at any range.
    // North up the map centered on a half pixel (y = 45.5 of 91), where such a move rounded the symbol one pixel up or
    // down. The aircraft now sits on its point rounded to a whole pixel, a half pixel up, so that row 45 has 45 rows on
    // either side (#446). Three quarters down (y = 68.25) was never a half pixel, so the other orientations held before
    // the fix as well; they guard the rounding there. Track up needs 2 kt (3-35), so there the aircraft taxis north at
    // 3 kt (1.39e-5 degrees a second) while it shakes.
    for (const [orientation, name, symbol, pixel] of [
        [0, 'north up', '$', [74, 45]],
        [1, 'desired track up', '$', [74, 68]],
        [2, 'actual track up', '#', [74, 68]],
        [3, 'heading up', '#', [74, 68]],
    ] as const) {
        it(`keeps the aircraft on one pixel while the aircraft shakes, ${name} (#431)`, async () => {
            const w = world();
            const ahead = pointFrom(w.kaaa, 60, 8);
            const wpt = intersection('AHEAD', ahead.lat, ahead.lon);
            const map = recordMap();
            const unit = await bootUnit({
                facilities: [w.kaaa, wpt], position: {lat: w.kaaa.lat, lon: w.kaaa.lon},
                storage: {...savedFlightplan(0, [w.kaaa, wpt]), superNav5MapRange: 1000, superNav5MapOrientation: orientation},
                panelXml: orientation === 3 ? HEADING_INPUT_XML : undefined,
            });
            unit.env.sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 123);
            await settle(unit);
            await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
            await showSuperNav5(unit);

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

    // 3-37: the route labels ABC, a VOR of FPL 0, once with the VORs off, and once with VOR: H, which selects ABC
    it('labels a VOR of FPL 0 once, with the VORs off and with VOR: H (3-37)', async () => {
        const off = await superNav5OnRoute();
        expect(labels(off.map.drawn).filter(l => l === 'ABC')).toEqual(['ABC']);
        await off.unit.panel.cursor('R');
        await off.unit.panel.inner('R', 1); // OFF to H
        await off.unit.panel.cursor('R');
        await vi.advanceTimersByTimeAsync(500);

        expect(labels(off.map.drawn).filter(l => l === 'ABC')).toEqual(['ABC']);
    });

    // 3-37 (figures 3-121 and 3-122): with the VORs on, the flight plan VOR LRP is labeled once
    it('labels a VOR of FPL 0 once with the VORs on (3-37, #233)', async () => {
        const {map} = await superNav5OnRoute({storage: {superNav5Vor: 1}});

        expect(labels(map.drawn).filter(l => l === 'ABC')).toEqual(['ABC']);
    });

    // #233: the plan and the nearest list can hold different objects for the same facility (they are loaded at
    // different times), so the plan's VOR is found by its ICAO. Here the plan holds a copy of ABC
    it('labels a VOR of FPL 0 once when the plan holds another object for it (#233)', async () => {
        const {unit, map} = await superNav5OnRoute({storage: {superNav5Vor: 1}});
        const leg = unit.props.memory.fplPage.flightplans[0].getLegs().find(l => l.wpt.icaoStruct.ident === 'ABC')!;
        leg.wpt = {...leg.wpt};
        await vi.advanceTimersByTimeAsync(500);

        expect(labels(map.drawn).filter(l => l === 'ABC')).toEqual(['ABC']);
    });

    // 3-38: CLR declutters the map: the VORs, NDBs and airports go, the route stays; CLR again brings them back
    it('declutters with CLR and restores with CLR again (3-38)', async () => {
        const {unit, map} = await superNav5OnRoute({storage: ALL_LAYERS});
        const full = labels(map.drawn);
        expect(full).toEqual(expect.arrayContaining(['LOW', 'HIG', 'AB', 'KAAB', 'KAAA', 'ABC', 'KBBB']));

        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(500);
        expect(labels(map.drawn)).toEqual(['KAAA', 'ABC', 'KBBB']);
        expect(map.drawn).toContain('arrow KAAA ABC');

        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(500);
        expect(labels(map.drawn)).toEqual(full);
    });

    // 3-38: pulling out the right inner knob opens a small window at the bottom right that starts on the active
    // waypoint, inverted; turning the knob steps through FPL 0, and pushing the knob in closes the window again. The scan
    // wraps, as the KLN 89 trainer's does although both guides let it end at the ends of the plan (#736)
    it('scans FPL 0 in the window of the pulled right inner knob (3-38)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);
        const window = () => document.querySelector('.super-nav5-directto-window')!;
        expect(SuperNav5.read().directTo).toBe('ABC   ');
        expect(window().classList.contains('inverted')).toBe(true);

        const seen: string[] = [];
        for (const step of [1, 1, 1, -1, -1, -1]) {
            await unit.panel.inner('R', step);
            seen.push(SuperNav5.read().directTo!);
        }
        expect(seen).toEqual(['KBBB  ', 'KAAA  ', 'ABC   ', 'KAAA  ', 'KBBB  ', 'ABC   ']);

        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBeNull();
    });

    // 3-27 rule 2, 3-38: with the right inner knob pulled, the waypoint in the window is the default of Direct To
    it('offers the waypoint of the scan window on the DIRECT TO page (3-27, 3-38)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        expect(SuperNav5.read().directTo).toBe('KBBB  ');

        await unit.panel.dct();
        await vi.advanceTimersByTimeAsync(250);

        const rows = Screen.read().rows('L');
        expect(rows[0].trim()).toBe('DIRECT TO:');
        expect(rows[2].trim()).toBe('KBBB');
    });

    // #493: the window offers the waypoint by its place in FPL 0, so a D-> from it activates that copy of a waypoint
    // that FPL 0 holds twice (the rule of the KLN 89 trainer check of 2026-11-27 for the ACT pages; the 89 has no Super
    // NAV 5)
    it('a D-> from the scan window on the second copy of a waypoint activates that copy (#493)', async () => {
        const {kaaa, abc, kbbb} = standardRoute();
        const unit = await bootOnStandardRoute({storage: savedFlightplan(0, [kaaa, abc, kbbb, abc])});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await showSuperNav5(unit);
        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition: the first ABC
        await unit.panel.scan();
        await unit.panel.inner('R', 2);
        expect(SuperNav5.read().directTo).toBe('ABC   '); // Precondition: the second ABC

        await unit.panel.dct();
        await vi.advanceTimersByTimeAsync(250);
        await unit.panel.ent();

        expect(unit.errors).toEqual([]);
        expect(aw.getActiveFplIdx()).toBe(3);
    });

    // 3-38: at the 1 NM scale an airport is drawn as its runway diagram with every runway number, at the 2 NM scale with
    // the numbers of its longest runway only, and at larger scales as the airport symbol
    it.each([
        [1, ['09', '27', '18', '36'], false],
        [2, ['09', '27'], false],
        [3, [], true],
    ] as const)('draws the runways of a nearby airport at the %i NM scale (3-38)', async (range, numbers, symbol) => {
        const kaab = airport('KAAB', 47.0, 8.005, {runways: [{heading: 90, lengthFt: 6000}, {heading: 180, lengthFt: 4000}]});
        const map = recordMap({KAAB: kaab});
        const unit = await bootUnit({
            facilities: [kaab], position: {lat: 47.0, lon: 8.0},
            storage: {superNav5Apt: true, superNav5MapRange: range},
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await showSuperNav5(unit);

        const runwayNumbers = labels(map.drawn).filter(l => l !== 'KAAB');
        expect(runwayNumbers.sort()).toEqual([...numbers].sort());
        expect(map.drawn.includes('icon & KAAB')).toBe(symbol);
    });

    // 3-38, #476: a runway entry with a single designation (a helipad such as H1, no '-') has only one end; the other
    // runways are still drawn and labeled
    it('skips a runway entry with a single designation (3-38, #476)', async () => {
        const kaab = airport('KAAB', 47.0, 8.005, {runways: [{heading: 90, lengthFt: 6000}, {heading: 180, lengthFt: 4000}]});
        (kaab.runways[1] as { designation: string }).designation = 'H1';
        const map = recordMap({KAAB: kaab});
        const unit = await bootUnit({
            facilities: [kaab], position: {lat: 47.0, lon: 8.0},
            storage: {superNav5Apt: true, superNav5MapRange: 1},
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await showSuperNav5(unit);

        expect(labels(map.drawn).filter(l => l !== 'KAAB').sort()).toEqual(['09', '27']);
        expect(unit.errors).toEqual([]);
    });

    // The design of session 12, 6.2 (#577): a symbol and a label darken a ring or a box around themselves and so cut what
    // was drawn before them, so every line comes first: the runway diagram's lines (3-38), the Direct To's arrow and the
    // OBS course. A call of the design: the real unit's order of drawing is not known
    it.each([
        ['the Direct To', false],
        ['the OBS course', true],
    ] as const)('draws the runway lines and %s before every symbol and label (#577, a call of the design)', async (_name, obs) => {
        const kaab = airport('KAAB', 47.0, 8.005, {runways: [{heading: 90, lengthFt: 6000}, {heading: 180, lengthFt: 4000}]});
        const low = vor('LOW', 47.01, 8.0);
        const hig = vor('HIG', 47.0, 7.995);
        const map = recordMap({KAAB: kaab, LOW: low, HIG: hig});
        const unit = await bootUnit({
            facilities: [kaab, low, hig], position: {lat: 47.0, lon: 8.0},
            storage: {superNav5Apt: true, superNav5Vor: 3, superNav5MapRange: 1},
        });
        await settle(unit);
        await unit.panel.directTo('LOW', {waitMs: 2000});
        if (obs) {
            await unit.panel.obsMode();
        }
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await showSuperNav5(unit);

        const isLine = (d: string) => /^(plain|arrow|line) /.test(d);
        const firstSymbol = map.drawn.findIndex(d => !isLine(d));
        // Preconditions: the course or the arrow to LOW, the two runways, the nearest VOR and the star are drawn
        expect(map.drawn.filter(d => isLine(d) && d.includes('LOW'))).toHaveLength(obs ? 2 : 1);
        expect(map.drawn.filter(d => d.startsWith('plain') && !d.includes('LOW'))).toHaveLength(2);
        expect(map.drawn).toContain('icon ) HIG');
        expect(map.drawn).toContain('icon % LOW');
        expect(map.drawn.slice(firstSymbol).filter(isLine)).toEqual([]);
    });

    // 3-38: at the 1 NM scale an airport of FPL 0 is drawn with its runway diagram too, and the design of session 12,
    // 6.2 (#577) draws the diagram's lines with the other lines, before every symbol (a call of the design)
    it('draws the runway lines of an airport of FPL 0 before every symbol (3-38, #577, a call of the design)', async () => {
        const kaab = airport('KAAB', 47.0, 8.005, {runways: [{heading: 90, lengthFt: 6000}, {heading: 180, lengthFt: 4000}]});
        const abc = vor('ABC', 47.2, 8.2);
        const map = recordMap({KAAB: kaab, ABC: abc});
        const unit = await bootUnit({
            facilities: [kaab, abc], position: {lat: 47.0, lon: 8.0},
            storage: {...savedFlightplan(0, [kaab, abc]), superNav5MapRange: 1},
        });
        await settle(unit);
        await showSuperNav5(unit);

        const runways = map.drawn.filter(d => d.startsWith('plain'));
        expect(runways).toHaveLength(2);
        expect(map.drawn).toContain('icon @ KAAB');
        const firstSymbol = map.drawn.findIndex(d => d.startsWith('icon') || d.startsWith('label'));
        expect(map.drawn.slice(firstSymbol).filter(d => d.startsWith('plain'))).toEqual([]);
    });

    // 3-29, 4-8: during the waypoint alert the whole identifier of the active waypoint flashes on Super NAV 5. The
    // aircraft moves at 120 kt 0.4 NM before ABC, 12 s out, inside the 15 s alert of a Direct To with turn anticipation on (#372).
    it('flashes the active identifier during the waypoint alert (3-29, 4-8)', async () => {
        const w = world();
        const unit = await bootUnit({facilities: w.facilities, position: {lat: w.kaaa.lat, lon: w.kaaa.lon}});
        await settle(unit);
        await unit.panel.directTo('ABC', {waitMs: 0});
        await moveAircraft(unit, pointFrom(w.abc, 180, 0.4), {groundspeedKt: 120, trackTrue: 0});
        await showSuperNav5(unit);
        expect(unit.props.memory.navPage.waypointAlert).toBe(true);

        const idents = new Set<string>();
        for (let i = 0; i < 8; i++) {
            idents.add(SuperNav5.read().left[1].trim());
            await vi.advanceTimersByTimeAsync(250);
        }
        expect(idents).toEqual(new Set(['ABC', '']));
    });
});

// 3-37, 3-38 (#499): the active waypoint outside FPL 0 (a Direct To or the OBS waypoint) is the star ("%" in the map font)
// with its identifier, like every waypoint on the map. It is drawn once: a nearest VOR, NDB or airport that is the active
// waypoint gives way to the star (the maintainer's ruling on #499)
describe('Super NAV 5 active waypoint outside FPL 0 (3-37, #499)', () => {
    /** The symbols and labels drawn at the point named id, in the order drawn */
    const of = (drawn: string[], id: string) => drawn.filter(d => (d.startsWith('icon ') || d.startsWith('label ')) && d.endsWith(` ${id}`));

    /** The world of superNav5OnRoute with every layer on, a Direct To ident taken before Super NAV 5 is shown */
    async function directTo(ident: string) {
        const w = world();
        const map = recordMap({KAAA: w.kaaa, ABC: w.abc, KBBB: w.kbbb, LOW: w.low, HIG: w.hig, AB: w.ab, KAAB: w.kaab});
        const unit = await bootOnStandardRoute({facilities: [w.low, w.hig, w.ab, w.kaab], storage: ALL_LAYERS});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.directTo(ident, {waitMs: 2000});
        expect(activeIdent(unit)).toBe(ident); // Precondition
        return {unit, map};
    }

    it('labels a Direct To airport outside FPL 0 once, as the star (3-37, #499)', async () => {
        const {unit, map} = await directTo('KAAB');
        await showSuperNav5(unit);

        expect(of(map.drawn, 'KAAB')).toEqual(['icon % KAAB', 'label KAAB KAAB']);
    });

    it('labels a Direct To VOR outside FPL 0 once, as the star (3-37, #499)', async () => {
        const {unit, map} = await directTo('LOW');
        await showSuperNav5(unit);

        expect(of(map.drawn, 'LOW')).toEqual(['icon % LOW', 'label LOW LOW']);
    });

    it('labels the OBS waypoint outside FPL 0 once, as the star (3-37, #499)', async () => {
        const {unit, map} = await directTo('LOW');
        await unit.panel.obsMode();
        await showSuperNav5(unit);
        expect(unit.props.modeController.isObsModeActive()).toBe(true); // Precondition

        expect(of(map.drawn, 'LOW')).toEqual(['icon % LOW', 'label LOW LOW']);
    });

    // 3-37: a Direct To a waypoint of FPL 0 keeps the waypoint symbol of the plan ("@") and its single label; the star is
    // only for a waypoint outside FPL 0
    it('draws no star at a Direct To waypoint of FPL 0 (3-37, #499)', async () => {
        const {unit, map} = await directTo('KBBB');
        await showSuperNav5(unit);

        expect(of(map.drawn, 'KBBB')).toEqual(['icon @ KBBB', 'label KBBB KBBB']);
    });

    it('keeps the nearest airport symbol and label of a waypoint that is not active (3-37)', async () => {
        const {map} = await superNav5OnRoute({storage: ALL_LAYERS});
        await vi.advanceTimersByTimeAsync(1000);

        expect(of(map.drawn, 'KAAB')).toEqual(['icon & KAAB', 'label KAAB KAAB']);
    });
});

// Pulling the knob with the menu open closes the menu and shows the scan window, as on the KLN 89's map page (the maintainer in
// the KLN 89 trainer, 2026-10-17, #394; the AVsoftech KLN 90B trainer too, docs/kln89-trainer-record.md). While the knob is
// pulled CRSR does nothing (the KLN 89 trainer, 2026-12-31, #731; the maintainer's ruling of that day for the KLN 90B, which
// replaces the one of #394: CRSR opened the menu)
describe('Super NAV 5 menu and the pulled right knob (#394, #731)', () => {
    it('closes the menu and shows the scan window when the knob is pulled with the menu open (#394)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.cursor('R');
        expect(SuperNav5.read().right).not.toBeNull(); // Precondition

        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().right).toBeNull();
        expect(SuperNav5.read().directTo).toBe('ABC   ');
    });

    it('does nothing on the right CRSR while the knob is pulled: the window stays and the knob scans (#731)', async () => {
        const {unit} = await superNav5OnRoute();
        const vors = storedSetting(unit, 'superNav5Vor');
        await unit.panel.scan();
        await unit.panel.cursor('R');
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().right).toBeNull();
        expect(SuperNav5.read().directTo).toBe('ABC   ');

        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe('KBBB  ');
        expect(storedSetting(unit, 'superNav5Vor')).toBe(vors);
    });

    // The cursor the pilot sees decides, not one left on in the NAV 5 page beneath (#394): NAV 5 on the right with its cursor on,
    // then NAV 5 on the left as well
    it('scans although the cursor of the right NAV 5 page beneath is on (#394)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.outer('L', 1);
        await unit.panel.cursor('R');
        await unit.panel.outer('L', -1);
        await vi.advanceTimersByTimeAsync(250);
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(unit.overlay()).toBeInstanceOf(SuperNav5Page); // Preconditions
        expect(main.getRightPage().getCursorController().cursorActive).toBe(true);
        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(250);

        expect(unit.overlay()).toBeInstanceOf(SuperNav5Page);
        expect(SuperNav5.read().directTo).toBe('KBBB  ');
    });

    it('opens the menu with CRSR once the knob is pushed in (#731)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.scan();
        await unit.panel.cursor('R');
        await unit.panel.scan(); // pushed in
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().right).toBeNull(); // The CRSR before is not made up for
        await unit.panel.cursor('R');
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().right).not.toBeNull();
        expect(SuperNav5.read().directTo).toBeNull();
    });

    // 6-17: the arc's intercept can be moved from FPL 0 and from Super NAV 5, and NO INTRCEPT shows in the scratchpad when the
    // track misses the arc. At rest it comes at the CLR (the KLN 89 trainer, #603), in motion at the ENT. The place on Super NAV 5
    // is the one of the course to set after a Direct To, the only message read there (#732)
    it.each(['at rest, at the CLR', 'in motion, at the ENT'])('shows NO INTRCEPT over the scan window for 5 s: %s (6-17, #732)', async name => {
        const unit = await superNav5OnArc();
        const start = arcWorld().at(200, 15);
        await moveAircraft(unit, start, {groundspeedKt: 0});
        if (name.startsWith('in motion')) {
            await moveAircraft(unit, pointFrom(start, 190, 0.05), {groundspeedKt: 120}); // Away from the arc
        }
        await unit.panel.scan();
        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(250);
        const entry = SuperNav5.read().directTo;
        expect(entry).toMatch(/^D/); // Precondition: the arc's entry
        await unit.panel.clr();
        if (name.startsWith('in motion')) {
            await vi.advanceTimersByTimeAsync(250);
            expect(SuperNav5.read().directTo).toBe('MOVE ?'); // Precondition
            expect(SuperNav5.message()).toBeNull();
            await unit.panel.ent();
        }

        await vi.advanceTimersByTimeAsync(250);
        for (let i = 0; i < 16; i++) { // to about 4.5 s
            expect(SuperNav5.message()).toEqual({text: 'NO INTRCEPT', classes: ['super-nav5-message', 'inverted']});
            await vi.advanceTimersByTimeAsync(250);
        }
        await vi.advanceTimersByTimeAsync(1000);
        expect(SuperNav5.message()).toBeNull();
        expect(SuperNav5.read().directTo).toBe(entry);
        expect(unit.errors).toEqual([]);
    });

    // 6-17: CLR on the arc entry asks MOVE ?
    it('leaves a pending MOVE ? on CRSR (#731)', async () => {
        const unit = await superNav5OnArc({storage: {superNav5Vor: 3}});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        const start = arcWorld().at(200, 15);
        await moveAircraft(unit, start, {groundspeedKt: 0});
        await moveAircraft(unit, pointFrom(start, 10, 0.05), {groundspeedKt: 120});
        await unit.panel.scan();
        await unit.panel.inner('R', -1);
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('MOVE ?'); // Precondition

        await unit.panel.cursor('R');
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe('MOVE ?');
        expect(SuperNav5.read().right).toBeNull();
    });
});

describe('Super NAV 5 AUTO scale', () => {
    // The scales 5 and 15 are shown in figures of the Pilot's Guide (5 NM on 6-8, 6-12 and 6-17; 15 NM in figure 3-116 on
    // 3-35), and 10 and 20 on photos of real units, so they are scales of the real unit. The list between them is the
    // AVsoftech trainer's (the maintainer's ruling, #236; unreliable), so the distances below sit just under a scale
    // (9.5 and 19.5 NM): the expected scale then holds whether or not the real unit has a scale between.
    const P = {lat: 47.0, lon: 8.0};
    const at = (bearing: number, nm: number) => pointFrom(P, bearing, nm);
    const fix = (ident: string, bearing: number, nm: number) => intersection(ident, at(bearing, nm).lat, at(bearing, nm).lon);

    // 3-36: AUTO is the smallest scale that shows the active waypoint and the waypoint after it. Active A1 3 NM north,
    // A2 19.5 NM north: the smallest scale that reaches 19.5 NM north is 20. The map is drawn at the scale it shows:
    // north up, the aircraft is in the middle of the map (148 x 91 map pixels, center 74, 45.5, which the aircraft takes
    // as row 45, #446) and the range is the distance to the top, so A2 lies 19.5/20 of the 45.5 pixels above the
    // aircraft, at y = 45 - 44.36 = 0.64.
    it('takes the smallest scale that shows the waypoint after the active one (3-36)', async () => {
        const a0 = fix('AAAA', 180, 2), a1 = fix('AAAB', 0, 3), a2 = fix('AAAC', 0, 19.5);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [a0, a1, a2], position: P,
            storage: {...savedFlightplan(0, [a0, a1, a2]), superNav5MapRange: 0},
        });
        await settle(unit);
        await showSuperNav5(unit);
        expect(activeIdent(unit)).toBe('AAAB');

        expect(SuperNav5.read().range.trim()).toBe('20');
        const squares = map.pixels.filter(p => p[0] === '@'); // the three waypoints of FPL 0, in order
        expect(squares).toHaveLength(3);
        expect(Math.abs(squares[2][1] - 74)).toBeLessThanOrEqual(1);
        expect(Math.abs(squares[2][2] - 0.64)).toBeLessThanOrEqual(1);
    });

    // 3-36: with no waypoint after the active one (a Direct To off the flight plan), AUTO shows the active waypoint:
    // 9.5 NM north takes the 10 NM scale. The map is drawn at that scale: the active waypoint ("%", the star of an
    // off-plan Direct To) lies 9.5/10 of the 45.5 pixels above the aircraft (row 45, #446), at y = 45 - 43.2 = 1.8.
    it('takes the smallest scale that shows the Direct To waypoint (3-36)', async () => {
        const dct = fix('AAAD', 0, 9.5);
        const map = recordMap();
        const unit = await bootUnit({facilities: [dct], position: P, storage: {superNav5MapRange: 0}});
        await settle(unit);
        await unit.panel.directTo('AAAD', {waitMs: 2000});
        expect(activeIdent(unit)).toBe('AAAD');
        await showSuperNav5(unit);

        expect(SuperNav5.read().range.trim()).toBe('10');
        const star = map.pixels.find(p => p[0] === '%')!;
        expect(Math.abs(star[1] - 74)).toBeLessThanOrEqual(1);
        expect(Math.abs(star[2] - 1.8)).toBeLessThanOrEqual(1);
    });

    // 3-36: AUTO takes the smallest scale that shows the Direct To waypoint; figure 6-15 shows the 7 NM scale, which the
    // waypoint 6.5 NM north needs (without it, 10)
    it('takes the 7 NM scale for a Direct To waypoint 6.5 NM away (3-36, figure 6-15)', async () => {
        const dct = fix('AAAE', 0, 6.5);
        const unit = await bootUnit({facilities: [dct], position: P, storage: {superNav5MapRange: 0}});
        await settle(unit);
        await unit.panel.directTo('AAAE', {waitMs: 2000});
        await showSuperNav5(unit);

        expect(SuperNav5.read().range.trim()).toBe('7');
    });

    // The sibling of the test below: the active waypoint is A1, 19.5 NM north, and A2 4 NM north-east comes after it.
    // 3-36 names the waypoint after the active one; which waypoint is active depends on the leg sequencing of 4-7 and
    // 4-8, here the first leg of the plan, so that the second waypoint is active and the third follows.
    it('activates the far waypoint before the near one (3-36, 4-7, 4-8)', async () => {
        const a0 = fix('AAAA', 180, 2), a1 = fix('AAAB', 0, 19.5), a2 = fix('AAAC', 45, 4);
        const unit = await bootUnit({
            facilities: [a0, a1, a2], position: P,
            storage: {...savedFlightplan(0, [a0, a1, a2]), superNav5MapRange: 0, turnAnticipation: false},
        });
        await settle(unit);
        await showSuperNav5(unit);

        expect(activeIdent(unit)).toBe('AAAB');
        expect(unit.props.memory.navPage.activeWaypoint.getFollowingLeg()!.wpt.icaoStruct.ident).toBe('AAAC');
    });

    // 3-36: AUTO must also show the active waypoint, 19.5 NM north, when the waypoint after it is nearer (4 NM): 20
    it('takes a scale that shows the active waypoint when the next one is nearer (3-36, #234)', async () => {
        const a0 = fix('AAAA', 180, 2), a1 = fix('AAAB', 0, 19.5), a2 = fix('AAAC', 45, 4);
        const unit = await bootUnit({
            facilities: [a0, a1, a2], position: P,
            storage: {...savedFlightplan(0, [a0, a1, a2]), superNav5MapRange: 0, turnAnticipation: false},
        });
        await settle(unit);
        await showSuperNav5(unit);

        expect(SuperNav5.read().range.trim()).toBe('20');
    });
});

/*
 * #662: the KLN 89 trainer's rule for AUTO (2027-01-01, klncore/test/unit/map/AutoRange.test.ts) on Super NAV 5's map of 148 by 91
 * map pixels, whose aircraft stands on column 74: north up in the middle on row 45, 45.5 pixels a range, and in every other
 * orientation on row 68, 68.25 pixels a range. The expected ranges are from the rule, the pixels from the map's geometry
 */
describe('Super NAV 5 AUTO scale shows the waypoint in every orientation (#662)', () => {
    const P = {lat: 47.0, lon: 8.0};
    const NORTH_UP = 0, DTK_UP = 1, TK_UP = 2;

    /** A Direct To 50 NM away at the bearing, then the aircraft there on the true track at 120 kt, on Super NAV 5 in AUTO */
    async function directToFar(orientation: number, bearing: number, track: number, nm = 50) {
        const far = pointFrom(P, bearing, nm);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [intersection('AAAF', far.lat, far.lon)], position: P,
            storage: {superNav5MapRange: 0, superNav5MapOrientation: orientation},
        });
        await settle(unit);
        await unit.panel.directTo('AAAF', {waitMs: 2000});
        await moveAircraft(unit, P, {groundspeedKt: 120, trackTrue: track});
        await showSuperNav5(unit);
        expect(activeIdent(unit)).toBe('AAAF');
        return {unit, map};
    }

    it.each<[string, number, number, number, string, [number, number]]>([
        // the orientation, the bearing of the waypoint, the track, the range and the pixel of the waypoint's star
        ['behind in TK up', TK_UP, 0, 180, '240', [74, 68 + 50 / 240 * 68.25]],
        ['ahead in TK up', TK_UP, 0, 0, '60', [74, 68 - 50 / 60 * 68.25]],
        ['abeam on the right in TK up', TK_UP, 90, 0, '60', [74 + 50 / 60 * 68.25, 68]],
        ['abeam on the left in TK up', TK_UP, 270, 0, '60', [74 - 50 / 60 * 68.25, 68]],
        ['to the south in north up', NORTH_UP, 180, 0, '60', [74, 45 + 50 / 60 * 45.5]],
        ['to the east in north up, where the map reaches farther', NORTH_UP, 90, 0, '40', [74 + 50 / 40 * 45.5, 45]],
    ])('%s', async (_, orientation, bearing, track, range, pixel) => {
        const {unit, map} = await directToFar(orientation, bearing, track);
        expect(SuperNav5.read().range.trim()).toBe(range);
        const star = map.pixels.find(p => p[0] === '%')!;
        expect(Math.abs(star[1] - pixel[0])).toBeLessThanOrEqual(1.5);
        expect(Math.abs(star[2] - pixel[1])).toBeLessThanOrEqual(1.5);
        expect(unit.props.memory.navPage.superNav5ActualRange).toBe(Number(range));
    });

    it('behind in DTK up, past the target of a Direct To', async () => {
        const {unit} = await directToFar(DTK_UP, 0, 0, 10);
        await moveAircraft(unit, pointFrom(P, 0, 60), {groundspeedKt: 120, trackTrue: 0});
        await settle(unit);
        expect(activeIdent(unit)).toBe('AAAF');
        expect(SuperNav5.read().range.trim()).toBe('240');
    });

    it('measures the waypoint after the active one in the orientation too', async () => {
        // On a track of 180 the active AAAB, 3 NM north, lies behind (12 NM needed) and AAAC ahead, 17.3 NM south and 10 NM
        // to the side: 20. As on a track of 0, AAAC would need 69 NM
        const [a0, a1, a2] = ([['AAAA', 225, 2], ['AAAB', 0, 3], ['AAAC', 150, 20]] as const)
            .map(([ident, bearing, nm]) => intersection(ident, pointFrom(P, bearing, nm).lat, pointFrom(P, bearing, nm).lon));
        const unit = await bootUnit({
            facilities: [a0, a1, a2], position: P,
            storage: {...savedFlightplan(0, [a0, a1, a2]), superNav5MapRange: 0, superNav5MapOrientation: TK_UP, turnAnticipation: false},
        });
        await settle(unit);
        await moveAircraft(unit, P, {groundspeedKt: 60, trackTrue: 180});
        await showSuperNav5(unit);
        expect(activeIdent(unit)).toBe('AAAB');
        expect(SuperNav5.read().range.trim()).toBe('20');
    });

    it('measures as north up while TK up has no track', async () => {
        const {unit} = await directToFar(TK_UP, 180, 0);
        await moveAircraft(unit, P, {groundspeedKt: 0});
        await settle(unit);
        expect(SuperNav5.read().range.trim()).toBe('60');
    });

    /** A Direct To 18.5 NM north in AUTO, whose scale 30 is held, though 20 fits */
    async function holding30() {
        const {unit} = await directToFar(NORTH_UP, 0, 0, 18.5);
        expect(SuperNav5.read().range.trim()).toBe('20');
        unit.props.memory.navPage.superNav5ActualRange = 30;
        await vi.advanceTimersByTimeAsync(1000);
        expect(SuperNav5.read().range.trim()).toBe('30');
        return unit;
    }

    it('takes the smaller scale that fits when Super NAV 5 comes back after another page (the KLN 89 trainer, 2027-01-01)', async () => {
        const unit = await holding30();
        await unit.panel.outer('L', 1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(document.querySelector('#pageContainer .super-nav5-left-controls')).toBeNull(); // Precondition
        await showSuperNav5(unit);
        expect(SuperNav5.read().range.trim()).toBe('20');
    });

    it('takes the smaller scale that fits when the orientation changes', async () => {
        const unit = await holding30();
        unit.props.userSettings.getSetting('superNav5MapOrientation').set(DTK_UP);
        await vi.advanceTimersByTimeAsync(1000);
        expect(SuperNav5.read().range.trim()).toBe('20');
    });

    it('takes the smaller scale that fits when AUTO is chosen again', async () => {
        const unit = await holding30();
        unit.props.userSettings.getSetting('superNav5MapRange').set(40);
        await vi.advanceTimersByTimeAsync(1000);
        unit.props.userSettings.getSetting('superNav5MapRange').set(0);
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.memory.navPage.superNav5ActualRange).toBe(20);
    });

    it('keeps its scale while the fix is lost, and shows the largest one without a fix after the power-on', async () => {
        const {unit} = await directToFar(DTK_UP, 0, 0, 9);
        expect(SuperNav5.read().range.trim()).toBe('10');
        const valid = vi.spyOn(unit.props.sensors.in.gps, 'isValid').mockReturnValue(false);
        await vi.advanceTimersByTimeAsync(2000);
        expect(SuperNav5.read().range.trim()).toBe('10');
        unit.props.memory.navPage.superNav5ActualRange = null; // as a power-on leaves it
        await vi.advanceTimersByTimeAsync(1000);
        expect(SuperNav5.read().range.trim()).toBe('1000');
        valid.mockRestore();
    });

    it('counts the waypoint after the active one in OBS mode too', async () => {
        // The aircraft in the middle of the leg AAAA to AAAB; AAAC 40 NM north of AAAB: 52 NM needed, AAAB alone 4.6 NM
        const b = pointFrom(P, 90, 5);
        const [a0, a1, a2] = ([['AAAA', pointFrom(P, 270, 5)], ['AAAB', b], ['AAAC', pointFrom(b, 0, 40)]] as const)
            .map(([ident, at]) => intersection(ident, at.lat, at.lon));
        const unit = await bootUnit({
            facilities: [a0, a1, a2], position: P, panelXml: panelXml(NO_OBS),
            storage: {...savedFlightplan(0, [a0, a1, a2]), superNav5MapRange: 0},
        });
        await settle(unit);
        await unit.panel.obsMode();
        await settle(unit);
        await showSuperNav5(unit);
        expect(activeIdent(unit)).toBe('AAAB');
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(SuperNav5.read().range.trim()).toBe('60');
    });

    it('keeps the scale until the waypoint is well beyond it', async () => {
        const {unit} = await directToFar(NORTH_UP, 0, 0, 14);
        expect(SuperNav5.read().range.trim()).toBe('15');
        await moveAircraft(unit, pointFrom(P, 180, 1.5), {groundspeedKt: 120, trackTrue: 180}); // 15.5 NM
        expect(SuperNav5.read().range.trim()).toBe('15');
        await moveAircraft(unit, pointFrom(P, 180, 3.5), {groundspeedKt: 120, trackTrue: 180}); // 17.5 NM
        expect(SuperNav5.read().range.trim()).toBe('20');
    });

    it('takes 15 for a waypoint 13 NM ahead in Leg mode, the sibling of the next test', async () => {
        const {unit: leg} = await directToFar(NORTH_UP, 0, 0, 13);
        expect(leg.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        expect(SuperNav5.read().range.trim()).toBe('15');
    });

    it('takes a larger range in OBS mode (13 NM needs 16.9 NM there)', async () => {
        const far = pointFrom(P, 0, 13);
        const unit = await bootUnit({
            facilities: [intersection('AAAF', far.lat, far.lon)], position: P,
            storage: {superNav5MapRange: 0}, panelXml: panelXml(NO_OBS),
        });
        await settle(unit);
        await unit.panel.directTo('AAAF', {waitMs: 2000});
        await unit.panel.obsMode();
        await settle(unit);
        await showSuperNav5(unit);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(SuperNav5.read().range.trim()).toBe('20');
    });

    it('shows the largest scale with nothing active', async () => {
        const unit = await bootUnit({facilities: [], position: P, storage: {superNav5MapRange: 0}});
        await settle(unit);
        await showSuperNav5(unit);
        expect(SuperNav5.read().range.trim()).toBe('1000');
    });
});

/*
 * #738: figures 6-20 (6-12) and 6-22 (6-14) show Super NAV 5 track up in an OBS mode with the aircraft in the middle of the map,
 * the figures in Leg mode (6-26 on 6-17) three quarters down it. The KLN 89 trainer does the same (2027-01-01). The map is 148
 * by 91 map pixels: the middle is row 45 with 45.5 pixels a range
 */
describe('Super NAV 5 puts the aircraft in the middle of the map in OBS mode (figures 6-20 and 6-22, #738)', () => {
    const P = {lat: 47.0, lon: 8.0};
    const NORTH_UP = 0, DTK_UP = 1, TK_UP = 2;

    /** A Direct To 10 NM away at the bearing at the 20 NM scale, in OBS mode or not, flying the true track at 120 kt */
    async function inMode(o: {orientation: number, bearing: number, track: number, obs: boolean, range?: number, nm?: number}) {
        const wpt = pointFrom(P, o.bearing, o.nm ?? 10);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [intersection('AAAF', wpt.lat, wpt.lon)], position: P, panelXml: panelXml(NO_OBS),
            storage: {superNav5MapRange: o.range ?? 20, superNav5MapOrientation: o.orientation},
        });
        await settle(unit);
        await unit.panel.directTo('AAAF', {waitMs: 2000});
        if (o.obs) {
            await unit.panel.obsMode();
        }
        await moveAircraft(unit, P, {groundspeedKt: 120, trackTrue: o.track});
        await showSuperNav5(unit);
        expect(unit.props.modeController.isObsModeActive()).toBe(o.obs);
        const pixel = (symbol: string) => map.pixels.find(p => p[0] === symbol)!.slice(1);
        return {unit, pixel};
    }

    it('track up in Leg mode, the sibling: three quarters down, the waypoint ahead above it (figure 6-26)', async () => {
        const {pixel} = await inMode({orientation: TK_UP, bearing: 90, track: 90, obs: false});
        expect(pixel('#')).toEqual([74, 68].map(v => expect.closeTo(v, 0)));
        expect(pixel('%')[1]).toBeCloseTo(68 - 10 / 20 * 68.25, 0);
    });

    it.each<[string, number, string]>([['track up', TK_UP, '#'], ['desired track up', DTK_UP, '$'], ['north up', NORTH_UP, '$']])(
        '%s in OBS mode: row 45, and the range is the distance to the top', async (_, orientation, symbol) => {
            const {pixel} = await inMode({orientation, bearing: 0, track: 0, obs: true});
            expect(pixel(symbol)).toEqual([74, 45].map(v => expect.closeTo(v, 0)));
            expect(pixel('%')[0]).toBeCloseTo(74, 0);
            expect(pixel('%')[1]).toBeCloseTo(45 - 10 / 20 * 45.5, 0);
        });

    it('track up in OBS mode the map is still turned by the track (figure 6-20)', async () => {
        // East of the aircraft, which flies south: left, 22.75 pixels
        const {pixel} = await inMode({orientation: TK_UP, bearing: 90, track: 180, obs: true});
        expect(pixel('%')).toEqual([74 - 10 / 20 * 45.5, 45].map(v => expect.closeTo(v, 0)));
    });

    it('heading up in OBS mode: row 45', async () => {
        const unit = await bootUnit({
            facilities: [intersection('AAAF', pointFrom(P, 0, 10).lat, P.lon)], position: P, panelXml: panelXml({...NO_OBS, ...HEADING_INPUT}),
            storage: {superNav5MapRange: 20, superNav5MapOrientation: 3},
        });
        const map = recordMap();
        unit.env.sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 0);
        await settle(unit);
        await unit.panel.directTo('AAAF', {waitMs: 2000});
        await showSuperNav5(unit);
        expect(map.pixels.find(p => p[0] === '#')![2]).toBeCloseTo(68, 0);
        unit.props.modeController.switchToEnrObsMode();
        await vi.advanceTimersByTimeAsync(1000);
        expect(map.pixels.find(p => p[0] === '#')![2]).toBeCloseTo(45, 0);
    });

    it('the OBS line runs to both edges across the map', async () => {
        // The course 090 to a waypoint 1 NM east, on a track of 0: a line from the left to the right edge
        await inMode({orientation: TK_UP, bearing: 90, track: 0, obs: true, nm: 1, range: 20});
        const lit = mapRows(document.querySelector('canvas.canvas-fullpage'))[45];
        expect(lit.slice(0, 60)).toBe('#'.repeat(60));
        expect(lit.slice(-50)).toBe('#'.repeat(50));
    });

    it('AUTO counts a waypoint behind no more than one ahead in OBS mode', async () => {
        const {unit} = await inMode({orientation: TK_UP, bearing: 180, track: 0, obs: true, range: 0, nm: 9});
        // 9 NM times 1.3 is 11.7; in Leg mode it takes 40
        expect(unit.props.memory.navPage.superNav5ActualRange).toBe(15);
    });

    it('stays three quarters down in OBS mode with nothing active', async () => {
        const map = recordMap();
        const unit = await bootUnit({facilities: [], position: P, storage: {superNav5MapRange: 20, superNav5MapOrientation: TK_UP}});
        await settle(unit);
        unit.props.memory.navPage.navmode = NavMode.ENR_OBS;
        await moveAircraft(unit, P, {groundspeedKt: 120, trackTrue: 0});
        await showSuperNav5(unit);
        expect(unit.props.modeController.isObsModeActive()).toBe(true);
        expect(map.pixels.find(p => p[0] === '#')![2]).toBeCloseTo(68, 0);
    });
});

describe('Super NAV 5 near the MAP', () => {
    /**
     * RNAV 18 to KPRC: FAFAA 5 NM north of MAPAA, MAPAA on the airport, the missed approach to MAHAA 5 NM east of MAPAA.
     * FPL 0 is ENRAA, KPRC with the approach loaded; the aircraft is northOfMapNm (0.3) NM before the MAP on the final
     * course and MAPAA is active. Farther out (more than 5 NM) the FAF is active instead; without iafTransition the FAF
     * is the first leg after ENRAA, so that it is not in the plan twice. (The world of onFinal in NavCalculator.test.ts.)
     */
    async function nearMap(storage: Record<string, unknown>, northOfMapNm = 0.3, iafTransition = true) {
        const kprc = airport('KPRC', 47.0, 8.0);
        const mapaa = intersection('MAPAA', 47.0, 8.0);
        const fafPos = pointFrom(mapaa, 0, 5);
        const fafaa = intersection('FAFAA', fafPos.lat, fafPos.lon);
        const mahPos = pointFrom(mapaa, 90, 5);
        const mahaa = intersection('MAHAA', mahPos.lat, mahPos.lon);
        const enrPos = pointFrom(fafPos, 0, 20);
        const enraa = intersection('ENRAA', enrPos.lat, enrPos.lon);
        const apt = withProcedures(kprc, {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '18',
                transitions: iafTransition ? [{name: 'FAFAA', legs: [Leg.IF(fafaa, FixTypeFlags.IAF)]}] : [],
                final: [Leg.IF(fafaa, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
                missed: [Leg.TF(mahaa, FixTypeFlags.MAHP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [apt, enraa, fafaa, mapaa, mahaa], position: pointFrom(mapaa, 0, Math.max(northOfMapNm, 2)), // the leg the position is on becomes active
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [enraa, apt]), ...storage},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await moveAircraft(unit, pointFrom(mapaa, 0, northOfMapNm), {groundspeedKt: 120, trackTrue: 180});
        await showSuperNav5(unit);
        return {unit};
    }

    // The sibling of the tests below: AUTO is selected, MAPAA is active 0.3 NM ahead and the missed approach fix MAHAA
    // follows it
    it('flies to the MAP with the missed approach after it (6-9)', async () => {
        const {unit} = await nearMap({superNav5MapRange: 0});
        const active = unit.props.memory.navPage.activeWaypoint;
        expect(activeIdent(unit)).toBe('MAPAA');
        expect(active.getFollowingLeg()!.wpt.icaoStruct.ident).toBe('MAHAA');
        expect(SuperNav5.read().left[0]).toBe(' 0.3 È');

        await unit.panel.cursor('L');
        expect(focusedLeft()).toEqual(['AUTO']);
    });

    // 6-9 (figure 6-16): 0.3 NM before the MAP the map shows the 1 NM scale, which is where the airport diagram is drawn.
    // AUTO leaves the waypoint after the MAP, the first of the missed approach, out of the scale.
    it('takes the 1 NM scale 0.3 NM before the MAP (6-9, figure 6-16, #235)', async () => {
        const {unit} = await nearMap({superNav5MapRange: 0});
        expect(activeIdent(unit)).toBe('MAPAA');

        expect(SuperNav5.read().range.trim()).toBe('1');
    });

    // #662: in the approach modes AUTO takes no more than 30 NM (the KLN 89 trainer, 2027-01-01). Flying away from MAPAA, 25 NM
    // behind in TK up, it would need 100 NM
    it('takes no more than the 30 NM scale in approach arm', async () => {
        const {unit} = await nearMap({superNav5MapRange: 0, superNav5MapOrientation: 2});
        const back = pointFrom({lat: 47.0, lon: 8.0}, 180, 25);
        await moveAircraft(unit, back, {groundspeedKt: 120, trackTrue: 180});
        await settle(unit);
        expect(activeIdent(unit)).toBe('MAPAA');
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(SuperNav5.read().range.trim()).toBe('30');
    });

    // 3-36: only the MAP leaves the next waypoint out. With the FAF active, 3 NM ahead, the MAP follows it, 8 NM from
    // the aircraft, and AUTO takes the smallest scale that shows both: 10
    it('takes the waypoint after the FAF into account in AUTO (3-36, sibling of #235)', async () => {
        const {unit} = await nearMap({superNav5MapRange: 0}, 8, false);
        expect(activeIdent(unit)).toBe('FAFAA');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveLeg()!.fixType).toBe(KLNFixType.FAF);
        expect(unit.props.memory.navPage.activeWaypoint.getFollowingLeg()!.wpt.icaoStruct.ident).toBe('MAPAA');
        expect(SuperNav5.read().left[0]).toBe(' 3.0 È');

        expect(SuperNav5.read().range.trim()).toBe('10');
    });
});

/** The OBS course of field 2 without its label, colon and degree sign; the form of the field is #396's (SuperNav5Left.test.ts) */
const obsCourse = () => SuperNav5.read().left[5].replace(/^Ù:?/, '').replace('°', '');

describe('Super NAV 5 OBS course', () => {
    /**
     * The standard route with the aircraft at KAAA, in OBS mode on ABC with an OBS course of 051: the course of the leg
     * at ABC, finalCourseDeg of KAAA - ABC is 51.03, with the variation of 0 (#151).
     * ObsSource 0: the unit has no external indicator, so the pilot enters the OBS course on the unit itself (5-34, 5-35).
     * The left cursor is on the OBS course, which is the field after the line that names the course.
     */
    async function onObsCourse() {
        const w = world();
        const unit = await bootOnStandardRoute({facilities: [w.low, w.hig, w.ab, w.kaab], panelXml: panelXml(NO_OBS)});
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        await showSuperNav5(unit);
        expect(obsCourse()).toBe('051');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -2);
        expect(focusedLeft()).toEqual(['051']);
        return unit;
    }

    // The form of the field is #396's (SuperNav5Left.test.ts): with the cursor on the course, the label OBS: stays shown
    // and in normal video, and only the course is inverted. No figure shows the field with the cursor on it
    it('characterization: keeps OBS: shown and not inverted while the cursor is on the course (#396)', async () => {
        await onObsCourse();

        expect(SuperNav5.read().left[5]).toBe('Ù:051');
        expect(focusedLeft()).toEqual(['051']);
    });

    // 5-34, 5-35: the inner knob on the OBS course changes it by one degree. This is the sibling of the test below:
    // turned left, the page stays and the course is one degree less.
    it('turns the OBS course down with the inner knob on Super NAV 5 (5-34, 5-35)', async () => {
        const unit = await onObsCourse();
        await unit.panel.inner('L', -1);

        expect(unit.overlay()).toBeInstanceOf(SuperNav5Page);
        expect(obsCourse()).toBe('050');
    });

    // 5-34, 5-35: turned right, the course is one degree more and Super NAV 5 stays
    it('turns the OBS course up with the inner knob and stays on Super NAV 5 (5-34, 5-35, #238)', async () => {
        const unit = await onObsCourse();
        await unit.panel.inner('L', 1);

        expect(unit.overlay()).toBeInstanceOf(SuperNav5Page);
        expect(obsCourse()).toBe('052');
    });
});

describe('Super NAV 5 in OBS mode (characterization, #371)', () => {
    // Super NAV 5 is the 90B's own page, which the KLN 89 trainer does not have; by analogy with the NAV 1 bearing and
    // track it showed in OBS mode (the trainer, 2026-10-25), the fields use the variation of the active waypoint. The
    // world of the NAV 1 test: 64.8 NM west of KDDD on the leg to it, track 090 true, the variation 10 E within 1 NM of
    // KDDD and 0 elsewhere, the unit chooses the OBS course (090 true at KDDD, 080 magnetic). In LEG mode the bearing
    // is 088.8 true, 089 at the aircraft's variation of 0.
    async function inObs(field2: SuperNav5Field2, field3: SuperNav5Field3, obs = true) {
        return superNav5OnLeg({
            westNm: 64.8, groundspeedKt: 145, magvar: variationNear(legWorld().kddd, 10), panelXml: panelXml(NO_OBS), obs,
            storage: {superNav5Field2: field2, superNav5Field3: field3},
        });
    }

    // The sibling of the OBS test below: the same world in LEG mode, where the aircraft's variation applies
    it('characterization: shows the bearing and the track at the variation of the aircraft in LEG mode', async () => {
        await inObs(SuperNav5Field2.BRG, SuperNav5Field3.TK, false);

        expect(SuperNav5.read().left.slice(5)).toEqual(['Ô089°', 'Ö090°']);
    });

    it('characterization: shows the bearing in field 2 and the track in field 3 at the variation of the waypoint', async () => {
        const unit = await inObs(SuperNav5Field2.BRG, SuperNav5Field3.TK);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(SuperNav5.read().left.slice(5)).toEqual(['Ô080°', 'Ö080°']);
    });

    it('characterization: shows the radial in field 2 as the reciprocal of the bearing at the waypoint', async () => {
        await inObs(SuperNav5Field2.RAD, SuperNav5Field3.TK);

        expect(SuperNav5.read().left[5]).toBe('Õ260°');
    });

    it('characterization: shows the radial in field 3 as the reciprocal of the bearing at the waypoint', async () => {
        await inObs(SuperNav5Field2.BRG, SuperNav5Field3.RAD);

        expect(SuperNav5.read().left[6]).toBe('Õ260°');
    });

    it('characterization: shows the bearing in field 3 at the variation of the waypoint', async () => {
        await inObs(SuperNav5Field2.RAD, SuperNav5Field3.BRG);

        expect(SuperNav5.read().left[6]).toBe('Ô080°');
    });

    // The menu of the right cursor shows the value of the TK-up orientation before its symbol (figure 3-119)
    it('characterization: shows the track at the variation of the waypoint as the TK-up value of the menu', async () => {
        const unit = await superNav5OnLeg({
            westNm: 64.8, groundspeedKt: 145, magvar: variationNear(legWorld().kddd, 10), panelXml: panelXml(NO_OBS), obs: true,
            storage: {superNav5MapOrientation: 2},
        });
        await unit.panel.cursor('R');

        expect(SuperNav5.read().right![3]).toBe(' 080°Ö^');
    });
});

// The MSG page over Super NAV 5 and MSG again render Super NAV 5 again with a new canvas element. The map is the same as
// before, parked, so the grid does not change: the new element is painted all the same, within the display tick that
// renders it, and its grid is registered. Before the fix it stayed blank until the map changed (#577, the final review
// of session 12, a call of the design)
describe('Super NAV 5 map painting (#577, a call of the design)', () => {
    it('paints the new canvas of Super NAV 5 rendered again after the MSG page closes, though the map did not change', async () => {
        const paints = countPaints();
        const {unit} = await superNav5OnRoute();
        const before = document.querySelector<HTMLCanvasElement>('canvas.canvas-fullpage')!;
        expect(paints(before)).toBeGreaterThan(0); // Precondition: the first map

        await unit.panel.msg();
        expect(unit.overlay()).not.toBeInstanceOf(SuperNav5Page); // Precondition: the MSG page covers Super NAV 5
        await unit.panel.msg(); // one display tick

        const after = document.querySelector<HTMLCanvasElement>('canvas.canvas-fullpage')!;
        expect(unit.overlay()).toBeInstanceOf(SuperNav5Page);
        expect(after).not.toBe(before);
        expect(paints(after)).toBe(1);
        expect(mapRows(after).join('')).toBe(mapRows(before).join(''));
        expect(mapRows(after).join('')).toContain('#');
    });
});

// 3-34, 5-34: as on NAV 5 (Nav5Page.test.ts). With the course 150, AHEAD on the bearing 060 stands to the left of the
// aircraft, level with it: 8/10 of the 45.5 pixels, at x = 37.6. In OBS mode the aircraft is in the middle, at y = 45.5 (#738)
describe('Super NAV 5 desired track up in OBS mode with an active waypoint (#627)', () => {
    it('turns the map by the OBS course and shows the course as the value', async () => {
        const w = world();
        const ahead = pointFrom(w.kaaa, 60, 8);
        const wpt = intersection('AHEAD', ahead.lat, ahead.lon);
        const map = recordMap();
        const unit = await bootUnit({
            facilities: [w.kaaa, wpt], position: {lat: w.kaaa.lat, lon: w.kaaa.lon}, panelXml: panelXml(NO_OBS),
            storage: {...savedFlightplan(0, [w.kaaa, wpt]), superNav5MapRange: 10, superNav5MapOrientation: 1},
        });
        await settle(unit);
        await unit.panel.obsMode();
        unit.props.modeController.setObsOnUnit(150);
        await showSuperNav5(unit);
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.modeController.isObsModeActive()).toBe(true); // Preconditions
        expect(activeIdent(unit)).toBe('AHEAD');

        const at = (sym: string) => map.pixels.find(p => p[0] === sym)!;
        expect(Math.abs(at('$')[1] - 74)).toBeLessThanOrEqual(1);
        expect(Math.abs(at('$')[2] - 45.5)).toBeLessThanOrEqual(1);
        const squares = map.pixels.filter(p => p[0] === '@'); // KAAA, then AHEAD
        expect(squares).toHaveLength(2);
        expect(Math.abs(squares[1][1] - 37.6)).toBeLessThanOrEqual(1);
        expect(Math.abs(squares[1][2] - 45.5)).toBeLessThanOrEqual(1);

        await unit.panel.cursor('R');
        expect(SuperNav5.read().right![3].trim()).toMatch(/^150\u00b0/);
    });
});

// 3-37: track up needs a ground speed of 2 kt; standing still, nothing is drawn, as on NAV 5 (Nav5Page.test.ts)
describe('Super NAV 5 track up while the aircraft stands still (3-37)', () => {
    it('draws nothing and dashes the value', async () => {
        const {unit, map} = await superNav5OnRoute({storage: {superNav5MapOrientation: 2, ...ALL_LAYERS}});
        map.reset();
        await vi.advanceTimersByTimeAsync(1000);

        expect(map.drawn).toEqual([]);
        expect(mapRows(document.querySelector<HTMLCanvasElement>('canvas.canvas-fullpage')).join('')).not.toContain('#');
        await unit.panel.cursor('R');
        expect(SuperNav5.read().right![3].trim()).toMatch(/^---\u00b0/);
    });
});

// The guide (3-36, 3-37) says nothing about desired track up without a desired track; NAV 5 has the same tests
// (Nav5Page.test.ts), with the reading of the KLN 89 trainer
describe('Super NAV 5 desired track up without an active waypoint (checked in the KLN 89 trainer, 2026-12-27, #627)', () => {
    const lit = () => mapRows(document.querySelector<HTMLCanvasElement>('canvas.canvas-fullpage')).join('').includes('#');
    /** The value and the symbol of the menu's orientation line */
    const orientationLine = () => SuperNav5.read().right![3].trim();

    /** Super NAV 5 north up without a plan, its map drawn, then desired track up chosen in the menu, which stays open */
    async function dtkUp(unit: HeadlessUnit): Promise<void> {
        await showSuperNav5(unit);
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveWpt()).toBeNull(); // Preconditions
        expect(lit()).toBe(true);
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 3);
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(storedSetting(unit, 'superNav5MapOrientation')).toBe(1);
    }

    it('draws no map and dashes the value in LEG mode', async () => {
        const unit = await bootUnit({});
        await settle(unit);
        await dtkUp(unit);

        expect(lit()).toBe(false);
        expect(orientationLine()).toMatch(/^---\u00b0/);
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
        expect(orientationLine()).toMatch(/^---\u00b0/);
    });
});

// Seen in the review of #728; the expected behavior is the KLN 89 trainer's on its NAV 4 (2026-12-31)
describe('Super NAV 5 under another page', () => {
    // ABC, the second waypoint of FPL 0, is active; the scan window takes its waypoint only in a display tick
    it('offers the active waypoint on the DIRECT TO page after a pull of the right knob on the MSG page (#721)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.msg();
        await unit.panel.scan();
        await unit.panel.dct();
        await vi.advanceTimersByTimeAsync(250);

        const rows = Screen.read().rows('L');
        expect(rows[0].trim()).toBe('DIRECT TO:');
        expect(rows[2].trim()).toBe('ABC');
    });

    /** Pulls or pushes the right inner knob and presses a key with no display tick in between (the panel's keys let one pass) */
    function knobAtOnce(unit: HeadlessUnit, pulled: boolean, evt?: string): void {
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        unit.props.hardware.setScanPulled(pulled);
        main.onInteractionEvent(EVT_R_SCAN);
        if (evt !== undefined) {
            main.onInteractionEvent(evt);
        }
    }

    // The window starts on the active waypoint, ABC, also when the knob turns before the next display tick
    it.each([[EVT_R_SCAN_RIGHT, 'KBBB  '], [EVT_R_SCAN_LEFT, 'KAAA  ']])('steps from the active waypoint when the knob is pulled and turned at once: %s (3-38, #721)', async (evt, ident) => {
        const {unit} = await superNav5OnRoute();
        knobAtOnce(unit, true, evt);
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe(ident);
    });

    // FPL 0 begins with the arc's entry, which CLR would ask to move; a later waypoint is active, on which CLR declutters
    it('takes CLR for the active waypoint when it follows the pull at once (6-17, #721)', async () => {
        const unit = await superNav5OnArc();
        const active = unit.props.memory.navPage.activeWaypoint;
        expect(active.getActiveFplIdx()).toBeGreaterThan(0); // Preconditions
        expect(unit.props.memory.fplPage.flightplans[0].getLegs()[0].arcData?.movable).toBe(true);
        await moveAircraft(unit, unit.props.sensors.in.gps.coords, {groundspeedKt: 120});
        knobAtOnce(unit, true, EVT_CLR);
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo!.trim()).not.toBe('MOVE ?');
    });

    it('offers the active waypoint on the DIRECT TO page when D-> follows the pull at once (3-27, #721)', async () => {
        const {unit} = await superNav5OnRoute();
        knobAtOnce(unit, true, EVT_DCT);
        await vi.advanceTimersByTimeAsync(250);

        expect(Screen.read().rows('L')[2].trim()).toBe('ABC');
    });

    it('starts on the active waypoint again after a push and a pull at once (3-38, #721)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('KBBB  '); // Precondition
        knobAtOnce(unit, false);
        knobAtOnce(unit, true);
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe('ABC   ');
    });

    it('closes the MSG page and the menu when the right knob is pulled on the MSG page (#394, #721)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.cursor('R');
        await unit.panel.msg();
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().right).toBeNull();
        expect(SuperNav5.read().directTo).toBe('ABC   ');
    });

    const ALT_PAGE: Key[] = ['alt', 'alt'];
    const DCT_LEFT: Key[] = ['dct', 'clr', 'clr'];
    const DCT_FLOWN: Key[] = ['dct', 'ent'];
    const MSG_PAGE: Key[] = ['msg', 'msg'];
    type Key = 'alt' | 'dct' | 'clr' | 'ent' | 'msg';

    /** Presses the keys, which cover Super NAV 5 and show it again */
    async function cover(unit: HeadlessUnit, keys: Key[]): Promise<void> {
        for (const key of keys) {
            await unit.panel[key]();
        }
        await vi.advanceTimersByTimeAsync(500);
        expect(unit.overlay()).toBeInstanceOf(SuperNav5Page);
    }

    // The cursor on field 3, one step from the map scale it starts on, so that a cursor turned on anew is told apart
    it.each([['the ALT page', ALT_PAGE], ['the DIRECT TO page left with CLR', DCT_LEFT], ['a Direct To', DCT_FLOWN], ['the MSG page', MSG_PAGE]])('keeps the left cursor on its field under %s (#730)', async (_name, keys) => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.cursor('L');
        const scale = focusedLeft();
        await unit.panel.outer('L', -1);
        await vi.advanceTimersByTimeAsync(250);
        const focused = focusedLeft();
        expect(focused).toHaveLength(1);
        expect(focused).not.toEqual(scale);

        await cover(unit, keys);

        expect(focusedLeft()).toEqual(focused);
        await unit.panel.outer('L', 1);
        await vi.advanceTimersByTimeAsync(250);
        expect(focusedLeft()).toEqual(scale); // The knob still moves it
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer: D-> on NAV 4 ends the declutter, flown or not; ALT and MSG keep it
    it.each<[string, Key[], boolean]>([
        ['keeps the declutter under the ALT page', ALT_PAGE, true], ['keeps the declutter under the MSG page', MSG_PAGE, true],
        ['ends the declutter with a Direct To', DCT_FLOWN, false], ['ends the declutter with a DIRECT TO page left with CLR', DCT_LEFT, false],
    ])('%s (#730)', async (_name, keys, kept) => {
        const {unit, map} = await superNav5OnRoute({storage: ALL_LAYERS});
        expect(labels(map.drawn)).toContain('KAAB'); // Precondition: the layers show
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(500);
        expect(labels(map.drawn)).toEqual(['KAAA', 'ABC', 'KBBB']);

        await cover(unit, keys);

        expect(labels(map.drawn).includes('KAAB')).toBe(!kept);
    });

    // The KLN 89 trainer: the scan field is back on the active waypoint after D-> and ALT, and stays under the message page
    it.each<[string, Key[], string]>([
        ['the ALT page', ALT_PAGE, 'ABC   '], ['the DIRECT TO page left with CLR', DCT_LEFT, 'ABC   '], ['the MSG page', MSG_PAGE, 'KBBB  '],
    ])('shows the scan window after %s (3-38, #730)', async (_name, keys, ident) => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('KBBB  '); // Precondition

        await cover(unit, keys);

        expect(SuperNav5.read().directTo).toBe(ident);
    });

    // The scan window starts anew after a cover, so a question it asked has gone (6-17)
    it('has dropped a pending MOVE ? after the ALT page (#730)', async () => {
        const unit = await superNav5OnArc();
        const start = arcWorld().at(200, 15);
        await moveAircraft(unit, start, {groundspeedKt: 0});
        await moveAircraft(unit, pointFrom(start, 10, 0.05), {groundspeedKt: 120});
        await unit.panel.scan();
        await unit.panel.inner('R', -1);
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('MOVE ?'); // Precondition
        await cover(unit, ALT_PAGE);

        expect(SuperNav5.read().directTo).not.toBe('MOVE ?');
    });

    it('destroys the page when a side leaves NAV 5, also while it is covered, and at a power-off (#96)', async () => {
        const {unit} = await superNav5OnRoute();
        const shown = vi.spyOn(unit.overlay() as SuperNav5Page, 'destroy');
        await unit.panel.dct();
        await unit.panel.clr();
        expect(shown).not.toHaveBeenCalled();
        await unit.panel.inner('R', -1); // NAV 4 on the right, beneath the DIRECT TO page
        expect(shown).toHaveBeenCalledTimes(1);

        await unit.panel.clr();
        await unit.panel.inner('R', 1);
        const covered = vi.spyOn(unit.overlay() as SuperNav5Page, 'destroy');
        await unit.panel.alt();
        expect(covered).not.toHaveBeenCalled();
        (unit.props.pageManager.getCurrentPage() as MainPage).destroy();
        expect(covered).toHaveBeenCalledTimes(1);
    });
});

// 3-38: the window initially contains the active waypoint. The KLN 89 trainer on its NAV 4 (2027-01-01, three runs) starts on an
// active waypoint outside the plan too, which is a step between the last and the first waypoint in both directions (#736)
describe('Super NAV 5 scan window with the active waypoint outside FPL 0 (3-38, #733)', () => {
    /** Super NAV 5 after a Direct To to LOW, which is not in FPL 0 (KAAA, ABC, KBBB), the right knob pulled out */
    async function scanOffPlan(): Promise<HeadlessUnit> {
        const {unit} = await superNav5OnRoute();
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'LOW');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(activeIdent(unit)).toBe('LOW'); // Preconditions
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1);
        expect(unit.overlay()).toBeInstanceOf(SuperNav5Page);
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250);
        return unit;
    }

    it('starts on it, and D-> offers and flies it', async () => {
        const unit = await scanOffPlan();
        expect(SuperNav5.read().directTo).toBe('LOW   ');

        await unit.panel.dct();
        await vi.advanceTimersByTimeAsync(250);
        expect(Screen.read().rows('L')[2].trim()).toBe('LOW');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(activeIdent(unit)).toBe('LOW');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1);
        expect(SuperNav5.read().directTo).toBe('LOW   '); // The knob is still out
        expect(unit.errors).toEqual([]);
    });

    it.each([[1, ['KAAA', 'ABC', 'KBBB', 'LOW', 'KAAA']], [-1, ['KBBB', 'ABC', 'KAAA', 'LOW', 'KBBB']]])('clicks of %i go through FPL 0 and come back to it (#736)', async (click, idents) => {
        const unit = await scanOffPlan();
        const seen: string[] = [];
        for (let i = 0; i < idents.length; i++) {
            await unit.panel.inner('R', click);
            await vi.advanceTimersByTimeAsync(250);
            seen.push(SuperNav5.read().directTo!.trim());
        }
        expect(seen).toEqual(idents);
        expect(unit.errors).toEqual([]);
    });

    it('takes the place in FPL 0 of the active waypoint when an edit of FPL 0 puts it into the plan', async () => {
        const unit = await scanOffPlan();
        const active = unit.props.memory.navPage.activeWaypoint;
        unit.props.memory.fplPage.flightplans[0].insertLeg(1, {type: KLNLegType.USER, wpt: active.getActiveWpt()!});
        await vi.advanceTimersByTimeAsync(2000);
        expect(active.getActiveFplIdx()).toBe(1); // Precondition (#555)
        expect(SuperNav5.read().directTo).toBe('LOW   ');
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe('ABC   ');
    });

    it('CLR on it declutters and asks nothing', async () => {
        const unit = await scanOffPlan();
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe('LOW   ');
        expect(unit.errors).toEqual([]);
    });

    it('goes back to the active waypoint when FPL 0 loses the waypoint scanned', async () => {
        const unit = await scanOffPlan();
        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(250);
        expect(SuperNav5.read().directTo).toBe('KBBB  '); // Precondition
        unit.props.memory.fplPage.flightplans[0].deleteLeg(2); // As an import of an EFB route
        await vi.advanceTimersByTimeAsync(250);

        expect(SuperNav5.read().directTo).toBe('LOW   ');
        expect(unit.errors).toEqual([]);
    });
});

describe('Super NAV 5, seen in the review of #721 to #732', () => {
    // Both trainers, 2026-12-08 (KLN 89, NAV 4) and 2026-12-31 (AVsoftech KLN 90B)
    it.fails('ends the declutter when the menu opens (#734)', async () => {
        const {unit, map} = await superNav5OnRoute({storage: ALL_LAYERS});
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(500);
        expect(labels(map.drawn)).not.toContain('KAAB');
        await unit.panel.cursor('R');
        await vi.advanceTimersByTimeAsync(500);

        expect(labels(map.drawn)).toContain('KAAB');
    });

    it.fails('NAV 1 takes the place of the right page after a Direct To from the ALT page, not a place on top of it (#735)', async () => {
        const {unit} = await superNav5OnRoute();
        await unit.panel.alt();
        await unit.panel.dct();
        await unit.panel.ent();
        await unit.panel.alt();
        await vi.advanceTimersByTimeAsync(500);
        const names = () => { const s = Screen.read().status(); return [s.left, s.right]; };
        expect(names()).toEqual(['NAV 5', 'NAV 1']);
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(main.isRightBasePage(main.getRightPage())).toBe(true);
        await unit.panel.outer('R', 1);
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.overlay()).toBeNull();
    });
});
