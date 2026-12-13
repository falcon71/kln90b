import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';
import {glyphsAsText} from '../klncore/tools/glyphsAsText.mjs';

const IGNORED_SCSS = '\0kln90b-ignored-scss';

/**
 * KLN90B.tsx imports KLN90B.scss for rollup. Tests need no styles, and compiling them would need sass-embedded, so
 * every .scss import resolves to an empty module.
 */
const ignoreScss = {
    name: 'kln90b-ignore-scss',
    enforce: 'pre' as const,
    resolveId: (id: string) => id.endsWith('.scss') ? IGNORED_SCSS : null,
    load: (id: string) => id === IGNORED_SCSS ? 'export default "";' : null,
};

/** The shared core, resolved inside this checkout. The same alias as `paths` in tsconfig.base.json. */
const klncore = (dir: string) => fileURLToPath(new URL(`../klncore/${dir}/`, import.meta.url));

export default defineConfig({
    // The map's glyph table is imported as text, as rollup.config.mjs does
    plugins: [ignoreScss, glyphsAsText()],
    resolve: {
        alias: [
            {find: /^@klncore\/testing\//, replacement: klncore('testing')},
            {find: /^@klncore\//, replacement: klncore('src')},
        ],
    },
    // Same JSX factory as tsconfig.json: FSComponent, not React
    oxc: {jsx: {runtime: 'classic', pragma: 'FSComponent.buildComponent', pragmaFrag: 'FSComponent.Fragment'}},
    test: {
        // The instrument logs a lot. Set KLN_TEST_LOG=1 to see console.log/info output; stderr is always shown.
        onConsoleLog: (_log, type) => process.env.KLN_TEST_LOG === '1' || type === 'stderr' ? undefined : false,
        // npm run coverage. Only the instrument counts; files no test loads are listed at 0 %, which is the point.
        coverage: {provider: 'v8', include: ['src/**'], reporter: ['text', 'html']},
        projects: [
            {
                extends: true,
                test: {name: 'unit', environment: 'node', include: ['test/unit/**/*.test.ts'], setupFiles: ['test/harness/setup/unit.ts']},
            },
            {
                extends: true,
                // #559: a render test boots a whole unit. Idle that takes well under a second, but the first test of a file
                // also pays the cold start, and on a loaded machine (a full run, CI) such tests took more than Vitest's
                // default of 5 s and failed with a timeout, then passed when run again
                test: {
                    name: 'render', environment: 'happy-dom', include: ['test/render/**/*.test.ts'],
                    setupFiles: ['test/harness/setup/dom.ts'], testTimeout: 30_000,
                },
            },
            {
                extends: true,
                test: {
                    name: 'flight', environment: 'happy-dom', include: ['test/flight/**/*.test.ts'],
                    setupFiles: ['test/harness/setup/dom.ts'], testTimeout: 60_000,
                },
            },
        ],
    },
});
