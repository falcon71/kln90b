import {afterEach, describe, expect, it, vi} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {fakeNav} from '@klncore/testing/nav/fakeNav';
import {NavGps} from '@klncore/data/navdata/NavSensors';
import {TimeStamp} from '@klncore/data/Time';
import {FlightTimer, FlightTimerState, freshFlightTimer} from '../../src/data/FlightTimer';
import {Clock} from '../../src/data/Clock';
import {VolatileMemory} from '../../src/data/VolatileMemory';
import {NavState} from '@klncore/data/NavState';
import {TickController} from '@klncore/TickController';
import {PowerEvent} from '@klncore/PowerEvent';
import {stubLateTimers} from '@klncore/testing/sim/lateTimers';

/** A memory over a navigation state, with FPL 0 its only plan */
function memoryOver(nav: NavState): VolatileMemory {
    return new VolatileMemory(nav, [nav.activeWaypoint.fpl0]);
}

/*
 * The flight timer of NAV 3 (KLN 89 3-40: the departure is the time the groundspeed first exceeded 30 kt; the KLN 89
 * trainer, 2026-12-06: the flight time stood still at 0 kt and went on at 60 kt with the departure kept; design of
 * session 8b, section 9). 3-40 takes the departure from a valid groundspeed, so one without a fix does not count.
 */

const START = Date.UTC(2026, 11, 6, 22, 22, 0);

interface Rig {
    state: FlightTimerState;
    timer: FlightTimer;
    gps: { groundspeed: number, valid: boolean };
    /** One calculation tick, the clock one second on */
    tick(): void;
}

function rig(): Rig {
    const gps = {groundspeed: 0, valid: true};
    //One time object stepped in place, the worst a clock could do: the timer must keep a copy
    const time = TimeStamp.create(START);
    const clock: Clock = {
        now: () => time,
        set: utc => time.setTimestamp(utc.getTimestamp()),
    };
    const navGps = {
        get groundspeed() {
            return gps.groundspeed;
        },
        isValid: () => gps.valid,
    } as unknown as NavGps;
    const state = freshFlightTimer();
    const timer = new FlightTimer(navGps, clock, state);
    return {
        state, timer, gps,
        tick(): void {
            timer.tick();
            time.setTimestamp(time.getTimestamp() + 1000);
        },
    };
}

describe('FlightTimer (KLN 89 3-40; the trainer, 2026-12-06)', () => {
    it('at 30 kt nothing: neither a departure nor a second', () => {
        const r = rig();
        r.gps.groundspeed = 30;
        r.tick();
        r.tick();
        expect(r.state).toEqual({departure: null, flightSeconds: 0});
    });

    it('at 31 kt the departure is the time of that tick and one second counts', () => {
        const r = rig();
        r.tick();
        r.tick();
        r.gps.groundspeed = 31;
        r.tick();
        expect(r.state.departure?.getTimestamp()).toBe(START + 2000);
        expect(r.state.flightSeconds).toBe(1);
        r.tick();
        expect(r.state.departure?.getTimestamp()).toBe(START + 2000);
        expect(r.state.flightSeconds).toBe(2);
    });

    it('at 0 kt afterwards no second counts and the departure stays; at 31 kt again the count goes on', () => {
        const r = rig();
        r.gps.groundspeed = 31;
        r.tick();
        r.tick();
        r.gps.groundspeed = 0;
        r.tick();
        r.tick();
        r.tick();
        expect(r.state.departure?.getTimestamp()).toBe(START);
        expect(r.state.flightSeconds).toBe(2);
        r.gps.groundspeed = 31;
        r.tick();
        expect(r.state.departure?.getTimestamp()).toBe(START);
        expect(r.state.flightSeconds).toBe(3);
    });

    it('without a fix nothing counts, whatever the groundspeed (3-40: a valid groundspeed only)', () => {
        const r = rig();
        r.gps.valid = false;
        r.gps.groundspeed = 120;
        r.tick();
        expect(r.state).toEqual({departure: null, flightSeconds: 0});
        r.gps.valid = true;
        r.tick();
        expect(r.state.departure?.getTimestamp()).toBe(START + 1000);
        expect(r.state.flightSeconds).toBe(1);
        r.gps.valid = false;
        r.tick();
        expect(r.state.flightSeconds).toBe(1);
    });

    it('a power-on forgets both, in the same object (design of session 8b, section 9)', () => {
        const memory = memoryOver(fakeNav({lat: 47, lon: 8, groundspeed: 0, trackTrue: 0}).state);
        const state = memory.flightTimer;
        state.departure = TimeStamp.create(START);
        state.flightSeconds = 600;
        memory.reset({isPowered: true, timeSincePowerChange: 0});
        expect(memory.flightTimer).toBe(state);
        expect(state).toEqual({departure: null, flightSeconds: 0});
    });
});

// #704: the sim fires the timer of the calculations late, every 1017 ms at 30 fps (read in the sim, 2026-12-30)
describe('an hour on the late timers of the sim (#704)', () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('is an hour on the flight timer', () => {
        vi.useFakeTimers();
        stubLateTimers(17);
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const r = rig();
        r.gps.groundspeed = 120;
        const bus = new EventBus();
        const controller = new TickController(bus, [], [r.timer], [], []);
        bus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered: true, timeSincePowerChange: 0});

        vi.advanceTimersByTime(3_600_500);
        controller.setEnabled(false);

        expect(r.state.flightSeconds).toBe(3600);
    });
});
