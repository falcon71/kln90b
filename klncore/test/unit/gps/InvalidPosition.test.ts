import {afterEach, describe, expect, it, vi} from 'vitest';
import {bootReceiver, BootedReceiver} from '../../../testing/gps/receiverBoot';
import {coreSimEnv} from '../../../testing/sim/install';
import {UserMemoryLostEvent} from '../../../src/PowerEvent';
import {ExactMeasurement} from '../../../src/gps/GpsMeasurement';

/*
 * #708: what the sim gives for the position and the time may be no number, for a while (`undefined` was seen on 2026-12-30 after the
 * debugger was closed). The receiver holds what it has, and goes on when the values are back.
 */

const BERLIN = {lat: 52, lon: 13};
const VALUES: [string, unknown][] = [['undefined', undefined], ['null', null], ['NaN', NaN], ['Infinity', Infinity]];
const POSITION = ['PLANE LATITUDE', 'PLANE LONGITUDE'];
const TIME = 'E:ABSOLUTE TIME';

/** From here on the sim gives `value` for the variables; the function returned ends it */
function simGives(value: unknown, names: string[]): () => void {
    const sim = coreSimEnv().sim;
    const get = sim.get.bind(sim);
    const spy = vi.spyOn(sim, 'get').mockImplementation((name, unit) => names.includes(name.toUpperCase()) ? value : get(name, unit));
    return () => spy.mockRestore();
}

afterEach(() => {
    vi.restoreAllMocks(); // Also after a test that failed before the values were back
});

function flyToFix(r: BootedReceiver): void {
    for (let i = 0; i < 400 && !r.gps.isValid(); i++) {
        r.tick();
    }
    expect(r.gps.isValid()).toBe(true);
}

function expectAt(r: BootedReceiver, p: { lat: number, lon: number }): void {
    expect(r.gps.coords.lat).toBeCloseTo(p.lat, 6);
    expect(r.gps.coords.lon).toBeCloseTo(p.lon, 6);
}

/** The unit's clock against the sim's time, s */
const clockError = (r: BootedReceiver): number => (r.gps.timeZulu.getTimestamp() - Date.now() - coreSimEnv().sim.absoluteTimeOffsetMs) / 1000;

describe.each(VALUES)('the sim gives %s (#708)', (_name, value) => {
    it('in flight: the position and the clock go on as they were, and follow the sim again afterwards', async () => {
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        flyToFix(r);

        const back = simGives(value, [...POSITION, TIME]);
        r.tick(30);
        expectAt(r, BERLIN);
        expect(Math.abs(clockError(r))).toBeLessThan(2);

        back();
        r.moveTo(52.1, 13.1);
        r.tick(5);
        expect(r.gps.isValid()).toBe(true);
        expectAt(r, {lat: 52.1, lon: 13.1});
        expect(r.events).toEqual([]);
    });

    it('at a power-on with FAST: the stored position stays, and the receiver finds its fix once the values are back', async () => {
        const r = await bootReceiver({position: BERLIN, fastGpsAcquisition: true});
        const back = simGives(value, POSITION);
        r.powerOn();
        r.tick(20);
        expectAt(r, BERLIN);

        back();
        flyToFix(r);
        expectAt(r, BERLIN);
    });

    it('for the time at a power cycle: the clock stays a time and is right again with the fix', async () => {
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        flyToFix(r);

        const back = simGives(value, [TIME]);
        r.powerOff();
        r.powerOn();
        r.tick(5);
        expect(Number.isFinite(r.gps.timeZulu.getTimestamp())).toBe(true);

        back();
        flyToFix(r);
        r.tick(2);
        expect(Math.abs(clockError(r))).toBeLessThan(2);
    });

    it('for the position at a forced acquisition: the unit stays where it was', async () => {
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        const back = simGives(value, POSITION);
        r.gps.gpsSatComputer.acquireAndUseSatellites();
        r.tick(3);
        back();

        expectAt(r, BERLIN);
    });
});

it.each([[NaN, NaN], [null, null], [47, NaN]])('a stored position of %s, %s is none (#708)', async (lat, lon) => {
    const r = await bootReceiver({position: {lat, lon} as { lat: number, lon: number }, truePosition: BERLIN});
    expectAt(r, {lat: 0, lon: 0});
});

