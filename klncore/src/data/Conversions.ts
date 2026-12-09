import {Celsius, Feet, Inhg, Knots} from "./Units";
import {UnitType} from "@microsoft/msfs-sdk";

/**
 * https://edwilliams.org/avform147.htm#Altimetry
 * @param pressureAlt
 * @param baro
 */
export function pressureAlt2IndicatedAlt(pressureAlt: Feet, baro: Inhg): Feet {
    return pressureAlt - pressureAltCorr(baro);
}

/**
 * https://edwilliams.org/avform147.htm#Altimetry
 * @param indicatedAlt
 * @param baro
 */
export function indicatedAlt2PressureAlt(indicatedAlt: Feet, baro: Inhg): Feet {
    return indicatedAlt + pressureAltCorr(baro);
}

function pressureAltCorr(baro: Inhg): Feet {
    return 145442.2 * (1 - (baro / 29.92126) ** 0.190261);
}

/**
 * The density altitude of the standard atmosphere: the density ratio from the pressure ratio at the pressure altitude
 * and the temperature ratio at the static air temperature, converted back to an altitude. The earlier linear
 * approximation (118.6 ft per degree) drifted on hot days: the KLN 89 shows 14300 ft at 5000 ft and 99 C, the
 * approximation gave 16100 ft (KLN 90B 5-10, KLN 89 4-27, the KLN 89 trainer 2026-12-09, #580).
 * @param pressureAlt
 * @param sat
 */
export function pressureAlt2DensityAlt(pressureAlt: Feet, sat: Celsius): Feet {
    const pressureRatio = (1 - 6.8755856e-6 * pressureAlt) ** 5.2558797;
    const temperatureRatio = (sat + 273.15) / 288.15;
    const densityRatio = pressureRatio / temperatureRatio;
    return 145442.16 * (1 - densityRatio ** 0.234969);
}

/**
 * https://edwilliams.org/avform147.htm#Mach
 * @param mach
 * @param tat the total air temperature; with a recovery factor of 0 the static one
 * @param recoveryFactor how much of the ram rise the probe recovers: 1 for the KLN 90B (KLN 90B 5-11, total air
 *     temperature), 0 for the KLN 89, whose temperature is the static one (KLN 89 4-28, the KLN 89 trainer 2026-12-09)
 */
export function mach2Tas(mach: number, tat: Celsius, recoveryFactor: number = 1) {
    const OAT = calcOat(tat, mach, recoveryFactor);
    const CS = 38.967854 * Math.sqrt(UnitType.CELSIUS.convertTo(OAT, UnitType.KELVIN));
    return mach * CS;
}

export function cas2Mach(cas: Knots, pressureAlt: Feet) {
    const P_0 = 29.92126;
    const CS_0 = 661.4786;
    const DP = P_0 * ((1 + 0.2 * (cas / CS_0) ** 2) ** 3.5 - 1);

    const P = P_0 * (1 - 6.8755856 * 10 ** -6 * pressureAlt) ** 5.2558797;

    return (5 * ((DP / P + 1) ** (2 / 7) - 1)) ** 0.5;
}




function calcOat(tat: Celsius, mach: number, recoveryFactor: number) {
    return UnitType.KELVIN.convertTo(UnitType.CELSIUS.convertTo(tat, UnitType.KELVIN) / (1 + 0.2 * recoveryFactor * mach ** 2), UnitType.CELSIUS);
}