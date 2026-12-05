import {TimeStamp} from "@klncore/data/Time";

/**
 * The time of the unit, which pages read and set through the services bag. The receiver's clock implements it
 * (ReceiverClock).
 */
export interface Clock {
    /** The present time in UTC */
    now(): TimeStamp;

    /** Sets the clock to the given time in UTC */
    set(utc: TimeStamp): void;
}
