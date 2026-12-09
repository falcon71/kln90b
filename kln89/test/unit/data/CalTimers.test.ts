import {describe, expect, it} from 'vitest';
import {TimeStamp} from '@klncore/data/Time';
import {MessageHandler, OneTimeMessage} from '@klncore/data/MessageHandler';
import {CalTimers} from '../../../src/data/CalTimers';
import {CalMemory} from '../../../src/data/VolatileMemory';
import {Clock} from '../../../src/data/Clock';

/*
 * The alarm and the elapsed time of CAL 3 (4-25, 4-26, B-6; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md,
 * section 4; design of session 15, section 9). Minutes of the day are UTC; 15:20 is 920.
 */

const MINUTE_MS = 60000;

/** A clock the test sets, on 2026-12-09 */
class FakeClock implements Clock {
    public ms = 0;

    constructor(hours: number, minutes: number, seconds = 0) {
        this.at(hours, minutes, seconds);
    }

    /** Sets the time of the day, on the test's day or the given one */
    public at(hours: number, minutes: number, seconds = 0, day = 9): void {
        this.ms = Date.UTC(2026, 11, day, hours, minutes, seconds);
    }

    public now(): TimeStamp {
        return TimeStamp.create(this.ms);
    }

    public set(utc: TimeStamp): void {
        this.ms = utc.getTimestamp();
    }
}

function freshMemory(): CalMemory {
    return {
        tripFrom: null, tripTo: null, alarmMinute: null, alarmArmed: false, elapsedMinutes: 0, lastClockMinute: null,
        cal8Wpt: null, cal8Entered: false, cal8Date: null, cal8Zone: null,
    };
}

function timers(hours: number, minutes: number, seconds = 0, zoneOffsetMinutes = 0) {
    const memory = freshMemory();
    const clock = new FakeClock(hours, minutes, seconds);
    const handler = new MessageHandler();
    const calTimers = new CalTimers(memory, clock, handler, () => zoneOffsetMinutes);
    const texts = () => handler.getMessages().map(m => m.message.join('/'));
    return {memory, clock, handler, calTimers, texts};
}

