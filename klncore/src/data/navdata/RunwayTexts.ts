import {AirportRunway, RunwayLightingType, RunwaySurfaceType} from "@microsoft/msfs-sdk";

/** The runway surface as the unit prints it (KLN 90B 3-44: the runway codes of APT 3; KLN 89 3-48, 3-49: the surface on APT 4) */
export function getKLNSurfaceString(runway: AirportRunway): string {
    switch (runway.surface) {
        case RunwaySurfaceType.Concrete:
        case RunwaySurfaceType.Asphalt:
        case RunwaySurfaceType.Bituminous:
        case RunwaySurfaceType.Brick:
        case RunwaySurfaceType.Tarmac:
        case RunwaySurfaceType.Macadam: //#270: the maintainer ruled macadam a hard surface, as the SDK classes it
            return "HRD";
        case RunwaySurfaceType.Grass:
        case RunwaySurfaceType.GrassBumpy:
        case RunwaySurfaceType.ShortGrass:
        case RunwaySurfaceType.LongGrass:
        case RunwaySurfaceType.HardTurf:
            return "TRF";
        case RunwaySurfaceType.Snow:
            return "SNW";
        case RunwaySurfaceType.Ice:
            return "ICE";
        case RunwaySurfaceType.Dirt:
            return "DRT";
        case RunwaySurfaceType.Gravel:
            return "GRV";
        case RunwaySurfaceType.SteelMats:
            return "MAT";
        case RunwaySurfaceType.Sand:
            return "SND";
        case RunwaySurfaceType.Shale:
            return "SHL";
        default:
            return "";
    }
}

/** The runway lighting as the unit prints it (KLN 90B 3-44: the runway codes of APT 3; KLN 89 3-48, 3-49: the lighting on APT 4) */
export function getKLNLightingString(runway: AirportRunway): string {
    switch (runway.lighting) {
        case RunwayLightingType.FullTime:
            return "L  ";
        case RunwayLightingType.Frequency:
            return "LPC";
        case RunwayLightingType.PartTime:
            return "LPT";
        default:
            return "   ";
    }
}

const TRUE_NUMBER_TOLERANCE = 10;

function angleDiff(a: number, b: number): number {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
}

/**
 * KLN 89 3-48: a runway numbered by true heading (polar areas) shows a small t between its ends. The sim has no flag for
 * it, so by the maintainer's call of 2026-12-05 (#568) a runway is true when the number of its first end fits the true
 * direction within 10 degrees and does not fit the magnetic one; a runway that fits both is a normal runway.
 * @param runway the sim's record: designation like "8-26", direction the true heading of the first end
 * @param magvarEast the variation at the runway from the unit's model, east positive
 */
export function isTrueHeadingRunway(runway: AirportRunway, magvarEast: number): boolean {
    const match = /^\d+/.exec(runway.designation);
    if (match === null) {
        return false;
    }
    const number = parseInt(match[0], 10) * 10;
    const magnetic = runway.direction - magvarEast;
    return angleDiff(number, runway.direction) <= TRUE_NUMBER_TOLERANCE && angleDiff(number, magnetic) > TRUE_NUMBER_TOLERANCE;
}
