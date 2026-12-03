import {defineConfig} from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        include: ['test/**/*.test.ts'],
        setupFiles: ['test/setup.ts'],
        // Set KLN_TEST_LOG=1 to see console.log/info output; stderr is always shown.
        onConsoleLog: (_log, type) => process.env.KLN_TEST_LOG === '1' || type === 'stderr' ? undefined : false,
        coverage: {provider: 'v8', include: ['src/**'], reporter: ['text', 'html']},
    },
});
