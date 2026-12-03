import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

/** klncore/src of this checkout. Resolved from this file, never through node_modules, so a worktree builds its own core. */
const KLNCORE_SRC = fileURLToPath(new URL('../src/', import.meta.url));

const PREFIX = '@klncore/';
const EXTENSIONS = ['.ts', '.tsx'];

/**
 * The filterRoot option of @rollup/plugin-typescript for a unit: the repository root. The plugin compiles only files
 * under its filter root, by default the unit's own folder, and the core lies beside that folder.
 */
export const KLNCORE_FILTER_ROOT = fileURLToPath(new URL('../../', import.meta.url));

/**
 * Rollup plugin for the alias `@klncore/…` → klncore/src/…, the same alias as `paths` in tsconfig.base.json. The
 * test support in klncore/testing is deliberately not resolved: it must never reach a unit's bundle.
 * @returns {import('rollup').Plugin}
 */
export function klncoreAlias() {
    return {
        name: 'klncore-alias',
        resolveId(source) {
            if (!source.startsWith(PREFIX)) {
                return null;
            }
            const base = path.join(KLNCORE_SRC, source.slice(PREFIX.length));
            for (const extension of EXTENSIONS) {
                if (fs.existsSync(base + extension)) {
                    return base + extension;
                }
            }
            this.error(`${source} is not a file of klncore/src`);
        },
    };
}
