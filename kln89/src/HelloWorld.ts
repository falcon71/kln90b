import {calculateSunrise} from "@klncore/data/Sun";
import {TimeStamp} from "@klncore/data/Time";
import {eventName} from "./HEvents";
import type {PageType} from "./Screen";

/** KOJC, Johnson County Executive: the home airport of the KLN 89 Pilot's Guide */
export const HELLO_POSITION = {lat: 38.8476, lon: -94.7376};

/**
 * The hello world screen: the SET 3 page of a real KLN 89B with ORS 02, cell for cell as the reference photo shows it
 * (89 pics/kln89b_dbid.jpg in the maintainer's reference library; the page is on 2-7 of the Pilot's Guide). It is
 * static, so that the look of the display can be compared with the photo. The status column has no active waypoint,
 * and the key in the third row is the one of the photographed unit.
 */
export const SET3_ROWS: readonly string[] = [
    '--.-nm| Update DB on   ',
    '------| ground only    ',
    '   Leg|Key   DEADBABE  ',
    'SET 3 |Update pub DB?  ',
];

/** The page type of the hello world screen: the photo has the page bar over SET on the bezel */
export const SET3_PAGE_TYPE: PageType = 'SET';

function twoDigits(value: number): string {
    return String(value).padStart(2, '0');
}

/**
 * The console line of the start-up. The sunrise is computed by the shared core for a fixed place and date: seeing it
 * in the sim's console proves that the built bundle holds klncore. It is not a clock and reads nothing from the sim.
 * @param version the version of the unit
 */
export function helloLogLine(version: string): string {
    // 2026-12-03 (months count from 0)
    const sunrise = calculateSunrise(TimeStamp.createDate(2026, 11, 3), HELLO_POSITION)!;
    return `KLN 89B ${version} hello world, sunrise KOJC 2026-12-03 ${twoDigits(sunrise.getHours())}:${twoDigits(sunrise.getMinutes())} UTC`;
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
