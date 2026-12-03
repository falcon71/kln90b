import {describe, expect, it, vi} from 'vitest';
import fs from 'fs';
import path from 'path';
import {bootUnit, HeadlessUnit} from '../../harness/boot';
import {EPHEMERIS_SOURCE_DIR} from '../../../tools/ephemeris/ephemeris.mjs';

/** The epoch year (two digits) of the ephemeris the unit loaded, read where GpsSignal.ts reads the block */
function loadedEpochYear(unit: HeadlessUnit): number {
    return (unit.props.sensors.in.gps.gpsSatComputer.getSatellites()[0] as any).data.ephemeris.epoch.year;
}

/** The YY of the single brdcDDD0.YYn in ephemeris/, from the file name: no literal to update with the data */
function shippedYear(): number {
    const files = fs.readdirSync(path.resolve(process.cwd(), EPHEMERIS_SOURCE_DIR)).filter(f => /\.\d\dn$/i.test(f));
    expect(files).toHaveLength(1);
    return parseInt(files[0].slice(-3, -1), 10);
}

// #550: the tests fly the frozen 2022 data of test/fixtures/ephemeris-2022, so an update of the shipped data touches no
// behavior test. A test opts in to the shipped data, and only for itself
describe('the ephemeris a boot serves (#550)', () => {
    it('is the frozen 2022 data by default', async () => {
        const unit = await bootUnit();
        await vi.advanceTimersByTimeAsync(1000);
        expect(loadedEpochYear(unit)).toBe(22);
    });

    it('is the data of ephemeris/ with ephemeris: shipped', async () => {
        expect(shippedYear()).not.toBe(22); // Precondition: the two sources differ
        const unit = await bootUnit({ephemeris: 'shipped'});
        await vi.advanceTimersByTimeAsync(1000);
        expect(loadedEpochYear(unit)).toBe(shippedYear());
    });

    // Runs after the shipped boot above: Vitest runs the tests of a file in order
    it('is the 2022 data again in the next test', async () => {
        const unit = await bootUnit();
        await vi.advanceTimersByTimeAsync(1000);
        expect(loadedEpochYear(unit)).toBe(22);
    });
});