describe.each(VALUES)('the sim gives %s while the receiver is built (#708)', (_name, value) => {
    /** The sim's date is not the PC's, as with a flight at a set date */
    const DAYS = 30 * 86400 * 1000;

    it.each([1, -1])('the unit comes up, and its clock is the sim\'s from the first good time on, also in the storage (sim date %d months off)', async sign => {
        const back = simGives(value, [...POSITION, TIME]);
        coreSimEnv().sim.absoluteTimeOffsetMs = sign * DAYS;
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        r.tick(3);
        r.gps.saveClock();
        expect(Math.abs(r.settings.getSetting('clockOffset').get())).toBeLessThan(5000);
        expectAt(r, BERLIN);

        back();
        r.tick();
        expect(Math.abs(clockError(r))).toBeLessThan(5); //The jitter of the start
        expect(Math.abs(r.settings.getSetting('clockOffset').get())).toBeLessThan(5000);
        r.gps.saveClock();
        expect(Math.abs(r.settings.getSetting('clockOffset').get())).toBeLessThan(5000);

        flyToFix(r);
        expect(Math.abs(clockError(r))).toBeLessThan(2);
        expect(r.events).toEqual([]);
    });

    it('a power-on is the first to see the good time: the clock is right', async () => {
        const back = simGives(value, [...POSITION, TIME]);
        coreSimEnv().sim.absoluteTimeOffsetMs = DAYS;
        const r = await bootReceiver({position: BERLIN});
        back();
        r.powerOn();
        expect(Math.abs(clockError(r))).toBeLessThan(5);
        expect(Math.abs(r.settings.getSetting('clockOffset').get())).toBeLessThan(5000);
    });

    it('the pilot sets the clock before the first good time: it stays as set', async () => {
        const back = simGives(value, [TIME]);
        coreSimEnv().sim.absoluteTimeOffsetMs = DAYS;
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        r.tick(2);
        back();
        const set = Date.UTC(2026, 6, 4, 10, 0, 0);
        r.gps.setClock(r.gps.timeZulu.addSeconds((set - r.gps.timeZulu.getTimestamp()) / 1000));
        r.tick();
        expect(Math.abs(r.gps.timeZulu.getTimestamp() - set)).toBeLessThan(2000);
    });
});

describe('the clock over an outage of the sim\'s values (#708)', () => {
    async function withFix(): Promise<BootedReceiver> {
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        flyToFix(r);
        return r;
    }

    it('a power-off during it counts it once, in the clock and in the storage', async () => {
        const r = await withFix();
        const back = simGives(NaN, [...POSITION, TIME]);
        r.tick(120);
        r.powerOff();
        expect(Math.abs(r.settings.getSetting('clockOffset').get())).toBeLessThan(2000);
        back();
        r.powerOn();
        expect(Math.abs(clockError(r))).toBeLessThan(2);
    });

    it('a power-off right after a good tick counts from that tick', async () => {
        const r = await withFix();
        r.tick(60);
        const back = simGives(NaN, [TIME]);
        r.powerOff();
        back();
        vi.advanceTimersByTime(100_000);
        r.powerOn();
        expect(Math.abs(clockError(r))).toBeLessThan(2);
    });

    it('a hot-swap disable during it: the first good tick carries the clock over the stop, once', async () => {
        const r = await bootReceiver({position: BERLIN}); //Without a fix, whose time would correct the clock at once
        r.powerOn();
        const error = clockError(r);
        const back = simGives(NaN, [...POSITION, TIME]);
        r.tick(10);
        r.gps.onTicksStopped();
        vi.advanceTimersByTime(300_000);
        r.tick(20);
        back();
        r.tick();
        expect(r.gps.isValid()).toBe(false);
        expect(Math.abs(clockError(r) - error)).toBeLessThan(1.5); //The tick itself counts its second on top, also after a stop without an outage
    });
});

it('a measurement that gives no usable position leaves the unit where it was (#708)', async () => {
    const measurement = new ExactMeasurement();
    const r = await bootReceiver({position: BERLIN, measurement});
    r.powerOn();
    flyToFix(r);
    vi.spyOn(measurement, 'update').mockImplementation(() => {
        measurement.lat = NaN;
        measurement.lon = NaN;
    });
    r.tick(2);
    expectAt(r, BERLIN);
});

