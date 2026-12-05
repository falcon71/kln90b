import {describe, expect, it} from 'vitest';
import {GPSSatelliteState} from '@microsoft/msfs-sdk';
import {bootReceiver, BootedReceiver} from '../../../testing/gps/receiverBoot';
import {SearchMode} from '../../../src/gps/GpsSearch';
import {receiverRows, SatelliteRow} from '../../../src/gps/ReceiverStatus';

/**
 * The pilot's deselection of a satellite (KLN 89 3-64): the satellite keeps its channel and is tracked on, but it
 * leaves the unit's solution at the next tick. The KLN 90B never calls it.
 */

const BERLIN = {lat: 52, lon: 13};

async function bootWithFix(): Promise<BootedReceiver> {
    const r = await bootReceiver({position: BERLIN, almanac: true});
    r.powerOn();
    for (let s = 0; !r.gps.isValid(); s++) {
        if (s > 400) throw new Error('no fix within 400 s');
        r.tick();
    }
    r.tick(5);
    return r;
}

const inUse = (r: BootedReceiver): SatelliteRow[] =>
    receiverRows(r.gps).filter(row => row.state === GPSSatelliteState.InUse || row.state === GPSSatelliteState.InUseDiffApplied);

describe('the pilot\'s deselection of a satellite', () => {
    it('a deselected satellite in use leaves the solution at the next tick and keeps its row', async () => {
        const r = await bootWithFix();
        const before = r.gps.solution.satellites;
        const row = inUse(r)[0];
        expect(row).toBeDefined();
        expect(row.deselected).toBe(false);

        r.gps.deselect(row.prn);
        expect(r.gps.isDeselected(row.prn)).toBe(true);
        r.tick();

        expect(r.gps.solution.satellites).toBe(before - 1);
        const after = receiverRows(r.gps).find(x => x.prn === row.prn)!;
        expect(after.deselected).toBe(true);
        //The SNR jitters from tick to tick (GpsSignal), so it is the same only to within the jitter
        expect(Math.abs(after.snr - row.snr)).toBeLessThan(3);
        expect(after.state).toBe(row.state);
        expect(after.elevationDeg).toBeCloseTo(row.elevationDeg!, 1); //A satellite moves a few thousandths of a degree in a second
        expect(receiverRows(r.gps).filter(x => x.deselected).map(x => x.prn)).toEqual([row.prn]);
    });

    it('reselecting brings it back', async () => {
        const r = await bootWithFix();
        const before = r.gps.solution.satellites;
        const prn = inUse(r)[0].prn;
        r.gps.deselect(prn);
        r.tick();
        r.gps.reselect(prn);
        expect(r.gps.isDeselected(prn)).toBe(false);
        r.tick();

        expect(r.gps.solution.satellites).toBe(before);
        expect(receiverRows(r.gps).find(x => x.prn === prn)!.deselected).toBe(false);
    });

    it('shows the flag on the predicted satellites of the acquisition, before any fix', async () => {
        const r = await bootReceiver({position: BERLIN, almanac: true});
        r.powerOn();
        r.tick(2);
        expect(r.gps.search.mode).toBe(SearchMode.Acquisition); // Precondition: these are the rows of the search
        expect(r.gps.isValid()).toBe(false);
        const rows = receiverRows(r.gps);
        expect(rows.length).toBeGreaterThan(1);
        expect(rows.some(row => row.deselected)).toBe(false);

        const prn = rows[1].prn;
        r.gps.deselect(prn);

        expect(receiverRows(r.gps).filter(row => row.deselected).map(row => row.prn)).toEqual([prn]);
        r.gps.reselect(prn);
        expect(receiverRows(r.gps).some(row => row.deselected)).toBe(false);
    });

    it('deselecting down to three satellites without an altitude loses the fix', async () => {
        const r = await bootWithFix();
        const rows = inUse(r);
        expect(rows.length).toBeGreaterThanOrEqual(4);
        for (const row of rows.slice(0, rows.length - 3)) {
            r.gps.deselect(row.prn);
        }
        r.tick();

        expect(r.gps.solution.satellites).toBe(3);
        expect(r.gps.isValid()).toBe(false);
    });

    it('a power cycle forgets the deselection', async () => {
        const r = await bootWithFix();
        const prn = inUse(r)[0].prn;
        r.gps.deselect(prn);
        r.powerOff();
        expect(r.gps.isDeselected(prn)).toBe(false);
        r.gps.deselect(prn);
        r.powerOn();
        expect(r.gps.isDeselected(prn)).toBe(false);
    });

    it('a PRN that is in no channel, or out of range, throws nothing', async () => {
        const r = await bootWithFix();
        expect(() => r.gps.deselect(99)).not.toThrow();
        expect(() => r.gps.deselect(-1)).not.toThrow();
        expect(() => r.gps.deselect(100000)).not.toThrow();
        expect(() => r.gps.reselect(100000)).not.toThrow();
        expect(r.gps.isDeselected(100000)).toBe(false);
        expect(() => r.tick()).not.toThrow();
        expect(r.gps.isValid()).toBe(true);
    });
});
