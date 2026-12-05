import {TimeStamp} from "@klncore/data/Time";
import {digits, Editor, twoDigits} from "./Editor";

/** A time of day as the pilot entered it */
interface TimeOfDay {
    hours: number;
    minutes: number;
}

/**
 * The time of day, four cells of hours and minutes: `2252` (3-5, figures 3-14 and 3-15; the KLN 89 trainer,
 * 2026-12-05). The hours are one value of two cells, 00 to 23, then the tens of the minutes, 0 to 5, then the minutes.
 */
export class TimeEditor extends Editor<TimeOfDay> {

    /**
     * @param value the time shown while closed: its hours and minutes are shown as they are, so pass it in the zone
     * @param onEnter called with the entered hours and minutes
     */
    constructor(private readonly value: () => TimeStamp, onEnter: (hours: number, minutes: number) => void) {
        super([{values: twoDigits(0, 23)}, {values: digits(5)}, {values: digits(9)}], time => onEnter(time.hours, time.minutes));
    }

    protected closedText(): string {
        const time = this.value();
        return `${String(time.getHours()).padStart(2, '0')}${String(time.getMinutes()).padStart(2, '0')}`;
    }

    protected partsToValue([hours, minutesTens, minutesOnes]: number[]): TimeOfDay {
        return {hours, minutes: minutesTens * 10 + minutesOnes};
    }
}