// Second review of #708: what waits for the first usable values, and what a gap leaves behind
describe('a gap in the sim\'s values (#708)', () => {
    const DAY = 86400 * 1000;
    const offset = (r: BootedReceiver): number => r.settings.getSetting('clockOffset').get();
    const secondsToFix = (r: BootedReceiver): number => {
        let seconds = 0;
        while (!r.gps.isValid() && seconds < 2500) {
            r.tick();
            seconds++;
        }
        return seconds;
    };

    it.each([
        ['the position and the time', [...POSITION, TIME]], ['the position', POSITION], ['the time', [TIME]],
        ['the altitude', ['PLANE ALTITUDE']],
    ])('at an engine-running start without %s: no false fix, a true one with the first good tick, and the almanac is kept', async (_what, names) => {
        const back = simGives(NaN, names);
        const r = await bootReceiver({position: BERLIN});
        const almanac = r.settings.getSetting('lastAlmanacDownload').get();
        r.powerOn();
        r.gps.gpsSatComputer.acquireAndUseSatellites();
        expect(r.gps.isValid()).toBe(false);
        r.tick(3);
        expect(r.gps.isValid()).toBe(false);

        back();
        r.tick();
        expect(r.gps.isValid()).toBe(true);
        expectAt(r, BERLIN);
        r.tick(60);
        expect(r.gps.isValid()).toBe(true);
        r.gps.savePosition();
        expect(r.settings.getSetting('lastAlmanacDownload').get()).toBeGreaterThanOrEqual(almanac);
    });

    it('a forced acquisition that waits is dropped at a power-off', async () => {
        const back = simGives(NaN, POSITION);
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        r.gps.gpsSatComputer.acquireAndUseSatellites();
        r.powerOff();
        back();
        r.powerOn();
        r.tick();
        expect(r.gps.isValid()).toBe(false);
    });

    it.each([
        [0, 'position and time', [...POSITION, TIME]], [30, 'position and time', [...POSITION, TIME]], [400, 'position and time', [...POSITION, TIME]],
        [-4000, 'position and time', [...POSITION, TIME]], [400, 'time', [TIME]], [400, 'position', POSITION],
    ])('FAST at a start in a gap is as fast as without one, with the sim %d days from the PC and without %s', async (days, _what, names) => {
        const back = simGives(NaN, names);
        coreSimEnv().sim.absoluteTimeOffsetMs = days * DAY;
        const r = await bootReceiver({position: {lat: 10, lon: 10}, truePosition: BERLIN, fastGpsAcquisition: true});
        r.powerOn();
        r.tick(5);
        expectAt(r, {lat: 10, lon: 10});

        back();
        expect(secondsToFix(r)).toBeLessThan(20);
        expectAt(r, BERLIN);
        expect(Math.abs(clockError(r))).toBeLessThan(2);
        expect(r.events).toEqual([]);
    });

    it('FAST that waits is dropped at a power-off', async () => {
        const back = simGives(NaN, POSITION);
        const r = await bootReceiver({position: {lat: 10, lon: 10}, truePosition: BERLIN, fastGpsAcquisition: true});
        r.powerOn();
        r.powerOff();
        back();
        r.settings.getSetting('fastGpsAcquisition').set(false);
        r.powerOn();
        r.tick(2);
        expectAt(r, {lat: 10, lon: 10});
    });

    it('before the first usable time the clock shows the time of the PC', async () => {
        simGives(NaN, [TIME]);
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        r.tick(10);
        expect(Math.abs(r.gps.timeZulu.getTimestamp() - Date.now())).toBeLessThan(5000);
    });

    it('the clock the pilot sets in the gap stays as set, and its offset is stored against the sim\'s time', async () => {
        const back = simGives(NaN, [...POSITION, TIME]);
        coreSimEnv().sim.absoluteTimeOffsetMs = 30 * DAY;
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        r.tick(2);
        const right = Date.now() + 30 * DAY;
        r.gps.setClock(r.gps.timeZulu.addSeconds((right - r.gps.timeZulu.getTimestamp()) / 1000));
        r.tick(3);

        back();
        r.tick();
        expect(Math.abs(clockError(r))).toBeLessThan(2);
        expect(Math.abs(offset(r))).toBeLessThan(2000);
    });

    it.each([['in the gap', false], ['at the first usable time', true]])('a clock wiped %s starts where a wiped one does', async (_when, isBack) => {
        const back = simGives(NaN, [TIME]);
        coreSimEnv().sim.absoluteTimeOffsetMs = 30 * DAY;
        const r = await bootReceiver({position: BERLIN});
        if (isBack) {
            back();
        }
        r.bus.getPublisher<UserMemoryLostEvent>().pub('userMemoryLost', undefined);
        const wiped = Date.UTC(1988, 0, 1);
        expect(r.gps.timeZulu.getTimestamp()).toBe(wiped);
        r.powerOn();
        r.tick(2);
        back();
        r.tick(2);
        expect(Math.abs(r.gps.timeZulu.getTimestamp() - wiped - 4000)).toBeLessThan(1500);
    });

    it('an hour off before a power-on in a gap is counted once the values are back', async () => {
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        flyToFix(r);
        r.powerOff();
        vi.advanceTimersByTime(3_600_000);
        const back = simGives(NaN, [...POSITION, TIME]);
        r.powerOn();
        r.tick(10);

        back();
        r.tick();
        expect(r.gps.isValid()).toBe(false);
        expect(Math.abs(clockError(r))).toBeLessThan(2);
        expect(Math.abs(offset(r))).toBeLessThan(5000);
    });

    it('a gap only while the unit is turned on counts the hour off too', async () => {
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        flyToFix(r);
        r.powerOff();
        vi.advanceTimersByTime(3_600_000);
        const back = simGives(NaN, [...POSITION, TIME]);
        r.powerOn();
        back();
        r.tick();
        expect(r.gps.isValid()).toBe(false);
        expect(Math.abs(clockError(r))).toBeLessThan(2);
    });

    it('after a clock set in one gap, the next gap moves the clock again', async () => {
        let back = simGives(NaN, [...POSITION, TIME]);
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        r.gps.setClock(r.gps.timeZulu.addSeconds(0));
        back();
        r.tick();
        r.powerOff();
        vi.advanceTimersByTime(3_600_000);
        back = simGives(NaN, [...POSITION, TIME]);
        r.powerOn();
        back();
        r.tick();
        expect(r.gps.isValid()).toBe(false);
        expect(Math.abs(clockError(r))).toBeLessThan(5);
    });

    it('SERVICE? after a clock set in the same gap takes the sim\'s time once it is there', async () => {
        const back = simGives(NaN, [...POSITION, TIME]);
        coreSimEnv().sim.absoluteTimeOffsetMs = 30 * DAY;
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        r.gps.setClock(r.gps.timeZulu.addSeconds(5000));
        r.gps.serviceClock();
        back();
        r.tick();
        expect(Math.abs(clockError(r))).toBeLessThan(2);
        expect(Math.abs(offset(r))).toBeLessThan(2000);
    });

    // The search trusts a receiver's time within 10 minutes only
    it('a gap of more than ten minutes from the power-on does not slow the search', async () => {
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        flyToFix(r);
        r.powerOff();
        const back = simGives(NaN, [...POSITION, TIME]);
        r.powerOn();
        r.tick(700);
        back();
        expect(secondsToFix(r)).toBeLessThan(30);
    });

    it.each([[true], [false]])('a hot-swap stop in a gap counts the stop once, before the first usable time: %s', async beforeFirst => {
        const lose = () => simGives(NaN, [...POSITION, TIME]);
        let back = beforeFirst ? lose() : () => undefined;
        coreSimEnv().sim.absoluteTimeOffsetMs = 30 * DAY;
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        if (!beforeFirst) {
            r.tick(2);
            back = lose();
        }
        r.tick(5);
        r.gps.onTicksStopped();
        vi.advanceTimersByTime(300_000);
        back();
        r.tick();
        expect(r.gps.isValid()).toBe(false);
        expect(Math.abs(clockError(r))).toBeLessThan(4); //The start's jitter of 2.5 s and the tick's own second
    });

    it('an altitude that is no number does not cost the fix', async () => {
        const r = await bootReceiver({position: BERLIN});
        r.powerOn();
        flyToFix(r);
        const back = simGives(NaN, ['PLANE ALTITUDE']);
        r.tick(20);
        back();
        r.tick(20);
        expect(r.gps.isValid()).toBe(true);
        expectAt(r, BERLIN);
    });
});
