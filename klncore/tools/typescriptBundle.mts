// Loaded by the units' rollup configs through Node's type stripping: erasable syntax only, no project imports.
import {realpathSync} from 'node:fs';
import path from 'node:path';
import type {Plugin} from 'rollup';
import {API, formatDiagnostics} from 'typescript/sync';

/**
 * The extensions of the sources for the resolve plugin, in the order it tries them: our imports name no extension.
 * The others are the ones it has by default.
 */
export const IMPORT_EXTENSIONS = ['.ts', '.tsx', '.mjs', '.js', '.json', '.node'];

/** A module as rollup loads it */
export interface CompiledModule {
    code: string;
    map: string;
}

/** What the compiler makes of a project */
export interface CompiledProject {
    /** The scripts and their source maps by the path of the source, as sourceKey spells it */
    modules: Map<string, CompiledModule>;
    /** The errors it reports, each with its file and line */
    errors: string[];
}

/**
 * One spelling for the path of a source: rollup's ids have the separators of the system, the compiler's have slashes.
 * Symbolic links and junctions are resolved, because rollup names a file by its real path, while the compiler keeps the
 * path of the tsconfig (#625).
 */
export function sourceKey(file: string): string {
    let real = path.resolve(file);
    try {
        real = realpathSync.native(real);
    } catch {
        // Not a file on the disk, as the virtual module of a plugin: it keeps its name
    }
    return real.split(path.sep).join('/');
}

/**
 * Type checks and compiles the files of a tsconfig, as tsc does. It is one program and not a file at a time, because
 * the value of a `const enum` is written into the files that use it, for which the compiler needs the enum's file.
 *
 * This is TypeScript's own API, new in 7.1. @rollup/plugin-typescript needs the API of TypeScript 6, which 7 no longer
 * has.
 * @param tsconfig path of the tsconfig, relative to the working directory
 */
export function compileProject(tsconfig: string): CompiledProject {
    const api = new API();
    try {
        const config = api.parseConfigFile(path.resolve(tsconfig));
        // inlineSources: the source map carries the text of the sources, for the debugger of the sim
        const program = api.createProgram(config.fileNames, {...config.options, sourceMap: true, inlineSources: true});
        const found = [
            ...config.errors,
            ...program.getProgramDiagnostics(),
            ...program.getGlobalDiagnostics(),
            ...program.getSyntacticDiagnostics(),
            ...program.getSemanticDiagnostics(),
        ];
        const modules = new Map<string, CompiledModule>();
        for (const [file, output] of program.emitToString().outputFiles) {
            if (output.sourceFileName === undefined) {
                continue;
            }
            const key = sourceKey(output.sourceFileName);
            const module = modules.get(key) ?? {code: '', map: ''};
            module[file.endsWith('.map') ? 'map' : 'code'] = output.text;
            modules.set(key, module);
        }
        return {modules, errors: found.map(one => formatDiagnostics([one], api).trimEnd())};
    } finally {
        api.close();
    }
}

/**
 * Rollup plugin that compiles the unit and the core. A type error is a warning of the build and does not stop it; the
 * type check (npm run typecheck) is what fails.
 * @param tsconfig the tsconfig of the sources that ship, relative to the unit's folder
 */
export function typescriptBundle(tsconfig: string): Plugin {
    let modules = new Map<string, CompiledModule>();
    return {
        name: 'typescript-bundle',
        buildStart() {
            const project = compileProject(tsconfig);
            modules = project.modules;
            for (const error of project.errors) {
                this.warn(error);
            }
        },
        load(id) {
            return modules.get(sourceKey(id)) ?? null;
        },
    };
}
