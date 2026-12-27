import {describe, expect, it, vi} from 'vitest';
import {GeoPoint, GPSSatelliteState, UnitType} from '@microsoft/msfs-sdk';
import {bootReceiver, BootedReceiver} from '../../../testing/gps/receiverBoot';
import {ReceiverState, receiverRows, receiverState} from '../../../src/gps/ReceiverStatus';
import {SearchMode} from '../../../src/gps/GpsSearch';
import {MemoryReceiverFailures} from '../../../testing/gps/MemoryReceiverFailures';
import {NO_RECEIVER_FAILURES} from '../../../src/gps/failures/ReceiverFailureSource';
import {TimeStamp} from '../../../src/data/Time';

/**
 * The receiver as a whole, booted without a unit (testing/gps/receiverBoot.ts): the start model, the forced
 * acquisition, the clock and the stored position, flown on the sim's time. Every test has its own boot.
 */

const BERLIN = {lat: 52, lon: 13};
/** About 102 NM north of BERLIN, beyond the 100 NM of the SDK's own rule and of the unit's far-belief rule */
const FAR_NORTH = {lat: 53.7, lon: 13};
const NAV_STATES = [ReceiverState.Nav, ReceiverState.NavAltitude, ReceiverState.NavData];
const HOUR = 3600 * 1000;
/** About 6 NM north of BERLIN: beyond the 2 NM of the SDK's hot start and of the unit's position check, well inside 100 NM */
const NEAR_NORTH = {lat: 52.1, lon: 13};
/** About 30 NM north of BERLIN */
const MOVED = {lat: 52.5, lon: 13};
const ACQUIRED = new Set([GPSSatelliteState.Acquired, GPSSatelliteState.DataCollected, GPSSatelliteState.InUse, GPSSatelliteState.InUseDiffApplied]);

const anyAcquired = (r: BootedReceiver): boolean =>
    r.gps.gpsSatComputer.getChannels().some(s => s !== null && ACQUIRED.has(s.state.get()));

/** Ticks one second at a time until the receiver has its fix; returns the seconds it took and the states met on the way */
function flyToFix(r: BootedReceiver, capSeconds = 400): { seconds: number; states: Set<ReceiverState> } {
    const states = new Set<ReceiverState>();
    let seconds = 0;
    while (!r.gps.isValid()) {
        if (seconds >= capSeconds) throw new Error(`no fix within ${capSeconds} s`);
        r.tick();
        seconds++;
        states.add(receiverState(r.gps, 2));
    }
    return {seconds, states};
}

const nmFrom = (r: BootedReceiver, p: { lat: number; lon: number }): number =>
    UnitType.GA_RADIAN.convertTo(r.gps.coords.distance(new GeoPoint(p.lat, p.lon)), UnitType.NMILE);

