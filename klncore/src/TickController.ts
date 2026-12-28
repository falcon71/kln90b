import {EventBus, NodeReference} from "@microsoft/msfs-sdk";
import {PowerEvent, PowerEventData} from "./PowerEvent";
import {ErrorEvent} from "./ErrorEvent";

export const TICK_TIME_DISPLAY = 250;
export const TICK_TIME_CALC = 1000;
export const TICK_TIME_SIGNALS = 1000 / 16;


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
 * 1024 ticks of 1/1024 s (2026-12-28, docs/kln89-trainer-record.md). A faster task there carries the XTK forward about 10 times a
 * second, which is not modeled: where it goes is open (#643). The display rate of the KLN 89 is an assumption.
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
 * per second. The D-bar filter (see SignalOutputFilter) fits a slow update rate, but does not prove it either: its time
 * constant of 0.24 s rounds off 1 Hz steps without hiding them.
 */
export class TickController {

    private blink = 0;
    private displayIntervallID: number = 0;
    private calcIntervallID: number = 0;
    private signalsIntervallID: number = 0;

    private isEnabled = true;
    private isPowered = false;

    /**
     *
     * @param bus
     * @param displayTickables The display runs at 4hz
     * @param calcTickables Sensonrs and calculations run at 1hz
     * @param signalTickables Analog filtered signals by circuitry, like the deviation bar signal (see SignalOutputFilter)
     */
    constructor(private readonly bus: EventBus, private readonly displayTickables: DisplayTickable[], private readonly calcTickables: CalcTickable[], private readonly signalTickables: CalcTickable[]) {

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
    public addCalculations(calcTickables: CalcTickable[], signalTickables: CalcTickable[]): void {
        this.calcTickables.push(...calcTickables);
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
            this.calcIntervallID = window.setInterval(this.tickCalc.bind(this), TICK_TIME_CALC);
            this.signalsIntervallID = window.setInterval(this.tickSignals.bind(this), TICK_TIME_SIGNALS);
        } else {
            console.log("ending ticks");
            for (const tickable of this.calcTickables) {
                tickable.onTicksStopped?.();
            }
            window.clearInterval(this.displayIntervallID);
            window.clearInterval(this.calcIntervallID);
            window.clearInterval(this.signalsIntervallID);
        }
    }

}