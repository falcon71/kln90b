import {EventBus, NodeReference} from "@microsoft/msfs-sdk";
import {PowerEvent, PowerEventData} from "./PowerEvent";
import {ErrorEvent} from "./ErrorEvent";

export const TICK_TIME_DISPLAY = 250;
export const TICK_TIME_CALC = 1000;
export const TICK_TIME_FAST = 100;
export const TICK_TIME_SIGNALS = 1000 / 16;

/** The most runs of the fast task at once. What is due beyond that, after the sim stalled, is dropped, so that no burst follows a stall */
const MAX_FAST_RUNS = 5;

/** The least time between two calculations in ms. After a late one the next would else follow at once, in the same frame of the sim (#704) */
const MIN_CALC_GAP = 500;


export interface DisplayTickable {
    tick(blink: boolean): void;

}

export interface CalcTickable {
    tick(): void;

    /** Called when the loops stop (power off, hot-swap disable), for a tickable that measures the time between ticks */
    onTicksStopped?(): void;

}

/**
 * The CRT timing and the video named below are evidence of the KLN 90B. For the KLN 89 the calculation rate is known: the
 * trainer's program, which comes from the unit's software, starts the task with the distance, the DTK, the sequencing and the alert every
 * 1024 ticks of 1/1024 s (2026-12-28, docs/kln89-trainer-record.md). The display rate of the KLN 89 is an assumption.
 *
 * The fast task carries the cross track forward between two calculations (#643, FastNavigation). What is known of it:
 * - KLN 89: read in the trainer's program and flown there (2026-12-29, docs/kln89-trainer-record.md). It runs every 0.1 s and is the unit's
 *   own code.
 * - KLN 90B: only hints, and nothing against it. The filter of its needle was made faster than the KLN 90A's (SignalOutputFilter), the
 *   KLN 89's program goes back to its time, and that program works out a bank command the KLN 89 has no output for. It has the task so that
 *   both units stay alike (the maintainer, 2026-12-29).
 *
 * Coherent GT fires a timer late, with the sim's frames, and counts the next period from there. Read in the sim on 2026-12-30: at 60, 30 and 20 fps
 * the timer of 100 ms came every 114, 133 and 147 ms (the median) and the one of 1000 ms every 1.01, 1.02 and 1.03 s. The fast task takes every
 * run for 0.1 s, so its loop makes up for the runs that are due (onFastTimer). The timers and the clock take every calculation for 1 s, so the
 * calculations keep to a beat of the clock (onCalcTimer, #704). Both count real time, also under time acceleration.
 *
 * The KLN 90B is an old and slow device. The display lags visibly and calculations are slow. This class drives
 * the internal tick.
 * In the real unit, the display is a CRT screen and line by line would be refreshed. We however simply redraw it at a
 * rate of 4 hz. See maintenance manual page 43 for details (Figure 9, CRT Controller Timine Characteristics).
 * This imposes the rule, that DOM manipulationss are only ever allowed within a tick, not when
 * a state changes are the user interacts with the device!
 *
 * The calculation rate seems to be one second. Observe the DIS field at 35:15:
 * https://youtu.be/zWsMxpqo5v4?si=nlakArKashayZBhh&t=2115
 * The aircraft takes 0.78sec for 0.1NM and the display skips a digit every now and then. Since the refresh rate of the
 * screen is higher, it appears that the calculations are done once per second. The video is the only direct evidence of the KLN 90B.
 * The "1 Hz repetition rate" in the notes of the main module schematic (maintenance manual page 2105, PDF page 189) is
 * not about the software: those notes rate the protected traces for test pulses (lightning transients), repeated once
 * per second.
 */
export class TickController {

    private blink = 0;
    private displayIntervallID: number = 0;
    private calcTimeoutID: number = 0;
    private fastIntervallID: number = 0;
    private signalsIntervallID: number = 0;
    /** Up to when the runs of the fast task have been given, in ms of the clock */
    private fastTime = 0;
    /** When the next calculation is due, in ms of the clock */
    private calcDue = 0;

    private isEnabled = true;
    private isPowered = false;

    /**
     *
     * @param bus
     * @param displayTickables The display runs at 4hz
     * @param calcTickables Sensonrs and calculations run at 1hz
     * @param fastTickables What the software moves on between two calculations runs at 10hz (see FastNavigation), on average over the clock. They
     * allocate nothing and read no SimVar
     * @param signalTickables Analog filtered signals by circuitry, like the deviation bar signal (see SignalOutputFilter)
     */
    constructor(private readonly bus: EventBus, private readonly displayTickables: DisplayTickable[], private readonly calcTickables: CalcTickable[], private readonly fastTickables: CalcTickable[], private readonly signalTickables: CalcTickable[]) {

        bus.getSubscriber<PowerEvent>().on("powerEvent").handle(this.handlePowerChange.bind(this));
    }

