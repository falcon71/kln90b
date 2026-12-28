/// <reference types="node" />
import {onTestFinished, vi} from 'vitest';
import {BoundaryFacility, EventBus, Facility, FlightPlanRouteManager} from '@microsoft/msfs-sdk';
import {ErrorEvent} from '@klncore/ErrorEvent';
import {TICK_TIME_DISPLAY} from '@klncore/TickController';
import {DEFAULT_NAVDATA_RANGE, startFakeClock} from '@klncore/testing/sim/clock';
import {clearStatic, clearStaticCaches} from '@klncore/testing/sim/staticCaches';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {mulberry32, seedRandom} from '@klncore/testing/sim/random';
import {ExactMeasurement, SimulatedMeasurement} from '@klncore/gps/GpsMeasurement';
import {LEVEL_ANTENNA} from '@klncore/gps/AntennaAttitude';
import {FakeRouteManager} from '@klncore/testing/efb';
import {PageProps} from '../../src/pages/Page';
import {KLN89BCore, PropsReadyEvent} from '../../src/KLN89BCore';
import {KLN89BPlatform} from '../../src/KLN89BPlatform';
import {DEFAULT_LVARS} from '../../src/LVars';
import {FrontPanel} from './FrontPanel';
import {Screen} from './render/screen';

/** A panel.xml with the unit's instrument and no key, so that every key has its default */
export const MINIMAL_PANEL_XML = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name></Instrument></PlaneHTMLConfig>';

/** The prefix of the SDK's save manager in front of every key of a user setting (UserSettingSaveManager.getDataStoreKey) */
const SETTING_PREFIX = 'persistent-setting.';
const DAY_MS = 24 * 60 * 60 * 1000;

export interface BootOptions {
    /** The fake clock's start, inside the navdata cycle DEFAULT_NAVDATA_RANGE. Default DEFAULT_START (sim/clock.ts) */
    start?: Date;
    /** A PlaneHTMLConfig document. Default MINIMAL_PANEL_XML */
    panelXml?: string;
    /**
     * The storage as an earlier session left it: the keys of the user settings without the save manager's prefix
     * ("KLN89.TEST.profile_1.powercycles"), with their values. HeadlessUnit.storage returns the same shape
     */
    storage?: Record<string, unknown>;
    /** The ATC MODEL of the aircraft, part of the key the settings are saved under. Default "TEST" */
    atcModel?: string;
    /** The facilities of the navdata the unit sees. Default none */
    facilities?: Facility[];
    /** The airspaces of the navdata (the core's airspace builders). Default none */
    airspaces?: BoundaryFacility[];
    /** How long each boundary search takes on the fake clock; a test changes the input while a search runs. Default 0 */
    airspaceSearchDelayMs?: number;
    /**
     * The facility client the unit gets in place of the memory client over `facilities`, for a client that hangs or fails.
     * Default none
     */
    facilityClient?: ActualFacilityClient;
    /** The game var FLIGHT NAVDATA DATE RANGE, which names the cycle of the navdata. Default DEFAULT_NAVDATA_RANGE */
    navdataRange?: string;
    /** Runs after the core is built and before its init, for input that arrives while the instrument starts */
    beforeInit?: (core: KLN89BCore) => void;
    /**
     * ENG COMBUSTION:1 at the init: a flight with the engine running, which powers the unit on at once and shows the frame
     * without the start-up (KLN89BCore), and forces the receiver to a fix. Default false: the unit boots off
     */
    engineRunning?: boolean;
    /**
     * The aircraft's position in the sim, and the unit's stored last position (lastLatitude, lastLongitude), unless the
     * storage holds one. Default none: the sim's position 0/0 and the settings' default 0/0
     */
    position?: { lat: number; lon: number };
    /**
     * A current almanac is stored (lastAlmanacDownload a day before the boot), unless the storage holds one. With a stored
     * position the receiver starts warm. Default false: no almanac, an almanac search of many minutes, as on default
     * settings
     */
    almanac?: boolean;
    /** The stored fictitious setting fastGpsAcquisition, unless the storage holds one. Default none: the setting's default true */
    fastGps?: boolean;
    /**
     * Navigates on the simulated receiver (SimulatedMeasurement) instead of the exact sim position. Its errors draw from
     * the seeded Math.random. Default false
     */
    simulatedGps?: boolean;
    /**
     * The seed of Math.random (@klncore/testing/sim/random): the receiver's clock offset at its construction and its
     * acquisition times. The sequence starts again from it once the user settings are built. Default 1
     */
    seed?: number;
    /**
     * Whether bootUnit returns only once the boot is done. The boot waits for the last active waypoint (KLN89BCore), so a
     * test whose facility client holds that call back passes false and finds the boot's promise in `booted`. Default true
     */
    waitForBoot?: boolean;
    /**
     * The EFB's route manager, which syncs routes to the unit and asks for its route. Default none: getRouteManager never
     * resolves, like a sim with no EFB attached, as the KLN 90B's fake platform
     */
    routeManager?: FakeRouteManager;
}

