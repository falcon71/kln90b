import {onTestFinished, vi} from 'vitest';
import {DefaultUserSettingManager, EventBus, UserSettingManager} from '@microsoft/msfs-sdk';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {GPS, GpsListener} from '../../src/gps/Gps';
import {ExactMeasurement, GpsMeasurement} from '../../src/gps/GpsMeasurement';
import {LEVEL_ANTENNA} from '../../src/gps/AntennaAttitude';
import {NO_RECEIVER_FAILURES, ReceiverFailureSource} from '../../src/gps/failures/ReceiverFailureSource';
import {PowerEvent} from '../../src/PowerEvent';
import {CoreUserSettingsTypes} from '../../src/settings/CoreUserSettings';
import {coreSimEnv} from '../sim/install';
import {startFakeClock} from '../sim/clock';
import {installFakeXhr} from '../sim/FakeXhr';
import {mulberry32, seedRandom} from '../sim/random';

/**
 * The GPS receiver booted without a unit: a settings manager of the core's type, the bus, the sim's time and position,
 * and the receiver, in the order a whole unit builds them (kln90b/test/harness/boot.ts). The fakes it needs are the
 * core's own (test/setup.ts installs them); the ephemeris is the frozen 2022 data of testing/fixtures. One receiver
 * per test: the boot starts the fake clock and ends it with the test (onTestFinished).
 *
 * It does not clear the SDK's static caches (testing/sim/staticCaches.ts): the receiver uses none of them. They belong to the
 * facility loader, the boundary cache and the flight planner, which no receiver code touches, and the receiver's own
 * state lives in its objects, which every boot builds anew on a bus of its own.
 */

/** The folder the XHR fake serves coui:// files from: it holds the receiver's emptied gps_sbas.json */
const RESOURCES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), 'resources');
const BASE_PATH = 'receiver';
const DAY = 24 * 60 * 60 * 1000;

export interface ReceiverBootOptions {
    /** Stored position; with `almanac` true a warm start. Default: none (0/0) */
    position?: { lat: number; lon: number };
    /** The sim's position; default: the stored one */
    truePosition?: { lat: number; lon: number };
    /** A current almanac is stored (downloaded a day before the boot). Default true */
    almanac?: boolean;
    /** The setting that sets the receiver's memory to the true state at power-on. Default false, REAL */
    fastGpsAcquisition?: boolean;
    takeHomeMode?: boolean;
    /** The unit shows a GPS altitude (GpsOptions.gpsAltitude). Default false */
    gpsAltitude?: boolean;
    /** The failure source, or a function that builds it from the boot's bus (MemoryReceiverFailures needs the bus). Default NO_RECEIVER_FAILURES */
    failures?: ReceiverFailureSource | ((bus: EventBus) => ReceiverFailureSource);
    indicatedAltitude?: () => number | null;      // default () => null
    /** The measurement strategy. Default ExactMeasurement */
    measurement?: GpsMeasurement;
    /** The seed of Math.random (the settings' and the clock's draws, the search's acquisition times). The signals' random is a fixed mulberry32(7), as in the KLN 90B's fake platform, and does not follow it. Default 1 */
    seed?: number;
}

export interface BootedReceiver {
    readonly gps: GPS;
    readonly bus: EventBus;
    readonly settings: UserSettingManager<CoreUserSettingsTypes>;
    /** The calls of the listener, in order */
    readonly events: ('timeUpdated' | 'positionDiffers')[];

    /** Publishes the power event as PowerSupply does, then resets the receiver as Sensors does on it */
    powerOn(): void;

    powerOff(): void;

    /** Advances the sim's time by a second and ticks the receiver, n times */
    tick(seconds?: number): void;

    moveTo(lat: number, lon: number): void;
}

/** The settings of CoreUserSettingsTypes with the defaults of the KLN 90B (kln90b/src/settings/KLN90BUserSettings.ts), the boot's overrides applied */
function buildSettings(bus: EventBus, options: ReceiverBootOptions, almanacTime: number): DefaultUserSettingManager<CoreUserSettingsTypes> {
    const stored = options.position ?? {lat: 0, lon: 0};
    return new DefaultUserSettingManager<CoreUserSettingsTypes>(bus, [
        {name: 'powercycles', defaultValue: 0},
        {name: 'barosetting', defaultValue: 29.92},
        {name: 'lastLatitude', defaultValue: stored.lat},
        {name: 'lastLongitude', defaultValue: stored.lon},
        {name: 'lastAlmanacDownload', defaultValue: options.almanac ?? true ? almanacTime : 0},
        {name: 'lastEphemeris', defaultValue: ''},
        {name: 'clockOffset', defaultValue: 0},
        {name: 'fastGpsAcquisition', defaultValue: options.fastGpsAcquisition ?? false},
    ]);
}

