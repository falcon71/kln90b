// Loaded by rollup.config.mjs through Node's type stripping: erasable syntax only, no project imports.
import {mkdirSync, writeFileSync} from "node:fs";
import {dirname} from "node:path";

/** Where the generated ephemeris file lies in the packaged community folder. */
export const EPHEMERIS_PACKAGE_PATH = 'html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/Assets/gps_ephemeris.json';

/**
 * Writes the generated ephemeris file into a packaged community folder. The layout.json is written afterwards from
 * the files of the package (klncore/tools/packageLayout.mts), so the file needs no entry made here.
 * @param outputDir the packaged community folder
 * @param json the text of the ephemeris file
 */
export function writePackagedEphemeris(outputDir: string, json: string): void {
    const file = `${outputDir}/${EPHEMERIS_PACKAGE_PATH}`;
    mkdirSync(dirname(file), {recursive: true});
    writeFileSync(file, json);
}
