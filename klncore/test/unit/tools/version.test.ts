import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {rollup, type Plugin} from 'rollup';
import {describe, expect, it} from 'vitest';
import {injectVersion, unitVersion, versionInSource} from '../../../tools/version.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

/** The files of a bundle by their id; the first one is the entry */
async function build(files: Record<string, string>, version: string): Promise<string> {
    const memory: Plugin = {
        name: 'memory',
        resolveId: source => source in files ? source : null,
        load: id => files[id] ?? null,
    };
    // The entry has a name of its own: rollup would take it from the id, and a Windows path has no file name on Linux
    const bundle = await rollup({input: {main: Object.keys(files)[0]}, plugins: [memory, versionInSource(version)]});
    return (await bundle.generate({format: 'es'})).output[0].code;
}

describe('the unit\'s version in the build', () => {
    it('replaces the tag of a text', () => {
        expect(injectVersion('{"package_version": "[VI]{version}[/VI]"}', '2.3B3', 'manifest.json'))
            .toBe('{"package_version": "2.3B3"}');
    });

    it('refuses a text without the tag and names the file', () => {
        expect(() => injectVersion('{"package_version": "1.0"}', '2.3B3', 'manifest.json')).toThrow('manifest.json has no');
    });

    it('reads the version of the package whose folder is the working directory', () => {
        // Vitest runs in klncore, whose version is fixed: the core is never released
        expect(unitVersion()).toBe('0.0.0');
    });

    it.each(['/unit/src/Version.ts', 'E:\\unit\\src\\Version.ts'])('goes into %s', async id => {
        expect(await build({[id]: "export const VERSION = '[VI]{version}[/VI]';"}, '2.3B3')).toContain("const VERSION = '2.3B3';");
    });

    it('goes into no other file', async () => {
        const code = await build({
            '/unit/src/Main.ts': "export {VERSION} from '/unit/src/Version.ts'; export const TEXT = '[VI]{version}[/VI]';",
            '/unit/src/Version.ts': "export const VERSION = '[VI]{version}[/VI]';",
        }, '2.3B3');
        expect(code).toContain("const VERSION = '2.3B3';");
        expect(code).toContain("const TEXT = '[VI]{version}[/VI]';");
    });

    it('fails a build whose bundle has no Version.ts', async () => {
        await expect(build({'/unit/src/Main.ts': 'export const A = 1;'}, '2.3B3')).rejects.toThrow('has no src/Version.ts');
    });

    it.each(['kln90b', 'kln89'])('has its tag in the two files of the %s', unit => {
        for (const file of ['src/Version.ts', 'resources/manifest.json']) {
            expect(injectVersion(readFileSync(resolve(ROOT, unit, file), 'utf8'), '9.9X9', file)).toContain('9.9X9');
        }
    });
});
