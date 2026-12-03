import {calculateSunrise} from "@klncore/data/Sun";
import {TimeStamp} from "@klncore/data/Time";
import {eventName} from "./HEvents";

/** KOJC, Johnson County Executive: the home airport of the KLN 89 Pilot's Guide */
export const HELLO_POSITION = {lat: 38.8476, lon: -94.7376};

function twoDigits(value: number): string {
    return String(value).padStart(2, '0');
}

/**
 * The lines of the hello world screen. The sunrise is computed by the shared core for a fixed place and date: seeing
 * it in the sim proves that the built bundle holds klncore. It is not a clock and reads nothing from the sim.
 * @param version the version of the unit
 */
export function helloLines(version: string): string[] {
    // 2026-12-03 (months count from 0), rounded to the minute as an almanac prints it
    const sunrise = calculateSunrise(TimeStamp.createDate(2026, 11, 3), HELLO_POSITION)!.addSeconds(30);
    return [
        'KLN 89B  ORS 02',
        'HELLO WORLD',
        `VERSION ${version}`,
        `SUNRISE KOJC 2026-12-03 ${twoDigits(sunrise.getHours())}:${twoDigits(sunrise.getMinutes())} UTC`,
    ];
}

/**
 * The console line for an incoming H event: a recognized event with the name of its constant in HEvents.ts, any other
 * as ignored, so that the console shows everything the aircraft sends.
 * @param event the event as the sim delivers it
 */
export function eventLogLine(event: string): string {
    const name = eventName(event);
    return name === null ? `KLN 89B H event ignored: ${event}` : `KLN 89B H event: ${name} (${event})`;
}
