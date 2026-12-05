import {digits} from "./Editor";

/** The degree sign */
export const DEGREE = '\u00B0';

/** A coordinate in whole degrees and hundredths of a minute */
export interface DegreesMinutes {
    /** True for south and west; a value that rounds to 0 is north or east */
    negative: boolean;
    degrees: number;
    /** 0 to 5999 */
    hundredths: number;
}

/**
 * Splits a coordinate into degrees and minutes rounded to hundredths. The rounding happens on the whole value, so
 * 59.996' gives the next degree and never `60.00'` (the KLN 89 trainer, 2026-10-07)
 */
export function splitDegreesMinutes(value: number): DegreesMinutes {
    const total = Math.round(Math.abs(value) * 6000);
    return {negative: value < 0 && total > 0, degrees: Math.floor(total / 6000), hundredths: total % 6000};
}

/** The minutes and the minute mark, six cells: `56.92'` */
export function minutesText(hundredths: number): string {
    return `${String(Math.floor(hundredths / 100)).padStart(2, '0')}.${String(hundredths % 100).padStart(2, '0')}'`;
}

/** The parts and texts of the minutes, the same for the latitude and the longitude (the trainer, 2026-12-05) */
export const MINUTES_LAYOUT = [{values: digits(5)}, {values: digits(9)}, '.', {values: digits(9)}, {values: digits(9)}, "'"];

/** The value of degrees, minutes and hundredths as entered, in decimal degrees */
export function toDegrees(negative: boolean, degrees: number, [minutesTens, minutesOnes, tenths, hundredths]: number[]): number {
    const value = degrees + (minutesTens * 10 + minutesOnes + tenths / 10 + hundredths / 100) / 60;
    return negative ? -value : value;
}
