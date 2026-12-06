import {BoundaryAltitudeType, BoundaryFacility, BoundaryType, UnitType} from "@microsoft/msfs-sdk";

/** The highest ceiling, in feet MSL, of a Class B or C area that counts as terminal airspace: FL195 */
export const TERMINAL_CEILING_FT = 19500;

/**
 * Whether the ceiling of a boundary is no en-route ceiling: anything but an unlimited ceiling or one stored MSL above
 * FL195 after rounding to whole feet. A ceiling stored above ground or unknown is kept: it is a low terminal ceiling,
 * which the alert treats as unlimited (#523). The guides list the Class B and C areas the unit knows as terminal areas
 * up to 19 500 ft (KLN 89 3-29, KLN 90B 3-39); Europe's en-route Class C blocks (FL100 to FL660) are not among them
 * (the maintainer, 2026-12-06, #571).
 */
export function hasTerminalCeiling(facility: BoundaryFacility): boolean {
    if (facility.maxAltType === BoundaryAltitudeType.Unlimited) {
        return false;
    }
    return facility.maxAltType !== BoundaryAltitudeType.MSL
        || Math.round(UnitType.METER.convertTo(facility.maxAlt, UnitType.FOOT)) <= TERMINAL_CEILING_FT;
}

/** A Class B or C area without a terminal ceiling: an en-route block, not special use airspace (#571) */
export function isEnRouteBlock(facility: BoundaryFacility): boolean {
    return (facility.type === BoundaryType.ClassB || facility.type === BoundaryType.ClassC) && !hasTerminalCeiling(facility);
}
