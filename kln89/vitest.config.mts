import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';
import {glyphsAsText} from '../klncore/tools/glyphsAsText.mjs';

const IGNORED_SCSS = '\0kln89-ignored-scss';

/**
 * KLN89B.tsx imports KLN89B.scss for rollup. The instrument's tests need no styles, so every .scss import resolves to
 * an empty module. The test of the stylesheet compiles it with sass itself.
 */
const ignoreScss = {
    name: 'kln89-ignore-scss',
    enforce: 'pre' as const,
    resolveId: (id: string) => id.endsWith('.scss') ? IGNORED_SCSS : null,
    load: (id: string) => id === IGNORED_SCSS ? 'export default "";' : null,
};

/** The shared core, resolved inside this checkout. The same alias as `paths` in tsconfig.base.json. */
const klncore = (dir: string) => fileURLToPath(new URL(`../klncore/${dir}/`, import.meta.url));

export default defineConfig({
    // NAV 4's glyph table is imported as text, as rollup.config.mjs does
    plugins: [ignoreScss, glyphsAsText()],
    resolve: {
        alias: [
            {find: /^@klncore\/testing\//, replacement: klncore('testing')},
            {find: /^@klncore\//, replacement: klncore('src')},
        ],
    },
    // Same JSX factory as tsconfig.base.json: FSComponent, not React
    oxc: {jsx: {runtime: 'classic', pragma: 'FSComponent.buildComponent', pragmaFrag: 'FSComponent.Fragment'}},
    test: {
        // Set KLN_TEST_LOG=1 to see console.log/info output; stderr is always shown.
        onConsoleLog: (_log, type) => process.env.KLN_TEST_LOG === '1' || type === 'stderr' ? undefined : false,
        coverage: {provider: 'v8', include: ['src/**'], reporter: ['text', 'html']},
        // The stylesheet test parses a template with a <link>; a disabled CSS load counts as loaded instead of printing a trace
        environmentOptions: {happyDOM: {settings: {handleDisabledFileLoadingAsSuccess: true}}},
        projects: [
            {
                extends: true,
                test: {name: 'unit', environment: 'node', include: ['test/unit/**/*.test.ts'], setupFiles: ['test/setup.ts']},
            },
            {
                extends: true,
                test: {name: 'render', environment: 'happy-dom', include: ['test/render/**/*.test.{ts,tsx}'], setupFiles: ['test/setup.ts']},
            },
            {
                extends: true,
                // Flights of minutes of simulated time, every tick of the whole unit: the KLN 90B's timeout
                test: {
                    name: 'flight', environment: 'happy-dom', include: ['test/flight/**/*.test.ts'],
                    setupFiles: ['test/setup.ts'], testTimeout: 60_000,
                },
            },
        ],
    },
});
