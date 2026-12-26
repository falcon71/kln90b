import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {intersection} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {angleBetween, angleDiff, courseDeg, crossTrackNm, distanceNm, LatLon, norm360, pointFrom} from '@klncore/testing/flight/geo';
import {ManualPilot, navModeAutopilot, Pilot} from '@klncore/testing/flight/pilots';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {NavMode} from '@klncore/data/NavState';
import {Flight} from '../harness/flight/Flight';
import {approachWorld, loadApproachByPanel} from '../harness/approaches';
import {testDatabase} from '../harness/navdata';
import {savedFlightplan} from '../harness/flightplan';
import {pageMask, pageRows, showPage} from '../harness/waypointPages';
import {mainPage} from '../harness/pages';
import {mapRows, part} from '../harness/render/map';
import {isPilotDirectTo} from '../../src/data/PilotDirectTo';
import {DEFAULT_LVARS} from '../../src/LVars';
import {DirectToPage} from '../../src/pages/DirectToPage';
import {Nav4Page} from '../../src/pages/Nav4Page';

/*
 * Flights of the KLN 89B's DME arc approach (5-24 to 5-26, A-1, B-3; design of session 19b, sections 7.4, 9, 10 and 12):
 * KAUW `VOR/D 12` via D104U of approachWorld(), loaded into FPL 0 by the front panel (APT 8), flown by an aircraft at
 * 120 kt on navModeAutopilot. The arc runs left (counterclockwise) around AUW at 21 NM from the 104 radial through 000 to
 * the 300 radial and CF12; then HENNIf, the FAF, 7 NM out on the 300 radial, MA12m at the airport, and the missed approach
 * to AUWh. The load puts the entry where the arc lies closest to the aircraft (KLN 89 5-24; the core's SidStar).
 *
 * The aircraft comes from the north-north-east, 36 NM out on AUW's 020 radial, so that the arc from the entry is 80
 * degrees long, or in one flight from the east on the 100 radial, with 160 degrees of arc. There the aircraft lies past
 * the bisector of the turn at CF12, a straight line that meets the circle again 90 degrees before CF12: on an arc it
 * counts only while the aircraft crosses it forward (#591; the KLN 89 trainer, 2026-12-15).
 *
 * The world has no magnetic variation, AUW none either, so every magnetic number is the true one. Every expected
 * position, radial and course comes from klncore/testing/flight/geo.ts, not from the unit's code.
 */

const GS = 120;
const DEGREE = '\u00B0';
const LABEL_DTK = '\uE016\uE017';
const BLANK_CORNER = ' '.repeat(6);

const ARC_NM = 21;
const START_RADIAL = 20;
/** The start radial and the ground speed of the flight round the long arc (#591) */
const LONG_ARC_RADIAL = 100;
const LONG_ARC_GS = 240;
const START_NM = 36;
/** The vector of the MOVE? flight, true, and the radial at which it meets the arc (trackMeetsArc) */
const VECTOR = 230;
const MOVED_RADIAL = 351;
/** The waypoints whose activity shows `ARC` (design 7.4): the entry within 30 NM of the arc, the end fix, the FAF after it */
const ARC_SHOWN = ['D020U', 'CF12', 'HENNI'];

type ArcWorld = ReturnType<typeof approachWorld>;

interface ArcFlight {
    flight: Flight;
    world: ArcWorld;
    neast: LatLon;
}

/**
 * Boots the unit with FPL 0 `NEAST KAUW` and the aircraft 36 NM out on AUW's 020 radial at 120 kt, or on the radial and at
 * the ground speed the options give, on the leg from NEAST, 5 NM behind it, to KAUW, flying it, or flying the track the
 * options give with the pilot they give
 */
