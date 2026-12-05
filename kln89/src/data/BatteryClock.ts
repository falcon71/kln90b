import {SimVarValueType, UserSetting} from "@microsoft/msfs-sdk";
import {TimeStamp} from "@klncore/data/Time";
import {Clock} from "./Clock";

/**
 * The battery clock of the real unit (3-3): the sim's time plus an offset that the pilot's time entry changes. It runs
 * on while the unit is off, because the sim's time does. Session 3 deletes it, when the receiver sits behind Clock.
 */
export class BatteryClock implements Clock {

    /** @param clockOffset the unit's time minus the sim's time, in milliseconds */
    constructor(private readonly clockOffset: UserSetting<number>) {
    }

    public now(): TimeStamp {
        return TimeStamp.create(this.simTime() + this.clockOffset.get());
    }

    public set(utc: TimeStamp): void {
        this.clockOffset.set(utc.getTimestamp() - this.simTime());
    }

    /** The sim's UTC time in milliseconds since 1970 */
    private simTime(): number {
        //As kln90b/src/Gps.ts absoluteTimeToUNIXTime: E:ABSOLUTE TIME counts the seconds from 0001-01-01
        return (SimVar.GetSimVarValue('E:ABSOLUTE TIME', SimVarValueType.Seconds) - 62135596800) * 1000;
    }
}
