import {afterEach, describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, settle, untilCalcTick} from '../../harness/boot';
import {jammerAt, spooferAt} from '../../harness/gps';
import {pointFrom} from '../../harness/flight/geo';
import {messages} from '../../harness/readers';
import {Screen} from '../../harness/render/screen';
import {panelXml} from '../../harness/panelXml';
import {jammerPowerDb, spooferPowerDb} from '../../../kln90b/GpsTransmitter';
import {SpooferSite, TransmitterSite} from '../../../kln90b/failures/Transmitters';

// #471, antennaGain: the antenna's gain is low, so every satellite's SNR is lower by the drawn loss, 6 to 15 dB (IM C-7;
// KLN 900 Pilot's Guide B-6). The loss lowers everything the antenna picks up: the satellites, a spoofer's fake
// satellites, and a jammer's and a spoofer's levels over the receiver's thermal noise (#484). A linear fault lowers every
// signal's level over that noise by the same factor, wherever in the antenna, the coax or the front end it sits

const HOME = {lat: 47, lon: 8};
const STORED_HOME = {lastLatitude: HOME.lat, lastLongitude: HOME.lon};
const JET_FT = 35_000;
/** The draw 6 + 0.5 * 9 */
const LOSS = 10.5;
/** The loss as a linear factor, worked out here and not by the code under test */
const D = Math.pow(10, LOSS / 10);
const db = (ratio: number) => 10 * Math.log10(ratio);
/** The transmitters' distance: inside the radio horizon at FL350 (242 NM), so that their levels dominate the noise floor */
const SITE_NM = 150;
/**
 * Within 0.05 dB: the real satellites move between the two ticks, which changes the antenna's gain toward them by up to a
 * few hundredths of a dB (seen 0.02 at FL350 next to a spoofer; the satellites under the horizon, whose gain is constant,
 * matched exactly). The double count of #484 is 8 to 10 dB in these tests
 */
const SATELLITE_DIGITS = 1;

afterEach(() => {
    vi.restoreAllMocks();
});

const gpsOf = (unit: HeadlessUnit) => unit.props.sensors.in.gps;
const prnsOf = (unit: HeadlessUnit) => gpsOf(unit).gpsSatComputer.getSatellites().map(s => s.prn);

function snrs(unit: HeadlessUnit): Map<number, number> {
    const gps = gpsOf(unit);
    return new Map(prnsOf(unit).map(prn => [prn, gps.signals.snr(prn)]));
}