async function arcFlight(o: { trackTrue?: number, pilot?: Pilot, radial?: number, groundspeedKt?: number } = {}): Promise<ArcFlight> {
    const world = approachWorld();
    const start = pointFrom(world.auw, o.radial ?? START_RADIAL, START_NM);
    const toKauw = courseDeg(start, world.kauw);
    const neastAt = pointFrom(start, toKauw + 180, 5);
    const neast = intersection('NEAST', neastAt.lat, neastAt.lon);
    const flight = await Flight.start({
        world: new World().add(...testDatabase(), ...world.facilities, neast),
        storage: savedFlightplan(0, [neast, world.kauw] as Facility[]),
        aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: o.groundspeedKt ?? GS, trackTrue: o.trackTrue ?? toKauw},
        pilot: o.pilot,
    });
    await flight.flyUntil(() => flight.nav.activeIdent !== null, {timeout: 5, description: 'a waypoint active'});
    return {flight, world, neast: neastAt};
}

function idents(flight: Flight): string[] {
    return flight.props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

function entryOf(flight: Flight): LatLon {
    const wpt = flight.props.memory.flightplans[0].getLegs()[1].wpt;
    return {lat: wpt.lat, lon: wpt.lon};
}

/**
 * Loads KAUW VOR/D 12 via D104U by the front panel and flies a second. The precondition of every flight: the entry, the
 * arc and the approach in front of KAUW, the entry on the arc at the aircraft's radial
 * @returns the aircraft's radial from AUW right after the load
 */
async function loadArc(m: ArcFlight, entryIdent: string): Promise<number> {
    await loadApproachByPanel(m.flight.unit, m.world.kauw, 1, 1);
    const radial = courseDeg(m.world.auw, m.flight.aircraft);
    await m.flight.fly(1);
    expect(idents(m.flight)).toEqual(['NEAST', entryIdent, 'CF12', 'HENNI', 'MA12', 'AUW', 'KAUW']);
    const entry = entryOf(m.flight);
    expect(distanceNm(m.world.auw, entry)).toBeCloseTo(ARC_NM, 2);
    expect(angleBetween(courseDeg(m.world.auw, entry), radial)).toBeLessThan(0.1);
    return radial;
}

function activeIdx(flight: Flight): number {
    return flight.props.memory.nav.activeWaypoint.getActiveFplIdx();
}

function mode(flight: Flight): NavMode {
    return flight.props.memory.nav.navmode;
}

function turnStarted(flight: Flight): boolean {
    return flight.props.memory.nav.activeWaypoint.turnStack.length > 0;
}

/** The TO/FROM output, L:KLN90B_HSI_TF_FLAGS: 1 TO, 2 FROM, -1 neither, 0 flagged (data/ToFromOutput.ts) */
function toFromOutput(): number {
    return Number(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.HSI_TF_FLAGS)?.value ?? NaN);
}

/** The tangent of the arc at a point on it, flown counterclockwise: the course to AUW plus 90 */
function tangentAt(world: ArcWorld, point: LatLon): number {
    return norm360(courseDeg(point, world.auw) + 90);
}

/** NAV 4 north up at 10 NM, status row 3 on the groundspeed, so that the forced DTK shows (design 7.4) */
async function showNav4(flight: Flight): Promise<void> {
    const settings = flight.props.userSettings;
    settings.getSetting('nav4Range').set(10);
    settings.getSetting('nav4Orientation').set('N');
    settings.getSetting('nav4Row3').set(0);
    await showPage(flight.unit, 'NAV', 4);
    expect(mainPage(flight.unit).getPage()).toBeInstanceOf(Nav4Page);
    await flight.fly(1);
}

/** Cells 17 to 22 of NAV 4's shifted row 3: `ARC`'s radial, `  020` and the degree sign */
function corner(flight: Flight): string {
    return flight.screen.mapText()[3].substring(17);
}

/** The radial the corner shows, null for none */
function shownRadial(flight: Flight): number | null {
    const match = /^ {2}(\d{3})\u00B0$/.exec(corner(flight));
    return match === null ? null : Number(match[1]);
}

/** Cells 0 to 5 of status row 3 */
function row3(flight: Flight): string {
    return flight.screen.text()[3].substring(0, 6);
}

