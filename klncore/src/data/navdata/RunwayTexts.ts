import {AirportRunway, RunwayLightingType, RunwaySurfaceType} from "@microsoft/msfs-sdk";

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
