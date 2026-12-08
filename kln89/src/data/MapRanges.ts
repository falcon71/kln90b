/**
 * The ranges of NAV 4 in NM, in the order of the inner knob (the KLN 89 trainer, 2026-12-08; design of session 12,
 * section 8.2). AUTO sits between the last and the first
 */
export const NAV4_RANGES_NM: readonly number[] = [1, 2, 3, 5, 7, 10, 12, 15, 17, 20, 25, 30, 40, 60, 80, 100, 120, 160, 240, 320, 500];

/** The labels of the same steps in km (SET 8), at the same index; the map keeps the NM scale */
export const NAV4_RANGE_LABELS_KM: readonly number[] = [2, 4, 6, 9, 13, 18, 22, 28, 32, 37, 46, 55, 75, 110, 150, 185, 220, 300, 440, 600, 925];

/**
 * One step of the knob, wrapping
 * @param current A range of the list, or 0 for AUTO
 * @param dir 1 clockwise, -1 counterclockwise
 * @returns The next range, 0 for AUTO (between 500 and 1)
 */
export function stepRange(current: number, dir: 1 | -1): number {
    const last = NAV4_RANGES_NM.length - 1;
    let at = -1; //AUTO sits before the first range
    if (current !== 0) {
        //The index of the range at or below it: the range itself when it is in the list, else the nearest below (a
        //saved setting from another version)
        for (let i = 0; i <= last; i++) {
            if (NAV4_RANGES_NM[i] <= current) {
                at = i;
            }
        }
    }
    const next = at + dir;
    if (next < -1) {
        return NAV4_RANGES_NM[last];
    }
    if (next < 0 || next > last) {
        return 0;
    }
    return NAV4_RANGES_NM[next];
}