/** The DTK of status row 3, null when the row shows something else */
function row3Dtk(flight: Flight): number | null {
    const match = new RegExp(`^>${LABEL_DTK}(\\d{3})$`).exec(row3(flight));
    return match === null ? null : Number(match[1]);
}

/** `A` of the map's labels, as the trainer showed it (render/map.ts; the render test of ARC in Nav4Page.test.ts) */
const LABEL_A = ['.#.', '#.#', '#.#', '###', '#.#'];

/** The map under cells 17 to 22 of shifted row 3: `ARC` alone at map columns 70 to 81, rows 33 to 37, its `A` first */
function arcLabelShown(): boolean {
    const rows = mapRows();
    const lit = part(rows, 70, 31, 111, 39).flatMap((row, y) => [...row].flatMap((dot, x) => dot === '#' ? [[x + 70, y + 31]] : []));
    const xs = lit.map(dot => dot[0]);
    const ys = lit.map(dot => dot[1]);
    return lit.length > 0 && Math.min(...xs) === 70 && Math.max(...xs) === 81 && Math.min(...ys) === 33 && Math.max(...ys) === 37
        && part(rows, 70, 33, 72, 37).join('|') === LABEL_A.join('|');
}

/**
 * Checks every simulated second, on NAV 4, that `ARC` shows the aircraft's radial from AUW, within a degree (the page is
 * drawn at its last display tick, the check runs at the whole second), with status row 3 on the DTK, exactly while one
 * of ARC_SHOWN is active, and that the corner is blank otherwise. A second in which the active waypoint changed is left
 * out: the page shows the change at its next display tick
 * @returns the count of the seconds checked with ARC shown
 */
function watchArc(m: ArcFlight): { shown: number } {
    const counts = {shown: 0};
    let lastIdent: string | null = null;
    m.flight.monitor('ARC and its radial', f => {
        const ident = f.nav.activeIdent;
        const changed = ident !== lastIdent;
        lastIdent = ident;
        if (changed) {
            return true;
        }
        if (ident === null || !ARC_SHOWN.includes(ident)) {
            return corner(f) === BLANK_CORNER || `ARC shown with ${ident} active: "${corner(f)}"`;
        }
        const shown = shownRadial(f);
        const radial = courseDeg(m.world.auw, f.aircraft);
        if (shown === null || angleBetween(shown, radial) > 1) {
            return `"${corner(f)}" on the radial ${radial.toFixed(2)} with ${ident} active`;
        }
        if (row3Dtk(f) === null) {
            return `row 3 not on the DTK with ${ident} active: "${row3(f)}"`;
        }
        counts.shown++;
        return true;
    });
    return counts;
}

/**
 * Checks every simulated second on the arc leg, CF12 active before its own turn, that the TO/FROM output shows TO (design
 * section 9), and, from 30 s after the arc leg became active, that the aircraft is within 0.3 NM of the arc and its
 * radial never steps back against the arc's direction
 * @returns the count of the seconds checked on the arc
 */
function watchArcLeg(m: ArcFlight): { checked: number } {
    const counts = {checked: 0};
    let since: number | null = null;
    let lastRadial: number | null = null;
    m.flight.monitor('on the arc, TO', f => {
        if (f.nav.activeIdent !== 'CF12' || turnStarted(f)) {
            return true;
        }
        since ??= f.t;
        if (toFromOutput() !== 1) {
            return `the TO/FROM output ${toFromOutput()} on the arc at the radial ${courseDeg(m.world.auw, f.aircraft).toFixed(1)}`;
        }
        const radial = courseDeg(m.world.auw, f.aircraft);
        const step = lastRadial === null ? 0 : angleDiff(radial, lastRadial);
        lastRadial = radial;
        if (f.t - since < 30) {
            return true;
        }
        counts.checked++;
        const off = distanceNm(m.world.auw, f.aircraft) - ARC_NM;
        if (Math.abs(off) >= 0.3) {
            return `${off.toFixed(2)} NM off the arc at the radial ${radial.toFixed(1)}`;
        }
        return step < 0.01 || `the radial stepped back by ${step.toFixed(2)} degrees`;
    });
    return counts;
}

