import {afterEach, describe, expect, it, vi} from 'vitest';
import {EventBus, GPSSatellite, GPSSatelliteState, UserSettingManager} from '@microsoft/msfs-sdk';
import {KLN90BUserSettingsTypes} from '../../src/settings/KLN90BUserSettings';
import {bootToSelfTest, bootUnit, HeadlessUnit, settle} from '../harness/boot';
import {Screen} from '../harness/render/screen';
import {DEFAULT_START} from '@klncore/testing/sim/clock';
import {GPS, GpsListener, GpsOptions} from '@klncore/gps/Gps';
import {KLN90PlaneSettings} from '../../src/settings/KLN90BPlaneSettings';
import {MASK_ZENITH_RAD} from '@klncore/gps/GpsSignal';
import {predictRaim} from '@klncore/gps/GpsSolution';
import {ExactMeasurement} from '@klncore/gps/GpsMeasurement';
import {LEVEL_ANTENNA} from '@klncore/gps/AntennaAttitude';

/**
 * #477, 5-30: the receiver's 5° elevation mask acts on the SDK's line of sight (Gps.ts wrapElevationMask). The SDK alone
 * lets a satellite in from about 4.5° at sea level and 1.4° at FL350. The sky is that of the default start over HOME at
 * FL350: about 12 minutes after the fix a satellite in use sets through 5°, about 17 minutes after it one rises through
 * it. Each test asserts that its scenario happens, so a change of the sky cannot make it pass without testing anything
 */

/** The position stored at the last power-off is where the unit boots, so the boot posts no POSITION DIFFERS message */
const HOME = {lastLatitude: 47, lastLongitude: 8};
const FL350_FT = 35000;
/** 15 minutes after the default start two satellites stand between 1.4° and 5° above HOME */
const FIFTEEN_MINUTES_IN = new Date(DEFAULT_START.getTime() + 15 * 60 * 1000);
/** The SDK's own line of sight at FL350 as a zenith angle: signalStrength above 0.05 (GPSSat.ts), about 88.6° */
const FL350_LOS_RAD = 0.95 * (Math.acos(6378100 / (6378100 + FL350_FT * 0.3048)) + Math.PI / 2);
/** The SDK's acquisition timeout (Gps.ts timingOptions) */
const ACQUISITION_TIMEOUT_S = 4 * 60;

const TRACKED = new Set([GPSSatelliteState.Acquired, GPSSatelliteState.DataCollected, GPSSatelliteState.InUse, GPSSatelliteState.InUseDiffApplied]);

afterEach(() => {
    vi.restoreAllMocks();
});

const gpsSatellites = (unit: HeadlessUnit): readonly GPSSatellite[] =>
    unit.props.sensors.in.gps.gpsSatComputer.getSatellites().filter(s => s.sbasGroup === undefined);
const satellite = (unit: HeadlessUnit, prn: number): GPSSatellite =>
    unit.props.sensors.in.gps.gpsSatComputer.getSatellites().find(s => s.prn === prn)!;
const channelPrns = (unit: HeadlessUnit): number[] =>
    unit.props.sensors.in.gps.gpsSatComputer.getChannels().filter(s => s !== null).map(s => s!.prn);
/** The unit's solution in row order (GPS.solutionPrns, read for the test) */
const solutionPrns = (unit: HeadlessUnit): number[] => [...unit.props.sensors.in.gps['solutionPrns']];
const inBand = (zenith: number): boolean => zenith >= MASK_ZENITH_RAD && zenith < FL350_LOS_RAD;

/** The satellite rows of both STA 1 pages (four on the first page, below the state and the header; the rest on the second, below its header) */
async function satelliteRows(unit: HeadlessUnit): Promise<string[]> {
    const first = Screen.read().rows('L').slice(2);
    if (Screen.read().status().left !== 'STA+1') {
        return first.filter(r => r.trim() !== '');
    }
    await unit.panel.inner('L', 1);
    const second = Screen.read().rows('L').slice(1).filter(r => r.trim() !== '');
    await unit.panel.inner('L', -1);
    return [...first, ...second];
}

