// The MSA grid (klncore/assets/msa.json) as an asset both units ship in their packages, beside the ephemeris file.
// Loaded by the units' rollup configs through Node's type stripping: erasable syntax only, no project imports.
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'node:url';

/** The shipped grid: klncore/assets/msa.json, found from this file, so it does not depend on the working directory. */
export const MSA_SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/msa.json');

/**
 * Rollup plugin that writes the grid as <targetDir>/msa.json when the bundle is generated, where MSA.init loads it
 * (coui://<basePath>/Assets/msa.json). The layout.json is written afterwards from the files of the package.
 * @param targetDir the Assets folder of the instrument inside the package
 */
export function copyMsa(targetDir: string) {
    return {
        name: 'copy-msa',
        generateBundle(): void {
            fs.mkdirSync(targetDir, {recursive: true});
            fs.copyFileSync(MSA_SOURCE, path.join(targetDir, 'msa.json'));
        },
    };
}