/**
 * Where a straight track meets the arc first, computed here along the great circle from the point: the first point 21 NM
 * from AUW, by steps of 0.1 NM and a bisection
 */
function trackMeetsArc(world: ArcWorld, from: LatLon, trackTrue: number): LatLon {
    const off = (s: number) => distanceNm(world.auw, pointFrom(from, trackTrue, s)) - ARC_NM;
    let s = 0;
    while (off(s + 0.1) > 0) {
        s += 0.1;
        if (s > 100) {
            throw new Error('trackMeetsArc: the track misses the arc');
        }
    }
    let [lo, hi] = [s, s + 0.1];
    for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        [lo, hi] = off(mid) > 0 ? [mid, hi] : [lo, mid];
    }
    return pointFrom(from, trackTrue, lo);
}

/**
 * #605: where the circle of the turn at an end of the arc touches the arc (KLN 89 4-9, 5-25; the KLN 89 trainer, 2026-12-26): 2 NM
 * from the fix on the bisector of the turn, on its inside, and from there radially onto the arc. The arcs here are longer
 * than the 10 NM from which on it is 2 NM
 * @param fix the start or the end of the arc
 * @param legCourse the course at the fix away from it along the straight leg, whichever way that is flown
 * @param arcCourse the course at the fix away from it along the arc
 */
function contactPoint(world: ArcWorld, fix: LatLon, legCourse: number, arcCourse: number): LatLon {
    const inside = pointFrom(fix, legCourse + angleDiff(arcCourse, legCourse) / 2, 2);
    return pointFrom(world.auw, courseDeg(world.auw, inside), ARC_NM);
}

/** Shows FPL 0 and walks the cursor to the row of the ident and suffix: its cells 11 to 15 underlined */
async function cursorOnRow(flight: Flight, identAndSuffix: string): Promise<number> {
    await showPage(flight.unit, 'FPL', 0);
    flight.unit.panel.crsr();
    await flight.unit.ticks();
    for (let i = 0; i < 10; i++) {
        const r = pageRows(flight.unit).findIndex(row => row.substring(4, 10) === identAndSuffix.padEnd(6));
        if (r !== -1 && pageMask(flight.unit)[r].substring(4, 9) === 'UUUUU') {
            return r;
        }
        flight.unit.panel.outer(1);
        await flight.unit.ticks();
    }
    throw new Error(`cursorOnRow: no cursor on ${identAndSuffix}\n${pageRows(flight.unit).join('\n')}`);
}

interface CoursePost {
    t: number;
    text: string;
    active: string | null;
}

/**
 * Records every `GPS Course is` the handler lists, once per message, with the time and the active waypoint of the second
 * it is first seen. A new post removes an unread one; the posts of these flights lie minutes apart
 */
function recordCoursePosts(flight: Flight): CoursePost[] {
    const posts: CoursePost[] = [];
    const seen = new Set<object>();
    flight.monitor('course messages recorded', f => {
        for (const m of f.props.messageHandler.getMessages()) {
            const text = m.message.join('/');
            if (text.startsWith('GPS Course is') && !seen.has(m)) {
                seen.add(m);
                posts.push({t: f.t, text, active: f.nav.activeIdent});
            }
        }
        return true;
    });
    return posts;
}

/** The number of `GPS Course is nnn` with the degree sign, not padded (`%u`), NaN for another text */
function postedCourse(post: CoursePost): number {
    const match = /^GPS Course is (\d{1,3})\u00B0$/.exec(post.text);
    return match === null ? NaN : Number(match[1]);
}

