/**
 * KLN 90B 5-44: the magnetic variation of the database is valid inside N 74 / S 60. In a module without imports, so that
 * a unit's volatile memory can use it without an import cycle through KLNMagvar (#521)
 */
export function isInMagvarCoverage(lat: number): boolean {
    return lat <= 74 && lat >= -60;
}
