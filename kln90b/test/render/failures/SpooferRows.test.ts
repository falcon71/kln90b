import {describe, expect, it} from 'vitest';
import {bootUnit, HeadlessUnit} from '../../harness/boot';
import {flyStraight, spooferAt} from '../../harness/gps';
import {LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {receiverRows} from '@klncore/gps/ReceiverStatus';
import {SpooferSite} from '@klncore/gps/failures/Transmitters';
import {spooferPowerDb} from '@klncore/gps/GpsTransmitter';

/**
 * The satellite rows of a unit a spoofer has captured (ReceiverStatus.ts, receiverRows): each fake row shows the azimuth
 * of its fake satellite in the fake sky, which the pages of STA 1 and OTH 1 show as the satellite's position. The setup
 * is that of GpsSpoofing.test.ts, "flying into a spoofer", a jet at FL350 inside its spoofer's capture range
 */

const HOME: LatLon = {lat: 47, lon: 8};
const HOUR = 3600 * 1000;
const JET_FT = 35_000;
/** As in GpsSpoofing.test.ts: inside the jet spoofer's edge at FL350, outside the band in which its fake signals drown the real satellites */
const JET_SPOOFER_NM = 258;
const INSIDE: LatLon = pointFrom(HOME, 90, JET_SPOOFER_NM - 200);

describe('the rows of a captured unit (#465)', () => {
    it('a fake row shows the azimuth of its fake satellite in the fake sky', async () => {
        const p = pointFrom(HOME, 90, JET_SPOOFER_NM);
        const f = pointFrom(p, 20, 80);
        const site: SpooferSite = {lat: p.lat, lon: p.lon, powerDb: spooferPowerDb(300), refAglFt: JET_FT, falseLat: f.lat, falseLon: f.lon, falseAltFt: 0, shiftMs: 2 * HOUR, clockM: 30_000};
        const unit: HeadlessUnit = await bootUnit({
            altitudeFt: JET_FT, position: INSIDE, storage: {lastLatitude: INSIDE.lat, lastLongitude: INSIDE.lon, ...spooferAt(site)},
            simVars: [{name: 'PLANE ALT ABOVE GROUND', unit: 'feet', value: JET_FT}, {name: 'SIM ON GROUND', unit: 'bool', value: false}],
        });
        const gps = unit.props.sensors.in.gps;
        gps.signals.fadeScale = 0;
        gps.signals.jitterScale = 0;
        gps.fakeReceiver.jitterScale = 0;
        const captured = () => gps.isValid() && gps.fakeReceiver.believesFalse && gps.channelRows().filter(r => r.fake).length >= 4;
        for (let s = 0; s < 20 * 60 && !captured(); s++) {
            await flyStraight(unit, INSIDE, 0, 0, 1, JET_FT);
        }
        expect(captured()).toBe(true); // Precondition

        const fakePrns = new Set(gps.channelRows().filter(r => r.fake).map(r => r.prn));
        const rows = receiverRows(gps).filter(r => fakePrns.has(r.prn));

        expect(rows.length).toBeGreaterThanOrEqual(4);
        for (const row of rows) {
            //The azimuth is clockwise from north, the SDK's hour angle turns towards the west: its negative, in 0 to below 360
            const hourAngleDeg = gps.fakeReceiver.fakeHourAngle(row.prn) * 180 / Math.PI;
            const expected = (((-hourAngleDeg) % 360) + 360) % 360;
            expect(hourAngleDeg).not.toBe(0); // Precondition: a row that shows 0 for lack of an angle would match
            expect(row.azimuthDeg).toBeCloseTo(expected, 6);
        }
    }, 240_000);
});
