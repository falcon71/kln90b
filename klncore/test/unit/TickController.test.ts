import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {CalcTickable, DisplayTickable, TickController} from '../../src/TickController';
import {PowerEvent} from '../../src/PowerEvent';
import {ErrorEvent} from '../../src/ErrorEvent';
import {countAllocations, noAllocations} from '../../testing/gps/allocation';
import {stubLateTimers} from '../../testing/sim/lateTimers';

// This test moved here from the KLN 90B. The documents its comments cite (docs/architecture.md, test/README.md) are the
// KLN 90B's, in kln90b/, and so are the classes and the LVar they name (SimVarSync, KLN90BCore, L:KLN90B_Disabled).

/** What the tickables of one controller recorded */
interface Recorder {
    bus: EventBus;
    controller: TickController;
    /** The blink argument of every display tick */
    display: boolean[];
    /** The name of every calculation tickable, in the order they ran */
    calc: string[];
    /** One entry per fast tick */
    fast: number;
    /** One entry per signal tick */
    signals: number;
    errors: Error[];
}

function calcTickable(name: string, log: string[]): CalcTickable {
    return {tick: () => log.push(name)};
}

/**
 * A TickController on its own bus with recording tickables. calcNames are run in this order; a name in `throwing`
 * throws an Error from its tick (in the calculation, the display, the fast or the signal loop, whichever it is in).
 */
function controller(calcNames: string[] = ['first', 'second', 'third'], throwing: string[] = []): Recorder {
    const bus = new EventBus();
    const r: Recorder = {
        bus, controller: undefined as unknown as TickController, display: [], calc: [], fast: 0, signals: 0, errors: [],
    };
    const display: DisplayTickable[] = [
        {
            tick: (blink: boolean) => {
                if (throwing.includes('display')) throw new Error('display boom');
            },
        },
        {tick: (blink: boolean) => r.display.push(blink)},
    ];
    const calc: CalcTickable[] = calcNames.map(name => throwing.includes(name)
        ? {tick: () => {
            r.calc.push(name);
            throw new Error(`${name} boom`);
        }}
        : calcTickable(name, r.calc));
    const fast: CalcTickable[] = [
        {
            tick: () => {
                if (throwing.includes('fast')) throw new Error('fast boom');
            },
        },
        {tick: () => r.fast++},
    ];
    const signals: CalcTickable[] = [
        {
            tick: () => {
                if (throwing.includes('signal')) throw new Error('signal boom');
            },
        },
        {tick: () => r.signals++},
    ];
    r.controller = new TickController(bus, display, calc, fast, signals);
    bus.getSubscriber<ErrorEvent>().on('error').handle(e => r.errors.push(e));
    return r;
}

function power(r: Recorder, isPowered: boolean): void {
    r.bus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered, timeSincePowerChange: 0});
}

/** Empties the logs, so that the next count starts at zero */
function clear(r: Recorder): void {
    r.display.length = 0;
    r.calc.length = 0;
    r.fast = 0;
    r.signals = 0;
}

