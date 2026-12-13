import {TimeStamp} from "./Time";
import {Degrees} from "./Units";
import {LatLonInterface, NavMath} from "@microsoft/msfs-sdk";


/** The standard zenith of sunrise and sunset: 90 degrees plus 50 arc minutes for the refraction and the sun's semi-diameter */
const STANDARD_ZENITH: Degrees = 90 + 50 / 60;

/**
 * The moment of a date at which this algorithm computes the sun, in hours after 0 h UTC of that date: a parameter fitted
 * to the unit, not the unit's own moment. The unit computes the sun once per date, the same for every longitude, and the
 * longitude only moves the times of day (the KLN 89 trainer, 2026-12-13, #581: at 64 N 165 E every time was the one at
 * 64 N 165 W plus exactly 2 h, and a zone change shifted the times by whole hours only). Fitted to that check's readings,
 * which the trainer computes for the year 2000 whatever year is entered: any moment from about 02:00 to 03:30 UTC gives
 * every reading to the truncated minute, while the waypoint's own local day, which the algorithm had, gave the sunset at
 * 64 N 165 W about 3 minutes late. From about 03:10 the moment also gives the KLN 90B's figure 5-49 (KORD, 5-15), whose
 * set lies within a second of its minute; the trainer's readings leave about 2 s at 03:15. At the places of the guides'
 * figures (KLN 90B 5-15, KLN 89 4-29, 4-30) the two rules differ by up to about a minute, so a figure's minute can move.
 */
const SUN_HOUR_UTC = 3.25;

export function calculateSunrise(date: TimeStamp, coords: LatLonInterface, zenith: Degrees = STANDARD_ZENITH) {
    return calculateSunriseSet(date, coords, zenith, true);
}

export function calculateSunset(date: TimeStamp, coords: LatLonInterface, zenith: Degrees = STANDARD_ZENITH) {
    return calculateSunriseSet(date, coords, zenith, false);
}

/**
 * https://edwilliams.org/sunrise_sunset_algorithm.htm
 */
function calculateSunriseSet(date: TimeStamp, coords: LatLonInterface, zenith: Degrees, isRise: boolean): TimeStamp | null {
    //#166, KLN 90B 5-15, KLN 89 4-29: the calendar date in the stamp's own zone is the day asked for, not the UTC date
    //of the stamp
    //1. first calculate the day of the year
    const N = calcDayOfYear(date);

    //2. convert the longitude to hour value. #581: the time is the one moment of the date at which the unit computes its
    //sun, not the approximate time of the event at this longitude
    const lngHour = coords.lon / 15;
    const t = N + SUN_HOUR_UTC / 24;

    //3. calculate the Sun's mean anomaly
    const M = (0.9856 * t) - 3.289;

    //4. calculate the Sun's true longitude
    const L = NavMath.normalizeHeading(M + (1.916 * Math.sin(M * Avionics.Utils.DEG2RAD)) + (0.020 * Math.sin(2 * M * Avionics.Utils.DEG2RAD)) + 282.634);
    //NOTE: L potentially needs to be adjusted into the range [0,360) by adding/subtracting 360


    //5a. calculate the Sun's right ascension
    let RA = Math.atan(0.91764 * Math.tan(L * Avionics.Utils.DEG2RAD)) * Avionics.Utils.RAD2DEG;
    //NOTE: RA potentially needs to be adjusted into the range [0,360) by adding/subtracting 360

    //5b. right ascension value needs to be in the same quadrant as L
    const Lquadrant = (Math.floor(L / 90)) * 90;
    const RAquadrant = (Math.floor(RA / 90)) * 90;
    RA = RA + (Lquadrant - RAquadrant);

    //5c. right ascension value needs to be converted into hours
    RA = RA / 15;

    // 6. calculate the Sun's declination
    const sinDec = 0.39782 * Math.sin(L * Avionics.Utils.DEG2RAD);
    const cosDec = Math.cos(Math.asin(sinDec));

    //7a. calculate the Sun's local hour angle
    const cosH = (Math.cos(zenith * Avionics.Utils.DEG2RAD) - (sinDec * Math.sin(coords.lat * Avionics.Utils.DEG2RAD))) / (cosDec * Math.cos(coords.lat * Avionics.Utils.DEG2RAD));

    if (cosH > 1) {
        // the sun never rises on this location (on the specified date)
        return null;
    }
    if (cosH < -1) {
        //the sun never sets on this location (on the specified date)
        return null;
    }

    //7b. finish calculating H and convert into hours
    let H: number;
    if (isRise) {
        H = 360 - Math.acos(cosH) * Avionics.Utils.RAD2DEG;
    } else {
        H = Math.acos(cosH) * Avionics.Utils.RAD2DEG;
    }
    H = H / 15;


    // 8. calculate local mean time of rising/setting
    const T = H + RA - (0.06571 * t) - 6.622;


    //9. adjust back to UTC
    const UT = T - lngHour;

    //#581: the unit gives a time of day for the date asked for, so the stamp lies on that date in the zone the date is
    //given in, as the page shows it: the date and the time of day. A zone change then shifts the time and keeps the date
    //(the KLN 89 trainer, 2026-12-13). From the start of the day: the seconds of the date are not an input (KLN 90B 5-15)
    const offset = date.tz.offset;
    const zoneHours = mod(UT + offset, 24);
    return TimeStamp.create(Date.UTC(date.getYear(), date.getMonth(), date.getDate()) + (zoneHours - offset) * 3600000);
}

/** a modulo n, in [0, n) */
function mod(a: number, n: number): number {
    return ((a % n) + n) % n;
}

function calcDayOfYear(date: TimeStamp) {
    const month = date.getMonth() + 1;
    const N1 = Math.floor(275 * month / 9);
    const N2 = Math.floor((month + 9) / 12);
    const N3 = (1 + Math.floor((date.getYear() - 4 * Math.floor(date.getYear() / 4) + 2) / 3));
    return N1 - (N2 * N3) + date.getDate() - 30
}