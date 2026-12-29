import {BoundaryAltitudeType, UnitType} from "@microsoft/msfs-sdk";
import {AirspaceArea} from "@klncore/data/navdata/AirspaceAreas";
import {AirspaceAlertTexts} from "@klncore/data/navdata/AirspaceAlert";
import {areaStem, highestCeilingFt, isCylinderType, suaTypeOfArea} from "@klncore/data/navdata/SuaRules";

/**
 * The abbreviation of the area's SUA type (3-39), as the AIRSPACE ALERT message and the TRI 2, 4 and 6 lists show it. The
 * core's type texts are the KLN 90B's: CL B, CL C, CTA, TMA, MOA, REST, PROH, WARN, ALRT, DNGR, TRNG (KLN 90B 3-39,
 * KLN 89 3-29). A TMA or CTA is a Class A to E with the word in its name (#582). CAUT has no counterpart in the sim's
 * navdata.
 */
export function formatAirspaceTypeName(area: AirspaceArea): string {
    return suaTypeOfArea(area);
}

/**
 * The name of an area: a TMA or CTA by the words before TMA or CTA, so that the type does not show twice (as the KLN 89's
 * SUA 1, KLN 89 3-30; #582), unless no words stand before it; any other area by its name
 */
export function formatAirspaceName(area: AirspaceArea): string {
    const type = suaTypeOfArea(area);
    if (type === 'TMA' || type === 'CTA') {
        const stem = areaStem(area, type);
        if (stem !== null && stem !== '') {
            return stem;
        }
    }
    return area.name;
}

/**
 * A limit as the message shows it, to the nearest 100 ft. The KLN 90B follows the KLN 89 here (the KLN 89 trainer,
 * 2026-12-29), because no source of its own contradicts it (the maintainer, 2026-12-29). Only the text: the alert judges
 * the core's exact limits
 */
function shownFeet(ft: number): string {
    return (Math.round(ft / 100) * 100).toString();
}

/**
 * The limits line of an area, empty when it has none to show: the lower and upper limit in feet, or a cylinder's upper
 * limit alone (#352, figure 3-126; #523: the highest one of its sectors; #582: a TMA or CTA too). A limit above ground is
 * not shown (3-39). Each limit shows to the nearest 100 ft (shownFeet).
 */
function formatAirspaceLimits(area: AirspaceArea): string {
    let lowLimit: number | null;
    let highLimit: number | null;
    if (isCylinderType(suaTypeOfArea(area))) {
        lowLimit = null;
        highLimit = highestCeilingFt(area);
    } else {
        const airspace = area.sectors[0].facility;
        lowLimit = airspace.minAltType === BoundaryAltitudeType.MSL ? Math.round(UnitType.METER.convertTo(airspace.minAlt, UnitType.FOOT)) : null;
        highLimit = airspace.maxAltType === BoundaryAltitudeType.MSL ? Math.round(UnitType.METER.convertTo(airspace.maxAlt, UnitType.FOOT)) : null;
    }

    if (lowLimit !== null && highLimit !== null) {
        return `${shownFeet(lowLimit)}ft to ${shownFeet(highLimit)}ft`;
    } else if (lowLimit !== null) {
        return `ABOVE ${shownFeet(lowLimit)}ft`;
    } else if (highLimit !== null) {
        return `BELOW ${shownFeet(highLimit)}ft`;
    }
    return "";
}

/** The name and type line, then the limits line when the area has limits to show */
function formatAirspaceAlertMessage(area: AirspaceArea): string[] {
    const type = formatAirspaceTypeName(area);
    const maxStringlength = 22 - type.length; //Messages are intended
    const name = formatAirspaceName(area).substring(0, maxStringlength - 1).padEnd(maxStringlength) + type;
    const altString = formatAirspaceLimits(area);
    return altString === "" ? [name] : [name, altString];
}

export const KLN90B_AIRSPACE_TEXTS: AirspaceAlertTexts = {
    alert: area => ["AIRSPACE ALERT:", ...formatAirspaceAlertMessage(area)],
    inside: area => ["INSIDE SPC USE AIRSPACE", ...formatAirspaceAlertMessage(area)],
};
