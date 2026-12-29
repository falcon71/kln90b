import {AirspaceArea} from "@klncore/data/navdata/AirspaceAreas";
import {AirspaceAlertTexts} from "@klncore/data/navdata/AirspaceAlert";
import {suaLimitsFt, suaTypeOfArea} from "@klncore/data/navdata/SuaRules";
import {UnitFormat} from "../UnitFormat";
import {shownLimit, suaName} from "./SuaTexts";

/*
 * The texts of the airspace messages (3-69, 3-70, B-1), as the KLN 89 trainer's program formats them (design of session
 * 17, section 8: the formats at 0x59CF9 and 0x59FEA of Kln89.exe, the limits at 0x62DB8 to 0x62E24). The program's
 * fourth line, the controlling facility or `See ... freq-PressCLR`, is left out: the sim names no agency (SUA 2 stays
 * blank for the same reason).
 */

/** The cells of the name on line 2, `%-16.16s` */
const NAME_CELLS = 16;
/** The cells of the type on line 2, `%4.4s` */
const TYPE_CELLS = 4;

/** `%3d00ft`: the hundreds of the feet shown. A value of more digits widens, as printf does (99900 ft is beyond any area) */
function feet(shownFt: number): string {
    return `${String(shownFt / 100).padStart(3, ' ')}00ft`;
}

/** `%4d0m`: the tens of the meters shown, without the program's trailing blank */
function meters(shownM: number): string {
    return `${String(shownM / 10).padStart(4, ' ')}0m`;
}

/**
 * Line 3 of an airspace message: the area's own limits, never stretched by the buffer, in the altitude unit of SET 8.
 * In feet `%3d00ft to %3d00ft`, `Above %3d00ft`, `Below %3d00ft`; in meters `%4d0m  to %4d0m `, `Above %4d0m `,
 * `Below %4d0m `; and `Unlimited` from the surface to unlimited. `Below` is a cylinder or a floor at the surface,
 * `Above` an unlimited ceiling (the core's suaLimitsFt, which SUA 1 shows too)
 */
export function messageLimits(area: AirspaceArea, unitFormat: UnitFormat): string {
    const {floorFt, ceilingFt} = suaLimitsFt(area);
    if (floorFt === null && ceilingFt === null) {
        return 'Unlimited';
    }
    //SUA 1's numbers (shownLimit), so that the page and the message of an area agree
    if (unitFormat.altitudeUnit() === 'm') {
        const m = (ft: number) => meters(shownLimit(ft, unitFormat));
        if (floorFt !== null && ceilingFt !== null) {
            return `${m(floorFt)}  to ${m(ceilingFt)} `;
        }
        return ceilingFt !== null ? `Below ${m(ceilingFt)} ` : `Above ${m(floorFt!)} `;
    }
    const f = (ft: number) => feet(shownLimit(ft, unitFormat));
    if (floorFt !== null && ceilingFt !== null) {
        return `${f(floorFt)} to ${f(ceilingFt)}`;
    }
    return ceilingFt !== null ? `Below ${f(ceilingFt)}` : `Above ${f(floorFt!)}`;
}

/** Lines 2 and 3: `%-16.16s %4.4s`, the name by SUA 1's rule and the type, then the limits */
function areaLines(area: AirspaceArea, unitFormat: UnitFormat): string[] {
    const name = suaName(area).slice(0, NAME_CELLS).padEnd(NAME_CELLS, ' ');
    const type = suaTypeOfArea(area).slice(0, TYPE_CELLS).padStart(TYPE_CELLS, ' ');
    return [`${name} ${type}`, messageLimits(area, unitFormat)];
}

/**
 * The KLN 89's texts for the core's airspace alert: `Airspace Alert` before an area, `Inside SUA` inside it. The limits
 * take the unit of SET 8 at each call, and the alert refreshes an open message's lines at each check, so that a listed
 * message follows a change of SET 8
 */
export function kln89AirspaceTexts(unitFormat: UnitFormat): AirspaceAlertTexts {
    return {
        alert: area => ['Airspace Alert', ...areaLines(area, unitFormat)],
        inside: area => ['Inside SUA', ...areaLines(area, unitFormat)],
    };
}