    /**
     * Appends calculations to the lists the running loops iterate; they run from the next tick, after the ones already
     * in the lists. The display loop is built early so that the Turn-On page's self-test runs during the boot, while the
     * services the calculations need are still being built (#416).
     *
     * A unit that is disabled for hot swapping since its load may have been powered on before (#609). Its calculations
     * missed the stop, so they are told of it here, as if the unit had been disabled now.
     */
    public addCalculations(calcTickables: CalcTickable[], fastTickables: CalcTickable[], signalTickables: CalcTickable[]): void {
        this.calcTickables.push(...calcTickables);
        this.fastTickables.push(...fastTickables);
        this.signalTickables.push(...signalTickables);
        if (!this.isEnabled) {
            for (const tickable of calcTickables) {
                tickable.onTicksStopped?.();
            }
        }
    }

    public static checkRef(...refs: NodeReference<any>[]): boolean {
        return refs.every(ref => ref.getOrDefault() !== null);
    }

    public tickDisplay(): void {
        this.blink = (this.blink + 1) % 4;
        const blink = this.blink == 0;
        for (const tickable of this.displayTickables) {
            try {
                tickable.tick(blink);
            } catch (e) {
                console.error(e);
                if (e instanceof Error) {
                    this.bus.getPublisher<ErrorEvent>().pub("error", e);
                }
            }
        }
    }

    public tickCalc(): void {
        for (const tickable of this.calcTickables) {
            try {
                //#95: an async tick (NearestList) returns a promise; its rejection must reach the error page too
                const result: unknown = tickable.tick();
                if (result instanceof Promise) {
                    result.catch(this.handleError.bind(this));
                }
            } catch (e) {
                this.handleError(e);
            }
        }
    }

    private handleError(e: unknown): void {
        console.error(e);
        if (e instanceof Error) {
            this.bus.getPublisher<ErrorEvent>().pub("error", e);
        }
    }

    /**
     * The timer of the calculations: it sets itself again for the next full second since the start of the loops, not for a second from now, so
     * that a late calculation does not put off the ones after it and there are 3600 in an hour (#704). The seconds a stall of the sim swallowed
     * whole are dropped: each of them would calculate with the same position. A calculation that is due within half a second of a late one waits until
     * then, and the one after it is on the beat again. A clock that was set back starts the beat anew
     */
    private onCalcTimer(): void {
        const now = Date.now();
        if (now < this.calcDue - TICK_TIME_CALC) {
            this.calcDue = now;
        }
        const missed = Math.max(0, Math.floor((now - this.calcDue) / TICK_TIME_CALC));
        this.calcDue += (missed + 1) * TICK_TIME_CALC;
        this.calcTimeoutID = window.setTimeout(this.onCalcTimer.bind(this), Math.max(MIN_CALC_GAP, this.calcDue - now)); //Before the calculations, which may stop the loops
        this.tickCalc();
    }

    /**
     * The timer of the fast loop: as many runs as are due by the clock, because it comes every 114 to 147 ms (the class comment). The rest of a
     * period is kept for the next time, so there are ten runs a second. A clock that was set back starts the count anew
     */
    private onFastTimer(): void {
        const now = Date.now();
        const due = Math.floor((now - this.fastTime) / TICK_TIME_FAST);
        if (due < 0) {
            this.fastTime = now;
            return;
        }
        this.fastTime += due * TICK_TIME_FAST;
        for (let run = 0; run < due && run < MAX_FAST_RUNS; run++) {
            this.tickFast();
        }
    }

    /** One run of the fast task, 0.1 s */
    public tickFast(): void {
        for (let i = 0; i < this.fastTickables.length; i++) { //Without the iterator of a for-of, which would be allocated in every run
            try {
                this.fastTickables[i].tick();
            } catch (e) {
                this.handleError(e);
            }
        }
    }

    public tickSignals(): void {
        for (const tickable of this.signalTickables) {
            try {
                tickable.tick();
            } catch (e) {
                console.error(e);
                if (e instanceof Error) {
                    this.bus.getPublisher<ErrorEvent>().pub("error", e);
                }
            }
        }
    }


    public setEnabled(enabled: boolean): void {
        if (this.isEnabled === enabled) {
            return;
        }

        this.isEnabled = enabled;
        this.setupLoops();
    }

    private handlePowerChange(evt: PowerEventData): void {
        this.isPowered = evt.isPowered;
        this.setupLoops();
    }

    private setupLoops() {
        if (this.isPowered && this.isEnabled) {
            console.log("starting ticks");
            this.displayIntervallID = window.setInterval(this.tickDisplay.bind(this), TICK_TIME_DISPLAY);
            this.calcDue = Date.now() + TICK_TIME_CALC;
            this.calcTimeoutID = window.setTimeout(this.onCalcTimer.bind(this), TICK_TIME_CALC);
            this.fastTime = Date.now();
            this.fastIntervallID = window.setInterval(this.onFastTimer.bind(this), TICK_TIME_FAST);
            this.signalsIntervallID = window.setInterval(this.tickSignals.bind(this), TICK_TIME_SIGNALS);
        } else {
            console.log("ending ticks");
            for (const tickable of this.calcTickables) {
                tickable.onTicksStopped?.();
            }
            window.clearInterval(this.displayIntervallID);
            window.clearTimeout(this.calcTimeoutID);
            window.clearInterval(this.fastIntervallID);
            window.clearInterval(this.signalsIntervallID);
        }
    }

}