beforeEach(() => {
    // The unit stage runs in Node, which has no window; TickController starts its loops with window.setInterval
    vi.stubGlobal('window', globalThis);
    vi.useFakeTimers();
    // The controller logs "starting ticks" and "ending ticks"
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

// docs/architecture.md, Core 2 (Tick loops), and the class doc of TickController: the display is redrawn at 4 Hz with
// blink true one tick in four, the calculations run at 1 Hz in the order of the list, the fast task at 10 Hz (#643), the
// analog signal outputs at 16 Hz, and the loops run only while the unit is powered and enabled. The literals are those rates times the elapsed
// time.
// The 16 Hz loop fires every 62 ms under the fake timers (test/README.md section 6), which gives 16 per second for the
// first seconds; the counts below stay within the first two seconds.
describe('TickController loops (spec, docs/architecture.md Core 2)', () => {
    it('runs nothing before the unit is powered', () => {
        const r = controller();

        vi.advanceTimersByTime(5000);

        expect(r.display).toEqual([]);
        expect(r.calc).toEqual([]);
        expect(r.fast).toBe(0);
        expect(r.signals).toBe(0);
    });

    it('runs the display at 4 Hz, the calculations at 1 Hz, the fast task at 10 Hz and the signals at 16 Hz once powered', () => {
        const r = controller();
        power(r, true);

        vi.advanceTimersByTime(2000);

        expect(r.display.length).toBe(8);
        expect(r.calc).toEqual(['first', 'second', 'third', 'first', 'second', 'third']);
        expect(r.fast).toBe(20);
        expect(r.signals).toBe(32);
    });

    it('passes blink true on exactly one display tick in four', () => {
        const r = controller();
        power(r, true);

        vi.advanceTimersByTime(3000);

        expect(r.display.length).toBe(12);
        const blinking = r.display.flatMap((blink, i) => blink ? [i] : []);
        expect(blinking.length).toBe(3);
        expect(blinking[1] - blinking[0]).toBe(4);
        expect(blinking[2] - blinking[1]).toBe(4);
    });

    it('stops every loop at power-off and resumes at the same rates at the next power-on', () => {
        const r = controller();
        power(r, true);
        vi.advanceTimersByTime(1000);

        power(r, false);
        clear(r);
        vi.advanceTimersByTime(5000);
        expect(r.display).toEqual([]);
        expect(r.calc).toEqual([]);
        expect(r.fast).toBe(0);
        expect(r.signals).toBe(0);

        power(r, true);
        vi.advanceTimersByTime(1000);
        expect(r.display.length).toBe(4);
        expect(r.calc).toEqual(['first', 'second', 'third']);
        expect(r.fast).toBe(10);
        expect(r.signals).toBe(16);
    });

    // The hot swap: SimVarSync calls setEnabled(false) while L:KLN90B_Disabled is set (docs/architecture.md, Core 1)
    it('stops every loop while disabled and resumes at the same rates when enabled again', () => {
        const r = controller();
        power(r, true);
        vi.advanceTimersByTime(1000);

        r.controller.setEnabled(false);
        clear(r);
        vi.advanceTimersByTime(5000);
        expect(r.display).toEqual([]);
        expect(r.calc).toEqual([]);
        expect(r.fast).toBe(0);
        expect(r.signals).toBe(0);

        r.controller.setEnabled(true);
        vi.advanceTimersByTime(1000);
        expect(r.display.length).toBe(4);
        expect(r.calc).toEqual(['first', 'second', 'third']);
        expect(r.fast).toBe(10);
        expect(r.signals).toBe(16);
    });

    // The TickController half of the #24 guard: SimVarSync passes on only changes of L:KLN90B_Disabled, and setEnabled
    // ignores a repeated value on its own, so a second start cannot double the loops
    it('keeps the rates when it is enabled again while it already runs', () => {
        const r = controller();
        power(r, true);

        r.controller.setEnabled(true);
        vi.advanceTimersByTime(1000);

        expect(r.display.length).toBe(4);
        expect(r.calc).toEqual(['first', 'second', 'third']);
        expect(r.fast).toBe(10);
        expect(r.signals).toBe(16);
    });

    it('stays stopped when powered on while disabled, and starts once enabled', () => {
        const r = controller();
        r.controller.setEnabled(false);

        power(r, true);
        vi.advanceTimersByTime(2000);
        expect(r.calc).toEqual([]);

        r.controller.setEnabled(true);
        vi.advanceTimersByTime(1000);
        expect(r.display.length).toBe(4);
        expect(r.calc).toEqual(['first', 'second', 'third']);
        expect(r.fast).toBe(10);
        expect(r.signals).toBe(16);
    });
});

// KLN90BCore builds the controller early, for the display ticks of the Turn-On page during the boot, and appends the
// calculations when the services exist (#416)
describe('TickController.addCalculations (#416)', () => {
    it('runs calculations added after construction, in order, from the next tick (#416)', () => {
        const bus = new EventBus();
        const log: string[] = [];
        const tickController = new TickController(bus, [], [], [], []);
        bus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered: true, timeSincePowerChange: 0});

        tickController.tickCalc();
        tickController.tickFast();
        tickController.tickSignals();
        expect(log).toEqual([]);

        tickController.addCalculations([calcTickable('a', log), calcTickable('b', log)], [calcTickable('f', log), calcTickable('g', log)], [calcTickable('s', log)]);
        tickController.tickCalc();
        expect(log).toEqual(['a', 'b']);
        tickController.tickFast();
        expect(log).toEqual(['a', 'b', 'f', 'g']);
        tickController.tickSignals();
        expect(log).toEqual(['a', 'b', 'f', 'g', 's']);
    });

    // #609: a unit that is disabled at its load is powered on, engine running, before its calculations exist. They missed
    // the stop, so they are told of it when they are added: the receiver carries its clock over the time from there on
    it('tells calculations added while the unit is disabled that the ticks stand (#609)', () => {
        const bus = new EventBus();
        const tickController = new TickController(bus, [], [], [], []);
        tickController.setEnabled(false);
        bus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered: true, timeSincePowerChange: 0});
        const stopped: string[] = [];
        const measuring = {tick: () => undefined, onTicksStopped: () => stopped.push('measuring')};

        tickController.addCalculations([calcTickable('plain', []), measuring], [], []);

        expect(stopped).toEqual(['measuring']);
    });

    it('does not tell calculations added while the unit is enabled of a stop (#609)', () => {
        const bus = new EventBus();
        const tickController = new TickController(bus, [], [], [], []);
        bus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered: true, timeSincePowerChange: 0});
        const onTicksStopped = vi.fn();

        tickController.addCalculations([{tick: () => undefined, onTicksStopped}], [], []);

        expect(onTicksStopped).not.toHaveBeenCalled();
    });
});

