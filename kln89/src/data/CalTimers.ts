import {CalcTickable} from "@klncore/TickController";
import {MessageHandler, OneTimeMessage} from "@klncore/data/MessageHandler";
import {CalMemory} from "./VolatileMemory";
import {Clock} from "./Clock";
import {DAY_MINUTES, MINUTE_MS, mod} from "./CalFormat";

/** The longest time to the alarm `in` shows, 9:59: one hour digit (4-25) */
const MAX_IN_MINUTES = 9 * 60 + 59;
/** The in hours go 0 to 9 */
const IN_HOURS = 10;

/**
 * CAL 3's alarm and elapsed time (4-25, 4-26, B-6; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md, section 4;
 * design of session 15, section 9), a calculation tickable that runs right after the receiver has stepped the clock,
 * whatever page shows. The state is `memory.cal`, which a power-on resets: no alarm, Elapsed 0.
 *
 * - **The alarm** is a minute of the day in UTC and whether it is armed. `at` and `in` are one value: the four step
 *   methods are the four fields of CAL 3, at once, no ENT. With no alarm a first click starts from the current minute.
 *   A click arms the alarm, unless it is then the current minute (the trainer: an alarm at the current minute raised
 *   nothing, medium).
 * - **The expiry:** the armed alarm's minute reached disarms it and posts `Timer Expired` once (B-6; the message page
 *   adds the `*`); no tone (a call: the guide names only the message, 4-26). Only the minute counts: a clock that jumps
 *   over it (SET 2's time, a first fix) does not fire it, and the alarm stays armed for that minute of the next day (a
 *   call).
 * - **`Elapsed`** counts one minute for each change of the clock's minute that the tick sees (the trainer: it steps with
 *   the clock's minute, medium), so that a jump of the clock, either way, counts one.
 */
export class CalTimers implements CalcTickable {

    /**
     * @param zoneOffsetMinutes the offset of the system zone to UTC, in which the alarm's minutes wrap within the hour
     *                          shown (LCL may have a half hour); 0 by default
     */
    constructor(private readonly memory: CalMemory, private readonly clock: Clock, private readonly messageHandler: MessageHandler,
                private readonly zoneOffsetMinutes: () => number = () => 0) {
    }

    public tick(): void {
        const memory = this.memory;
        const clockMinute = Math.floor(this.clock.now().getTimestamp() / MINUTE_MS);
        if (memory.lastClockMinute !== null && clockMinute !== memory.lastClockMinute) {
            memory.elapsedMinutes++;
        }
        memory.lastClockMinute = clockMinute;

        if (memory.alarmArmed && memory.alarmMinute === mod(clockMinute, DAY_MINUTES)) {
            memory.alarmArmed = false;
            this.messageHandler.addMessage(new OneTimeMessage(['Timer Expired']));
        }
    }

    /** The alarm hours: an hour a click, wrapping over the day */
    public stepAlarmHours(direction: 1 | -1): void {
        this.setAlarm(this.alarmOrNow() + 60 * direction);
    }

    /** The alarm minutes: a minute a click, 00 to 59 wrapping within the hour shown (T15 of 2026-10-08: one block) */
    public stepAlarmMinutes(direction: 1 | -1): void {
        const alarm = this.alarmOrNow();
        const minute = mod(alarm + this.zoneOffsetMinutes(), 60);
        this.setAlarm(alarm + mod(minute + direction, 60) - minute);
    }

    /** The in hours: 0 to 9 wrapping, the minutes kept */
    public stepInHours(direction: 1 | -1): void {
        const interval = this.inMinutes() ?? 0;
        const hours = mod(Math.floor(interval / 60) + direction, IN_HOURS);
        this.setInterval(hours * 60 + interval % 60);
    }

    /** The in minutes: 00 to 59 wrapping without carry into the hours */
    public stepInMinutes(direction: 1 | -1): void {
        const interval = this.inMinutes() ?? 0;
        this.setInterval(Math.floor(interval / 60) * 60 + mod(interval % 60 + direction, 60));
    }

    /**
     * What `in` shows: while armed the minutes from the current one to the alarm's, modulo a day, and null above 9:59 (a
     * call: possible only by `at`, the alarm staying armed); not armed 0 during the alarm's own minute (the trainer: `0:00`
     * for the rest of the minute after the expiry), else null. Null shows `-:--`
     */
    public inMinutes(): number | null {
        const alarm = this.memory.alarmMinute;
        if (alarm === null) {
            return null;
        }
        const interval = mod(alarm - this.currentMinute(), DAY_MINUTES);
        if (this.memory.alarmArmed) {
            return interval > MAX_IN_MINUTES ? null : interval;
        }
        return interval === 0 ? 0 : null;
    }

    /** CLR on `Elapsed` (the trainer); the count goes on at the next change of the clock's minute */
    public resetElapsed(): void {
        this.memory.elapsedMinutes = 0;
    }

    /** The minute of the day in UTC */
    private currentMinute(): number {
        return mod(Math.floor(this.clock.now().getTimestamp() / MINUTE_MS), DAY_MINUTES);
    }

    private alarmOrNow(): number {
        return this.memory.alarmMinute ?? this.currentMinute();
    }

    /** The alarm at the minutes given from now */
    private setInterval(minutes: number): void {
        this.setAlarm(this.currentMinute() + minutes);
    }

    /** The alarm at a minute of the day, armed unless it is the current minute */
    private setAlarm(minute: number): void {
        const alarm = mod(minute, DAY_MINUTES);
        this.memory.alarmMinute = alarm;
        this.memory.alarmArmed = alarm !== this.currentMinute();
    }
}