describe('the alarm: the first click starts from the current minute', () => {
    it('no alarm: in is null and nothing is set', () => {
        const {memory, calTimers} = timers(15, 20);
        expect(calTimers.inMinutes()).toBeNull();
        expect(memory.alarmMinute).toBeNull();
        expect(memory.alarmArmed).toBe(false);
    });

    it('the alarm hours give now plus an hour, armed; back an hour is the current minute, not armed, 0 for that minute only', () => {
        const {memory, clock, calTimers} = timers(15, 20, 10);
        calTimers.stepAlarmHours(1);
        expect(memory.alarmMinute).toBe(16 * 60 + 20);
        expect(memory.alarmArmed).toBe(true);
        expect(calTimers.inMinutes()).toBe(60);

        calTimers.stepAlarmHours(-1);
        expect(memory.alarmMinute).toBe(15 * 60 + 20);
        expect(memory.alarmArmed).toBe(false);
        expect(calTimers.inMinutes()).toBe(0);
        clock.at(15, 20, 59);
        expect(calTimers.inMinutes()).toBe(0);
        clock.at(15, 21, 0);
        expect(calTimers.inMinutes()).toBeNull();
        //The alarm time stays
        expect(memory.alarmMinute).toBe(15 * 60 + 20);
    });

    it('the alarm hours back first give now less an hour: armed, in beyond 9:59 is null', () => {
        const {memory, calTimers} = timers(15, 20);
        calTimers.stepAlarmHours(-1);
        expect(memory.alarmMinute).toBe(14 * 60 + 20);
        expect(memory.alarmArmed).toBe(true);
        expect(calTimers.inMinutes()).toBeNull();
    });

    it('the alarm hours wrap over the day both ways', () => {
        const {memory, calTimers} = timers(23, 30);
        calTimers.stepAlarmHours(1);
        expect(memory.alarmMinute).toBe(30);
        expect(calTimers.inMinutes()).toBe(60);
        calTimers.stepAlarmHours(-1);
        calTimers.stepAlarmHours(-1);
        expect(memory.alarmMinute).toBe(22 * 60 + 30);
    });

    it('the alarm minutes first give now plus or minus a minute', () => {
        const up = timers(15, 20);
        up.calTimers.stepAlarmMinutes(1);
        expect(up.memory.alarmMinute).toBe(15 * 60 + 21);
        expect(up.calTimers.inMinutes()).toBe(1);
        const down = timers(15, 20);
        down.calTimers.stepAlarmMinutes(-1);
        expect(down.memory.alarmMinute).toBe(15 * 60 + 19);
        expect(down.memory.alarmArmed).toBe(true);
        expect(down.calTimers.inMinutes()).toBeNull();
    });

    it('the alarm minutes wrap within the hour: :59 up gives :00 of the same hour, :00 down gives :59', () => {
        const {memory, calTimers} = timers(15, 20);
        memory.alarmMinute = 16 * 60 + 59;
        memory.alarmArmed = true;
        calTimers.stepAlarmMinutes(1);
        expect(memory.alarmMinute).toBe(16 * 60);
        expect(calTimers.inMinutes()).toBe(40);
        calTimers.stepAlarmMinutes(-1);
        expect(memory.alarmMinute).toBe(16 * 60 + 59);
        expect(calTimers.inMinutes()).toBe(99);
    });

    it('the alarm minutes wrap within the hour of the zone shown: LCL +05:30', () => {
        // 15:29 UTC shows 20:59; one up shows 20:00, which is 14:30 UTC
        const {memory, calTimers} = timers(15, 20, 0, 330);
        memory.alarmMinute = 15 * 60 + 29;
        memory.alarmArmed = true;
        calTimers.stepAlarmMinutes(1);
        expect(memory.alarmMinute).toBe(14 * 60 + 30);
        calTimers.stepAlarmMinutes(-1);
        expect(memory.alarmMinute).toBe(15 * 60 + 29);
    });

    it('the in hours first give 1:00 and 9:00, the alarm following', () => {
        const up = timers(15, 20);
        up.calTimers.stepInHours(1);
        expect(up.calTimers.inMinutes()).toBe(60);
        expect(up.memory.alarmMinute).toBe(16 * 60 + 20);
        expect(up.memory.alarmArmed).toBe(true);
        const down = timers(15, 20);
        down.calTimers.stepInHours(-1);
        expect(down.calTimers.inMinutes()).toBe(9 * 60);
        expect(down.memory.alarmMinute).toBe(15 * 60 + 20 + 9 * 60 - 24 * 60);
    });

    it('the in minutes first give 0:01 and 0:59', () => {
        const up = timers(15, 20);
        up.calTimers.stepInMinutes(1);
        expect(up.calTimers.inMinutes()).toBe(1);
        expect(up.memory.alarmMinute).toBe(15 * 60 + 21);
        const down = timers(15, 20);
        down.calTimers.stepInMinutes(-1);
        expect(down.calTimers.inMinutes()).toBe(59);
        expect(down.memory.alarmMinute).toBe(16 * 60 + 19);
    });

    it('the in hours wrap from 9 to 0 keeping the minutes; at 0:00 the alarm is the current minute, not armed', () => {
        const {memory, calTimers} = timers(15, 20);
        calTimers.stepInHours(-1);
        calTimers.stepInMinutes(1);
        expect(calTimers.inMinutes()).toBe(9 * 60 + 1);
        calTimers.stepInHours(1);
        expect(calTimers.inMinutes()).toBe(1);
        expect(memory.alarmMinute).toBe(15 * 60 + 21);
        calTimers.stepInMinutes(-1);
        expect(calTimers.inMinutes()).toBe(0);
        expect(memory.alarmMinute).toBe(15 * 60 + 20);
        expect(memory.alarmArmed).toBe(false);
        calTimers.stepInHours(-1);
        expect(calTimers.inMinutes()).toBe(9 * 60);
        expect(memory.alarmArmed).toBe(true);
    });

    it('the in minutes wrap without carry: 9:00 down gives 9:59, 9:59 up gives 9:00', () => {
        const {memory, calTimers} = timers(15, 20);
        calTimers.stepInHours(-1);
        calTimers.stepInMinutes(-1);
        expect(calTimers.inMinutes()).toBe(9 * 60 + 59);
        expect(memory.alarmMinute).toBe(1 * 60 + 19);
        calTimers.stepInMinutes(1);
        expect(calTimers.inMinutes()).toBe(9 * 60);
    });

    it('in counts down by the clock\'s minute', () => {
        const {clock, calTimers} = timers(15, 20, 50);
        calTimers.stepInMinutes(1);
        calTimers.stepInMinutes(1);
        expect(calTimers.inMinutes()).toBe(2);
        clock.at(15, 21, 0);
        expect(calTimers.inMinutes()).toBe(1);
        clock.at(15, 21, 59);
        expect(calTimers.inMinutes()).toBe(1);
        clock.at(15, 22, 0);
        expect(calTimers.inMinutes()).toBe(0);
    });
});