describe('the receiver without a unit', () => {
    // The values below are those of the seeded boot (seed 1), which is deterministic: the start model draws its warm acquisition
    // time from GpsSearch's WARM_ACQUISITION_MIN..MAX with the first Math.random after the boot, and the SDK adds its 30 s
    // ephemeris download. The bounds sit close around the measured seconds so that a changed constant moves them out
    it('a start without ephemeris takes the warm acquisition time, and the start model decides at the first tick', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        r.tick();

        expect(r.gps.search.mode).toBe(SearchMode.Acquisition);
        const {seconds, states} = flyToFix(r);

        expect(seconds + 1).toBeGreaterThanOrEqual(70); //74 s measured: the warm draw of about 40 s and the 30 s of ephemeris
        expect(seconds + 1).toBeLessThanOrEqual(78);
        expect(states.has(ReceiverState.Acquisition)).toBe(true);
        expect(states.has(ReceiverState.Transition)).toBe(true);
        expect(NAV_STATES).toContain(receiverState(r.gps, 2));
        expect(nmFrom(r, BERLIN)).toBeLessThan(0.01);
    });

    it('a start with a current ephemeris at the stored position is hot', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.gps.gpsSatComputer.setEphemerisCurrent(Date.now()); //What a stored ephemeris of a few minutes ago gives
        r.powerOn();
        r.tick();

        expect(r.gps.search.mode).toBe(SearchMode.Acquisition);
        const {seconds} = flyToFix(r);

        expect(seconds + 1).toBeGreaterThanOrEqual(10); //12 s measured: HOT_ACQUISITION of 9 s and its range, self-test not included
        expect(seconds + 1).toBeLessThanOrEqual(15);
        expect(r.events).toEqual([]);
    });

    it('a stored position 6 NM off is not hot, even with a current ephemeris', async () => {
        const r = await bootReceiver({position: NEAR_NORTH, truePosition: BERLIN, almanac: true});
        r.gps.gpsSatComputer.setEphemerisCurrent(Date.now());
        r.powerOn();
        r.tick();

        expect(r.gps.search.mode).toBe(SearchMode.Acquisition);
        const {seconds} = flyToFix(r);

        expect(seconds + 1).toBeGreaterThanOrEqual(40); //44 s measured: the warm draw alone, no download
        expect(seconds + 1).toBeLessThanOrEqual(48);
        expect(r.events).toEqual(['positionDiffers']);
    });

    it('fast acquisition is a hot start', async () => {
        const r = await bootReceiver({fastGpsAcquisition: true, truePosition: BERLIN});
        r.powerOn();

        const {seconds} = flyToFix(r);

        expect(seconds).toBeLessThan(30);
        expect(r.events).toEqual([]);
    });

    it('the forced acquisition gives a fix at once, without TRAN', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();

        r.gps.gpsSatComputer.acquireAndUseSatellites();

        expect(r.gps.isValid()).toBe(true);
        expect(r.gps.isTransition()).toBe(false);
    });

    it('a first fix far from the stored position posts the position difference once', async () => {
        const r = await bootReceiver({position: FAR_NORTH, truePosition: BERLIN, almanac: true});
        r.powerOn();

        flyToFix(r, 900);
        r.tick(30);

        expect(r.events.filter(e => e === 'positionDiffers')).toEqual(['positionDiffers']);
    });

    it('the position difference is posted by the first fix of a power-on only, not by a fix regained', async () => {
        let failures!: MemoryReceiverFailures;
        const r = await bootReceiver({position: FAR_NORTH, truePosition: BERLIN, almanac: true, failures: bus => failures = new MemoryReceiverFailures(bus)});
        r.powerOn();
        flyToFix(r, 900);
        expect(r.events.filter(e => e === 'positionDiffers')).toHaveLength(1);

        failures.fail('gpsAntenna'); //A dead antenna loses the fix (KLN 90B installation manual C-7)
        r.tick(5);
        expect(r.gps.isValid()).toBe(false);
        r.moveTo(MOVED.lat, MOVED.lon); //More than 2 NM from the position the unit holds
        failures.repair('gpsAntenna');
        flyToFix(r, 900);
        r.tick(30);

        expect(nmFrom(r, MOVED)).toBeLessThan(0.01); //A fix, at the new place
        expect(r.events.filter(e => e === 'positionDiffers')).toHaveLength(1);
    });

    it('the clock set 2 hours off is kept without a fix, and the fix brings the sim time back', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        const off = Date.now() + 2 * HOUR;

        r.gps.setClock(TimeStamp.create(off));

        expect(r.gps.timeZulu.getTimestamp()).toBe(off);
        expect(Math.abs(r.settings.getSetting('clockOffset').get() - 2 * HOUR)).toBeLessThan(5000);
        expect(r.gps.isValid()).toBe(false);

        flyToFix(r, 900);

        expect(r.events).toContain('timeUpdated');
        expect(Math.abs(r.gps.timeZulu.getTimestamp() - Date.now())).toBeLessThan(2000);
    });

    // #628: the ticks of a unit that is disabled for hot swapping stand, and the battery clock runs on (KLN 90B 3-53). A forced
    // acquisition of an engine-running start can give the fix before the first tick that carries the clock over the stop:
    // on the KLN 90B right after the resume, on the KLN 89 in the disabled unit itself when its satellites load late
    describe('a forced fix while the ticks stand (#628)', () => {
        const MINUTES_15 = 15 * 60_000;
        const clockError = (r: BootedReceiver) => Math.abs(r.gps.timeZulu.getTimestamp() - Date.now());

        async function stoppedReceiver(): Promise<BootedReceiver> {
            const r = await bootReceiver({position: BERLIN, almanac: true});
            r.powerOn();
            r.gps.onTicksStopped();
            return r;
        }

        it('after 15 minutes finds the clock right, and so does the first tick', async () => {
            const r = await stoppedReceiver();
            vi.advanceTimersByTime(MINUTES_15);

            r.gps.gpsSatComputer.acquireAndUseSatellites();
            expect(r.gps.isValid()).toBe(true); // Precondition: the fix came before any tick
            expect(clockError(r)).toBeLessThan(1000);
            r.tick(3);

            expect(r.events).toEqual([]);
            expect(clockError(r)).toBeLessThan(1000);
        });

        it('in the middle of the stop leaves the rest of it to the first tick', async () => {
            const r = await stoppedReceiver();
            vi.advanceTimersByTime(MINUTES_15);
            r.gps.gpsSatComputer.acquireAndUseSatellites();
            expect(r.gps.isValid()).toBe(true); // Precondition
            vi.advanceTimersByTime(MINUTES_15);
            r.tick(3);

            expect(r.events).toEqual([]);
            expect(clockError(r)).toBeLessThan(1000);
        });

        it('still reports a clock that was wrong before the stop, once', async () => {
            const r = await stoppedReceiver();
            r.gps.setClock(TimeStamp.create(Date.now() + 2 * HOUR));
            vi.advanceTimersByTime(MINUTES_15);
            r.gps.gpsSatComputer.acquireAndUseSatellites();
            r.tick(3);

            expect(r.events).toEqual(['timeUpdated']);
            expect(clockError(r)).toBeLessThan(1000);
        });
    });

    it('the clock counts a stop of the ticks once when they run again without a fix (#628)', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        r.gps.onTicksStopped();
        const before = r.gps.timeZulu.getTimestamp();

        vi.advanceTimersByTime(15 * 60_000);
        r.tick(20);

        expect(r.gps.isValid()).toBe(false); // Precondition: a fix would correct the clock
        expect(Math.abs(r.gps.timeZulu.getTimestamp() - before - 15 * 60_000 - 20_000)).toBeLessThan(2000);
    });

    it('the clock runs on over a power cycle', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        r.tick(5);
        r.powerOff();
        const before = r.gps.timeZulu.getTimestamp();

        vi.advanceTimersByTime(600_000); //The sim's time, with no tick
        r.powerOn();

        expect(Math.abs(r.gps.timeZulu.getTimestamp() - before - 600_000)).toBeLessThan(1000);
    });

    it('a power-off during the acquisition loses nothing for good', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        r.tick(20);

        r.powerOff();
        r.powerOn();

        expect(r.gps.isValid()).toBe(false);
        expect([ReceiverState.Acquisition, ReceiverState.Init]).toContain(receiverState(r.gps, 2));
        flyToFix(r);
        expect(r.gps.isValid()).toBe(true);
    });

    it('a power-off after the first acquired satellite forgets it and acquires again', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        for (let i = 0; i < 400 && !anyAcquired(r); i++) {
            r.tick();
        }
        expect(anyAcquired(r)).toBe(true); //Precondition
        expect(r.gps.isValid()).toBe(false);

        r.powerOff();
        r.powerOn();
        r.tick();

        expect(anyAcquired(r)).toBe(false);
        expect(r.gps.isValid()).toBe(false);
        expect(receiverRows(r.gps).length).toBeGreaterThan(0);
        expect(receiverRows(r.gps).some(row => row.trackedSincePowerOn)).toBe(false);
        const {seconds} = flyToFix(r);
        expect(seconds).toBeGreaterThan(10); //A fresh acquisition
    });

    it('a power-off during TRAN ends the transition at once, before any tick', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        for (let i = 0; i < 400 && !r.gps.isTransition(); i++) {
            r.tick();
        }
        expect(r.gps.isTransition()).toBe(true); //Precondition

        r.powerOff();

        expect(r.gps.isTransition()).toBe(false);
        expect(r.gps.isValid()).toBe(false);
        r.powerOn();
        expect(r.gps.isTransition()).toBe(false);
    });

    it('a power cycle after a fix starts everything again: TRAN, a fresh acquisition and the first-fix check', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        flyToFix(r);
        expect(r.gps.hadFixSincePowerOn).toBe(true);
        r.powerOff();
        r.moveTo(MOVED.lat, MOVED.lon); //Flown while off: more than 2 NM from the stored position

        r.powerOn();
        r.tick();

        expect(r.gps.isValid()).toBe(false);
        expect(r.gps.isTransition()).toBe(false);
        expect(r.gps.hadFixSincePowerOn).toBe(false);
        expect(receiverRows(r.gps).some(row => row.trackedSincePowerOn)).toBe(false);
        const {seconds, states} = flyToFix(r);
        expect(seconds).toBeGreaterThan(10); //Not the fix of before: its satellites were let go
        expect(states.has(ReceiverState.Transition)).toBe(true);
        expect(r.gps.hadFixSincePowerOn).toBe(true);
        expect(r.events.filter(e => e === 'positionDiffers')).toHaveLength(1); //The first fix of the second power-on checks again
    });

    it('a power-on event without a power-off in between also starts again', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        flyToFix(r);
        r.moveTo(MOVED.lat, MOVED.lon);

        r.powerOn(); //The unit resets its memory and powers on again
        r.tick();

        expect(r.gps.isValid()).toBe(false);
        expect(r.gps.hadFixSincePowerOn).toBe(false);
        flyToFix(r);
        expect(r.events.filter(e => e === 'positionDiffers')).toHaveLength(1);
    });

    it('initializePosition without a fix gives the position and saves it', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        r.tick();
        expect(r.gps.search.mode).toBe(SearchMode.Acquisition);

        r.gps.initializePosition(48.5, 9.5);

        expect(r.gps.search.mode).toBe(SearchMode.Idle); //The search starts again from the position: it decides at the next tick
        r.tick();
        expect(r.gps.search.mode).toBe(SearchMode.Acquisition);
        r.gps.initializePosition(48.5, 9.5);
        expect(r.gps.coords.lat).toBeCloseTo(48.5, 9);
        expect(r.gps.coords.lon).toBeCloseTo(9.5, 9);
        r.gps.savePosition();
        expect(r.settings.getSetting('lastLatitude').get()).toBeCloseTo(48.5, 9);
        expect(r.settings.getSetting('lastLongitude').get()).toBeCloseTo(9.5, 9);
    });

    it('initializePosition with a fix is overwritten by the measured position at the next tick', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        flyToFix(r);

        r.gps.initializePosition(48.5, 9.5);
        expect(r.gps.coords.lat).toBeCloseTo(48.5, 9);
        r.tick();

        expect(nmFrom(r, BERLIN)).toBeLessThan(0.01);
    });

    it('nothing fails without failures', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true, failures: NO_RECEIVER_FAILURES});
        r.powerOn();
        flyToFix(r);

        r.tick(600);

        expect(r.gps.isValid()).toBe(true);
        expect(r.gps.failures.receiverFailed).toBe(false);
        expect(receiverRows(r.gps).filter(row => row.prn > 32)).toEqual([]);
        //Always false would pass too: the failures' own tests hold what rangeErrorDetected detects (GpsFailures, RangeErrors)
        expect(r.gps.rangeErrorDetected(2)).toBe(false);
    });
});

