import {installStaticGlobals} from './staticGlobals';
import {FakeSim} from './FakeSim';
import {FakeCoherent} from './FakeCoherent';
import {FakeStorage} from './FakeStorage';

/** The sim fakes every unit's tests need. A unit's own harness may add more to the object (its XHR fake, …). */
export interface CoreSimEnvironment {
    sim: FakeSim;
    coherent: FakeCoherent;
    storage: FakeStorage;
    /** Answers Facilities.getMagVar (degrees, east positive). Boots replace it with the world's magvar. */
    magvar: (lat: number, lon: number) => number;
}

let current: CoreSimEnvironment | undefined;

/**
 * Installs the sim fakes into the globals: what the SDK needs to load in Node, the SimVars, Coherent and the data
 * storage. Runs once per test file from the Vitest setup files.
 */
export function installCoreSimFakes(): CoreSimEnvironment {
    const g = globalThis as any;
    installStaticGlobals(g);
    const sim = new FakeSim();
    sim.install(g);
    const coherent = new FakeCoherent(sim);
    coherent.install(g);
    const storage = new FakeStorage();
    storage.install(g);
    const env: CoreSimEnvironment = {sim, coherent, storage, magvar: () => 0};
    g.Facilities = {getMagVar: (lat: number, lon: number) => env.magvar(lat, lon)};
    current = env;
    return env;
}

export function coreSimEnv(): CoreSimEnvironment {
    if (current === undefined) {
        throw new Error('installCoreSimFakes() has not run; check setupFiles in vitest.config.mts');
    }
    return current;
}