describe('the expiry', () => {
    it('an alarm at 15:22 armed at 15:20 fires once at 15:22, not again in that minute, at 15:23 or the next day', () => {
        const {memory, clock, handler, calTimers, texts} = timers(15, 20);
        calTimers.stepInMinutes(1);
        calTimers.stepInMinutes(1);
        calTimers.tick();
        clock.at(15, 21, 59);
        calTimers.tick();
        expect(texts()).toEqual([]);

        clock.at(15, 22, 0);
        calTimers.tick();
        expect(texts()).toEqual(['Timer Expired']);
        expect(handler.getMessages()[0]).toBeInstanceOf(OneTimeMessage);
        expect(memory.alarmArmed).toBe(false);
        expect(memory.alarmMinute).toBe(15 * 60 + 22);
        expect(calTimers.inMinutes()).toBe(0);

        clock.at(15, 22, 30);
        calTimers.tick();
        clock.at(15, 23, 0);
        calTimers.tick();
        expect(calTimers.inMinutes()).toBeNull();
        clock.at(15, 22, 0, 10);
        calTimers.tick();
        expect(texts()).toEqual(['Timer Expired']);
    });

    it('an alarm at the current minute raises nothing', () => {
        const {memory, clock, calTimers, texts} = timers(15, 20);
        calTimers.stepInHours(1);
        calTimers.stepInHours(-1);
        expect(memory.alarmArmed).toBe(false);
        calTimers.tick();
        clock.at(15, 20, 59);
        calTimers.tick();
        clock.at(15, 21, 0);
        calTimers.tick();
        expect(texts()).toEqual([]);
    });

    it('a clock set from 15:20 to 15:30 does not fire a 15:22 alarm; the alarm stays armed (a call)', () => {
        const {memory, clock, calTimers, texts} = timers(15, 20);
        calTimers.stepInMinutes(1);
        calTimers.stepInMinutes(1);
        calTimers.tick();
        clock.at(15, 30, 0);
        calTimers.tick();
        clock.at(15, 31, 0);
        calTimers.tick();
        expect(texts()).toEqual([]);
        expect(memory.alarmArmed).toBe(true);
        expect(calTimers.inMinutes()).toBeNull();
    });

    it('a clock set onto the alarm\'s minute reaches it', () => {
        const {clock, calTimers, texts} = timers(15, 20);
        calTimers.stepInMinutes(1);
        calTimers.stepInMinutes(1);
        calTimers.tick();
        clock.at(15, 22, 40);
        calTimers.tick();
        expect(texts()).toEqual(['Timer Expired']);
    });
});

describe('Elapsed', () => {
    it('counts one per change of the clock\'s minute from the first tick', () => {
        const {memory, clock, calTimers} = timers(15, 20, 30);
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(0);
        clock.at(15, 20, 59);
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(0);
        clock.at(15, 21, 0);
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(1);
        clock.at(15, 21, 40);
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(1);
        clock.at(15, 22, 0);
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(2);
    });

    it('a jump of the clock by an hour, either way, counts one minute (Review Focus 4)', () => {
        const {memory, clock, calTimers} = timers(15, 20);
        calTimers.tick();
        clock.ms += 60 * MINUTE_MS;
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(1);
        clock.ms -= 120 * MINUTE_MS;
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(2);
    });

    it('resetElapsed gives 0, and the count goes on at the next change of the clock\'s minute', () => {
        const {memory, clock, calTimers} = timers(15, 20);
        calTimers.tick();
        clock.at(15, 21, 0);
        calTimers.tick();
        clock.at(15, 22, 0);
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(2);
        clock.at(15, 22, 48);
        calTimers.resetElapsed();
        expect(memory.elapsedMinutes).toBe(0);
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(0);
        clock.at(15, 23, 0);
        calTimers.tick();
        expect(memory.elapsedMinutes).toBe(1);
    });
});
