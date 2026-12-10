import {Seconds} from "@klncore/data/Units";

//The arithmetic of the fuel pages OTH 7 and OTH 8 (4-41 to 4-44, figures 4-131 to 4-138; design of session 16, section
//11). Every function takes the values in the fuel computer's unit, and null where a value is missing. A fuel flow of 0 or
//less counts as missing: the trainer dashed every computed value without a flow (report-session-16-oth.md, section 1),
//and a call extends that to a flow of 0, where the division has no meaning.

const DASH = '-';
const SECONDS_PER_HOUR = 3600;
const MINUTES_PER_HOUR = 60;
/** The hours the endurance's `H:MM` shows at most: from 100 hours on it is dashed (a call, as NAV 1's ETE) */
const MAX_HOURS = 99;
const ENDURANCE_CELLS = 5;
const EFFICIENCY_CELLS = 4;
/** The efficiency from which no decimal shows (a call, from the figure's `6.2`) */
const WHOLE_FROM = 100;

function isNumber(value: number | null): value is number {
    return value !== null && Number.isFinite(value);
}

function validFlow(flow: number | null): flow is number {
    return isNumber(flow) && flow > 0;
}

/**
 * The fuel required to the destination (4-41): the total fuel flow over the time to it. Null without a flow or an ETE
 * @param flow the total fuel flow per hour
 * @param eteSeconds the ETE to the destination
 */
export function fuelRequired(flow: number | null, eteSeconds: Seconds | null): number | null {
    if (!validFlow(flow) || !isNumber(eteSeconds)) {
        return null;
    }
    return flow * eteSeconds / SECONDS_PER_HOUR;
}

/** The fuel on board on landing: what is on board less the fuel required (4-41). Negative when it is too little */
export function landingFuel(fob: number | null, required: number | null): number | null {
    return isNumber(fob) && isNumber(required) ? fob - required : null;
}

/** The extra fuel: the landing fuel less the reserve (4-41) */
export function extraFuel(landing: number | null, reserve: number): number | null {
    return isNumber(landing) ? landing - reserve : null;
}

/**
 * The endurance (4-43): the fuel on board less the reserve over the total flow, never negative (a call: the reserve above
 * the fuel on board shows `0:00`)
 */
export function enduranceSeconds(fob: number | null, reserve: number, flow: number | null): Seconds | null {
    if (!isNumber(fob) || !validFlow(flow)) {
        return null;
    }
    return Math.max(0, (fob - reserve) / flow * SECONDS_PER_HOUR);
}

/** The range (4-43): the endurance at the groundspeed, in the distance unit of the groundspeed */
export function rangeDistance(endurance: Seconds | null, groundspeed: number | null): number | null {
    return isNumber(endurance) && isNumber(groundspeed) ? endurance / SECONDS_PER_HOUR * groundspeed : null;
}

/** The fuel efficiency (4-44): the distance flown per unit of fuel, the groundspeed over the total flow */
export function efficiency(groundspeed: number | null, flow: number | null): number | null {
    return isNumber(groundspeed) && validFlow(flow) ? groundspeed / flow : null;
}

/**
 * A whole number of fuel units right-aligned in `cells`, rounded; a negative one with its `-` inside the cells. Dashes
 * over the cells for none and for one that does not fit (a call: the trainer showed only dashes)
 */
export function formatFuel(value: number | null, cells: number): string {
    if (!isNumber(value)) {
        return DASH.repeat(cells);
    }
    const text = String(Math.round(value));
    return text.length > cells ? DASH.repeat(cells) : text.padStart(cells, ' ');
}

/** `H:MM` right-aligned in five cells, the minutes truncated; `--:--` for none and from 100 hours on (a call) */
export function formatEndurance(seconds: Seconds | null): string {
    if (!isNumber(seconds)) {
        return '--:--';
    }
    const minutes = Math.floor(seconds / SECONDS_PER_HOUR * MINUTES_PER_HOUR);
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    if (hours > MAX_HOURS) {
        return '--:--';
    }
    return `${hours}:${String(minutes % MINUTES_PER_HOUR).padStart(2, '0')}`.padStart(ENDURANCE_CELLS, ' ');
}

/** The efficiency in four cells: one decimal below 100, whole from 100 on (a call, from the figure's `6.2`); dashes for none */
export function formatEfficiency(value: number | null): string {
    if (!isNumber(value) || value < 0) {
        return DASH.repeat(EFFICIENCY_CELLS);
    }
    const text = Math.round(value * 10) / 10 < WHOLE_FROM ? value.toFixed(1) : String(Math.round(value));
    return text.length > EFFICIENCY_CELLS ? DASH.repeat(EFFICIENCY_CELLS) : text.padStart(EFFICIENCY_CELLS, ' ');
}
