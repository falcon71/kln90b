/** The degree sign of the KLN 89B's font */
export const DEGREE = '\u00B0';
/** The arrow of the active waypoint, the glyph `active-arrow` (docs/font.md) */
export const ACTIVE_ARROW = '\u25B6';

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
