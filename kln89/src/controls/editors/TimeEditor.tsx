import {TimeStamp} from "@klncore/data/Time";
import {digits, Editor, EditorLayout, twoDigits} from "./Editor";

/** A time of day as the pilot entered it */
interface TimeOfDay {
    hours: number;
    minutes: number;
}

/** How the editor shows its time */
export interface TimeEditorOptions {
    /**
     * Five cells with a colon and the hours with a leading blank: ` 0:19`, open `00:__` (OTH 3's ETA; the KLN 89 trainer,
     * 2026-12-11). False when not given: four cells without a colon, `2252` (SET 2)
     */
    colon?: boolean;
}

/** The hours, one value of two cells, 00 to 23, then the tens of the minutes, 0 to 5, then the minutes */
const HOURS = {values: twoDigits(0, 23)};
const MINUTES_TENS = {values: digits(5)};
const MINUTES_ONES = {values: digits(9)};

/**
 * The time of day: four cells of hours and minutes, `2252` (3-5, figures 3-14 and 3-15; the KLN 89 trainer,
 * 2026-12-05), or with the option `colon` five, ` 0:19` (OTH 3, 5-27; the trainer, 2026-12-11). The hours are one value
 * of two cells, 00 to 23, then the tens of the minutes, 0 to 5, then the minutes. A value of null shows dashes.
 */
export class TimeEditor extends Editor<TimeOfDay> {

    /**
     * @param value the time shown while closed: its hours and minutes are shown as they are, so pass it in the zone; null
     * shows dashes
     * @param onEnter called with the entered hours and minutes
     * @param options how the time is shown
     */
    constructor(private readonly value: () => TimeStamp | null, onEnter: (hours: number, minutes: number) => void,
                private readonly options: TimeEditorOptions = {}) {
        super(TimeEditor.layout(options), time => onEnter(time.hours, time.minutes));
    }

    private static layout(options: TimeEditorOptions): EditorLayout {
        return options.colon ? [HOURS, ':', MINUTES_TENS, MINUTES_ONES] : [HOURS, MINUTES_TENS, MINUTES_ONES];
    }

    protected closedText(): string {
        const time = this.value();
        const colon = this.options.colon === true;
        if (time === null) {
            return colon ? '--:--' : '----';
        }
        const minutes = String(time.getMinutes()).padStart(2, '0');
        return colon ? `${String(time.getHours()).padStart(2, ' ')}:${minutes}` : `${String(time.getHours()).padStart(2, '0')}${minutes}`;
    }

    protected partsToValue([hours, minutesTens, minutesOnes]: number[]): TimeOfDay {
        return {hours, minutes: minutesTens * 10 + minutesOnes};
    }
}
