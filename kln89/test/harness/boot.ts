/// <reference types="node" />
import {onTestFinished, vi} from 'vitest';
import {EventBus, Facility} from '@microsoft/msfs-sdk';
import {ErrorEvent} from '@klncore/ErrorEvent';
import {TICK_TIME_DISPLAY} from '@klncore/TickController';
import {DEFAULT_NAVDATA_RANGE, startFakeClock} from '@klncore/testing/sim/clock';
import {clearStatic, clearStaticCaches} from '@klncore/testing/sim/staticCaches';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {KLN89BCore} from '../../src/KLN89BCore';
import {KLN89BPlatform} from '../../src/KLN89BPlatform';
import {LVAR_SCAN} from '../../src/LVars';
import {FrontPanel} from './FrontPanel';
import {Screen} from './render/screen';

/** A panel.xml with the unit's instrument and no key, so that every key has its default */
export const MINIMAL_PANEL_XML = '<PlaneHTMLConfig><Instrument><Name>KLN89B</Name></Instrument></PlaneHTMLConfig>';

/** The prefix of the SDK's save manager in front of every key of a user setting (UserSettingSaveManager.getDataStoreKey) */
const SETTING_PREFIX = 'persistent-setting.';

export interface BootOptions {
    /** A PlaneHTMLConfig document. Default MINIMAL_PANEL_XML */
    panelXml?: string;
    /**
     * The storage as an earlier session left it: the keys of the user settings without the save manager's prefix
     * ("KLN89B.TEST.profile_1.powercycles"), with their values. HeadlessUnit.storage returns the same shape
     */
    storage?: Record<string, unknown>;
    /** The ATC MODEL of the aircraft, part of the key the settings are saved under. Default "TEST" */
    atcModel?: string;
    /** The facilities of the navdata the unit sees. Default none */
    facilities?: Facility[];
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
     * without the start-up (KLN89BCore). Default false: the unit boots off
     */
    engineRunning?: boolean;
}

export interface HeadlessUnit {
    core: KLN89BCore;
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
}

let live = false;

/**
 * Ends the unit of the test: stops its clock and empties the sim fakes and the DOM, so that nothing reaches the next
 * test. The singletons the unit creates are cleared: the repository of user waypoints, and the SDK's caches.
 */
function teardown(): void {
    const env = coreSimEnv();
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
    startFakeClock();
    env.sim.set('ATC MODEL', 'string', options.atcModel ?? 'TEST');
    env.sim.gameVars.set('FLIGHT NAVDATA DATE RANGE', options.navdataRange ?? DEFAULT_NAVDATA_RANGE);
    env.sim.set('ENG COMBUSTION:1', 'bool', options.engineRunning ?? false);
    for (const [key, value] of Object.entries(options.storage ?? {})) {
        env.storage.data.set(SETTING_PREFIX + key, JSON.stringify(value));
    }
    document.body.innerHTML = '<div id="InstrumentsContainer"></div>';

    const navdata = new MemoryFacilityClient(options.facilities ?? []);
    //MemoryFacilityClient implements these methods at runtime; the SDK's generic overload types are not worth reproducing in a test double
    const platform: KLN89BPlatform = {facilityClient: (_bus: EventBus) => options.facilityClient ?? navdata as unknown as ActualFacilityClient};
    const core = new KLN89BCore(platform);
    const errors: Error[] = [];
    core.bus.getSubscriber<ErrorEvent>().on('error').handle(e => errors.push(e));
    options.beforeInit?.(core);
    await core.init(new DOMParser().parseFromString(options.panelXml ?? MINIMAL_PANEL_XML, 'text/xml'));
    if (errors.length > 0) {
        throw new Error(`bootUnit: the boot failed: ${errors.map(String).join('; ')}`);
    }

    const screenRoot = document.querySelector('.kln89b > .screen');
    if (screenRoot === null) {
        throw new Error('bootUnit: the unit has built no screen');
    }

    return {
        core,
        errors,
        panel: new FrontPanel(evt => core.onInteractionEvent([evt]), () => Boolean(env.sim.get(LVAR_SCAN, 'bool'))),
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
