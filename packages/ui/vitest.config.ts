/**
 * ui's tests on Vitest, as `npm test` runs them (`vitest run`): the files `include` names, each file in a process of its own, two
 * files at a time (`tools/guards/test/suite.test.ts` holds every package's bound equal), a test and a hook timed out at 120 s. Material's
 * colour utilities, which the kit's theme module imports by paths Node does not resolve, are transformed rather than loaded as Node
 * would (`test/theme-contrast.test.ts`).
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/*.test.ts'],
    server: { deps: { inline: ['@material/material-color-utilities'] } },
    pool: 'forks',
    isolate: true,
    maxWorkers: 2,
    testTimeout: 120_000,
    hookTimeout: 120_000,
    silent: 'passed-only',
    setupFiles: ['../../tools/test-kit/seat.ts'],
  },
});