describe('KAUW VOR/D 12 via D104U (5-24 to 5-26; design 19b, 7.4, 9, 12)', () => {
    // The intercept at the load, the turn onto the arc, ARC and the forced DTK, TO along the arc, the turn off at CF12,
    // ARM, ACTV before HENNIf, no sequencing at the MAP
    it('flies the arc approach from the north-north-east to the MAP', async () => {
        const m = await arcFlight();
        const {flight, world} = m;
        // Beyond 30 NM of KAUW at the load: en route, ARM comes in flight
        expect(distanceNm(flight.aircraft, world.kauw)).toBeGreaterThan(30.5);
        const loadRadial = await loadArc(m, 'D020U');
        expect(Math.round(loadRadial)).toBe(START_RADIAL);
        const entry = entryOf(flight);
        expect(activeIdx(flight)).toBe(1);
        expect(flight.props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(mode(flight)).toBe(NavMode.ENR_LEG);

        // The entry is active, 15 NM outside the arc and so within 30 NM of it: ARC with the radial, the DTK forced
        await showNav4(flight);
        expect(corner(flight)).toBe(`  020${DEGREE}`);
        expect(arcLabelShown()).toBe(true);
        // The leg from NEAST to the entry
        expect(angleBetween(row3Dtk(flight), courseDeg(m.neast, entry))).toBeLessThanOrEqual(1);
        expect(flight.props.userSettings.getSetting('nav4Row3').get()).toBe(3);
        const arcSeconds = watchArc(m);
        const arcLeg = watchArcLeg(m);

        // ARM at 30 NM from KAUW, before the arc (5-2)
        await flight.flyUntil(() => mode(flight) === NavMode.ARM_LEG, {timeout: 600, description: 'ARM'});
        const armedAt = distanceNm(flight.aircraft, world.kauw);
        expect(armedAt).toBeLessThanOrEqual(30);
        expect(armedAt).toBeGreaterThan(29.9);
        expect(flight.nav.activeIdent).toBe('D020U');

        // The turn onto the arc, anticipated: before the entry the DTK switches to the arc's tangent where the turn ends (#605)
        await flight.flyUntil(() => turnStarted(flight), {timeout: 600, description: 'the turn onto the arc'});
        expect(flight.nav.activeIdent).toBe('D020U');
        const ontoArc = contactPoint(world, entry, courseDeg(entry, m.neast), tangentAt(world, entry));
        expect(angleBetween(flight.nav.dtkTrue, tangentAt(world, ontoArc))).toBeLessThan(0.5);
        // About 90 degrees against the arc's direction: the circle starts 1.35 NM before the entry, for a = atan(2 sin 45 / (21 + 2 cos
        // 45)) = 3.61 degrees 21 sin a + 21 (1 - cos a) / tan(90 - a) + the corner's 0.04 NM; the turn within a calculation of it
        const leadOntoArc = distanceNm(flight.aircraft, entry);
        expect(leadOntoArc).toBeGreaterThan(1.3);
        expect(leadOntoArc).toBeLessThan(1.45);
        await flight.flyUntil(() => flight.nav.activeIdent === 'CF12', {timeout: 60, description: 'the arc leg'});
        expect(distanceNm(flight.aircraft, entry)).toBeLessThan(1);

        // Halfway round: ARC follows the radial, row 3 the arc's DTK, TO
        await flight.flyUntil(() => norm360(loadRadial - courseDeg(world.auw, flight.aircraft)) >= 40 && norm360(loadRadial - courseDeg(world.auw, flight.aircraft)) < 180,
            {timeout: 600, description: '40 degrees round the arc'});
        await flight.fly(1);
        const radial = courseDeg(world.auw, flight.aircraft);
        expect(angleBetween(shownRadial(flight), radial)).toBeLessThanOrEqual(1);
        expect(arcLabelShown()).toBe(true);
        expect(angleBetween(row3Dtk(flight), norm360(radial - 90))).toBeLessThanOrEqual(1);
        expect(toFromOutput()).toBe(1);
        expect(mode(flight)).toBe(NavMode.ARM_LEG);

        // The turn off the arc at CF12 onto the final course, anticipated
        const final = courseDeg(world.cf12, world.henni);
        await flight.flyUntil(() => turnStarted(flight), {timeout: 600, description: 'the turn at CF12'});
        expect(flight.nav.activeIdent).toBe('CF12');
        expect(angleBetween(flight.nav.dtkTrue, final)).toBeLessThan(0.5);
        const leadOffArc = distanceNm(flight.aircraft, world.cf12);
        // The circle starts where it touches the arc, about 1.5 NM before CF12 (#605)
        const offArc = distanceNm(contactPoint(world, world.cf12, final, tangentAt(world, world.cf12) + 180), world.cf12);
        expect(offArc).toBeCloseTo(1.51, 1);
        expect(leadOffArc).toBeGreaterThan(offArc - 0.05);
        expect(leadOffArc).toBeLessThan(offArc + 0.05);
        await flight.flyUntil(() => flight.nav.activeIdent === 'HENNI', {timeout: 60, description: 'the final leg'});
        await flight.flyUntil(() => angleBetween(flight.aircraft.trackTrue, final) < 1, {timeout: 120, description: 'established on the final'});
        expect(Math.abs(crossTrackNm(flight.aircraft, world.cf12, final))).toBeLessThan(0.3);
        expect(flight.nav.activeIdent).toBe('HENNI');

        // ACTV within 2 NM of the FAF (5-3)
        await flight.flyUntil(() => mode(flight) === NavMode.APR_LEG, {timeout: 600, description: 'APR ACTV'});
        const actvAt = distanceNm(flight.aircraft, world.henni);
        expect(actvAt).toBeLessThanOrEqual(2);
        expect(actvAt).toBeGreaterThan(1.9);
        expect(flight.nav.activeIdent).toBe('HENNI');

        // The FAF sequenced: no ARC, and row 3 stays on the DTK (A4)
        await flight.flyUntil(() => flight.nav.activeIdent === 'MA12', {timeout: 300, description: 'the leg to the MAP'});
        await flight.fly(1);
        expect(corner(flight)).toBe(BLANK_CORNER);
        expect(arcLabelShown()).toBe(false);
        expect(row3Dtk(flight)).not.toBeNull();

        // No sequencing at the MAP (5-4)
        await flight.flyUntil(() => flight.nav.toFrom === 'FROM', {timeout: 300, description: 'past the MAP'});
        await flight.fly(30);
        expect(activeIdx(flight)).toBe(4);
        expect(flight.nav.activeIdent).toBe('MA12');
        expect(mode(flight)).toBe(NavMode.APR_LEG);
        // The monitors held what they watch: the arc's 80 degrees take about 880 s at 120 kt
        expect(arcLeg.checked).toBeGreaterThan(700);
        expect(arcSeconds.shown).toBeGreaterThan(1200);
    });
    // 5-24, 5-25: the arc from near its published start, the 104 radial, with nearly all of it ahead
    it('flies the arc from the 100 radial to its end fix, 160 degrees round (#591)', async () => {
        const m = await arcFlight({radial: LONG_ARC_RADIAL, groundspeedKt: LONG_ARC_GS});
        const {flight, world} = m;
        await loadArc(m, 'D100U');
        const arcLeg = watchArcLeg(m);
        await flight.flyUntil(() => flight.nav.activeIdent === 'CF12', {timeout: 400, description: 'the arc leg'});
        const since = flight.t;
        // Nearly all of the arc is ahead, far more than the 90 degrees at which the bisector meets it again
        expect(norm360(courseDeg(world.auw, flight.aircraft) - 300)).toBeGreaterThan(155);

        // 160 degrees of 21 NM are 58.6 NM, 880 s at 240 kt
        await flight.flyUntil(() => flight.nav.activeIdent !== 'CF12', {timeout: 1000, description: 'CF12 sequenced'});
        expect(flight.nav.activeIdent).toBe('HENNI');
        expect(distanceNm(flight.aircraft, world.cf12)).toBeLessThan(4);
        // The monitor held TO and the circle all along the arc
        expect(arcLeg.checked).toBeGreaterThan(750);
    });
    it('moves the intercept by MOVE? on a heading toward the arc and flies the new one (5-24, 5-25; design 6.1)', async () => {
        // Vectored: a heading of 230 true from the start, the wings level, toward the arc west of the 020 radial
        const pilot = new ManualPilot();
        const m = await arcFlight({trackTrue: VECTOR, pilot});
        const {flight, world} = m;
        await loadArc(m, 'D020U');
        const oldEntry = entryOf(flight);
        expect(flight.nav.activeIdent).toBe('D020U');

        // CLR on the entry's row of FPL 0 asks MOVE?, ENT moves the entry to where the track meets the arc
        const r = await cursorOnRow(flight, 'D020Ui');
        flight.unit.panel.clr();
        await flight.unit.ticks();
        expect(pageRows(flight.unit)[r].substring(4, 10)).toBe('MOVE? ');
        const from = {lat: flight.aircraft.lat, lon: flight.aircraft.lon};
        flight.unit.panel.ent();
        await flight.unit.ticks();
        const expected = trackMeetsArc(world, from, VECTOR);
        expect(Math.round(courseDeg(world.auw, expected))).toBe(MOVED_RADIAL);
        const moved = `D${MOVED_RADIAL}U`;
        expect(idents(flight)).toEqual(['NEAST', moved, 'CF12', 'HENNI', 'MA12', 'AUW', 'KAUW']);
        expect(pageRows(flight.unit)[r].substring(4, 10)).toBe(`${moved}i`);
        const entry = entryOf(flight);
        expect(distanceNm(entry, expected)).toBeLessThan(0.1);
        expect(flight.nav.activeIdent).toBe(moved);
        // The engine navigates to the new entry, on the leg from NEAST to it, from the next calculation on
        await flight.fly(1);
        expect(angleBetween(flight.nav.dtkTrue, courseDeg(m.neast, entry))).toBeLessThan(0.5);
        expect(angleBetween(courseDeg(m.neast, entry), courseDeg(m.neast, oldEntry))).toBeGreaterThan(10);
        expect(flight.nav.distNm).toBeCloseTo(distanceNm(flight.aircraft, entry), 1);
        flight.unit.panel.crsr();
        await flight.unit.ticks();

        // The heading flown on: the unit sequences onto the arc at the new entry, and the autopilot, coupled then, flies
        // the arc from there
        await flight.flyUntil(() => flight.nav.activeIdent === 'CF12', {timeout: 900, description: 'the arc leg'});
        expect(distanceNm(flight.aircraft, entry)).toBeLessThan(1);
        expect(distanceNm(flight.aircraft, oldEntry)).toBeGreaterThan(10);
        flight.pilot = navModeAutopilot();
        await showNav4(flight);
        const arcLeg = watchArcLeg(m);
        await flight.fly(110);
        expect(arcLeg.checked).toBeGreaterThan(55);
        expect(flight.nav.activeIdent).toBe('CF12');
        // Round the arc from the new entry: ARC shows the radial, past the new entry's
        const radial = courseDeg(world.auw, flight.aircraft);
        expect(angleBetween(shownRadial(flight), radial)).toBeLessThanOrEqual(1);
        expect(angleDiff(radial, MOVED_RADIAL)).toBeLessThan(-3);
        expect(angleDiff(radial, MOVED_RADIAL)).toBeGreaterThan(-15);
    });
    // Section 10: the load with a pilot's Direct To posts by the 5-degree rule against the DTK after it, which is the same
    // here: the Direct To stays where it was. The leg changes onto the arc and off it post; along the arc nothing posts
    // although the DTK turns all the time (the rule posts at a leg change and after a Direct To only)
    it('posts the course message after the pilot\'s Direct Tos and at the leg changes, not at the load and never along the arc (B-3; design 10)', async () => {
        const m = await arcFlight();
        const {flight, world} = m;
        const posts = recordCoursePosts(flight);
        // A pilot's Direct To to C29, an airport far south, before the load: its course posts (B-3)
        await flight.panel.directTo('C29');
        await flight.fly(2);
        expect(posts.map(p => p.active)).toEqual(['C29']);
        expect(angleBetween(postedCourse(posts[0]), courseDeg(flight.aircraft, world.c29))).toBeLessThanOrEqual(1);
        const dtkBefore = flight.nav.dtkTrue!;

        // The load keeps the pilot's Direct To and its DTK: nothing posts
        await loadArc(m, 'D020U');
        await flight.fly(2);
        const active = flight.props.memory.nav.activeWaypoint;
        expect(flight.nav.activeIdent).toBe('C29');
        expect(isPilotDirectTo(active)).toBe(true);
        expect(angleBetween(flight.nav.dtkTrue, dtkBefore)).toBeLessThan(0.01);
        expect(posts).toHaveLength(1);

        // D-> on the entry's row of FPL 0 and ENT: a pilot's Direct To to the entry, whose course is more than 5 degrees
        // off the one to C29: it posts
        const entry = entryOf(flight);
        await cursorOnRow(flight, 'D020Ui');
        flight.unit.panel.directTo();
        await flight.unit.ticks();
        expect(mainPage(flight.unit).getPage()).toBeInstanceOf(DirectToPage);
        const toEntry = courseDeg(flight.aircraft, entry);
        expect(angleBetween(toEntry, dtkBefore)).toBeGreaterThan(10);
        flight.unit.panel.ent();
        await flight.unit.ticks(2);
        expect(activeIdx(flight)).toBe(1);
        expect(isPilotDirectTo(active)).toBe(true);
        await flight.fly(2);
        expect(posts).toHaveLength(2);
        expect(posts[1].active).toBe('D020U');
        expect(angleBetween(postedCourse(posts[1]), toEntry)).toBeLessThanOrEqual(1);

        // The turn onto the arc posts the arc's tangent where the turn ends with the DTK switch (#605); then the arc
        const straight = flight.nav.dtkTrue!;
        await flight.flyUntil(() => posts.length > 2, {timeout: 900, description: 'the post onto the arc'});
        const ontoArc = contactPoint(world, entry, straight + 180, tangentAt(world, entry));
        expect(posts[2].text).toBe(`GPS Course is ${Math.round(tangentAt(world, ontoArc))}${DEGREE}`);
        await flight.flyUntil(() => flight.nav.activeIdent === 'CF12' && !turnStarted(flight), {timeout: 120, description: 'on the arc leg'});
        const dtkOnArc = flight.nav.dtkTrue!;

        // Along the arc nothing posts while the DTK turns by the arc's 80 degrees; the turn at CF12 posts the final course
        let lastDtkOnArc = dtkOnArc;
        await flight.flyUntil(() => {
            if (flight.nav.activeIdent === 'CF12' && turnStarted(flight)) {
                return true;
            }
            lastDtkOnArc = flight.nav.dtkTrue!;
            return false;
        }, {timeout: 900, description: 'the turn at CF12'});
        expect(angleBetween(dtkOnArc, tangentAt(world, entry))).toBeLessThan(5);
        // The turn starts about 1.5 NM, some 4 degrees of the arc, before CF12 (#605)
        expect(angleBetween(lastDtkOnArc, tangentAt(world, world.cf12))).toBeLessThan(5);
        expect(angleBetween(dtkOnArc, lastDtkOnArc)).toBeGreaterThan(70);
        expect(posts).toHaveLength(3);
        await flight.fly(2);
        expect(posts).toHaveLength(4);
        expect(posts[3].text).toBe(`GPS Course is ${Math.round(courseDeg(world.cf12, world.henni))}${DEGREE}`);
        expect(posts[3].t - posts[2].t).toBeGreaterThan(700);
    });
});
