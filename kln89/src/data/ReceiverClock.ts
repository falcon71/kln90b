import {TimeStamp} from "@klncore/data/Time";
import {GPS} from "@klncore/gps/Gps";
import {Clock} from "./Clock";

/**
 * The unit's clock is the receiver's (spec of session 3, section 7). Without a fix it steps by a second in each
 * calculation tick, from a small random offset at construction, and stands while the unit is off: the receiver counts
 * the time off at the next power-on, as the battery clock ran on (3-3). With a fix it is the satellites' time. Setting
 * it starts a search without a fix again from the time set.
 */
export class ReceiverClock implements Clock {

    constructor(private readonly gps: GPS) {
    }

    /**
     * A copy: the receiver steps its own time object in place, and a page that keeps a time it read (SET 2's freeze)
     * must not see it run
     */
    public now(): TimeStamp {
        return TimeStamp.create(this.gps.timeZulu.getTimestamp());
    }

    /** A copy too: the receiver keeps the object it is given as its clock and steps it in place */
    public set(utc: TimeStamp): void {
        this.gps.setClock(TimeStamp.create(utc.getTimestamp()));
    }
}