// #643: Coherent GT fires a timer of 100 ms late and counts the next 100 ms from there: every 114 ms at 60 fps, 133 at 30 and 147 at 20 (read in the
// sim, 2026-12-30). The tickables take a run for 0.1 s, so the loop makes up for the runs that are due
describe('TickController, the fast loop on a late timer (#643)', () => {
    /** From here on a timer of 100 ms fires every `ms`; the others keep their time */
    function fastTimerEvery(ms: number): void {
        vi.stubGlobal('window', {
            setInterval: (handler: () => void, delay: number) => setInterval(handler, delay === 100 ? ms : delay),
            clearInterval: (id: ReturnType<typeof setInterval>) => clearInterval(id),
            setTimeout: (handler: () => void, delay: number) => setTimeout(handler, delay),
            clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
        });
    }

    /** The runs of the next timer that fires, `ms` later */
    function runsAfter(r: Recorder, ms: number): number {
        const before = r.fast;
        vi.advanceTimersByTime(ms);
        return r.fast - before;
    }

    it.each([114, 133, 147])('gives ten runs a second with a timer that fires every %d ms', ms => {
        fastTimerEvery(ms);
        const r = controller();
        power(r, true);

        const seconds: number[] = [];
        for (let s = 0; s < 10; s++) {
            seconds.push(runsAfter(r, 1000));
        }

        expect(Math.abs(r.fast - 100)).toBeLessThanOrEqual(1);
        // The last fire of a second lies up to a period before its end: at 147 ms the first second has 8 runs, up to 882 ms
        for (const runs of seconds) {
            expect(Math.abs(runs - 10)).toBeLessThanOrEqual(2);
        }
    });

    it('keeps the remainder: with 133 ms a second run every third time, and no more than two at once', () => {
        fastTimerEvery(133);
        const r = controller();
        power(r, true);

        // 1.33, 2.66, 3.99, 5.32, 6.65, 7.98 and 9.31 runs are due in all
        expect([1, 2, 3, 4, 5, 6, 7].map(() => runsAfter(r, 133))).toEqual([1, 1, 1, 2, 1, 1, 2]);
    });

    it('runs the whole list for each run that is due, in order', () => {
        const bus = new EventBus();
        const log: string[] = [];
        const tickController = new TickController(bus, [], [], [calcTickable('a', log), calcTickable('b', log)], []);
        bus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered: true, timeSincePowerChange: 0});

        vi.setSystemTime(Date.now() + 100); // The first fire finds 200 ms gone
        vi.advanceTimersByTime(100);

        expect(tickController).toBeDefined();
        expect(log).toEqual(['a', 'b', 'a', 'b']);
    });

    it('gives exactly one run a fire on the exact timer', () => {
        const r = controller();
        power(r, true);
        for (let i = 0; i < 100; i++) {
            expect(runsAfter(r, 100)).toBe(1);
        }
    });

    it('gives five runs after the sim stalled for 3 s, and the next fire is normal again', () => {
        const r = controller();
        power(r, true);
        vi.advanceTimersByTime(1000);
        vi.setSystemTime(Date.now() + 2900);

        expect(runsAfter(r, 100)).toBe(5);
        expect([1, 2, 3].map(() => runsAfter(r, 100))).toEqual([1, 1, 1]);
    });

    // The timer comes at 100 ms, the clock says 99 and then 200 since the start
    it('keeps the count at a fire with nothing due', () => {
        const r = controller();
        power(r, true);
        vi.setSystemTime(Date.now() - 1);

        expect(runsAfter(r, 100)).toBe(0);
        vi.setSystemTime(Date.now() + 1);
        expect(runsAfter(r, 100)).toBe(2);
    });

    // 29.5 runs are due after the stall. Five run, 24 are dropped, and the half is still there: with the next 50 ms it makes one run
    it('keeps the remainder over a stall whose surplus is dropped', () => {
        const r = controller();
        power(r, true);
        vi.setSystemTime(Date.now() + 2850);

        expect(runsAfter(r, 100)).toBe(5);
        vi.setSystemTime(Date.now() - 50);
        expect([1, 2, 3].map(() => runsAfter(r, 100))).toEqual([1, 1, 1]);
    });

    it('gives five runs for exactly five that are due, and drops none', () => {
        const r = controller();
        power(r, true);
        vi.setSystemTime(Date.now() + 400);

        expect(runsAfter(r, 100)).toBe(5);
        expect(runsAfter(r, 100)).toBe(1);
    });

    it('counts a clock that is set back as nothing due, and goes on from there', () => {
        const r = controller();
        power(r, true);
        vi.advanceTimersByTime(1000);
        vi.setSystemTime(Date.now() - 3_600_000);

        expect(runsAfter(r, 100)).toBe(0);
        expect([1, 2, 3].map(() => runsAfter(r, 100))).toEqual([1, 1, 1]);
    });

    it.each<[string, (r: Recorder, on: boolean) => void]>([
        ['a power-off', power],
        ['a hot swap', (r, on) => r.controller.setEnabled(on)],
    ])('starts to count again after %s of a minute', (_name, set) => {
        const r = controller();
        power(r, true);
        vi.advanceTimersByTime(1050);
        set(r, false);
        vi.advanceTimersByTime(60_000);
        set(r, true);

        expect(runsAfter(r, 100)).toBe(1);
        expect(runsAfter(r, 100)).toBe(1);
    });
});

