import {describe, expect, it} from 'vitest';
import {World} from '@klncore/testing/flight/World';
import {angleDiff, LatLon} from '@klncore/testing/flight/geo';
import {ManualPilot} from '@klncore/testing/flight/pilots';
import {Flight} from '../harness/flight/Flight';
import {showPage} from '../harness/waypointPages';
import {mainPage} from '../harness/pages';
import {KEY, page} from '../harness/trip';
import {Cal7Page} from '../../src/pages/Cal7Page';

/*
 * CAL 7's wind while flying (4-28, 4-29; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md, section 8: the wind
 * line follows the aircraft live; design of session 15, sections 11 and 15). The core's aircraft has no wind, so the
 * aircraft flies the ground vector of a known wind: the air vector of the heading and the TAS plus the wind, computed
 * here from plain vectors, not by the unit's code. The pilot works out the TAS on CAL 6 (100 kt at 4000 ft and 15 C,
 * 107 kt), which CAL 7 takes over, and has the heading 090 magnetic entered; the world's variation is 5 W, so the heading
 * is 085 true. Halfway the wind changes, and CAL 7 follows.
 */

const TAS = 107;
const HEADING_MAG = 90;
const VARIATION_EAST = -5;
const HEADING_TRUE = HEADING_MAG + VARIATION_EAST;
const START: LatLon = {lat: 47, lon: 8};
const RAD = Math.PI / 180;

interface KnownWind {
    fromTrue: number;
    kt: number;
}

/** The ground vector of the heading and the TAS in the wind: the track true and the groundspeed */
function groundVector(wind: KnownWind): { trackTrue: number, groundspeedKt: number } {
    // East and north; the wind blows towards its direction plus 180
    const east = TAS * Math.sin(HEADING_TRUE * RAD) - wind.kt * Math.sin(wind.fromTrue * RAD);
    const north = TAS * Math.cos(HEADING_TRUE * RAD) - wind.kt * Math.cos(wind.fromTrue * RAD);
    return {trackTrue: (Math.atan2(east, north) / RAD + 360) % 360, groundspeedKt: Math.hypot(east, north)};
}

/** CAL 7's wind line read from the screen: the direction true and the speed */
function shownWind(flight: Flight): KnownWind {
    const row = page(flight.unit)[3];
    expect(row.substring(3, 8)).toBe('\u00B0True');
    return {fromTrue: Number(row.substring(0, 3)), kt: Number(row.substring(9, 12))};
}

/** Flies the seconds given and checks CAL 7 once a second: the wind within 2 degrees and 2 kt, the tail- or headwind */
async function holdsWind(flight: Flight, wind: KnownWind, groundspeedKt: number, seconds: number): Promise<void> {
    const difference = Math.round(groundspeedKt - TAS);
    const headOrTail = difference >= 0 ? `Tailwind ${String(difference).padStart(3, '0')}kt  ` : `Headwind ${String(-difference).padStart(3, '0')}kt  `;
    for (let s = 0; s < seconds; s++) {
        await flight.fly(1);
        const shown = shownWind(flight);
        expect(Math.abs(angleDiff(shown.fromTrue, wind.fromTrue)), `the direction at ${flight.t} s`).toBeLessThanOrEqual(2);
        expect(Math.abs(shown.kt - wind.kt), `the speed at ${flight.t} s`).toBeLessThanOrEqual(2);
        expect(page(flight.unit)[2]).toBe(headOrTail);
    }
}

describe('CAL 7 while flying in a known wind', () => {
    it('shows the wind within 2 degrees and 2 kt, live over a minute, and follows a change of the wind', async () => {
        const first: KnownWind = {fromTrue: 300, kt: 25};
        const second: KnownWind = {fromTrue: 60, kt: 20};
        const ground = groundVector(first);
        const flight = await Flight.start({
            world: new World({magvar: VARIATION_EAST}),
            aircraft: {lat: START.lat, lon: START.lon, altitudeFt: 4000, groundspeedKt: ground.groundspeedKt, trackTrue: ground.trackTrue},
            pilot: new ManualPilot(),
            storage: {
                [KEY + 'cal4Ind']: 4000, [KEY + 'cal4Baro']: 29.92, [KEY + 'calCas']: 100, [KEY + 'calTempMagnitude']: 15,
                [KEY + 'cal7Heading']: HEADING_MAG,
            },
        });
        await showPage(flight.unit, 'CAL', 7);
        expect(mainPage(flight.unit).getPage()).toBeInstanceOf(Cal7Page);
        expect(page(flight.unit).slice(0, 2)).toEqual([`TAS:     ${TAS}kt  `, 'Hdg:      090\u00B0  ']);
        // A second for the receiver's track of the move
        await flight.fly(2);
        await holdsWind(flight, first, ground.groundspeedKt, 30);

        const changed = groundVector(second);
        flight.aircraft.groundspeedKt = changed.groundspeedKt;
        flight.aircraft.trackTrue = changed.trackTrue;
        // The receiver's next second gives the new track and groundspeed
        await flight.fly(2);
        await holdsWind(flight, second, changed.groundspeedKt, 30);
        expect(flight.unit.errors).toEqual([]);
    });
});
