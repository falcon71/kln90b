import {CoreSimEnvironment, coreSimEnv, installCoreSimFakes} from '@klncore/testing/sim/install';
import {FakeXhr, installFakeXhr} from '@klncore/testing/sim/FakeXhr';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

/** The core's sim fakes plus what only the KLN 90B needs: the XHR fake that serves its resources and ephemeris. */
export interface SimEnvironment extends CoreSimEnvironment {
    xhr: FakeXhr;
}

/** Installs the sim fakes into the globals. Runs once per test file from the Vitest setup files. */
export function installSimFakes(): SimEnvironment {
    const core = installCoreSimFakes();
    // The unit's resources folder, found from this file, so the fake does not depend on the working directory
    const xhr = installFakeXhr({resourcesDir: resolve(dirname(fileURLToPath(import.meta.url)), '../../../resources')});
    // The same object the core keeps, so that magvar set through either view is the one Facilities reads
    return Object.assign(core, {xhr});
}

export function simEnv(): SimEnvironment {
    const env = coreSimEnv() as SimEnvironment;
    if (env.xhr === undefined) {
        throw new Error('installSimFakes() has not run; check setupFiles in vitest.config.mts');
    }
    return env;
}
