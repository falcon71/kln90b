import {digits, Editor} from "./Editor";
import {minutesText, MINUTES_LAYOUT, splitDegreesMinutes, toDegrees} from "./DegreesMinutes";
import {DEGREE} from "../../data/Format";

/**
 * The latitude, eleven cells: `N 42\u00B056.92'` (3-6; the KLN 89 trainer, 2026-12-05). The parts: the hemisphere, the
 * tens of the degrees, 0 to 8, so that 90\u00B0 cannot be entered (also 2026-10-08, T9), the degrees, then the minutes digit
 * by digit. The first click of an entry gives `N` in either direction; the trainer showed it from a value in the north
 * only, so that it does not depend on the old value is an assumption. Closed, a degree below 10 shows a blank for the
 * tens (`N  5\u00B0`), open its zero (the trainer, 2026-10-07). Without a value it shows the template of underscores, the
 * hemisphere's cell too (the L/L template of USR 1; spec of session 6, section 6.3).
 */
export class LatitudeEditor extends Editor<number> {

    /**
     * @param value the latitude in degrees, north positive; null for none, which shows the template
     * @param onEnter called with the entered latitude in degrees, north positive; false refuses it, and the cursor stays (Editor)
     */
    constructor(private readonly value: () => number | null, onEnter: (degrees: number) => boolean | void) {
        super([{values: ['N', 'S'], openingValue: 0}, ' ', {values: digits(8)}, {values: digits(9)}, DEGREE, ...MINUTES_LAYOUT], onEnter);
    }

    protected closedText(): string {
        const value = this.value();
        if (value === null) {
            return `_ __${DEGREE}__.__'`;
        }
        const {negative, degrees, hundredths} = splitDegreesMinutes(value);
        return `${negative ? 'S' : 'N'} ${String(degrees).padStart(2, ' ')}${DEGREE}${minutesText(hundredths)}`;
    }

    protected partsToValue([hemisphere, tens, ones, ...minutes]: number[]): number {
        return toDegrees(hemisphere === 1, tens * 10 + ones, minutes);
    }
}
