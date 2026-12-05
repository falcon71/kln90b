import {describe, expect, it} from 'vitest';
import {bootUnit, settle} from '../harness/boot';
import {NO_ALTIMETER, panelXml} from '../harness/panelXml';

// #550: the behavior tests fly the frozen 2022 sky (klncore/testing/fixtures/ephemeris-2022); this one boots on the data the
// package ships, so a new ephemeris that loads but gives no usable sky fails here
describe('the shipped ephemeris (#550)', () => {
    it('gives a fix with a sane geometry', async () => {
        const unit = await bootUnit({ephemeris: 'shipped', panelXml: panelXml(NO_ALTIMETER)});
        await settle(unit);
        const gps = unit.props.sensors.in.gps;
        expect(gps.solution.altitudeAided).toBe(false);
        expect(gps.solution.satellites).toBeGreaterThanOrEqual(5);
        expect(gps.solution.hdop).toBeGreaterThan(0);
        expect(gps.solution.hdop).toBeLessThan(2.5);
    });
});
