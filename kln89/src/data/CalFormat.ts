import {Seconds} from "@klncore/data/Units";

/**
 * The formats the CAL pages share (KLN 89 4-22 and the pages after it; design of session 15, sections 8 and 9)
 */

export const MINUTE_MS = 60000;
export const DAY_MINUTES = 24 * 60;

/** An empty ident field (U+005F, in the font; the KLN 89 trainer, 2026-12-09, section 1.1: CAL 1's Wpt mode) */
export const EMPTY_IDENT = '_____';

/** The remainder in 0 to divisor - 1, also for a negative value */
export function mod(value: number, divisor: number): number {
    return ((value % divisor) + divisor) % divisor;
}

/**
 * The minute of the day, 0 to 1439, of a count of minutes in UTC shown in a zone
 * @param utcMinutes minutes in UTC: since the epoch, or of the day
 * @param offsetMinutes the zone's offset to UTC
 */
export function zoneMinuteOfDay(utcMinutes: number, offsetMinutes: number): number {
    return mod(utcMinutes + offsetMinutes, DAY_MINUTES);
}

/** `h:mm` of a number of minutes, right aligned in the cells; `-:--` for null */
export function formatHhMm(minutes: number | null, cells: number): string {
    if (minutes === null || !Number.isFinite(minutes)) {
        return '-:--'.padStart(cells, ' ');
    }
    const total = Math.max(0, Math.round(minutes));
    const mm = total % 60;
    return `${Math.floor(total / 60)}:${mm < 10 ? '0' : ''}${mm}`.padStart(cells, ' ');
}

/** The largest Elapsed shown, 99:59; from 100 hours on dashes (a call: the trainer was not read above 9:59) */
const MAX_ELAPSED_MINUTES = 100 * 60 - 1;

/**
 * CAL 3's `Elapsed`, `h:mm` without padding: four characters up to 9:59, five from 10:00 on (design of session 15,
 * section 9); `--:--` from 100 hours on, as NAV 3's flight time (a call)
 */
export function formatElapsed(minutes: number): string {
    return minutes > MAX_ELAPSED_MINUTES ? '--:--' : formatHhMm(minutes, 0);
}

/** A trip's ETE in four cells, `h:mm` to the nearest minute; `-:--` for null and from 9:59.5 on */
export function formatTripEte(seconds: Seconds | null): string {
    if (seconds === null || !Number.isFinite(seconds)) {
        return '-:--';
    }
    const minutes = Math.round(Math.max(0, seconds) / 60);
    if (minutes > 599) {
        return '-:--';
    }
    return formatHhMm(minutes, 4);
}

/** A value in four cells, right aligned to the nearest whole unit; `----` for null and from 9999.5 on */
function formatWhole4(value: number | null): string {
    if (value === null || !Number.isFinite(value)) {
        return '----';
    }
    const rounded = Math.round(Math.max(0, value));
    return rounded > 9999 ? '----' : String(rounded).padStart(4, ' ');
}

/** Fuel in four cells, right aligned to the nearest unit; `----` for null and above 9999 */
export function formatFuel(fuel: number | null): string {
    return formatWhole4(fuel);
}

/** A distance in four cells, right aligned to the nearest whole unit; `----` for null and from 10000 on */
export function formatDistance4Whole(value: number | null): string {
    return formatWhole4(value);
}

/** An altitude in five cells, zero padded with the sign in the first; cut to its first five characters when longer */
export function formatAltitude5(feet: number | null): string {
    if (feet === null || !Number.isFinite(feet)) {
        return '-----';
    }
    const rounded = Math.round(feet);
    const digits = String(Math.abs(rounded)).padStart(rounded < 0 ? 4 : 5, '0');
    return ((rounded < 0 ? '-' : '') + digits).substring(0, 5);
}
