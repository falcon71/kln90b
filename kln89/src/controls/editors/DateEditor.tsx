import {shortYearToLongYear, TimeStamp} from "@klncore/data/Time";
import {digits, Editor, twoDigits} from "./Editor";

/** The months as the unit shows them (3-4, figure 3-11; the trainer) */
export const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/**
 * The scratchpad of an entry the unit refuses (the trainer program's text, `Kln89.exe` 0x5D62B): after ENT on a date that
 * does not exist (the KLN 89 trainer, SET 2: `Invald` over ` Ent  `, centered by the column), and on OTH 3 after an ident
 * nothing has (design of session 19b, section 8.2: a call)
 */
export const INVALID_ENTRY_MESSAGE = ['Invald', 'Ent'] as const;

/** A date as the pilot entered it */
export interface CalendarDate {
    /** Four digits, 1988 to 2087 */
    year: number;
    /** 0 for January to 11 for December, as TimeStamp has it */
    month: number;
    /** 1 to 31 */
    day: number;
}

/**
 * The date, nine cells: `04 DEC 26` (3-3, 3-4, figures 3-9 to 3-11; the KLN 89 trainer, 2026-12-05). The day is one
 * value of two cells, 01 to 31 in every month, then the month, then the two digits of the year one by one. The date is
 * checked only at ENT: a day the month does not have keeps the old date (the trainer, SET 2). A two-digit year means
 * 1988 to 2087 (the trainer accepted 88 and 00; the core's shortYearToLongYear).
 */
export class DateEditor extends Editor<CalendarDate> {

    /**
     * @param value the date shown while closed: its year, month and day are shown as they are, so pass it in the zone
     * @param onEnter called with the entered date
     */
    constructor(private readonly value: () => TimeStamp, onEnter: (date: CalendarDate) => void) {
        super([{values: twoDigits(1, 31)}, ' ', {values: MONTHS}, ' ', {values: digits(9)}, {values: digits(9)}], onEnter);
    }

    protected closedText(): string {
        const date = this.value();
        return `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${String(date.getYear() % 100).padStart(2, '0')}`;
    }

    protected partsToValue([day, month, yearTens, yearOnes]: number[]): CalendarDate | null {
        const year = shortYearToLongYear(yearTens * 10 + yearOnes);
        const check = new Date(Date.UTC(year, month, day + 1));
        if (check.getUTCMonth() !== month) {
            //30 FEB, 31 APR: the day runs over into the next month
            return null;
        }
        return {year, month, day: day + 1};
    }
}