describe('what the receiver has tracked', () => {
    it('counts nothing before a satellite is acquired', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        r.tick();

        const rows = receiverRows(r.gps);

        expect(anyAcquired(r)).toBe(false); //Precondition
        expect(rows.length).toBeGreaterThan(0); //The predicted satellites of the acquisition; without rows the checks below hold nothing
        expect(rows.every(row => !row.trackedSincePowerOn)).toBe(true);
        expect(rows.every(row => !r.gps.hasBeenTracked(row.prn))).toBe(true);
    });

    it('counts a satellite that is acquired but not yet in use', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        const acquired = new Set([GPSSatelliteState.Acquired, GPSSatelliteState.DataCollected]);
        let seen: number | null = null;

        for (let i = 0; i < 400 && seen === null; i++) {
            r.tick();
            const sat = r.gps.gpsSatComputer.getChannels().find(s => s !== null && acquired.has(s.state.get()));
            seen = sat === undefined || sat === null ? null : sat.prn;
        }

        expect(seen).not.toBeNull();
        expect(r.gps.isValid()).toBe(false);
        expect(r.gps.hasBeenTracked(seen!)).toBe(true);
        expect(receiverRows(r.gps).find(row => row.prn === seen)!.trackedSincePowerOn).toBe(true);
    });

    it('marks the rows in use after a forced acquisition, with no tick, and forgets them over a power cycle', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        r.tick();
        const before = receiverRows(r.gps);
        expect(before.length).toBeGreaterThan(0); //Precondition: rows exist, none tracked yet
        expect(before.some(row => row.trackedSincePowerOn)).toBe(false);

        r.gps.gpsSatComputer.acquireAndUseSatellites();

        const inUse = receiverRows(r.gps).filter(row => row.state === GPSSatelliteState.InUse || row.state === GPSSatelliteState.InUseDiffApplied);
        expect(inUse.length).toBeGreaterThanOrEqual(4);
        expect(inUse.every(row => row.trackedSincePowerOn)).toBe(true);
        expect(inUse.every(row => r.gps.hasBeenTracked(row.prn))).toBe(true);

        r.powerOff();
        r.powerOn();
        r.tick();

        const after = receiverRows(r.gps);
        expect(after.length).toBeGreaterThan(0);
        expect(after.some(row => row.trackedSincePowerOn)).toBe(false);
        expect(inUse.some(row => r.gps.hasBeenTracked(row.prn))).toBe(false);
    });
});
