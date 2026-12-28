import {Seconds} from "@klncore/data/Units";
/** The degree sign of the KLN 89B's font */
export const DEGREE = '\u00B0';
/** The arrow of the active waypoint, the glyph `active-arrow` (docs/font.md) */
export const ACTIVE_ARROW = '\u25B6';
/** The left cell of the Direct To symbol, the glyph `direct-to` (docs/font.md); ACTIVE_ARROW is its right cell */
export const DIRECT_TO = '\u0110';
/** The leg symbol on the from waypoint's row of FPL 0, the glyph `leg-from` (docs/font.md) */
export const LEG_FROM = '\u250C';
/** The middle piece of the leg symbol, on the row of a header between the two waypoints, the glyph `leg-bar` (docs/font.md) */
export const LEG_BAR = '\u2502';
/** The leg symbol on the to waypoint's row of FPL 0, the glyph `leg-to` (docs/font.md) */
export const LEG_TO = '\u2514';

/**
 * A coordinate as the screen shows it: the hemisphere, the whole degrees blank padded to three cells and the minutes
 * with two decimals (3-17, 3-24). The minutes are rounded in hundredths first, so that they never read 60.00.
 * @param value the coordinate in degrees, signed
 * @param negative the hemisphere letter of a negative value
 * @param positive the hemisphere letter of a non-negative value
 */
function formatCoordinate(value: number, negative: string, positive: string): string {
    const hundredths = Math.round(Math.abs(value) * 60 * 100);
    const degrees = Math.floor(hundredths / 6000);
    const minutes = (hundredths % 6000) / 100;
    const hemisphere = value < 0 ? negative : positive;
    return `${hemisphere}${String(degrees).padStart(3, ' ')}${DEGREE}${minutes.toFixed(2).padStart(5, '0')}'`;
}

/** A latitude in eleven cells, `N 43\u00B007.01'`; dashes for null or a value that is not a number */
export function formatLatitude(lat: number | null): string {
    if (lat === null || !Number.isFinite(lat)) {
        return `- --${DEGREE}--.--'`;
    }
    return formatCoordinate(lat, 'S', 'N');
}

/** A longitude in eleven cells, `W 88\u00B017.06'`, the degrees blank padded; dashes for null or a non-number */
export function formatLongitude(lon: number | null): string {
    if (lon === null || !Number.isFinite(lon)) {
        return `----${DEGREE}--.--'`;
    }
    return formatCoordinate(lon, 'W', 'E');
}

/**
 * A distance in four cells: one decimal below 100, none from 100 on, clamped at 9999 (3-17). The unit is the caller's.
 * Dashes for null or a value that is not a number.
 */
export function formatDistance4(value: number | null): string {
    if (value === null || !Number.isFinite(value)) {
        return '----';
    }
    const distance = Math.max(0, value);
    if (distance < 99.95) {
        return distance.toFixed(1).padStart(4, ' ');
    }
    return String(Math.min(9999, Math.round(distance))).padStart(4, ' ');
}

/**
 * A radial in six cells, `313.3\u00B0`: the degrees with one decimal right aligned in five cells, then the degree sign
 * (3-55, 3-56). It is rounded to the tenth first, so that 359.96 reads 0.0, never 360.0. A radial that is not a number,
 * that of a waypoint on its reference, is dashed: the trainer showed the dashed radial for a user waypoint on the VOR
 * BAE (the check of 2026-12-05, Q12)
 */
export function formatRadial(deg: number): string {
    if (!Number.isFinite(deg)) {
        return `---.-${DEGREE}`;
    }
    const tenths = Math.round((((deg % 360) + 360) % 360) * 10) % 3600;
    return `${(tenths / 10).toFixed(1).padStart(5, ' ')}${DEGREE}`;
}

/** A bearing in three cells, blank padded, rounded to a whole degree and from 0 to 359; dashes for null */
export function formatBearing3(deg: number | null): string {
    if (deg === null || !Number.isFinite(deg)) {
        return '---';
    }
    const whole = Math.round(((deg % 360) + 360) % 360) % 360;
    return String(whole).padStart(3, ' ');
}

/**
 * A course in three digits with leading zeros, rounded to a whole degree and from 0 to 359; dashes for null. NAV 4's
 * DTK in status row 3 and the value of its menu's orientation item (the KLN 89 trainer, 2026-12-08,
 * report-session-12-nav4.md, sections 5 and 7: `086`, `095`)
 */
export function formatCourse3(deg: number | null): string {
    if (deg === null || !Number.isFinite(deg)) {
        return '---';
    }
    const whole = Math.round(((deg % 360) + 360) % 360) % 360;
    return String(whole).padStart(3, '0');
}

/**
 * A speed as a whole number right-aligned in its cells, clamped at the largest number they hold. Without a value two
 * dashes, under the tens and the ones, as a speed below 100 fills them: the trainer cannot lose its fix, so the dashes
 * are a call (the design of session 8a, section 10). The unit is the caller's
 * @param value the speed in the unit shown, or null
 * @param cells the cells of the digits
 */
export function formatSpeed(value: number | null, cells: number): string {
    if (value === null || !Number.isFinite(value)) {
        return '--'.padStart(cells, ' ');
    }
    return String(Math.min(Math.round(value), Math.pow(10, cells) - 1)).padStart(cells, ' ');
}

/** The ETE without a value; NAV 3's ETA is dashed where it is */
export const INVALID_ETE = '--:--';

/**
 * The ETE of NAV 1, five cells at most: h:mm with the minutes truncated, `:ss` below one minute, the seconds truncated
 * (the trainer, 2026-12-06: 14.7 NM at 179 kt showed `0:04`, `:59` to `:00` below one minute). Dashes for none, and
 * from 100 hours on, as the KLN 90B's duration (a call)
 */
export function formatEte(seconds: Seconds | null): string {
    if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
        return INVALID_ETE;
    }
    if (seconds < 60) {
        return `:${String(Math.floor(seconds)).padStart(2, '0')}`;
    }
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    if (hours >= 100) {
        return INVALID_ETE;
    }
    return `${hours}:${String(minutes % 60).padStart(2, '0')}`;
}
