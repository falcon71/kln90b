import {BitFlags, BoundaryAltitudeType, BoundaryType, UnitType} from "@microsoft/msfs-sdk";
import {AirspaceArea, DEFAULT_SECTOR_KEY} from "@klncore/data/navdata/AirspaceAreas";
import {isEnRouteBlock} from "@klncore/data/navdata/TerminalAirspace";
import {AirspaceAlertOptions, AirspaceAlertTexts, highestCeilingFt} from "@klncore/data/navdata/AirspaceAlert";

export const SPECIAL_USE_AIRSPACE_FILTER: number = BitFlags.union(
    BitFlags.createFlag(BoundaryType.ClassB),
    BitFlags.createFlag(BoundaryType.ClassC),
    BitFlags.createFlag(BoundaryType.Alert),
    BitFlags.createFlag(BoundaryType.Danger),
    BitFlags.createFlag(BoundaryType.MOA),
    BitFlags.createFlag(BoundaryType.Prohibited),
    BitFlags.createFlag(BoundaryType.Restricted),
    BitFlags.createFlag(BoundaryType.Training),
    BitFlags.createFlag(BoundaryType.Warning),
    //TODO are missing CTA, TMA and caut
);

export function formatAirspaceTypeName(type: BoundaryType): string {
    switch (type) {
        case BoundaryType.ClassB:
            return "CL B";
        case BoundaryType.ClassC:
            return "CL C";
        case BoundaryType.Alert:
            return "ALRT";
        case BoundaryType.Danger:
            return "DNGR";
        case BoundaryType.MOA:
            return "MOA";
        case BoundaryType.Prohibited:
            return "PROH";
        case BoundaryType.Restricted:
            return "REST";
        case BoundaryType.Training:
            return "TRNG";
        case BoundaryType.Warning:
            return "WARN";
        default:
            return "";
    }
}

/**
 * The limits line of an area, empty when it has none to show: the lower and upper limit in feet, or a cylinder's upper
 * limit alone (#352, figure 3-126; #523: the highest one of its sectors). A limit above ground is not shown (3-39).
 */
function formatAirspaceLimits(area: AirspaceArea): string {
    let lowLimit: number | null;
    let highLimit: number | null;
    if (isCylinder(area)) {
        const ceilingFt = highestCeilingFt(area);
        lowLimit = null;
        highLimit = ceilingFt === null ? null : Math.round(ceilingFt);
    } else {
        const airspace = area.sectors[0].facility;
        lowLimit = airspace.minAltType === BoundaryAltitudeType.MSL ? Math.round(UnitType.METER.convertTo(airspace.minAlt, UnitType.FOOT)) : null;
        highLimit = airspace.maxAltType === BoundaryAltitudeType.MSL ? Math.round(UnitType.METER.convertTo(airspace.maxAlt, UnitType.FOOT)) : null;
    }

    if (lowLimit !== null && highLimit !== null) {
        return `${lowLimit.toString()}ft to ${highLimit.toString()}ft`;
    } else if (lowLimit !== null) {
        return `ABOVE ${lowLimit.toString()}ft`;
    } else if (highLimit !== null) {
        return `BELOW ${highLimit.toString()}ft`;
    }
    return "";
}

/** The name and type line, then the limits line when the area has limits to show */
function formatAirspaceAlertMessage(area: AirspaceArea): string[] {
    const type = formatAirspaceTypeName(area.type);
    const maxStringlength = 22 - type.length; //Messages are intended
    const name = area.name.substring(0, maxStringlength - 1).padEnd(maxStringlength) + type;
    const altString = formatAirspaceLimits(area);
    return altString === "" ? [name] : [name, altString];
}

/** 3-40: Class B and C are stored by their outer lateral boundary as a cylinder (#352) */
function isCylinder(area: AirspaceArea): boolean {
    return area.type === BoundaryType.ClassB || area.type === BoundaryType.ClassC;
}

export const KLN90B_AIRSPACE_TEXTS: AirspaceAlertTexts = {
    alert: area => ["AIRSPACE ALERT:", ...formatAirspaceAlertMessage(area)],
    inside: area => ["INSIDE SPC USE AIRSPACE", ...formatAirspaceAlertMessage(area)],
};

export const KLN90B_ALERT_OPTIONS: AirspaceAlertOptions = {
    filter: SPECIAL_USE_AIRSPACE_FILTER,
    accepts: facility => !isEnRouteBlock(facility), //#571: Europe's en-route Class C blocks are no special use airspace (3-39)
    sectorKey: DEFAULT_SECTOR_KEY,
    isCylinder,
};
