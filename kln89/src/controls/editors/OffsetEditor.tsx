import {Editor, twoDigits} from "./Editor";
import {formatOffset} from "../../data/Timezones";

/**
 * The offset of the zone LCL to UTC, six cells: `+05:30` (3-5: LCL is defined on SET 2; the KLN 89 trainer on SET 2,
 * 2026-12-05). The parts: the sign, the hours as one value of two cells, 00 to 12 for both signs, and the minutes as one
 * value, 00 or 30. The first click of an entry gives `+` in either direction, also from a negative offset (the trainer).
 *
 * The editor passes on what was entered, `+12:30` too, which lies beyond the range of 12 hours: what the unit does
 * with it was not seen. Timezones.setLocalOffsetMinutes clamps it.
 */
export class OffsetEditor extends Editor<number> {

    /**
     * @param value the offset in minutes, east of UTC positive
     * @param onEnter called with the entered offset in minutes
     */
    constructor(private readonly value: () => number, onEnter: (minutes: number) => void) {
        super([{values: ['+', '-'], openingValue: 0}, {values: twoDigits(0, 12)}, ':', {values: ['00', '30']}], onEnter);
    }

    protected closedText(): string {
        return formatOffset(this.value());
    }

    protected partsToValue([sign, hours, halfHours]: number[]): number {
        const minutes = hours * 60 + halfHours * 30;
        //0 - 0 is 0, not -0
        return sign === 1 ? 0 - minutes : minutes;
    }
}
