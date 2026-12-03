import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';

/** The shared core, resolved inside this checkout. The same alias as `paths` in tsconfig.base.json. */
const klncore = (dir: string) => fileURLToPath(new URL(`../klncore/${dir}/`, import.meta.url));

export default defineConfig({
    resolve: {
        alias: [
            {find: /^@klncore\/testing\//, replacement: klncore('testing')},
            {find: /^@klncore\//, replacement: klncore('src')},
        ],
    },
    // Same JSX factory as tsconfig.base.json: FSComponent, not React
    oxc: {jsx: {runtime: 'classic', pragma: 'FSComponent.buildComponent', pragmaFrag: 'FSComponent.Fragment'}},
    test: {
        environment: 'node',
        include: ['test/**/*.test.ts'],
        setupFiles: ['test/setup.ts'],
        // Set KLN_TEST_LOG=1 to see console.log/info output; stderr is always shown.
        onConsoleLog: (_log, type) => process.env.KLN_TEST_LOG === '1' || type === 'stderr' ? undefined : false,
        coverage: {provider: 'v8', include: ['src/**'], reporter: ['text', 'html']},
    },
});
