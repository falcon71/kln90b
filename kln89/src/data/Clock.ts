import {TimeStamp} from "@klncore/data/Time";

/**
 * The time of the unit, which pages read and set through the services bag. Session 2 implements it as the
 * BatteryClock; session 3 puts the receiver behind the same interface.
 */
export interface Clock {
    /** The present time in UTC */
    now(): TimeStamp;

    /** Sets the clock to the given time in UTC */
    set(utc: TimeStamp): void;
}
