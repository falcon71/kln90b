import {describe, expect, it} from 'vitest';
import {readdirSync, readFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// tsconfig.base.json sets module es2020 so that the build tools and the test support may use import.meta, which
// means the type check no longer flags it in the sources that ship. Coherent GT (es2017) cannot run import.meta or a
// dynamic import(), so this test walks the sources of both units and of the core.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const SHIPPED = ['klncore/src', 'kln90b/src', 'kln89/src'];

function sourceFiles(dir: string): string[] {
    return readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
        const path = join(dir, entry.name);
        return entry.isDirectory() ? sourceFiles(path) : /\.tsx?$/.test(entry.name) ? [path] : [];
    });
}

const COMMENTS_AND_STRINGS = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\[\s\S])*`/g;

/** The code of a source text: block and line comments blanked, line breaks kept. A string is skipped over whole, because a // inside it is no comment */
function withoutComments(text: string): string {
    return text.replace(COMMENTS_AND_STRINGS, match => match.startsWith('/') ? match.replace(/[^\n]/g, ' ') : match);
}

const FORBIDDEN = /\bimport\.meta\b|\bimport\s*\(/;

describe('the shipped sources', () => {
    it('are found: the walk reaches files of all three projects', () => {
        for (const dir of SHIPPED) {
            expect(sourceFiles(join(ROOT, dir)).length, dir).toBeGreaterThan(10);
        }
    });

    it('use no import.meta and no dynamic import() outside comments', () => {
        const offenders = SHIPPED.flatMap(dir => sourceFiles(join(ROOT, dir)))
            .filter(file => FORBIDDEN.test(withoutComments(readFileSync(file, 'utf8'))))
            .map(file => file.slice(ROOT.length + 1).split('\\').join('/'));
        expect(offenders).toEqual([]);
    });

    it('sees a forbidden construct in code and none in a comment', () => {
        expect(FORBIDDEN.test(withoutComments('const u = import.meta.url;'))).toBe(true);
        expect(FORBIDDEN.test(withoutComments('const m = await import("./x");'))).toBe(true);
        expect(FORBIDDEN.test(withoutComments('// import.meta and import( are no good\n/* import(\n) */ const a = 1;'))).toBe(false);
        expect(FORBIDDEN.test(withoutComments("import {a} from './a';"))).toBe(false);
    });
});

// #708: the sim freezes on a nearest search with an invalid position. KLNFacilityLoader.startSimSearchSession guards every session of the sim, so
// no other code may start one: not over the SDK's facility loader, which only the platforms build, and not over Coherent
describe('the nearest searches of the sim (#708)', () => {
    /** The files with a line of code that matches, with the number of those lines */
    const filesWith = (pattern: RegExp): string[] => SHIPPED.flatMap(dir => sourceFiles(join(ROOT, dir))).flatMap(path => {
        const lines = withoutComments(readFileSync(path, 'utf8')).split('\n').filter(line => pattern.test(line)).length;
        return lines === 0 ? [] : [`${path.slice(ROOT.length + 1).replace(/\\/g, '/')} ${lines}`];
    }).sort();

    it('are started in one place, behind the guard', () => {
        expect(filesWith(/actualFacilityLoader\s*\.\s*startNearestSearchSession/)).toEqual(['klncore/src/data/navdata/KLNFacilityLoader.ts 1']);
        expect(filesWith(/guardNearestSearch\(await this\.actualFacilityLoader\.startNearestSearchSession/)).toEqual(['klncore/src/data/navdata/KLNFacilityLoader.ts 1']);
    });

    it('have no other way to the sim', () => {
        expect(filesWith(/SEARCH_NEAREST|START_NEAREST_SEARCH/)).toEqual([]);
        expect(filesWith(/new FacilityLoader\(/)).toEqual(['kln89/src/KLN89BPlatform.ts 1', 'kln90b/src/KLN90BPlatform.ts 1']);
    });
});
