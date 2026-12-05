import {describe, expect, it, vi} from 'vitest';
import {GPSSatelliteState} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {DEFAULT_START} from '@klncore/testing/sim/clock';
import {receiverRows} from '@klncore/gps/ReceiverStatus';

/**
 * The satellite rows the receiver offers its pages (ReceiverStatus.ts), on a unit that starts warm at the boot position
 * and flies to its first fix
 */

const SLOW = 240_000;
const DAY = 24 * 60 * 60 * 1000;
const WARM = {fastGpsAcquisition: false, lastLatitude: 47, lastLongitude: 8, lastAlmanacDownload: DEFAULT_START.getTime() - DAY};
const ACQUIRED = new Set([GPSSatelliteState.Acquired, GPSSatelliteState.DataCollected, GPSSatelliteState.InUse, GPSSatelliteState.InUseDiffApplied]);

async function powerOnWarm(): Promise<HeadlessUnit> {
    const unit = await bootUnit({engineRunning: false, storage: WARM, seed: 1});
    await unit.panel.powerOn();
    return unit;
}

const anyAcquired = (unit: HeadlessUnit): boolean =>
    unit.props.sensors.in.gps.gpsSatComputer.getChannels().some(s => s !== null && ACQUIRED.has(s.state.get()));

/** Advances one second at a time until the unit has its fix, calling the check before every step */
async function flyToFix(unit: HeadlessUnit, check: () => void): Promise<void> {
    const gps = unit.props.sensors.in.gps;
    for (let i = 0; !gps.isValid(); i++) {
        if (i >= 400) throw new Error('no fix within 400 s');
        check();
        await vi.advanceTimersByTimeAsync(1000);
    }
}

describe('receiverRows', () => {
    it('gives an azimuth from 0 to below 360 for every row with an elevation, and none without', async () => {
        const unit = await powerOnWarm();
        const gps = unit.props.sensors.in.gps;
        let withElevation = 0;
        const check = () => {
            for (const row of receiverRows(gps)) {
                if (row.elevationDeg === null) {
                    expect(row.azimuthDeg).toBeNull();
                } else {
                    withElevation++;
                    expect(row.azimuthDeg).toBeGreaterThanOrEqual(0);
                    expect(row.azimuthDeg).toBeLessThan(360);
                }
            }
        };
        await flyToFix(unit, check);
        for (let i = 0; i < 10; i++) {
            check();
            await vi.advanceTimersByTimeAsync(1000);
        }

        expect(withElevation).toBeGreaterThan(0);
    }, SLOW);

    it('turns the hour angle of the SDK into an azimuth clockwise from north', async () => {
        const unit = await powerOnWarm();
        const gps = unit.props.sensors.in.gps;
        await flyToFix(unit, () => undefined);
        const sat = gps.gpsSatComputer.getSatellites().find(s => s.prn === receiverRows(gps)[0].prn)!;
        const position = sat.position.get();
        const row = receiverRows(gps).find(r => r.prn === sat.prn)!;

        //The SDK's hour angle turns from north towards the west (GpsSolution.ts), the azimuth clockwise from north
        const expected = (360 - position[1] * 180 / Math.PI % 360) % 360;
        expect(row.azimuthDeg).toBeCloseTo(expected, 6);
    }, SLOW);

    it('marks no satellite as tracked before the first one is acquired, and the ones in use after the fix', async () => {
        const unit = await powerOnWarm();
        const gps = unit.props.sensors.in.gps;
        let checked = 0;
        await flyToFix(unit, () => {
            if (!anyAcquired(unit)) {
                checked++;
                for (const row of receiverRows(gps)) {
                    expect(row.trackedSincePowerOn).toBe(false);
                }
            }
        });
        await vi.advanceTimersByTimeAsync(2000);
        const inUse = receiverRows(gps).filter(r => r.state === GPSSatelliteState.InUse || r.state === GPSSatelliteState.InUseDiffApplied);

        expect(checked).toBeGreaterThan(0);
        expect(inUse.length).toBeGreaterThanOrEqual(4);
        expect(inUse.every(r => r.trackedSincePowerOn)).toBe(true);
    }, SLOW);

    it('forgets what was tracked over a power cycle', async () => {
        const unit = await powerOnWarm();
        const gps = unit.props.sensors.in.gps;
        await flyToFix(unit, () => undefined);
        await vi.advanceTimersByTimeAsync(2000);
        expect(receiverRows(gps).some(r => r.trackedSincePowerOn)).toBe(true);

        await unit.panel.powerOff();
        await unit.panel.powerOn();

        let seen = 0;
        for (let i = 0; i < 20 && !anyAcquired(unit); i++) {
            for (const row of receiverRows(gps)) {
                seen++;
                expect(row.trackedSincePowerOn).toBe(false);
            }
            await vi.advanceTimersByTimeAsync(1000);
        }
        expect(seen).toBeGreaterThan(0);
    }, SLOW);
});