export interface HeadlessUnit {
    core: KLN89BCore;
    /** The props the core published when its boot was done; throws before that */
    props(): PageProps;
    panel: FrontPanel;
    screen: Screen;
    /** Advances the fake clock by display ticks (250 ms each); default 1 */
    ticks(count?: number): Promise<void>;
    /** Advances the fake clock by milliseconds, for the timer of the start-up, whose times are not on the display ticks */
    advance(ms: number): Promise<void>;
    /** Every DataStore key with its value, as the unit left it; the keys of the user settings without their prefix */
    storage(): Record<string, unknown>;
    /** The errors published on the bus; the sim would show them on the error page */
    errors: Error[];
    /** Settles once the boot is done; settled already when bootUnit waited for it (BootOptions.waitForBoot) */
    booted: Promise<void>;
    /**
     * The memory navdata over `facilities` and `airspaces`, with its record of the boundary searches. A unit booted with
     * `facilityClient` does not use it
     */
    navdata: MemoryFacilityClient;
}

let live = false;
/** Puts Math.random back after the seeded generator of the unit that is live */
let restoreRandom: () => void = () => undefined;

/**
 * Ends the unit of the test: stops its clock and empties the sim fakes and the DOM, so that nothing reaches the next
 * test. The singletons the unit creates are cleared: the repository of user waypoints, and the SDK's caches.
 */
function teardown(): void {
    const env = coreSimEnv();
    restoreRandom();
    restoreRandom = () => undefined;
    vi.clearAllTimers();
    vi.useRealTimers();
    env.sim.reset();
    env.storage.reset();
    env.coherent.reset();
    document.body.innerHTML = '';
    clearStatic(KLNFacilityRepository, 'INSTANCE', false);
    clearStaticCaches();
    live = false;
}

/**
 * Boots a unit that is off, on the fake clock, or on with engineRunning. Default ATC model "TEST". The unit is torn down
 * when the test ends. A second boot in the same test tears the first unit down first; pass it the first unit's storage
 * to start over it.
 * @throws Error if the boot published an error
 */
