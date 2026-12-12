import {describe, expect, it} from 'vitest';
import {vor} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {angleBetween, courseDeg, crossTrackNm, distanceNm, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {Flight} from '../harness/flight/Flight';
import {decodeDeviation, DecodedDeviation} from '../harness/render/deviation';
import {loseFix} from '../harness/pages';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {DEFAULT_LVARS} from '../../src/LVars';

/*
 * Flights of a Direct To (KLN 89 3-32 to 3-35, 4-9; the KLN 89 trainer, 2026-12-06,
 * docs/kln89-trainer-data/2026-12-06/report-direct-to.md; design of session 8a, sections 3 and 9). The aircraft flies at
 * 120 kt on navModeAutopilot, which flies on GPS WP CROSS TRK and GPS WP TRACK ANGLE ERROR. Every expected position,
 * distance and course comes from klncore/testing/flight/geo.ts, not from the unit's code.
 */

const START: LatLon = {lat: 47, lon: 8};
const GS = 120;
/** The waypoint lies 18 NM away, 60 degrees right of the aircraft's track (due north) */
const WPT_DISTANCE = 18;
const WPT_BEARING = 60;
const IDENT = 'DTV';
const TA_KEY = 'KLN89.TEST.profile_1.turnAnticipation';
/** The large digits of the status column's distance, U+FF10 to U+FF19 (docs/font.md) */
const LARGE_ZERO = 0xFF10;

function wptPosition(): LatLon {
    return pointFrom(START, WPT_BEARING, WPT_DISTANCE);
}

async function startFlight(storage: Record<string, unknown> = {}): Promise<Flight> {
    const at = wptPosition();
    const world = new World().add(vor(IDENT, at.lat, at.lon));
    return Flight.start({
        world, storage,
        aircraft: {lat: START.lat, lon: START.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: 0},
    });
}

/** The distance in row 0 of the status column, read from its large digits; null when it is dashed */
function statusDistance(flight: Flight): { nm: number | null, text: string } {
    const cells = flight.screen.text()[0].substring(0, 6);
    if (!cells.endsWith('nm')) {
        throw new Error(`The status column's distance has no nm: ${JSON.stringify(cells)}`);
    }
    const digits = Array.from(cells.substring(0, 4)).map(c => {
        const code = c.charCodeAt(0);
        return code >= LARGE_ZERO && code <= LARGE_ZERO + 9 ? String(code - LARGE_ZERO) : c;
    }).join('');
    return {nm: digits.includes('-') ? null : Number(digits), text: digits};
}

/** NAV 1's page area */
function nav1(flight: Flight): string[] {
    return flight.screen.text().map(row => row.substring(7));
}

/** NAV 1's deviation indicator in line 2, page cells 3 to 13, read from its dots */
function indicator(flight: Flight): DecodedDeviation {
    expect(flight.screen.text()[3].substring(0, 6)).toBe('NAV 1 ');
    return decodeDeviation(Array.from(nav1(flight)[1]).slice(3, 14).join(''));
}

/** The signed distance still to fly to the waypoint along the aircraft's track; negative once it is abeam */
function alongToGo(flight: Flight, wpt: LatLon): number {
    const a = flight.aircraft;
    return distanceNm(a, wpt) * Math.cos((courseDeg(a, wpt) - a.trackTrue) * Math.PI / 180);
}

/**
 * Flies at 16 Hz until the aircraft is abeam the waypoint, its closest approach on a straight track, and returns the time
 * of the passage, measured by geo and not by the unit
 */
async function flyToPassage(flight: Flight, wpt: LatLon, timeout: number): Promise<number> {
    await flight.flyUntil(() => alongToGo(flight, wpt) <= 0, {timeout, description: 'passage of the waypoint', stepSeconds: 1 / 16});
    return flight.t;
}

describe('a Direct To in flight (KLN 89 3-32 to 3-35; the trainer, 2026-12-06)', () => {
    it('the aircraft turns onto the direct course and holds it; the status column counts the distance down', async () => {
        const flight = await startFlight();
        const wpt = wptPosition();
        await flight.panel.directTo(IDENT);
        const from = {lat: flight.aircraft.lat, lon: flight.aircraft.lon};
        const course = courseDeg(from, wpt);
        expect(flight.nav.activeIdent).toBe(IDENT);
        // The engine lays the leg from where the aircraft was at ENT, and has its values after its next calculation
        await flight.flyUntil(() => flight.nav.dtkTrue !== null, {timeout: 1, description: 'the DTK'});
        expect(angleBetween(flight.nav.dtkTrue, course)).toBeLessThan(1);

        // Each sampled second: the status column's distance within 0.1 of the geo distance, in the format of its range
        const formats: string[] = [];
        flight.monitor('status distance', f => {
            const shown = statusDistance(f);
            const nm = distanceNm(f.aircraft, wpt);
            if (shown.nm === null || Math.abs(shown.nm - nm) >= 0.1) {
                return `shown ${shown.text}, geo ${nm.toFixed(3)}`;
            }
            const format = /^\d\d\.\d$/.test(shown.text) ? '10 to 99.9' : /^ \d\.\d$/.test(shown.text) ? 'below 10' : `other: ${shown.text}`;
            if (!formats.includes(format)) {
                formats.push(format);
            }
            return true;
        });

        await flight.fly(180);
        // From here on the aircraft holds the course: the engine's cross track and the geo one under 0.1 NM
        flight.monitor('on the course', f => {
            const xtk = f.nav.xtkNm;
            const geo = crossTrackNm(f.aircraft, from, course);
            return xtk !== null && Math.abs(xtk) < 0.1 && Math.abs(geo) < 0.1 || `xtk ${xtk}, geo ${geo.toFixed(3)}`;
        });
        await flight.flyUntil(() => distanceNm(flight.aircraft, wpt) < 2, {timeout: 600, description: '2 NM before the waypoint'});
        expect(formats).toEqual(['10 to 99.9', 'below 10']);

        // NAV 1: the indicator centered with TO, DTK the course and TK the track (magnetic, the variation 0), the ETE
        const deviation = indicator(flight);
        expect(deviation.triangle).toBe('to');
        expect(deviation.flag).toBe(false);
        expect(Math.abs(deviation.barColumn!)).toBeLessThanOrEqual(1);
        const line3 = /^DTK ([ \d]{3})\u00B0 TK ([ \d]{3})\u00B0$/.exec(nav1(flight)[2]);
        expect(line3).not.toBeNull();
        expect(angleBetween(Number(line3![1]), course)).toBeLessThanOrEqual(1);
        expect(angleBetween(Number(line3![2]), flight.aircraft.trackTrue)).toBeLessThanOrEqual(1);
        const ete = /(\d+):(\d\d)$/.exec(nav1(flight)[3]);
        expect(ete).not.toBeNull();
        const eteMinutes = Number(ete![1]) * 60 + Number(ete![2]);
        expect(Math.abs(eteMinutes - distanceNm(flight.aircraft, wpt) / GS * 60)).toBeLessThanOrEqual(1);
    });

    it('the alert starts about 15 s before the waypoint with turn anticipation on, and stops at the waypoint (4-9; the trainer, 2026-12-06)', async () => {
        const flight = await startFlight();
        const {onset, passage, end} = await alertTimes(flight);
        expect(passage - onset).toBeGreaterThanOrEqual(14);
        expect(passage - onset).toBeLessThanOrEqual(16);
        expect(end - passage).toBeGreaterThanOrEqual(0);
        expect(end - passage).toBeLessThanOrEqual(1.2);
        expect(flight.nav.activeIdent).toBe(IDENT);
    });

    it('the alert starts about 36 s before the waypoint with turn anticipation off, and stops at the waypoint (4-9; the trainer, 2026-12-06)', async () => {
        const flight = await startFlight({[TA_KEY]: false});
        const {onset, passage, end} = await alertTimes(flight);
        expect(passage - onset).toBeGreaterThanOrEqual(35);
        expect(passage - onset).toBeLessThanOrEqual(37);
        expect(end - passage).toBeGreaterThanOrEqual(0);
        expect(end - passage).toBeLessThanOrEqual(1.2);
    });

    it('the Direct To stays past the waypoint: the distance grows, the indicator shows FROM (the trainer, 2026-12-06)', async () => {
        const flight = await startFlight();
        const wpt = wptPosition();
        await flight.panel.directTo(IDENT);
        await flyToPassage(flight, wpt, 900);
        await flight.fly(30);
        const at30 = flight.nav.distNm!;
        await flight.fly(30);
        expect(flight.nav.activeIdent).toBe(IDENT);
        expect(flight.nav.toFrom).toBe('FROM');
        const at60 = flight.nav.distNm!;
        expect(at60).toBeGreaterThan(at30 + 0.8);
        expect(Math.abs(at60 - distanceNm(flight.aircraft, wpt))).toBeLessThan(0.1);
        expect(indicator(flight).triangle).toBe('from');
    });

    it('the outputs follow the Direct To: TO before the waypoint, the RMI bearing toward it, the WPT lamp before it, FROM past it', async () => {
        const flight = await startFlight();
        const wpt = wptPosition();
        const read = (name: string): number | undefined => Number(coreSimEnv().sim.lastWrite(name)?.value ?? NaN);
        // The test world has no magnetic variation (World without the option magvar): magnetic equals true
        await flight.panel.directTo(IDENT);
        const t0 = flight.t;
        let onset: number | null = null;
        let lampOnInAlert = false;
        let lampOffInAlert = false;
        const problems: string[] = [];
        await flight.flyUntil(() => {
            const toGo = alongToGo(flight, wpt);
            const dist = distanceNm(flight.aircraft, wpt);
            const lamp = read(DEFAULT_LVARS.WPT_LIGHT);
            if (flight.nav.waypointAlert && onset === null) {
                onset = flight.t;
            }
            if (onset === null && flight.t - t0 > 5 && lamp !== 0) {
                problems.push(`lamp ${lamp} at ${flight.t.toFixed(2)} before the alert`);
            }
            // The lamp flashes with the display tick: a margin of a second from the onset, and none at the passage
            if (onset !== null && flight.t - onset > 1 && toGo > 0.1) {
                lampOnInAlert ||= lamp === 1;
                lampOffInAlert ||= lamp === 0;
            }
            if (flight.t - t0 > 20 && dist > 2) {
                const flags = read(DEFAULT_LVARS.HSI_TF_FLAGS);
                if (flags !== 1) {
                    problems.push(`TF flags ${flags} at ${dist.toFixed(2)} NM`);
                }
                const bearing = read(DEFAULT_LVARS.GPS_WP_BEARING);
                const expected = courseDeg(flight.aircraft, wpt);
                if (!(angleBetween(bearing! * 180 / Math.PI, expected) < 2)) {
                    problems.push(`bearing ${bearing! * 180 / Math.PI} expected ${expected.toFixed(1)}`);
                }
            }
            return toGo <= 0;
        }, {timeout: 900, description: 'passage of the waypoint', stepSeconds: 1 / 16});
        expect(problems.slice(0, 5)).toEqual([]);
        expect(onset).not.toBeNull();
        expect(lampOnInAlert, 'the lamp lit in the alert').toBe(true);
        expect(lampOffInAlert, 'the lamp dark in the alert').toBe(true);

        await flight.flyUntil(() => distanceNm(flight.aircraft, wpt) > 3, {timeout: 120, description: '3 NM past the waypoint', stepSeconds: 1 / 16});
        expect(read(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(2);
        expect(read(DEFAULT_LVARS.WPT_LIGHT)).toBe(0);
    });

    it('the recentering after a jump off the course: D->, ENT lays a new course from the aircraft and it is flown (3-34)', async () => {
        const flight = await startFlight();
        const wpt = wptPosition();
        await flight.panel.directTo(IDENT);
        await flight.fly(180);
        const oldDtk = flight.nav.dtkTrue!;
        // 3 NM to the right of the course, as a slew would put it
        const jumped = pointFrom(flight.aircraft, oldDtk + 90, 3);
        flight.teleport(jumped);
        await flight.fly(2);
        expect(Math.abs(flight.nav.xtkNm! - 3)).toBeLessThan(0.15);

        await flight.panel.recenter();
        const from = {lat: flight.aircraft.lat, lon: flight.aircraft.lon};
        const course = courseDeg(from, wpt);
        expect(flight.nav.activeIdent).toBe(IDENT);
        expect(angleBetween(flight.nav.dtkTrue, oldDtk)).toBeGreaterThan(5);
        expect(angleBetween(flight.nav.dtkTrue, course)).toBeLessThan(1);

        await flight.fly(120);
        expect(Math.abs(flight.nav.xtkNm!)).toBeLessThan(0.1);
        expect(Math.abs(crossTrackNm(flight.aircraft, from, course))).toBeLessThan(0.1);
        expect(angleBetween(flight.aircraft.trackTrue, courseDeg(flight.aircraft, wpt))).toBeLessThan(2);
    });

    it('the fix lost and regained during the Direct To: no error, NAV 1 FLAG, then the navigation resumes (a characterization: the trainer simulates no satellites)', async () => {
        const flight = await startFlight();
        const wpt = wptPosition();
        await flight.panel.directTo(IDENT);
        await flight.fly(60);

        loseFix(flight.props);
        await flight.fly(5);
        expect(flight.props.gps.isValid()).toBe(false);
        expect(indicator(flight).flag).toBe(true);
        expect(flight.nav.xtkNm).toBeNull();
        expect(flight.nav.activeIdent).toBe(IDENT);
        expect(flight.unit.errors).toEqual([]);

        flight.props.gps.gpsSatComputer.acquireAndUseSatellites();
        await flight.flyUntil(() => flight.nav.distNm !== null, {timeout: 10, description: 'navigation again'});
        await flight.fly(2);
        expect(flight.nav.activeIdent).toBe(IDENT);
        expect(Math.abs(flight.nav.distNm! - distanceNm(flight.aircraft, wpt))).toBeLessThan(0.1);
        expect(indicator(flight).flag).toBe(false);
        expect(indicator(flight).triangle).toBe('to');
        await flight.fly(120);
        expect(Math.abs(flight.nav.xtkNm!)).toBeLessThan(0.1);
        expect(flight.unit.errors).toEqual([]);
    });
});

/**
 * Flies a Direct To to the passage at 16 Hz: the onset of the alert, the passage by geo, and the end of the alert. The
 * alert must stay on from its onset to the passage
 * @returns the times in s of the flight
 */
async function alertTimes(flight: Flight): Promise<{ onset: number, passage: number, end: number }> {
    const wpt = wptPosition();
    await flight.panel.directTo(IDENT);
    expect(flight.nav.waypointAlert).toBe(false);
    await flight.flyUntil(() => flight.nav.waypointAlert, {timeout: 900, description: 'the alert', stepSeconds: 1 / 16});
    const onset = flight.t;
    let dropped = false;
    await flight.flyUntil(() => {
        dropped ||= !flight.nav.waypointAlert;
        return alongToGo(flight, wpt) <= 0;
    }, {timeout: 60, description: 'passage of the waypoint', stepSeconds: 1 / 16});
    const passage = flight.t;
    expect(dropped, 'the alert dropped before the passage').toBe(false);
    await flight.flyUntil(() => !flight.nav.waypointAlert, {timeout: 5, description: 'the end of the alert', stepSeconds: 1 / 16});
    const end = flight.t;
    // The status column reads 0.0 when the alert has ended (the trainer)
    await flight.fly(0.5);
    expect(statusDistance(flight).nm).toBeLessThanOrEqual(0.1);
    return {onset, passage, end};
}
