/// <reference types="node" />
// Loaded by the units' rollup configs through Node's type stripping: erasable syntax only, no project imports.
import {readdirSync, statSync, writeFileSync} from "node:fs";
import {join} from "node:path";

/** The two files of a package root that the layout does not list. */
const UNLISTED = ['layout.json', 'manifest.json'];

/** Milliseconds from 1601-01-01, where the Windows file time starts, to the Unix epoch. */
const FILE_TIME_EPOCH_MS = 11644473600000;

/**
 * A modification time as a Windows file time (units of 100 ns since 1601), in decimal digits: the milliseconds since
 * 1601, and a millisecond is 10000 units. The digits are handled as text from here on, because a parse and stringify
 * of the layout is not guaranteed to keep 18 digits.
 * @param mtimeMs milliseconds since the Unix epoch, as fs.Stats.mtimeMs gives them
 */
export function fileTimeDigits(mtimeMs: number): string {
    return `${Math.floor(mtimeMs) + FILE_TIME_EPOCH_MS}0000`;
}

/** All files below a folder, as paths relative to it with forward slashes. */
function filesBelow(dir: string, prefix: string = ''): string[] {
    const files: string[] = [];
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
        if (entry.isDirectory()) {
            files.push(...filesBelow(join(dir, entry.name), `${prefix}${entry.name}/`));
        } else {
            files.push(prefix + entry.name);
        }
    }
    return files;
}

/**
 * The text of the layout.json of a packaged community folder: every file of the package with its size and date,
 * sorted by path. The sim checks a package against it, so it is generated from the files the build has written.
 * @param packageDir the packaged community folder
 */
export function packageLayoutJson(packageDir: string): string {
    const entries = filesBelow(packageDir)
        .filter(path => !UNLISTED.includes(path))
        .sort((a, b) => a < b ? -1 : a > b ? 1 : 0)
        .map(path => {
            const stats = statSync(join(packageDir, path));
            // The date goes in as digits: JSON.stringify would round it
            return `    {\n      "path": ${JSON.stringify(path)},\n      "size": ${stats.size},\n      "date": ${fileTimeDigits(stats.mtimeMs)}\n    }`;
        });
    return entries.length === 0 ? '{\n  "content": []\n}\n' : `{\n  "content": [\n${entries.join(',\n')}\n  ]\n}\n`;
}

/**
 * Writes the layout.json of a packaged community folder. Call it when every other file of the package is written.
 * @param packageDir the packaged community folder
 */
export function writePackageLayout(packageDir: string): void {
    writeFileSync(join(packageDir, 'layout.json'), packageLayoutJson(packageDir));
}