async function bootAtFl350(start?: Date): Promise<HeadlessUnit> {
    const unit = await bootUnit({storage: HOME, altitudeFt: FL350_FT, start});
    await settle(unit);
    return unit;
}

/** Calls the step every stepS seconds of simulated time for the given seconds, starting now, with the seconds elapsed */
async function sample(seconds: number, stepS: number, step: (t: number) => Promise<void> | void): Promise<void> {
    for (let t = 0; t <= seconds; t += stepS) {
        await step(t);
        await vi.advanceTimersByTimeAsync(stepS * 1000);
    }
}

/** These tests read no message; Sensors adds the messages */
const SILENT_LISTENER: GpsListener = {onSystemTimeUpdated: () => undefined, onPositionDiffers: () => undefined};

/** What Sensors passes the receiver: the URLs of the unit's package and the take-home mode */
function gpsOptions(planeSettings: KLN90PlaneSettings): GpsOptions {
    return {
        ephemerisUrl: `coui://${planeSettings.basePath}/Assets/gps_ephemeris.json`,
        sbasUrl: `coui://${planeSettings.basePath}/Assets/gps_sbas.json`,
        takeHomeMode: planeSettings.takeHomeMode,
    };
}

describe('the 5° elevation mask acts on the receiver (#477, 5-30)', () => {
    // One below the mask stays in its channel while it sets: None, searched, until the SDK's acquisition timeout, then
    // Unreachable until the SDK gives that open channel to another satellite
    it('at FL350 no satellite below 5° is tracked, and one below 5° is in a channel only while it sets', async () => {
        const unit = await bootAtFl350();
        const lastZenith = new Map<number, number>();
        const seenInBand = new Set<number>();
        await sample(20 * 60, 5, () => {
            const channels = channelPrns(unit);
            const solution = solutionPrns(unit);
            expect(solution.length).toBeGreaterThanOrEqual(4);
            for (const sat of gpsSatellites(unit)) {
                const zenith = sat.position.get()[0];
                if (inBand(zenith)) {
                    seenInBand.add(sat.prn);
                }
                if (zenith >= MASK_ZENITH_RAD) {
                    expect({prn: sat.prn, tracked: TRACKED.has(sat.state.get())}).toEqual({prn: sat.prn, tracked: false});
                    expect(solution).not.toContain(sat.prn);
                    if (channels.includes(sat.prn)) {
                        const state = sat.state.get();
                        expect({prn: sat.prn, searchedOrTimedOut: state === GPSSatelliteState.None || state === GPSSatelliteState.Unreachable})
                            .toEqual({prn: sat.prn, searchedOrTimedOut: true});
                        expect(zenith).toBeGreaterThan(lastZenith.get(sat.prn)!); // Setting
                    }
                }
                lastZenith.set(sat.prn, zenith);
            }
        });
        expect(seenInBand.size).toBeGreaterThan(0); // Precondition: the SDK alone would have let one in
        expect(unit.errors).toEqual([]);
    }, 120_000);

    it('STA 1 at FL350 lists no satellite in use below elevation 05', async () => {
        const unit = await bootAtFl350();
        await unit.panel.selectPage('L', 'STA 1');
        const seenInBand = new Set<number>();
        let rowsRead = 0;
        const lowInUse: string[] = [];
        await sample(20 * 60, 30, async () => {
            for (const sat of gpsSatellites(unit)) {
                if (inBand(sat.position.get()[0])) {
                    seenInBand.add(sat.prn);
                }
            }
            // A row is *PP  SS EE° when searched, ` PP  SS EE°` when in use
            for (const row of await satelliteRows(unit)) {
                rowsRead++;
                if (!row.startsWith('*') && Number(row.slice(8, 10)) < 5) {
                    lowInUse.push(row);
                }
            }
        });
        expect(seenInBand.size).toBeGreaterThan(0); // Precondition
        expect(rowsRead).toBeGreaterThan(0);
        expect(lowInUse).toEqual([]);
        expect(unit.errors).toEqual([]);
    }, 120_000);

    it('a satellite that sets through 5° leaves the solution at once and frees its channel after the acquisition timeout', async () => {
        const unit = await bootAtFl350();
        await unit.panel.selectPage('L', 'STA 1');
        const lastZenith = new Map<number, number>();
        let lastSolution: number[] = [];
        let setting: number | null = null;
        let crossedAt: number | null = null;
        let freedAt: number | null = null;
        const states: string[] = [];
        await sample(20 * 60, 5, t => {
            if (crossedAt === null) {
                // The first satellite in the last sample's solution that went under the mask since
                for (const sat of gpsSatellites(unit)) {
                    const last = lastZenith.get(sat.prn);
                    if (crossedAt === null && lastSolution.includes(sat.prn) && last !== undefined && last < MASK_ZENITH_RAD
                        && sat.position.get()[0] >= MASK_ZENITH_RAD) {
                        setting = sat.prn;
                        crossedAt = t;
                    }
                    lastZenith.set(sat.prn, sat.position.get()[0]);
                }
                lastSolution = solutionPrns(unit);
            }
            if (crossedAt !== null && t - crossedAt >= 10 && t - crossedAt < 15) {
                expect(solutionPrns(unit)).not.toContain(setting);
                expect(satellite(unit, setting!).state.get()).toBe(GPSSatelliteState.None);
                expect(channelPrns(unit)).toContain(setting);
            }
            if (crossedAt !== null && freedAt === null) {
                states.push(Screen.read().rows('L')[0]);
                if (!channelPrns(unit).includes(setting!)) {
                    freedAt = t;
                }
            }
        });
        expect(crossedAt).not.toBeNull(); // Precondition: a satellite in use set through the mask
        expect(freedAt).not.toBeNull();
        expect(freedAt! - crossedAt!).toBeLessThanOrEqual(ACQUISITION_TIMEOUT_S + 30);
        expect(states.filter(s => s === 'STATE   ACQ')).toEqual([]);
        expect(unit.errors).toEqual([]);
    }, 120_000);

    // With all eight channels busy, a satellite that rises through the mask waits for one to open. Three hours after the
    // default start, one sets through the mask before another rises through it, and its channel opens about a minute
    // after the rise. Whether the risen satellite or another one above the mask gets an open channel is the SDK's choice
    it('a satellite that rises through 5° has no channel below it and gets one above it', async () => {
        const unit = await bootAtFl350(new Date(DEFAULT_START.getTime() + 3 * 3600 * 1000));
        const lastZenith = new Map<number, number>();
        let rising: number | null = null;
        let crossedAt: number | null = null;
        let inUseAt: number | null = null;
        await sample(30 * 60, 5, t => {
            for (const sat of gpsSatellites(unit)) {
                const zenith = sat.position.get()[0];
                const last = lastZenith.get(sat.prn);
                if (zenith >= MASK_ZENITH_RAD && last !== undefined && zenith < last) {
                    // Rising and still under the mask
                    expect(channelPrns(unit)).not.toContain(sat.prn);
                }
                if (rising === null && last !== undefined && last >= MASK_ZENITH_RAD && zenith < MASK_ZENITH_RAD) {
                    rising = sat.prn;
                    crossedAt = t;
                }
                lastZenith.set(sat.prn, zenith);
            }
            if (rising !== null && inUseAt === null && channelPrns(unit).includes(rising)
                && satellite(unit, rising).state.get() === GPSSatelliteState.InUse) {
                inUseAt = t;
            }
        });
        expect(crossedAt).not.toBeNull(); // Precondition: a satellite rose through the mask
        expect(inUseAt).not.toBeNull();
        expect(inUseAt! - crossedAt!).toBeLessThanOrEqual(3 * 60);
        expect(unit.errors).toEqual([]);
    }, 120_000);

    // 15 minutes after the default start two satellites stand between 1.4° and 5° above HOME: the SDK's forced channel
    // assignment (losSatelliteFilterOmniscient) and its forced update would see them in line of sight
    it('the engine-running start tracks no satellite below 5° at FL350', async () => {
        const atForced: { prn: number, zenith: number, state: GPSSatelliteState }[][] = [];
        const original = GPS.prototype.acceptForcedSolution;
        vi.spyOn(GPS.prototype, 'acceptForcedSolution').mockImplementation(function (this: GPS) {
            atForced.push(this.gpsSatComputer.getSatellites().filter(s => s.sbasGroup === undefined)
                .map(s => ({prn: s.prn, zenith: s.position.get()[0], state: s.state.get()})));
            original.call(this);
        });
        const unit = await bootUnit({storage: HOME, altitudeFt: FL350_FT, start: new Date(DEFAULT_START.getTime() + 15 * 60 * 1000)});

        expect(atForced.length).toBe(1);
        expect(atForced[0].filter(s => inBand(s.zenith)).length).toBeGreaterThan(0); // Precondition
        expect(atForced[0].filter(s => s.zenith >= MASK_ZENITH_RAD && TRACKED.has(s.state))).toEqual([]);
        expect(atForced[0].filter(s => TRACKED.has(s.state)).length).toBeGreaterThanOrEqual(4); // It did acquire
        expect(unit.errors).toEqual([]);
    }, 60_000);

    // #456: the SDK's acos can round past ±1 and give a NaN angle. The mask neither throws nor makes the satellite reachable
    it('a satellite with a NaN zenith angle stays unreachable and does not throw (#456)', async () => {
        const unit = await bootUnit({storage: HOME});
        const sat = gpsSatellites(unit)[0];
        (sat.position.get() as Float64Array)[0] = NaN;

        expect(() => sat.calculateSignalStrength(1 / Math.PI)).not.toThrow();
        expect(sat.signalStrength.get() > 0.05).toBe(false);
    });

    // At sea level the SDK's line of sight reaches a zenith angle of 85.5°; the mask cuts it at 85°
    it('at sea level a satellite between 4.5° and 5° has a strength of 0', async () => {
        const unit = await bootUnit({storage: HOME});
        const sat = gpsSatellites(unit)[0];
        const position = sat.position.get() as Float64Array;
        const seaLevel = 1 / (Math.PI / 2);

        position[0] = 85.2 * Math.PI / 180;
        sat.calculateSignalStrength(seaLevel);
        expect(sat.signalStrength.get()).toBe(0);
        expect((sat as any).data.signalStrength).toBe(0);

        position[0] = 84.8 * Math.PI / 180;
        sat.calculateSignalStrength(seaLevel);
        expect(sat.signalStrength.get()).toBeGreaterThan(0.05); // The control
    });

    // A power-on without the engine running forces no acquisition: the mask is installed once the satellites are loaded
    // (Gps.ts, awaitInit). A satellite in the band is acquired only from above it: under about 3.3° its SNR is below the
    // reacquire level (GpsSignal.ts). So this is the sky of the first test, where a satellite in use sets through 5°
    it('a power-on without the engine running tracks no satellite below 5° at FL350', async () => {
        const unit = await bootToSelfTest({storage: HOME, altitudeFt: FL350_FT});
        const gps = unit.props.sensors.in.gps;
        for (let s = 0; s < 600 && !gps.isValid(); s++) {
            await vi.advanceTimersByTimeAsync(1000);
        }
        expect(gps.isValid()).toBe(true); // Precondition: a fix
        const seenInBand = new Set<number>();
        const trackedAbove = new Set<number>();
        await sample(20 * 60, 5, () => {
            for (const sat of gpsSatellites(unit)) {
                const zenith = sat.position.get()[0];
                if (zenith >= MASK_ZENITH_RAD) {
                    if (inBand(zenith)) {
                        seenInBand.add(sat.prn);
                    }
                    expect({prn: sat.prn, tracked: TRACKED.has(sat.state.get())}).toEqual({prn: sat.prn, tracked: false});
                } else if (TRACKED.has(sat.state.get())) {
                    trackedAbove.add(sat.prn);
                }
            }
        });
        // Precondition: a satellite tracked above the mask went on into the band
        expect([...seenInBand].filter(prn => trackedAbove.has(prn)).length).toBeGreaterThan(0);
        expect(unit.errors).toEqual([]);
    }, 120_000);

    // The SDK delays a forced acquisition asked before its satellites are loaded until just before awaitInit resolves
    // (GPSSat.ts doInit), so the mask must be installed for it by the forced acquisition's own hook
    it('a forced acquisition asked before the satellites are loaded tracks no satellite below 5° at FL350', async () => {
        const unit = await bootUnit({storage: HOME, altitudeFt: FL350_FT, start: FIFTEEN_MINUTES_IN});
        const p = unit.props;
        //Through the interface, as Sensors does: the class does not widen to the core's settings
        const settings: UserSettingManager<KLN90BUserSettingsTypes> = p.userSettings;
        const gps = new GPS(new EventBus(), settings, gpsOptions(p.planeSettings), SILENT_LISTENER, () => null, new ExactMeasurement(),
            LEVEL_ANTENNA, () => 0.5, p.failures);
        expect(gps.gpsSatComputer.getSatellites()).toEqual([]); // Precondition: not loaded yet

        gps.gpsSatComputer.acquireAndUseSatellites();
        await vi.advanceTimersByTimeAsync(250); // The fake XMLHttpRequest answers on a timer
        await gps.gpsSatComputer.awaitInit();

        const sats = gps.gpsSatComputer.getSatellites().filter(s => s.sbasGroup === undefined);
        expect(sats.filter(s => inBand(s.position.get()[0])).length).toBeGreaterThan(0); // Precondition
        expect(sats.filter(s => TRACKED.has(s.state.get())).length).toBeGreaterThanOrEqual(4); // It did acquire
        expect(sats.filter(s => s.position.get()[0] >= MASK_ZENITH_RAD && TRACKED.has(s.state.get())).map(s => s.prn)).toEqual([]);
        expect(unit.errors).toEqual([]);
    }, 30_000);

    // The RAIM prediction's context gives its eight channels from its own line of sight, which reaches 4.5° at sea level.
    // Masked only afterwards, satellites just under 5° would take channels that the receiver gives to satellites above it.
    // Over 47N 8E at 11:03Z on 2 June 2026, three satellites stand between 4.77° and 4.92°: without the mask in the context
    // the prediction keeps five satellites and has no RAIM for 1 NM; with it, it uses eight and has (final review #477)
    it('the RAIM prediction gives its channels only to satellites above 5°', async () => {
        const unit = await bootUnit({storage: HOME});
        const prediction = unit.props.sensors.in.gps.raimPrediction;
        await prediction.awaitInit();
        const time = Date.parse('2026-06-02T11:03:00Z');

        const available = predictRaim(prediction, 47, 8, time, false, 1);

        const sats = prediction.getSatellites().filter(s => s.sbasGroup === undefined);
        const seaLevelLos = 0.95 * Math.PI / 2;
        expect(sats.filter(s => s.position.get()[0] >= MASK_ZENITH_RAD && s.position.get()[0] < seaLevelLos).length)
            .toBeGreaterThan(0); // Precondition: the SDK alone would see them
        const inUse = new Set([GPSSatelliteState.InUse, GPSSatelliteState.InUseDiffApplied]);
        expect(sats.filter(s => s.position.get()[0] >= MASK_ZENITH_RAD && inUse.has(s.state.get())).map(s => s.prn)).toEqual([]);
        expect(sats.filter(s => inUse.has(s.state.get())).length).toBe(8);
        expect(available).toBe(true);
        expect(unit.errors).toEqual([]);
    });
});
