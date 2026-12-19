import { defineConfig } from 'vitest/config';

export default defineConfig({ test: {
    // Some of these try every possible world, which takes a while on a busy computer.
    testTimeout: 60_000, include: ['src/**/*.test.ts', 'server/**/*.test.ts'], environment: 'node' } });
