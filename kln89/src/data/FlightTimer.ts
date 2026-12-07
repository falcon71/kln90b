import {CalcTickable, TICK_TIME_CALC} from "@klncore/TickController";
import {NavGps} from "@klncore/data/navdata/NavSensors";
import {Knots, Seconds} from "@klncore/data/Units";
import {TimeStamp} from "@klncore/data/Time";
import {Clock} from "./Clock";

/** 3-40: the flight timer runs while the groundspeed is more than this */
const MIN_GROUNDSPEED: Knots = 30;

/** What NAV 3 shows of the flight: kept in the volatile memory, forgotten at every power-on (design of session 8b, section 9) */
export interface FlightTimerState {
    /** The time, in UTC, of the first calculation tick with a valid groundspeed above 30 kt; null before it */
    departure: TimeStamp | null;
    /** The time of the calculation ticks with a valid groundspeed above 30 kt */
    flightSeconds: Seconds;
}

/** The state before the first departure, also after a power-on */
export function freshFlightTimer(): FlightTimerState {
    return {departure: null, flightSeconds: 0};
}

/**
 * The departure time and the flight time of NAV 3 (KLN 89 3-40; design of session 8b, section 9). A calculation tickable:
 * each tick on which the receiver has a fix and a groundspeed of more than 30 kt counts one tick's time, and the first
 * such tick after a power-on sets the departure to the clock's time. At a lower groundspeed the flight time stands and
 * the departure stays; it counts on when the groundspeed is above 30 kt again (the KLN 89 trainer, 2026-12-06: it stood
 * still for three minutes at 0 kt and went on at 60 kt with the departure kept). A groundspeed counts only with a fix:
 * 3-40 takes the departure from a valid groundspeed. That the receiver keeps its last groundspeed without a fix, which
 * this check must therefore exclude, is a call of the design (the KLN 90B's 4-13 lets its timer run on after a flag).
 *
 * The KLN 90B's `Timers` is not this class: it carries SET 4's choice of the timer's start and STA 4's total time,
 * which the KLN 89 does not have
 */
export class FlightTimer implements CalcTickable {

    constructor(private readonly gps: NavGps, private readonly clock: Clock, private readonly state: FlightTimerState) {
    }

    public tick(): void {
        if (!this.gps.isValid() || this.gps.groundspeed <= MIN_GROUNDSPEED) {
            return;
        }
        if (this.state.departure === null) {
            //A copy: a clock may step the object it hands out in place
            this.state.departure = TimeStamp.create(this.clock.now().getTimestamp());
        }
        this.state.flightSeconds += TICK_TIME_CALC / 1000;
    }
}
