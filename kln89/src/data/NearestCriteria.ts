import {UnitType} from "@microsoft/msfs-sdk";
import {AltitudeUnit} from "./UnitFormat";

/**
 * The runway length of the nearest airport criteria (SET 6, KLN 89 3-28): 1000 to 5000 ft, or 300 to 1500 m, in steps
 * of 100 of the unit. The setting holds feet; these are the rules that turn it into the length the page shows, the
 * step of the inner knob and the length the filter uses.
 */
const RANGE: Record<AltitudeUnit, { min: number, max: number }> = {
    ft: {min: 1000, max: 5000},
    m: {min: 300, max: 1500},
};
const STEP = 100;

function toUnit(feet: number, unit: AltitudeUnit): number {
    return unit === 'm' ? UnitType.FOOT.convertTo(feet, UnitType.METER) : feet;
}

function toFeet(value: number, unit: AltitudeUnit): number {
    return unit === 'm' ? UnitType.METER.convertTo(value, UnitType.FOOT) : value;
}

/** The stored feet in the unit, rounded to 100 of it and clamped to the unit's range */
export function shownLength(feet: number, unit: AltitudeUnit): number {
    const range = RANGE[unit];
    const rounded = Math.round(toUnit(feet, unit) / STEP) * STEP;
    return Math.min(range.max, Math.max(range.min, rounded));
}

/** The shown length plus (or minus) 100 of the unit, wrapping at the ends of the range, back in feet */
export function stepLength(feet: number, unit: AltitudeUnit, step: 1 | -1): number {
    const range = RANGE[unit];
    let next = shownLength(feet, unit) + step * STEP;
    if (next > range.max) {
        next = range.min;
    } else if (next < range.min) {
        next = range.max;
    }
    return toFeet(next, unit);
}

/** The length the filter uses in feet: the length the page shows, not the stored one */
export function filterLengthFt(feet: number, unit: AltitudeUnit): number {
    return toFeet(shownLength(feet, unit), unit);
}
