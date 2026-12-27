import {mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import resolve from '@rollup/plugin-node-resolve';
import {rollup, type RollupLog} from 'rollup';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {compileProject, IMPORT_EXTENSIONS, sourceKey, typescriptBundle} from '../../../tools/typescriptBundle.mjs';

// The compiler reads real files, so the projects lie in a temporary folder
let dir: string;

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'typescript-bundle-'));
    mkdirSync(join(dir, 'src'));
    write('tsconfig.json', JSON.stringify({
        compilerOptions: {target: 'es2017', jsx: 'react', lib: ['es2017'], types: [], module: 'es2020', moduleResolution: 'bundler', strict: true},
        include: ['src/**/*'],
    }));
});

afterEach(() => rmSync(dir, {recursive: true}));

function write(file: string, text: string): string {
    writeFileSync(join(dir, file), text);
    return join(dir, file);
}

const compile = () => compileProject(join(dir, 'tsconfig.json'));

describe('compileProject', () => {
    it('gives the script of a source without its types', () => {
        const file = write('src/a.ts', 'export const a: number = 1;');
        const {modules, errors} = compile();
        expect(errors).toEqual([]);
        expect(modules.get(sourceKey(file))?.code).toMatch(/^export const a = 1;/);
    });

    it('lowers syntax newer than the target', () => {
        const file = write('src/a.ts', 'export const f = (x: {y: number} | null) => x?.y ?? 0;');
        expect(compile().modules.get(sourceKey(file))?.code).not.toMatch(/\?\.|\?\?/);
    });

    it('writes the value of a const enum of another file, which nothing declares at run time', () => {
        write('src/kind.ts', 'export const enum Kind {A = 7}');
        const file = write('src/a.ts', "import {Kind} from './kind';\nexport const k = Kind.A;");
        expect(compile().modules.get(sourceKey(file))?.code).toMatch(/k = 7\b/);
    });

    it('gives a source map with the text of the source', () => {
        const file = write('src/a.ts', 'export const a: number = 1;');
        const map = JSON.parse(compile().modules.get(sourceKey(file))!.map);
        expect(map.sourcesContent).toEqual(['export const a: number = 1;']);
        expect(map.mappings.length).toBeGreaterThan(0);
    });

    it('reports a type error with its file and line, and still compiles', () => {
        const file = write('src/a.ts', "\nexport const a: number = 'x';");
        const {modules, errors} = compile();
        expect(errors.length).toBe(1);
        expect(errors[0]).toMatch(/a\.ts\(2,14\).*TS2322/);
        expect(modules.has(sourceKey(file))).toBe(true);
    });

    it('reports a syntax error, from which the compiler recovers with a script of its own guess', () => {
        write('src/a.ts', 'export const a = [1, 2;');
        expect(compile().errors.join()).toMatch(/a\.ts\(1,23\).*TS1005/);
    });

    it('reports a built-in newer than the lib of the tsconfig, as Coherent GT lacks it (#560)', () => {
        write('src/a.ts', 'export const a = [[1]].flatMap(x => x);');
        expect(compile().errors.join()).toContain('flatMap');
    });

    it('reports a faulty tsconfig', () => {
        write('src/a.ts', 'export const a = 1;');
        write('tsconfig.json', JSON.stringify({compilerOptions: {noSuchOption: true}, include: ['src/**/*']}));
        expect(compile().errors.join()).toContain('noSuchOption');
    });
});

describe('the rollup plugin typescriptBundle', () => {
    async function build(entry: string, project = dir): Promise<{code: string; warnings: RollupLog[]}> {
        const warnings: RollupLog[] = [];
        const bundle = await rollup({
            input: entry,
            onwarn: warning => warnings.push(warning),
            plugins: [resolve({extensions: IMPORT_EXTENSIONS}), typescriptBundle(join(project, 'tsconfig.json'))],
        });
        return {code: (await bundle.generate({format: 'es'})).output[0].code, warnings};
    }

    it('bundles .ts and .tsx files imported without an extension', async () => {
        write('src/one.ts', 'export const one: number = 1;');
        write('src/two.tsx', 'export const two: number = 2;');
        const {code, warnings} = await build(write('src/a.ts',
            "import {one} from './one';\nimport {two} from './two';\nexport const sum: number = one + two;"));
        expect(code).toContain('const one = 1;');
        expect(code).toContain('const two = 2;');
        expect(warnings).toEqual([]);
    });

    it('bundles a project whose path goes through a link (#625)', async () => {
        write('src/one.ts', 'export const one: number = 1;');
        write('src/a.ts', "import {one} from './one';\nexport const two: number = one + 1;");
        const link = `${dir}-link`;
        // A junction needs no rights on Windows; the other systems ignore the type and make a symbolic link
        symlinkSync(dir, link, 'junction');
        try {
            const {code, warnings} = await build(join(link, 'src/a.ts'), link);
            expect(code).toContain('const one = 1;');
            expect(code).toContain('const two = one + 1;');
            expect(warnings).toEqual([]);
        } finally {
            rmSync(link);
        }
    });

    it('warns about a type error and does not stop the build', async () => {
        const {code, warnings} = await build(write('src/a.ts', "export const a: number = 'x';"));
        expect(code).toContain("const a = 'x';");
        expect(warnings.map(w => w.message).join()).toContain('TS2322');
    });
});
