import {digits, Editor, twoDigits} from "./Editor";
import {minutesText, MINUTES_LAYOUT, splitDegreesMinutes, toDegrees} from "./DegreesMinutes";
import {DEGREE} from "../../data/Format";

/**
 * The longitude, eleven cells: `W 89\u00B055.09'` (3-6; the KLN 89 trainer, 2026-12-05). The parts: the hemisphere, the
 * hundreds and tens of the degrees as one value of two cells, 00 to 17, the degrees, then the minutes digit by digit.
 * The first click of an entry gives `W` in either direction; the trainer showed it from a value in the west only, so
 * that it does not depend on the old value is an assumption. Open, the degrees show three digits (`W089\u00B0`), closed a
 * blank for each leading zero (`W 89\u00B0`; the trainer, 2026-12-05 and 2026-10-07). Without a value it shows the template
 * of underscores (the L/L template of USR 1; spec of session 6, section 6.3).
 */
export class LongitudeEditor extends Editor<number> {

    /**
     * @param value the longitude in degrees, east positive; null for none, which shows the template
     * @param onEnter called with the entered longitude in degrees, east positive; false refuses it, and the cursor stays (Editor)
     */
    constructor(private readonly value: () => number | null, onEnter: (degrees: number) => boolean | void) {
        super([{values: ['W', 'E'], openingValue: 0}, {values: twoDigits(0, 17)}, {values: digits(9)}, DEGREE, ...MINUTES_LAYOUT], onEnter);
    }

    protected closedText(): string {
        const value = this.value();
        if (value === null) {
            return `____${DEGREE}__.__'`;
        }
        const {negative, degrees, hundredths} = splitDegreesMinutes(value);
        return `${negative ? 'W' : 'E'}${String(degrees).padStart(3, ' ')}${DEGREE}${minutesText(hundredths)}`;
    }

    protected partsToValue([hemisphere, hundredsTens, ones, ...minutes]: number[]): number {
        return toDegrees(hemisphere === 0, hundredsTens * 10 + ones, minutes);
    }
}
