import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {vor} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {courseDeg, distanceNm, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {Flight} from '../harness/flight/Flight';
import {savedFlightplan} from '../harness/flightplan';
import {showPage} from '../harness/waypointPages';
import {mainPage} from '../harness/pages';
import {mapRows} from '../harness/render/map';
import {Nav4Page} from '../../src/pages/Nav4Page';

/*
 * NAV 4 while the unit flies FPL 0 (KLN 89 3-40 to 3-45; the KLN 89 trainer, 2026-12-08,
 * docs/kln89-trainer-data/2026-12-08/report-session-12-nav4.md, sections 2 and 3, and F3; design of session 12, sections
 * 8.2, 8.4 and 10). The render tests hold the map dot by dot at rest; these flights hold what changes as the plan is
 * flown: AUTO's range, which covers the active waypoint and the next one of FPL 0, and the legs drawn, which follow the
 * active leg through a sequencing.
 *
 * The world lies on the equator and has no magnetic variation. Every expected range and pixel comes from the trainer's
 * rules and klncore/testing/flight/geo.ts, not from the unit's code: north up, R NM is 20 pixels and the aircraft's
 * center is map column 56, row 20 (section 1); AUTO takes the smallest range of the list at which both waypoints lie
 * within 2.15 R right or left of the aircraft (F3: 43 dots). The plans of these flights lie along the aircraft's row,
 * so the vertical limit, a call of the design, plays no part.
 */

const GS = 120;
/** The equator: a course of 90 stays on it, so the plan's waypoints lie on the aircraft's row */
const BASE: LatLon = {lat: 0, lon: 10};

/** The range text with the cursor off: left-aligned from cell 7 of the map's shifted row 3, the range AUTO uses (section 2) */
function rangeText(flight: Flight): string {
    return flight.screen.mapText()[3].substring(7, 11).trim();
}

/** Shows NAV 4 by the inner knob from the page shown, NAV 1 after a Direct To */
async function showNav4(flight: Flight): Promise<void> {
    await showPage(flight.unit, 'NAV', 4);
    expect(mainPage(flight.unit).getPage()).toBeInstanceOf(Nav4Page);
}

describe('NAV 4 while flying FPL 0: AUTO (the KLN 89 trainer, 2026-12-08, section 2 and F3)', () => {
    /** The plan W0 A B C due east along the equator: B 6 NM past A, C 45 NM past B */
    const W0 = BASE;
    const A = pointFrom(BASE, 90, 20);
    const B = pointFrom(A, 90, 6);
    const C = pointFrom(B, 90, 45);
    /** 6 NM before A on the first leg: A is the waypoint the engine activates, B its next */
    const START = pointFrom(A, 270, 6);

    it('AUTO narrows as the active waypoint nears and widens at the sequencing', async () => {
        const legs: Facility[] = [vor('W0', W0.lat, W0.lon), vor('A', A.lat, A.lon), vor('B', B.lat, B.lon), vor('C', C.lat, C.lon)];
        const flight = await Flight.start({
            world: new World().add(...legs),
            storage: savedFlightplan(0, legs),
            aircraft: {lat: START.lat, lon: START.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: 90},
        });
        await flight.flyUntil(() => flight.nav.activeIdent !== null, {timeout: 5, description: 'a waypoint active'});
        expect(flight.nav.activeIdent).toBe('A');
        // AUTO is the default range (design 8.10)
        expect(flight.props.userSettings.getSetting('nav4Range').get()).toBe(0);
        await showNav4(flight);
        await flight.fly(2);

        /** Each range AUTO showed, with the distance of B, the next waypoint, east of the aircraft when it first showed */
        const steps: { range: string, active: string | null, bEast: number, t: number }[] = [];
        let sequencedAt: number | null = null;
        let rangeBeforeSequencing: string | null = null;
        const sample = (): void => {
            const range = rangeText(flight);
            if (steps.length === 0 || steps[steps.length - 1].range !== range) {
                steps.push({range, active: flight.nav.activeIdent, bEast: distanceNm(flight.aircraft, B), t: flight.t});
            }
        };
        sample();
        await flight.flyUntil(() => {
            if (flight.nav.activeIdent === 'A') {
                rangeBeforeSequencing = rangeText(flight);
            } else if (sequencedAt === null) {
                sequencedAt = flight.t;
            }
            sample();
            return sequencedAt !== null && flight.t > sequencedAt + 5;
        }, {timeout: 240, description: 'the sequencing of A and 5 s after it'});

        // B is the next waypoint: 12 NM east at the start, so 7 (5 puts it 48 dots right, 7 at 34); A alone, 6 NM east,
        // would give 3. Then down by the choose-box as B comes in: 5 from 10.75 NM, 3 from 6.45 NM, both 43 dots right of
        // the aircraft (the trainer's 7 to 5 at 10.7 NM and 5 to 3 at 6.4 NM, F3)
        expect(steps.map(s => s.range)).toEqual(['7', '5', '3', '25']);
        expect(steps[0].active).toBe('A');
        expect(steps[1].active).toBe('A');
        expect(steps[2].active).toBe('A');
        // The aircraft flies 0.033 NM a second, and the map is computed up to a second after the calculation
        expect(steps[1].bEast).toBeLessThanOrEqual(10.75 + 0.02);
        expect(steps[1].bEast).toBeGreaterThan(10.75 - 0.1);
        expect(steps[2].bEast).toBeLessThanOrEqual(6.45 + 0.02);
        expect(steps[2].bEast).toBeGreaterThan(6.45 - 0.1);
        expect(rangeBeforeSequencing).toBe('3');
        // At the sequencing B is active and C, 51 NM east, the next: 25 is the smallest range with C within 2.15 R (20
        // puts it 51 dots right). AUTO is computed again when the active waypoint changes (section 2), here within the
        // second the map may lag the calculation (design 8.5)
        expect(steps[3].active).toBe('B');
        expect(steps[3].t - sequencedAt!).toBeLessThanOrEqual(1.25);
        expect(flight.nav.activeIdent).toBe('B');
        expect(distanceNm(flight.aircraft, C)).toBeGreaterThan(20 * 2.15);
        expect(flight.unit.errors).toEqual([]);
    });
});

describe('NAV 4 while flying FPL 0: the legs (the KLN 89 trainer, 2026-12-08, section 3)', () => {
    /** A point `east` and `north` NM from BASE */
    const at = (east: number, north: number): LatLon => pointFrom(pointFrom(BASE, 90, east), 0, north);
    /** The plan P1 P2 P3 P4 around BASE (= P3), and the start S west of P3 on the aircraft's row */
    const P1 = at(-20, 6);
    const P2 = at(-10, -7);
    const P3 = BASE;
    const P4 = at(15, 6);
    const S = at(-7, 0);
    /** A fixed range: 10 NM, 0.5 NM a pixel */
    const RANGE = 10;

    /** The pixel [column, row] of a point on the map north up, measured from the aircraft by geo.ts (section 1) */
    function pixel(flight: Flight, p: LatLon): [number, number] {
        const d = distanceNm(flight.aircraft, p);
        const brg = courseDeg(flight.aircraft, p) * Math.PI / 180;
        return [56 + 20 * d * Math.sin(brg) / RANGE, 20 - 20 * d * Math.cos(brg) / RANGE];
    }

    /** Whether a pixel within one of the point at `t` of the way from `from` to `to` is lit */
    function litOnLine(flight: Flight, rows: readonly string[], from: LatLon, to: LatLon, t: number): boolean {
        const [x0, y0] = pixel(flight, from);
        const [x1, y1] = pixel(flight, to);
        const x = Math.round(x0 + (x1 - x0) * t);
        const y = Math.round(y0 + (y1 - y0) * t);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (rows[y + dy]?.charAt(x + dx) === '#') {
                    return true;
                }
            }
        }
        return false;
    }

    it('the legs follow the active leg', async () => {
        const legs: Facility[] = [vor('P1', P1.lat, P1.lon), vor('P2', P2.lat, P2.lon), vor('P3', P3.lat, P3.lon), vor('P4', P4.lat, P4.lon)];
        const flight = await Flight.start({
            world: new World().add(...legs),
            storage: savedFlightplan(0, legs),
            aircraft: {lat: S.lat, lon: S.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: 90},
        });
        flight.props.userSettings.getSetting('nav4Range').set(RANGE);
        await flight.flyUntil(() => flight.nav.activeIdent !== null, {timeout: 5, description: 'a waypoint active'});
        await flight.panel.directTo('P3');
        expect(flight.props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true);
        expect(flight.props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        await showNav4(flight);
        await flight.fly(1);

        // A Direct To to a plan waypoint: the line from where it was made to the target, and the legs after it; not the
        // leg that ends at the target and none before it (plan-nav4-auto-0)
        const fractions = [0.3, 0.5, 0.7];
        let rows = mapRows();
        expect(fractions.map(t => litOnLine(flight, rows, S, P3, t))).toEqual([true, true, true]);
        expect(fractions.map(t => litOnLine(flight, rows, P3, P4, t))).toEqual([true, true, true]);
        expect(fractions.map(t => litOnLine(flight, rows, P1, P2, t))).toEqual([false, false, false]);
        expect(fractions.map(t => litOnLine(flight, rows, P2, P3, t))).toEqual([false, false, false]);

        // The sequencing of P3 ends the Direct To: the leg P3 to P4 is active, and every leg of FPL 0 is drawn, the flown
        // ones too, and no other line (fly5-00)
        await flight.flyUntil(() => flight.nav.activeIdent === 'P4', {timeout: 300, description: 'the sequencing of P3'});
        await flight.fly(20);
        expect(flight.props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(flight.props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(3);
        rows = mapRows();
        expect(fractions.map(t => litOnLine(flight, rows, P1, P2, t))).toEqual([true, true, true]);
        expect(fractions.map(t => litOnLine(flight, rows, P2, P3, t))).toEqual([true, true, true]);
        expect(fractions.map(t => litOnLine(flight, rows, P3, P4, t))).toEqual([true, true, true]);
        expect(fractions.map(t => litOnLine(flight, rows, S, P3, t))).toEqual([false, false, false]);
        expect(flight.unit.errors).toEqual([]);
    });
});
