// Loaded by the units' rollup configs through Node's type stripping: erasable syntax only, no project imports.
import {readFileSync} from 'node:fs';
import type {Plugin} from 'rollup';

/** Stands for the unit's version in its src/Version.ts and its resources/manifest.json until the build */
const VERSION_TAG = '[VI]{version}[/VI]';

/** The version in the package.json of the unit that is built, whose folder is the working directory */
export function unitVersion(): string {
    return JSON.parse(readFileSync('package.json', 'utf8')).version;
}

/**
 * Puts the version where the text has the tag. A text without the tag throws: the unit would ship without its version.
 * @param text the content of a file
 * @param version the unit's version
 * @param file names the file in the error
 */
export function injectVersion(text: string, version: string, file: string): string {
    if (!text.includes(VERSION_TAG)) {
        throw new Error(`${file} has no ${VERSION_TAG} for the unit's version`);
    }
    return text.split(VERSION_TAG).join(version);
}

/**
 * Rollup plugin that puts the unit's version into its src/Version.ts, which the unit shows on its screen. The build
 * fails if the bundle has no such file.
 * @param version the unit's version
 */
export function versionInSource(version: string): Plugin {
    let injected = false;
    return {
        name: 'version-in-source',
        buildStart() {
            injected = false;
        },
        transform(code, id) {
            if (!/[\\/]src[\\/]Version\.ts$/.test(id)) {
                return null;
            }
            injected = true;
            // The one line of the file keeps its place, so its source map stays as it is
            return {code: injectVersion(code, version, id), map: null};
        },
        buildEnd(error) {
            if (error === undefined && !injected) {
                this.error('The bundle has no src/Version.ts, so the unit would ship without its version');
            }
        },
    };
}