/**
 * Builds the receiver on the sim's fake time, with the satellites loaded. The receiver is not powered: call powerOn
 * @param options see ReceiverBootOptions
 * @returns when the ephemeris is loaded
 */
export async function bootReceiver(options: ReceiverBootOptions = {}): Promise<BootedReceiver> {
    const env = coreSimEnv();
    const seed = options.seed ?? 1;
    startFakeClock();
    const randomSpy = seedRandom(seed);
    onTestFinished(() => {
        randomSpy.mockRestore();
        vi.clearAllTimers();
        vi.useRealTimers();
        env.sim.reset();
        env.storage.reset();
        env.coherent.reset();
    });
    installFakeXhr({resourcesDir: RESOURCES_DIR, ephemeris: 'frozen'});

    const stored = options.position ?? {lat: 0, lon: 0};
    const truth = options.truePosition ?? stored;
    env.sim.set('PLANE LATITUDE', 'degrees', truth.lat);
    env.sim.set('PLANE LONGITUDE', 'degrees', truth.lon);
    env.sim.set('PLANE ALTITUDE', 'feet', 0);
    env.sim.set('PRESSURE ALTITUDE', 'feet', 0);
    env.sim.set('GROUND VELOCITY', 'knots', 0);
    env.sim.set('VELOCITY WORLD Z', 'meters per second', 0);
    env.sim.set('VELOCITY WORLD X', 'meters per second', 0);

    const bus = new EventBus();
    const settings = buildSettings(bus, options, Date.now() - DAY);
    //The SDK's UserSetting draws Math.random once per setting. Starting the sequence again here keeps every later draw
    //(the clock's jitter, the satellites' acquisition times) independent of the number of settings
    randomSpy.mockImplementation(mulberry32(seed));

    const events: ('timeUpdated' | 'positionDiffers')[] = [];
    const listener: GpsListener = {
        onSystemTimeUpdated: () => events.push('timeUpdated'),
        onPositionDiffers: () => events.push('positionDiffers'),
    };
    const failuresOption = options.failures ?? NO_RECEIVER_FAILURES;
    const failures = typeof failuresOption === 'function' ? failuresOption(bus) : failuresOption;
    const gps = new GPS(bus, settings, {
        ephemerisUrl: `coui://${BASE_PATH}/Assets/gps_ephemeris.json`,
        sbasUrl: `coui://${BASE_PATH}/Assets/gps_sbas.json`,
        takeHomeMode: options.takeHomeMode ?? false,
        gpsAltitude: options.gpsAltitude,
    }, listener, options.indicatedAltitude ?? (() => null), options.measurement ?? new ExactMeasurement(),
        LEVEL_ANTENNA, mulberry32(7), failures);

    //The XHR fake answers on the next timer tick
    for (let i = 0; i < 10 && gps.gpsSatComputer.getSatellites().length === 0; i++) {
        await vi.advanceTimersByTimeAsync(10);
    }
    if (gps.gpsSatComputer.getSatellites().length === 0) {
        throw new Error('bootReceiver: the satellites did not load');
    }

    const publishPower = (isPowered: boolean): void => {
        const evt = {isPowered, timeSincePowerChange: 0, memoryLost: false};
        bus.getPublisher<PowerEvent>().pub('powerEvent', evt);
        gps.reset(); //Sensors does this on the power event, after the GPS's own handler
    };
    return {
        gps, bus, settings, events,
        powerOn: () => publishPower(true),
        powerOff: () => publishPower(false),
        tick(seconds = 1) {
            for (let i = 0; i < seconds; i++) {
                vi.advanceTimersByTime(1000);
                gps.tick();
            }
        },
        moveTo(lat: number, lon: number) {
            env.sim.set('PLANE LATITUDE', 'degrees', lat);
            env.sim.set('PLANE LONGITUDE', 'degrees', lon);
        },
    };
}
