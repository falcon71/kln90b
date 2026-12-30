import {afterEach, describe, expect, it, vi} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {Timers} from '../../../src/services/Timers';
import {FLT_TIMER_GS30, FLT_TIMER_POWER, KLN90BUserSettings} from '../../../src/settings/KLN90BUserSettings';
import {TimeStamp} from '@klncore/data/Time';
import {DtPageState} from '../../../src/data/VolatileMemory';
import {simEnv} from '../../harness/sim/install';
import {TickController} from '@klncore/TickController';
import {PowerEvent} from '@klncore/PowerEvent';
import {stubLateTimers} from '@klncore/testing/sim/lateTimers';

// The settings manager is a singleton bound to the first bus (test/README.md, Unit), so one bus serves the file.
const bus = new EventBus();
const settings = new KLN90BUserSettings(bus);

const at = (h: number, m: number, s: number) => TimeStamp.create(Date.UTC(2026, 5, 1, h, m, s));

/** The parts of Sensors the timers read: the GPS ground speed and time. Timers tick once per second (TICK_TIME_CALC). */
function setup(mode: boolean, totalTime = 0) {
    simEnv().storage.data.clear();
    settings.getSetting('flightTimer').set(mode);
    settings.getSetting('totalTime').set(totalTime);
    const gps = {groundspeed: 0, timeZulu: at(15, 2, 0)};
    const state: DtPageState = {flightTimer: 0, departureTime: null} as DtPageState;
    const timers = new Timers(bus, {in: {gps}} as any, settings, state);
    return {gps, state, timers};
}

describe('flight timer and departure time with RUN WHEN GS > 30KT', () => {
    // 4-13: FLT is the time spent above 30 kt, and DEP the time the ground speed first exceeded 30 kt
    it('does not count the seconds below 30 kt and leaves DEP empty', () => {
        const {gps, state, timers} = setup(FLT_TIMER_GS30);
        gps.groundspeed = 29;
        timers.tick();
        timers.tick();
        expect(state.flightTimer).toBe(0);
        expect(state.departureTime).toBeNull();
    });

    // 4-13: FLT is the time spent above 30 kt, and DEP the time the ground speed first exceeded 30 kt
    it('counts the seconds above 30 kt and takes DEP at the first of them', () => {
        const {gps, state, timers} = setup(FLT_TIMER_GS30);
        gps.groundspeed = 31;
        for (const second of [0, 1, 2]) {
            gps.timeZulu = at(15, 3, second); // the GPS hands out a new time object each second
            timers.tick();
        }
        expect(state.flightTimer).toBe(3);
        expect(state.departureTime!.getTimestamp()).toBe(Date.UTC(2026, 5, 1, 15, 3, 0));
    });

    it('keeps FLT and DEP when the ground speed falls below 30 kt again', () => {
        // 4-13: an intermediate stop below 30 kt does not count
        const {gps, state, timers} = setup(FLT_TIMER_GS30);
        gps.groundspeed = 31;
        gps.timeZulu = at(15, 3, 0);
        timers.tick();
        gps.timeZulu = at(15, 3, 1);
        timers.tick();
        gps.groundspeed = 10;
        gps.timeZulu = at(16, 0, 0);
        timers.tick();
        expect(state.flightTimer).toBe(2);
        expect(state.departureTime!.getTimestamp()).toBe(Date.UTC(2026, 5, 1, 15, 3, 0));
    });
});

describe('flight timer at exactly 30 kt', () => {
    // 4-13: FLT counts only the time above 30 kt and DEP is the time the ground speed first exceeded it, as the
    // SET 4 choice GS > 30KT says, so exactly 30 kt does not start either (#522)
    it('neither counts exactly 30 kt nor takes DEP there (#522)', () => {
        const {gps, state, timers} = setup(FLT_TIMER_GS30);
        gps.groundspeed = 30;
        timers.tick();
        expect(state.flightTimer).toBe(0);
        expect(state.departureTime).toBeNull();
    });
});

describe('flight timer and departure time with RUN WHEN POWER IS ON', () => {
    // 4-13: FLT is the time since power on, DEP the time power was applied
    it('counts from the first tick and takes DEP at once', () => {
        const {gps, state, timers} = setup(FLT_TIMER_POWER);
        timers.tick();
        gps.timeZulu = at(15, 2, 1); // the GPS hands out a new time object each second
        timers.tick();
        expect(state.flightTimer).toBe(2);
        expect(state.departureTime!.getTimestamp()).toBe(Date.UTC(2026, 5, 1, 15, 2, 0));
    });

    // 4-13: DEP is the time power was applied. The GPS advances its time in place (TimeStamp.setTimestamp) while it
    // has no fix and in take-home mode (Gps.ts), so DEP must be a copy of that object. D/T 4 holds the cases end to
    // end (Dt4Page.test.ts)
    it('keeps DEP when the GPS advances its time in place (#171)', () => {
        const {gps, state, timers} = setup(FLT_TIMER_POWER);
        timers.tick();
        gps.timeZulu.setTimestamp(gps.timeZulu.getTimestamp() + 60_000);
        timers.tick();
        expect(state.departureTime!.getTimestamp()).toBe(Date.UTC(2026, 5, 1, 15, 2, 0));
    });
});

describe('total time (STA 4)', () => {
    it('adds one second per tick and saves it every 60 s (characterization)', () => {
        const {timers} = setup(FLT_TIMER_GS30, 3600);
        for (let i = 0; i < 59; i++) {
            timers.tick();
        }
        expect(settings.getSetting('totalTime').get()).toBe(3600);
        timers.tick();
        expect(settings.getSetting('totalTime').get()).toBe(3660);
        for (let i = 0; i < 59; i++) {
            timers.tick();
        }
        expect(settings.getSetting('totalTime').get()).toBe(3660);
        timers.tick();
        expect(settings.getSetting('totalTime').get()).toBe(3720);
    });
});

// #704: the sim fires the timer of the calculations late, every 1017 ms at 30 fps (read in the sim, 2026-12-30)
describe('an hour on the late timers of the sim (#704)', () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('is an hour on the flight timer and on the total time', () => {
        vi.useFakeTimers();
        stubLateTimers(17);
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const {gps, state, timers} = setup(FLT_TIMER_GS30);
        gps.groundspeed = 120;
        const ownBus = new EventBus();
        const controller = new TickController(ownBus, [], [timers], [], []);
        ownBus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered: true, timeSincePowerChange: 0});

        vi.advanceTimersByTime(3_600_500);
        controller.setEnabled(false);

        expect(state.flightTimer).toBe(3600);
        expect(settings.getSetting('totalTime').get()).toBe(3600);
    });
});