describe('antennaGain (#471)', () => {
    it('lowers every satellite SNR by the loss, shows it on STA 1, posts no message and no TEST FAIL, and a repair restores it', async () => {
        const unit = await bootUnit({storage: STORED_HOME});
        await settle(unit);
        const gps = gpsOf(unit);
        gps.signals.fadeScale = 0;
        gps.signals.jitterScale = 0;
        await untilCalcTick(unit);
        const before = snrs(unit);
        expect(Math.max(...before.values())).toBeGreaterThan(30); // Precondition: real signals
        gps.failures.receiverErrors.random = () => 0.5;

        unit.props.failures.fail('antennaGain');
        await untilCalcTick(unit);
        await vi.advanceTimersByTimeAsync(250);

        expect(gps.failures.receiverErrors.antennaLossDb).toBeCloseTo(LOSS, 9); // Precondition
        const after = snrs(unit);
        for (const [prn, snr] of before) {
            expect(after.get(prn)).toBeCloseTo(snr - LOSS, 6);
        }
        expect(messages(unit)).toEqual([]);
        expect(gps.failures.receiverErrors.code).toBe(0);
        expect(unit.errors).toEqual([]);

        unit.props.failures.repair('antennaGain');
        await untilCalcTick(unit);
        for (const [prn, snr] of before) {
            expect(gps.signals.snr(prn)).toBeCloseTo(snr, 6);
        }
    }, 300_000);

    it('STA 1 shows the lower SNRs', async () => {
        const unit = await bootUnit({storage: STORED_HOME});
        await settle(unit);
        const gps = gpsOf(unit);
        gps.signals.fadeScale = 0;
        gps.signals.jitterScale = 0;
        await unit.panel.selectPage('L', 'STA 1');
        await untilCalcTick(unit);
        await vi.advanceTimersByTimeAsync(250);
        const snrOfFirst = () => Number(Screen.read().rows('L')[2].slice(5, 7));
        const rowBefore = Screen.read().rows('L')[2];
        const prn = Number(rowBefore.slice(1, 3));
        const shown = snrOfFirst();
        expect(Math.round(gps.signals.snr(prn))).toBe(shown); // Precondition: the row shows the SNR as a whole number

        gps.failures.receiverErrors.random = () => 0.5;
        unit.props.failures.fail('antennaGain');
        await untilCalcTick(unit);
        await vi.advanceTimersByTimeAsync(250);

        const row = Screen.read().rows('L')[2];
        expect(Number(row.slice(1, 3))).toBe(prn);
        expect(Math.abs(snrOfFirst() - (shown - LOSS))).toBeLessThanOrEqual(1);
    }, 300_000);

    it('with a jammer, lowers the jammer\'s level by the loss too (#484)', async () => {
        const p = pointFrom(HOME, 90, SITE_NM);
        const site: TransmitterSite = {lat: p.lat, lon: p.lon, powerDb: jammerPowerDb(300), refAglFt: JET_FT};
        const unit = await bootUnit({
            panelXml: panelXml({}), altitudeFt: JET_FT, storage: {...STORED_HOME, ...jammerAt(site)},
            simVars: [{name: 'PLANE ALT ABOVE GROUND', unit: 'feet', value: JET_FT}, {name: 'SIM ON GROUND', unit: 'bool', value: false}],
        });
        await settle(unit);
        const gps = gpsOf(unit);
        gps.signals.fadeScale = 0;
        gps.signals.jitterScale = 0;
        await untilCalcTick(unit);
        const before = snrs(unit);
        const j = gps.transmitters.jammerRatio;
        expect(db(1 + j)).toBeGreaterThan(5); // Precondition: the jammer dominates the noise floor
        gps.failures.receiverErrors.random = () => 0.5;

        unit.props.failures.fail('antennaGain');
        await untilCalcTick(unit);

        expect(gps.transmitters.jammerRatio).toBeCloseTo(j, 9); // Precondition: the aircraft stands still
        const after = snrs(unit);
        for (const [prn, snr] of before) {
            expect(after.get(prn)).toBeCloseTo(snr - LOSS - db(1 + j / D) + db(1 + j), SATELLITE_DIGITS);
        }

        unit.props.failures.repair('antennaGain'); // The jammer gets its whole level back with the antenna
        await untilCalcTick(unit);

        for (const [prn, snr] of before) {
            expect(gps.signals.snr(prn)).toBeCloseTo(snr, SATELLITE_DIGITS);
        }
        expect(unit.errors).toEqual([]);
    }, 300_000);

    it('lowers a spoofer\'s fake satellites and its noise rise by the loss (#484)', async () => {
        const p = pointFrom(HOME, 90, SITE_NM);
        const f = pointFrom(p, 20, 80);
        const site: SpooferSite = {lat: p.lat, lon: p.lon, powerDb: spooferPowerDb(300), refAglFt: JET_FT, falseLat: f.lat, falseLon: f.lon, falseAltFt: 0, shiftMs: 2 * 3600 * 1000, clockM: 30_000};
        const unit = await bootUnit({
            panelXml: panelXml({}), altitudeFt: JET_FT, storage: {...STORED_HOME, ...spooferAt(site)},
            simVars: [{name: 'PLANE ALT ABOVE GROUND', unit: 'feet', value: JET_FT}, {name: 'SIM ON GROUND', unit: 'bool', value: false}],
        });
        await settle(unit);
        const gps = gpsOf(unit);
        gps.signals.fadeScale = 0;
        gps.signals.jitterScale = 0;
        gps.fakeReceiver.jitterScale = 0;
        await untilCalcTick(unit);
        const fake: number[] = [];
        for (let prn = 1; prn < 256; prn++) {
            if (gps.fakeReceiver.snr(prn) > 0) {
                fake.push(prn);
            }
        }
        expect(fake.length).toBeGreaterThan(0); // Precondition: fake satellites are sent
        const before = fake.map(prn => gps.fakeReceiver.snr(prn));
        const realBefore = snrs(unit);
        const total = gps.transmitters.spooferRatio;
        const n = gps.fakeReceiver.fakeSkyCount;
        const others = (n - 1) * total / n; // The other fake signals, which are one fake satellite's noise
        expect(db(1 + others)).toBeGreaterThan(5); // Precondition: the fake signals dominate their own noise
        gps.failures.receiverErrors.random = () => 0.5;

        unit.props.failures.fail('antennaGain');
        await untilCalcTick(unit);

        expect(gps.transmitters.spooferRatio).toBeCloseTo(total, 9); // Precondition: the aircraft stands still
        fake.forEach((prn, i) => expect(gps.fakeReceiver.snr(prn)).toBeCloseTo(before[i] - LOSS - db(1 + others / D) + db(1 + others), 6));
        for (const [prn, snr] of realBefore) {
            expect(gps.signals.snr(prn)).toBeCloseTo(snr - LOSS - db(1 + total / D) + db(1 + total), SATELLITE_DIGITS);
        }
    }, 300_000);

    it('with a jammer and a spoofer together, lowers both levels by the loss (#484)', async () => {
        const p = pointFrom(HOME, 90, SITE_NM);
        const f = pointFrom(p, 20, 80);
        const spoofer: SpooferSite = {lat: p.lat, lon: p.lon, powerDb: spooferPowerDb(300), refAglFt: JET_FT, falseLat: f.lat, falseLon: f.lon, falseAltFt: 0, shiftMs: 2 * 3600 * 1000, clockM: 30_000};
        const q = pointFrom(HOME, 180, SITE_NM);
        const jammer: TransmitterSite = {lat: q.lat, lon: q.lon, powerDb: jammerPowerDb(300) + 20, refAglFt: JET_FT};
        const unit = await bootUnit({
            panelXml: panelXml({}), altitudeFt: JET_FT, storage: {...STORED_HOME, ...spooferAt(spoofer), ...jammerAt(jammer)},
            simVars: [{name: 'PLANE ALT ABOVE GROUND', unit: 'feet', value: JET_FT}, {name: 'SIM ON GROUND', unit: 'bool', value: false}],
        });
        await settle(unit);
        const gps = gpsOf(unit);
        gps.signals.fadeScale = 0;
        gps.signals.jitterScale = 0;
        gps.fakeReceiver.jitterScale = 0;
        await untilCalcTick(unit);
        const fake: number[] = [];
        for (let prn = 1; prn < 256; prn++) {
            if (gps.fakeReceiver.snr(prn) > 0) {
                fake.push(prn);
            }
        }
        expect(fake.length).toBeGreaterThan(0); // Precondition: fake satellites are sent
        const before = fake.map(prn => gps.fakeReceiver.snr(prn));
        const realBefore = snrs(unit);
        const j = gps.transmitters.jammerRatio;
        const total = gps.transmitters.spooferRatio;
        const n = gps.fakeReceiver.fakeSkyCount;
        const others = (n - 1) * total / n;
        expect(j).toBeGreaterThan(others); // Precondition: the jammer dominates the fake satellites' noise
        gps.failures.receiverErrors.random = () => 0.5;

        unit.props.failures.fail('antennaGain');
        await untilCalcTick(unit);

        expect(gps.transmitters.jammerRatio).toBeCloseTo(j, 9); // Precondition: the aircraft stands still
        expect(gps.transmitters.spooferRatio).toBeCloseTo(total, 9);
        fake.forEach((prn, i) => expect(gps.fakeReceiver.snr(prn)).toBeCloseTo(before[i] - LOSS - db(1 + (j + others) / D) + db(1 + j + others), 6));
        for (const [prn, snr] of realBefore) {
            expect(gps.signals.snr(prn)).toBeCloseTo(snr - LOSS - db(1 + (j + total) / D) + db(1 + j + total), SATELLITE_DIGITS);
        }
    }, 300_000);
});
