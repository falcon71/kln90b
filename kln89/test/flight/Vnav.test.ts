import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {intersection} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {navModeAutopilot, Pilot} from '@klncore/testing/flight/pilots';
import {courseDeg, distanceNm, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {Flight} from '../harness/flight/Flight';
import {savedFlightplan} from '../harness/flightplan';
import {VnavState} from '../../src/data/Vnav';

/*
 * A VNAV descent flown to a waypoint of FPL 0 with an offset (the roadmap's "done when" of session 14; design of
 * session 14, sections 9 and 10; KLN 89 4-17 to 4-21). The pilot enters everything on ALT 2 through the panel, as in the
 * guide's steps (4-18, 4-19): the selected altitude, the waypoint, the offset, the groundspeed, and the vertical speed,
 * whose field starts VNAV at the required rate when the cursor reaches it (figure 4-63) and is then turned to the
 * pilot's rate. The pilot then watches NAV 1's VNAV line (4-21) and follows the advisory altitude, which this test does
 * by setting the aircraft's vertical speed from it.
 *
 * The plan FPA FPB FPC: 10 NM on 090 to FPB, a right turn of 30 degrees, 24 NM on 120 to FPC. The aircraft starts on the
 * first leg 1 NM after FPA, at 7500 ft and 160 kt; the target lies 2 NM before FPC, 31 NM along the route. At -800 fpm
 * and 160 kt the path falls 300 ft a NM, so the 5600 ft down to 1900 take 18.7 NM, and the start lies about 12 NM ahead:
 * a countdown of about four and a half minutes. The rates the knob passes on its way from the required -500 to -800
 * arm VNAV too, each with its own start; all of them lie more than 90 s ahead, so that the alert, which falls due once
 * per arming (#418, #517), is not spent while ALT 2 shows, where it is not given (4-19 step 7, B-6).
 */

const GS = 160;
const START_ALTITUDE = 7500;
const SELECTED = 1900;
const OFFSET = -2;
const VERTICAL_SPEED = -800;

const FPA: LatLon = {lat: 47, lon: 8};
const FPB = pointFrom(FPA, 90, 10);
const FPC = pointFrom(FPB, 120, 24);
const START = pointFrom(FPA, 90, 1);

/** The pilot's correction of the vertical speed: fpm per foot off the advisory altitude (100 ft off: 1000 fpm) */
const FOLLOW_GAIN = 10;

/** NAV 1's line 4 (page cells 0 to 9) in screen row 3, classified; null where another page shows */
function vnavLine(screen: string): 'off' | 'countdown' | 'altitude' | null {
    const line = screen.split('\n')[3].substring(7, 17);
    if (/^>Vnv Off/.test(line)) return 'off';
    if (/^>Vnv( Armed| [ \d]\d:\d\d)/.test(line)) return 'countdown';
    if (/^>Vnv [ \d]{4}\d$/.test(line)) return 'altitude';
    return null;
}

/** The page area of ALT 2, screen cells 7 to 22 */
function pageArea(flight: Flight): string[] {
    return flight.screen.text().map(row => row.substring(7));
}

/**
 * navModeAutopilot laterally; vertically the pilot follows the advisory altitude while VNAV is active, at the entered
 * rate with a correction, and holds the altitude otherwise
 */
function followingPilot(flight: () => Flight): Pilot {
    const lateral = navModeAutopilot();
    return {
        commandedBank: ctx => {
            const f = flight();
            const advisory = f.props.vnav.advisoryAltitude;
            if (f.props.memory.vnav.state === VnavState.Active && advisory !== null) {
                const correction = (advisory - ctx.aircraft.altitudeFt) * FOLLOW_GAIN;
                ctx.aircraft.verticalSpeedFpm = Math.max(-2000, Math.min(1000, VERTICAL_SPEED + correction));
            } else {
                ctx.aircraft.verticalSpeedFpm = 0;
            }
            return lateral.commandedBank(ctx);
        },
    };
}

describe('VNAV (4-17 to 4-21)', () => {
    it('flies a VNAV descent to a waypoint of FPL 0 with an offset', async () => {
        const legs: Facility[] = [intersection('FPA', FPA.lat, FPA.lon), intersection('FPB', FPB.lat, FPB.lon), intersection('FPC', FPC.lat, FPC.lon)];
        let started: Flight | null = null;
        const flight = await Flight.start({
            world: new World().add(...legs),
            storage: savedFlightplan(0, legs),
            aircraft: {lat: START.lat, lon: START.lon, altitudeFt: START_ALTITUDE, groundspeedKt: GS, trackTrue: courseDeg(START, FPB)},
            pilot: followingPilot(() => started!),
        });
        started = flight;
        const panel = flight.unit.panel;
        const press = async (action: () => void) => {
            action();
            await flight.unit.ticks();
        };
        await flight.flyUntil(() => flight.nav.activeIdent === 'FPB', {timeout: 5, description: 'FPB active'});

        // Once a second: the state, the time to the start and whether `Vnv Alert` is listed
        const log: { t: number, state: VnavState, time: number | null, alert: boolean }[] = [];
        flight.monitor('log', f => {
            log.push({
                t: f.t, state: f.props.memory.vnav.state, time: f.props.vnav.timeToStart,
                alert: f.props.messageHandler.getMessages().some(m => m.message.join('/') === 'Vnv Alert'),
            });
            return true;
        });

        // NAV 1's line 4 to its VNAV choice: the cursor on, the outer knob to line 4, CLR twice (To, Fr, Vnv), the cursor off
        await press(() => panel.crsr());
        await press(() => panel.outer(1));
        await press(() => panel.clr());
        await press(() => panel.clr());
        await press(() => panel.crsr());
        expect(vnavLine(flight.screen.text().join('\n'))).toBe('off');

        // ALT twice: ALT 2, the cursor on the selected altitude
        await press(() => panel.alt());
        await press(() => panel.alt());
        expect(pageArea(flight)[0]).toBe('Vnv Inactive    ');
        await press(() => panel.inner(SELECTED / 100));
        await press(() => panel.outer(1));
        await press(() => panel.inner(1)); // FPB, the active waypoint, to FPC
        await press(() => panel.outer(1));
        await press(() => panel.inner(OFFSET));
        await press(() => panel.outer(1));
        await press(() => panel.inner(GS));
        expect(pageArea(flight).slice(1)).toEqual([
            ' 07500 to :01900',
            'FPC   :  -02nm  ',
            'GS:160  -0500fpm',
        ]);
        // The cursor onto the vertical speed: VNAV active at once at the required rate (figure 4-63)
        await press(() => panel.outer(1));
        expect(pageArea(flight)[0]).toBe("Vnv Alt 07500'  ");
        // Counter-clockwise steepens the descent: to the pilot's -800, which lays the path with its start ahead
        for (let i = 0; i < 5 && !pageArea(flight)[3].endsWith('-0800fpm'); i++) {
            await press(() => panel.inner(-1));
        }
        expect(pageArea(flight)[3]).toBe('GS:160  -0800fpm');
        expect(pageArea(flight)[0]).toMatch(/^Vnv in 04:\d\d {4}$/);

        // ALT leaves ALT 2 for NAV 1, so that the alert is listed (B-6: not while ALT 2 shows)
        await press(() => panel.alt());
        expect(vnavLine(flight.screen.text().join('\n'))).toBe('countdown');

        await flight.flyUntil(() => flight.props.memory.vnav.state === VnavState.Active, {timeout: 330, description: 'VNAV active', stepSeconds: 1});
        // On the path the pilot stays within 100 ft of the advisory altitude, until the end makes VNAV inactive. The bound
        // holds the test's own pilot, which steers by the advisory altitude, as much as the unit: it shows that the
        // advisory altitude moves smoothly along a path the aircraft can fly
        let maxOff = 0;
        flight.monitor('the pilot on the path', f => {
            const advisory = f.props.vnav.advisoryAltitude;
            if (advisory !== null) maxOff = Math.max(maxOff, Math.abs(advisory - f.aircraft.altitudeFt));
            return true;
        });
        await flight.flyUntil(() => flight.props.memory.vnav.state === VnavState.Inactive, {timeout: 600, description: 'the end of the path'});

        // At the end: 2 NM before FPC, at the selected altitude
        expect(flight.nav.activeIdent).toBe('FPC');
        expect(Math.abs(distanceNm(flight.aircraft, FPC) - 2)).toBeLessThan(0.1);
        expect(Math.abs(flight.aircraft.altitudeFt - SELECTED)).toBeLessThan(100);
        expect(maxOff).toBeLessThan(100);
        // The inputs reset (the KLN 89 trainer, 2026-10-06 and 2026-10-24; #73): the waypoint to the active one, the
        // offset and the vertical speed to 0, the entered indicated altitude to the selected one; the selected altitude
        // and the groundspeed stay
        const memory = flight.props.memory.vnav;
        expect({waypointLeg: memory.waypointLeg, offsetNm: memory.offsetNm, verticalSpeedFpm: memory.verticalSpeedFpm, selectedAltitude: memory.selectedAltitude})
            .toEqual({waypointLeg: null, offsetNm: 0, verticalSpeedFpm: 0, selectedAltitude: SELECTED});
        expect(flight.props.userSettings.getSetting('vnavFromAltitude').get()).toBe(SELECTED);
        expect(flight.props.userSettings.getSetting('vnavGroundspeed').get()).toBe(GS);
        await flight.fly(2);
        expect(vnavLine(flight.screen.text().join('\n'))).toBe('off');
        // ALT twice shows ALT 2 with the reset inputs
        await press(() => panel.alt());
        await press(() => panel.alt());
        expect(pageArea(flight).slice(0, 3)).toEqual(['Vnv Inactive    ', ' 01900 to :01900', 'FPC   :  +00nm  ']);

        // In order: NAV 1's line showed Off, the countdown, the advisory altitude, and Off again
        const kinds = flight.recorder.rows.map(row => vnavLine(row.screen)).filter(kind => kind !== null);
        expect(kinds.filter((kind, i) => i === 0 || kind !== kinds[i - 1])).toEqual(['off', 'countdown', 'altitude', 'off']);

        // `Vnv Alert` listed about 90 s before the start (4-19 step 7), while armed
        const alertAt = log.find(row => row.alert)!;
        // The start of the laid path, not the moment the cursor started VNAV at the required rate during the entry
        const startAt = log.find(row => row.state === VnavState.Active && row.t > log[0].t + 10)!;
        expect(alertAt.state).toBe(VnavState.Armed);
        expect(startAt.t - alertAt.t).toBeGreaterThanOrEqual(88);
        expect(startAt.t - alertAt.t).toBeLessThanOrEqual(92);
    });
});