// #704: the timer of the calculations comes late too, every 1009 ms at 60 fps, 1017 at 30 and 1026 at 20 (read in the sim, 2026-12-30). The
// timers and the clock take a calculation for one second, so the loop must not put the lateness of one onto the next
describe('TickController, the calculations on a late timer (#704)', () => {
    /** The times of the calculations from now on, in ms */
    function calcTimes(): {r: Recorder, times: number[]} {
        const r = controller([]);
        const start = Date.now();
        const times: number[] = [];
        r.controller.addCalculations([{tick: () => times.push(Date.now() - start)}], [], []);
        return {r, times};
    }

    it.each([9, 17, 26])('gives 3600 calculations an hour with a timer that comes %d ms late', late => {
        stubLateTimers(late);
        const {r, times} = calcTimes();
        power(r, true);

        vi.advanceTimersByTime(3_600_000 + late);

        expect(times.length).toBe(3600);
        expect(times.slice(0, 3)).toEqual([1000 + late, 2000 + late, 3000 + late]);
        expect(times[3599]).toBe(3_600_000 + late);
    });

    it('makes up for a calculation that came 0.7 s late with a shorter wait, and drops none', () => {
        const {r, times} = calcTimes();
        power(r, true);
        vi.advanceTimersByTime(500);
        vi.setSystemTime(Date.now() + 700); // The timer comes at 1700
        vi.advanceTimersByTime(2800);

        expect(times).toEqual([1700, 2200, 3000, 4000]);
    });

    // Without the least gap the one of 2000 would come 3 ms after it, in the same frame of the sim
    it('keeps half a second between two calculations when one comes right before the next is due', () => {
        const {r, times} = calcTimes();
        power(r, true);
        vi.advanceTimersByTime(500);
        vi.setSystemTime(Date.now() + 997); // The timer comes at 1997
        vi.advanceTimersByTime(2600);

        expect(times).toEqual([1997, 2497, 3000, 4000]);
    });

    it('waits no longer than usual after a calculation that is up to half a second late', () => {
        const {r, times} = calcTimes();
        power(r, true);
        vi.advanceTimersByTime(500);
        vi.setSystemTime(Date.now() + 400); // The timer comes at 1400
        vi.advanceTimersByTime(2200);

        expect(times).toEqual([1400, 2000, 3000]);
    });

    // One calculation after a stall and no burst: each would work with the same position, and the sim waits for them all
    it('drops what a stall of seconds missed, and keeps the beat', () => {
        const {r, times} = calcTimes();
        power(r, true);
        vi.advanceTimersByTime(500);
        vi.setSystemTime(Date.now() + 4700); // The timer comes at 5700; 2000 to 5000 are missed
        vi.advanceTimersByTime(2800);

        expect(times).toEqual([5700, 6200, 7000, 8000]);
    });

    it('goes on a second later after the clock was set back', () => {
        const r = controller(['calc']);
        power(r, true);
        vi.advanceTimersByTime(1500);
        clear(r);
        vi.setSystemTime(Date.now() - 3_600_000);

        vi.advanceTimersByTime(500);
        expect(r.calc.length).toBe(1);
        vi.advanceTimersByTime(3000);
        expect(r.calc.length).toBe(4);
    });

    it('starts a new beat at a power-on', () => {
        const {r, times} = calcTimes();
        power(r, true);
        vi.advanceTimersByTime(1000);
        power(r, false);
        vi.advanceTimersByTime(300);
        power(r, true);
        vi.advanceTimersByTime(3000);

        expect(times).toEqual([1000, 2300, 3300, 4300]);
    });

    it('goes on after a calculation that takes the power away and one that gives it back, with one loop', () => {
        const r = controller(['calc']);
        r.controller.addCalculations([{tick: () => {
            if (r.calc.length === 2) {
                power(r, false);
            }
        }}], [], []);
        power(r, true);

        vi.advanceTimersByTime(5000);
        expect(r.calc.length).toBe(2);

        power(r, true);
        vi.advanceTimersByTime(3000);
        expect(r.calc.length).toBe(5);
    });
});