export async function bootUnit(options: BootOptions = {}): Promise<HeadlessUnit> {
    if (live) {
        teardown();
    }
    try {
        onTestFinished(() => teardown());
    } catch (e) {
        throw new Error(`bootUnit: call it inside a test, which tears the unit down when it ends. ${e}`);
    }
    live = true;

    const env = coreSimEnv();
    startFakeClock(options.start);
    const seed = options.seed ?? 1;
    const randomSpy = seedRandom(seed);
    restoreRandom = () => randomSpy.mockRestore();
    const atcModel = options.atcModel ?? 'TEST';
    env.sim.set('ATC MODEL', 'string', atcModel);
    env.sim.gameVars.set('FLIGHT NAVDATA DATE RANGE', options.navdataRange ?? DEFAULT_NAVDATA_RANGE);
    env.sim.set('ENG COMBUSTION:1', 'bool', options.engineRunning ?? false);
    const position = options.position ?? {lat: 0, lon: 0};
    env.sim.set('PLANE LATITUDE', 'degrees', position.lat);
    env.sim.set('PLANE LONGITUDE', 'degrees', position.lon);
    env.sim.set('PLANE ALTITUDE', 'feet', 0);
    env.sim.set('GROUND VELOCITY', 'knots', 0);
    env.sim.set('VELOCITY WORLD Z', 'meters per second', 0); //North, for SimulatedMeasurement
    env.sim.set('VELOCITY WORLD X', 'meters per second', 0); //East
    //The receiver's memory as an earlier session left it; the storage the test gives wins
    const prefix = `KLN89.${atcModel}.profile_1.`;
    const seeded: Record<string, unknown> = {};
    if (options.position !== undefined) {
        seeded[prefix + 'lastLatitude'] = options.position.lat;
        seeded[prefix + 'lastLongitude'] = options.position.lon;
    }
    if (options.almanac) {
        seeded[prefix + 'lastAlmanacDownload'] = Date.now() - DAY_MS;
    }
    if (options.fastGps !== undefined) {
        seeded[prefix + 'fastGpsAcquisition'] = options.fastGps;
    }
    for (const [key, value] of Object.entries({...seeded, ...options.storage})) {
        env.storage.data.set(SETTING_PREFIX + key, JSON.stringify(value));
    }
    document.body.innerHTML = '<div id="InstrumentsContainer"></div>';

    const navdata = new MemoryFacilityClient(options.facilities ?? [], options.airspaces ?? [], options.airspaceSearchDelayMs ?? 0);
    //MemoryFacilityClient implements these methods at runtime; the SDK's generic overload types are not worth reproducing in a test double
    //The signals' own generator, apart from the seeded Math.random, as in the KLN 90B's fake platform
    const signalRandom = mulberry32(7);
    const platform: KLN89BPlatform = {
        facilityClient: (_bus: EventBus) => options.facilityClient ?? navdata as unknown as ActualFacilityClient,
        //The exact sim position, so that the tests read exact values, unless the boot asks for the simulated receiver
        createGpsMeasurement: () => options.simulatedGps ? new SimulatedMeasurement() : new ExactMeasurement(),
        //A level antenna whatever the SimVars say, so that no satellite's signal depends on the attitude
        createAntennaAttitude: () => LEVEL_ANTENNA,
        createSignalRandom: () => signalRandom,
        //The unit uses only the members FakeRouteManager has
        getRouteManager: () => options.routeManager === undefined
            ? new Promise<FlightPlanRouteManager>(() => undefined)
            : Promise.resolve(options.routeManager as unknown as FlightPlanRouteManager),
    };
    const core = new KLN89BCore(platform);
    //The constructor built the user settings, and the SDK's UserSetting draws Math.random once per setting. Starting the
    //sequence again here keeps every later draw (the receiver's clock offset, its acquisition times) independent of the
    //number of settings
    randomSpy.mockImplementation(mulberry32(seed));
    const errors: Error[] = [];
    core.bus.getSubscriber<ErrorEvent>().on('error').handle(e => errors.push(e));
    let props: PageProps | undefined;
    core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p);
    options.beforeInit?.(core);
    const booted = core.init(new DOMParser().parseFromString(options.panelXml ?? MINIMAL_PANEL_XML, 'text/xml'));
    if (options.waitForBoot ?? true) {
        await booted;
    }
    if (errors.length > 0) {
        throw new Error(`bootUnit: the boot failed: ${errors.map(String).join('; ')}`);
    }

    const screenRoot = document.querySelector('.kln89b > .glow > .screen');
    if (screenRoot === null) {
        throw new Error('bootUnit: the unit has built no screen');
    }

    return {
        core,
        props: () => {
            if (props === undefined) {
                throw new Error('props: the boot is not done');
            }
            return props;
        },
        errors,
        booted,
        navdata,
        panel: new FrontPanel(evt => core.onInteractionEvent([evt]), () => Boolean(env.sim.get(DEFAULT_LVARS.SCAN, 'bool'))),
        screen: new Screen(screenRoot),
        ticks: count => vi.advanceTimersByTimeAsync((count ?? 1) * TICK_TIME_DISPLAY).then(() => undefined),
        advance: ms => vi.advanceTimersByTimeAsync(ms).then(() => undefined),
        storage: () => {
            const storage: Record<string, unknown> = {};
            env.storage.data.forEach((value, key) => {
                storage[key.startsWith(SETTING_PREFIX) ? key.substring(SETTING_PREFIX.length) : key] = JSON.parse(value);
            });
            return storage;
        },
    };
}
