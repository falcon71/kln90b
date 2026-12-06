import {digits, Editor} from "./Editor";
import {DEGREE, formatRadial} from "../../data/Format";

/**
 * A radial, six cells: `313.3\u00B0` (3-56, 3-57; spec of session 6, section 6.4; the KLN 89 trainer, 2026-11-26). The
 * parts: the hundreds, 0 to 3, the tens, the ones and the tenth, so that 0.0 to 359.9 can be entered; an entry of 360.0
 * or more is invalid and closes with the old value, the cursor staying on the field. The value is the radial as the
 * page shows it, magnetic; the editor does not turn it.
 *
 * Without a value it shows `___._\u00B0`, the R/D form of a creation (the trainer), or `---.-\u00B0` when its owner says
 * that a missing value is dashed (a stored waypoint without a reference, #286).
 */
export class RadialEditor extends Editor<number> {

    /**
     * @param value the radial in degrees; null for none
     * @param onEnter called with the entered radial in degrees, 0 to 359.9; false refuses it, and the cursor stays (Editor)
     * @param dashed whether a missing value shows dashes rather than underscores
     */
    constructor(private readonly value: () => number | null, onEnter: (degrees: number) => boolean | void, private readonly dashed: () => boolean = () => false) {
        super([{values: digits(3)}, {values: digits(9)}, {values: digits(9)}, '.', {values: digits(9)}, DEGREE], onEnter);
    }

    protected closedText(): string {
        const value = this.value();
        if (value === null) {
            return this.dashed() ? `---.-${DEGREE}` : `___._${DEGREE}`;
        }
        return formatRadial(value);
    }

    protected partsToValue([hundreds, tens, ones, tenths]: number[]): number | null {
        const value = hundreds * 100 + tens * 10 + ones;
        return value >= 360 ? null : (value * 10 + tenths) / 10;
    }
}