// #643: the sim's frame time pays for ten of these a second (the root CLAUDE.md)
it('tickFast allocates nothing itself (#643)', () => {
    let runs = 0;
    const tickable = {tick: () => {
        runs++;
    }};
    const tickController = new TickController(new EventBus(), [], [], [tickable, tickable], []);

    const {counts} = countAllocations(() => tickController.tickFast());

    expect(runs).toBe(2);
    expect(counts).toEqual(noAllocations());
});

it('the timer of the fast loop allocates nothing either, with a run to make up for (#643)', () => {
    let fire: () => void = () => undefined;
    vi.stubGlobal('window', {
        setInterval: (handler: () => void, delay: number) => {
            if (delay === 100) fire = handler;
            return 1;
        },
        clearInterval: () => undefined,
        setTimeout: () => 1,
        clearTimeout: () => undefined,
    });
    const r = controller();
    power(r, true);
    vi.setSystemTime(Date.now() + 200);

    const {counts} = countAllocations(() => fire());

    expect(r.fast).toBe(2);
    expect(counts).toEqual(noAllocations());
});

// docs/architecture.md, Core 2: each tickable is wrapped in try/catch, which logs the error and publishes it on the
// error topic (the error page shows it). The wrapping is per tickable, so the others of the same tick still run.
describe('TickController exceptions (spec, docs/architecture.md Core 2)', () => {
    it('publishes and logs a calculation tickable that throws, and still runs the ones after it', () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const r = controller(['first', 'second', 'third'], ['second']);
        power(r, true);

        vi.advanceTimersByTime(1000);

        expect(r.calc).toEqual(['first', 'second', 'third']);
        expect(r.errors.map(e => e.message)).toEqual(['second boom']);
        expect(consoleError).toHaveBeenCalledTimes(1);
        expect((consoleError.mock.calls[0][0] as Error).message).toBe('second boom');
    });

    it('publishes and logs a display tickable that throws, and still runs the ones after it', () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const r = controller(['first'], ['display']);
        power(r, true);

        vi.advanceTimersByTime(250);

        expect(r.display.length).toBe(1);
        expect(r.errors.map(e => e.message)).toEqual(['display boom']);
        expect((consoleError.mock.calls[0][0] as Error).message).toBe('display boom');
    });

    it('publishes and logs a fast tickable that throws, and still runs the ones after it', () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const r = controller(['first'], ['fast']);
        power(r, true);

        vi.advanceTimersByTime(100);

        expect(r.fast).toBe(1);
        expect(r.errors.map(e => e.message)).toEqual(['fast boom']);
        expect((consoleError.mock.calls[0][0] as Error).message).toBe('fast boom');
    });

    it('publishes and logs a signal tickable that throws, and still runs the ones after it', () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const r = controller(['first'], ['signal']);
        power(r, true);

        vi.advanceTimersByTime(62);

        expect(r.signals).toBe(1);
        expect(r.errors.map(e => e.message)).toEqual(['signal boom']);
        expect((consoleError.mock.calls[0][0] as Error).message).toBe('signal boom');
    });
});
