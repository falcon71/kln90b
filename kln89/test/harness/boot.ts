/// <reference types="node" />
import {onTestFinished, vi} from 'vitest';
import {ErrorEvent} from '@klncore/ErrorEvent';
import {TICK_TIME_DISPLAY} from '@klncore/TickController';
import {startFakeClock} from '@klncore/testing/sim/clock';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {KLN89BCore} from '../../src/KLN89BCore';
import {SIM_PLATFORM} from '../../src/KLN89BPlatform';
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
    /** Runs after the core is built and before its init, for input that arrives while the instrument starts */
    beforeInit?: (core: KLN89BCore) => void;
}

export interface HeadlessUnit {
    core: KLN89BCore;
    panel: FrontPanel;
    screen: Screen;
    /** Advances the fake clock by display ticks (250 ms each); default 1 */
    ticks(count?: number): Promise<void>;
    /** Every DataStore key with its value, as the unit left it; the keys of the user settings without their prefix */
    storage(): Record<string, unknown>;
    /** The errors published on the bus; the sim would show them on the error page */
    errors: Error[];
}

let live = false;

/**
 * Ends the unit of the test: stops its clock and empties the sim fakes and the DOM, so that nothing reaches the next
 * test. The KLN 89B keeps no SDK singleton yet; kln90b/test/harness/singletons.ts shows how to clear one.
 */
function teardown(): void {
    const env = coreSimEnv();
    vi.clearAllTimers();
    vi.useRealTimers();
    env.sim.reset();
    env.storage.reset();
    env.coherent.reset();
    document.body.innerHTML = '';
    live = false;
}

/**
 * Boots a unit that is off, on the fake clock. Default ATC model "TEST". The unit is torn down when the test ends. A
 * second boot in the same test tears the first unit down first; pass it the first unit's storage to start over it.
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
    for (const [key, value] of Object.entries(options.storage ?? {})) {
        env.storage.data.set(SETTING_PREFIX + key, JSON.stringify(value));
    }
    document.body.innerHTML = '<div id="InstrumentsContainer"></div>';

    const core = new KLN89BCore(SIM_PLATFORM);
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
        storage: () => {
            const storage: Record<string, unknown> = {};
            env.storage.data.forEach((value, key) => {
                storage[key.startsWith(SETTING_PREFIX) ? key.substring(SETTING_PREFIX.length) : key] = JSON.parse(value);
            });
            return storage;
        },
    };
}
