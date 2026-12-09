import {ClrField} from "./ClrField";

/**
 * A choice of two texts that only CLR switches, at once: `Wpt` and `Fpl` of CAL 1 and CAL 2 (4-22, 4-23; the KLN 89
 * trainer, 2026-12-09, report-session-15-cal.md, section 1.2: the inner knob does nothing on it, one click each way).
 * A ClrField: the knobs, ENT and the keys of the PC keyboard do nothing on it.
 */
export class ClrToggleField extends ClrField {

    /**
     * @param texts the two texts, of one width
     * @param second whether the second text shows, read in each display tick
     * @param toggle called at CLR
     */
    constructor(texts: readonly [string, string], second: () => boolean, toggle: () => void) {
        if (texts[0].length !== texts[1].length) {
            throw new Error(`The texts of a CLR toggle have different widths: ${texts.join('|')}`);
        }
        super(() => texts[second() ? 1 : 0], toggle);
    }
}
