import {describe, expect, it} from 'vitest';
import {vor} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {angleBetween, courseDeg, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {Flight, UNREAD_COURSE_PANEL} from '../harness/flight/Flight';
import {mainPage} from '../harness/pages';
import {Nav3Page} from '../../src/pages/Nav3Page';

/*
 * A flight from standstill with a Direct To: the course message (KLN 89 B-3; design of session 8b, section 7.5) and NAV 3's
 * flight timer (KLN 89 3-40; the KLN 89 trainer, 2026-12-06: `Depart` and the flight time from the first groundspeed
 * above 30 kt, the flight time standing at 0 kt; design of session 8b, section 9). The expected times are the unit's
 * clock read by the test when it sets the aircraft's groundspeed, and the course comes from klncore/testing/flight/geo.ts.
 */

const START: LatLon = {lat: 47, lon: 8};
const IDENT = 'MSV';
/** The waypoint lies 60 NM away, 60 degrees right of the aircraft's track (due north) */
const WPT_DISTANCE = 60;
const WPT_BEARING = 60;
const TICK_MS = 1000;
const DEGREE = '\u00B0';
const BLANK_ROW = ' '.repeat(23);

function hhmm(utcMs: number): string {
    const date = new Date(utcMs);
    return String(date.getUTCHours()).padStart(2, '0') + String(date.getUTCMinutes()).padStart(2, '0');
}

/** The rows of the page area, cells 7 to 22 */
function page(flight: Flight): string[] {
    return flight.screen.text().map(row => row.substring(7));
}

function clockMs(flight: Flight): number {
    return flight.props.clock.now().getTimestamp();
}

describe('a flight from standstill: the course message and the flight timer', () => {
    it('the Direct To lists the course NAV 1 shows; NAV 3 departs above 30 kt, counts the flight time and stands after landing', async () => {
        const wpt = pointFrom(START, WPT_BEARING, WPT_DISTANCE);
        const flight = await Flight.start({
            world: new World().add(vor(IDENT, wpt.lat, wpt.lon)),
            aircraft: {lat: START.lat, lon: START.lon, altitudeFt: 0, groundspeedKt: 0, trackTrue: 0},
            // Named, though it is the flights' default: the course message is `GPS Course is` only while the course is
            // not read (B-3)
            panelXml: UNREAD_COURSE_PANEL,
        });

        // The Direct To by the panel, at standstill
        await flight.panel.directTo(IDENT);
        await flight.fly(2);
        const dtk = /^DTK ([ \d]{3})\u00B0/.exec(page(flight)[2]);
        expect(dtk, page(flight).join('|')).not.toBeNull();
        expect(angleBetween(Number(dtk![1]), courseDeg(START, wpt))).toBeLessThanOrEqual(1);
        // The message lists the course NAV 1 shows (B-3)
        flight.unit.panel.msg();
        await flight.fly(0.25);
        expect(flight.screen.text()).toEqual([`*GPS Course is ${dtk![1].trimStart()}${DEGREE}`.padEnd(23, ' '), BLANK_ROW, BLANK_ROW, BLANK_ROW]);
        flight.unit.panel.msg();
        await flight.fly(0.25);
        expect(flight.screen.text()[3].substring(0, 6)).toBe('NAV 1 ');

        // NAV 3 at standstill: nothing departed
        flight.unit.panel.inner(2);
        await flight.fly(1);
        expect(mainPage(flight.unit).getPage()).toBeInstanceOf(Nav3Page);
        expect(page(flight)[1]).toBe('Depart     ---- ');
        expect(page(flight)[3]).toBe('Flight    --:-- ');
        expect(page(flight)[2]).toBe(`ETA ${IDENT}    ---- `);

        // The takeoff run: 3 kt more each second, so that the groundspeed passes 30 kt between two ticks
        let passed30: number | null = null;
        for (let gs = 3; gs <= 120; gs += 3) {
            flight.aircraft.groundspeedKt = gs;
            if (gs > 30 && passed30 === null) {
                passed30 = clockMs(flight);
            }
            await flight.fly(1);
            if (passed30 === null) {
                expect(page(flight)[1], `at ${gs} kt`).toBe('Depart     ---- ');
            }
        }
        // The departure is the time the groundspeed passed 30 kt, within one tick
        const departure = flight.props.memory.flightTimer.departure!.getTimestamp();
        expect(departure - passed30!).toBeGreaterThanOrEqual(0);
        expect(departure - passed30!).toBeLessThanOrEqual(TICK_MS);
        expect([hhmm(passed30!), hhmm(passed30! + TICK_MS)]).toContain(page(flight)[1].substring(11, 15));

        // The flight time counts: three and a half minutes after the departure it shows 0:03
        await flight.flyUntil(() => clockMs(flight) - passed30! >= 210000, {timeout: 300, description: '3.5 min after the departure'});
        expect(page(flight)[3]).toBe('Flight     0:03 ');
        expect(flight.nav.activeIdent).toBe(IDENT);
        expect(page(flight)[2]).toMatch(new RegExp(`^ETA ${IDENT}    \\d{4} $`));

        // The landing: at 0 kt the flight time stands for three minutes and the departure stays
        flight.aircraft.groundspeedKt = 0;
        await flight.fly(2);
        const landed = flight.props.memory.flightTimer.flightSeconds;
        await flight.fly(180);
        expect(flight.props.memory.flightTimer.flightSeconds).toBe(landed);
        expect(page(flight)[3]).toBe('Flight     0:03 ');
        expect(page(flight)[1].substring(11, 15)).toBe(hhmm(departure));
        expect(page(flight)[2]).toBe(`ETA ${IDENT}    ---- `);
        expect(flight.unit.errors).toEqual([]);
    });
});
