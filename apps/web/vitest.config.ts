/**
 * The board's Vitest, two projects. `node`, its tests under `test/` as `npm test` runs them (`vitest run --project=node`), as every
 * workspace's suite runs: each file in a process of its own, two files at a time (`tools/guards/test/suite.test.ts` holds every package's
 * bound equal, reading this project's, named first), a test and a hook timed out at 120 s, and the kit's `seat.ts` loaded before each
 * file; Material's colour utilities, which the kit's theme module imports by paths Node does not resolve, transformed rather than
 * loaded as Node would (`test/theme-contrast.test.ts`). `look`, the look's browser tests under `test/e2e/`, bounded as `node` is, which
 * `npm run e2e -- --look` runs (`e2e/look.ts`). And
 * `storybook`, which runs every story Storybook finds (`.storybook/main.ts`) in Playwright's Chromium, headless: each a smoke test that it
 * renders, its play function where it has one, and axe as the preview sets it (`error`). `npm run stories` runs it alone
 * (`--project=storybook`), as CI's `e2e-stories` job does, and a whole `npm run e2e` after the look's tests (`e2e/look.ts`); `npm test`
 * never does, since it launches Chromium. The browser is the repository's pinned `playwright`'s, the one CI caches, at the window the
 * look's browser tests and the stories' pictures draw in (1280 × 800). It is built from the board's own Vite config but for the router's
 * plugin, as Storybook is (`.storybook/router.ts`): the addon applies Storybook's `viteFinal` to a bare config, not to this one, and the
 * plugin would write `src/routeTree.gen.ts` again on every run. How many story files it runs at once is `storiesWorkersOf`'s
 * (`.storybook/workers.ts`): one at a time on a person's machine or a step's, which share their memory, since each worker is a Chromium
 * page of its own, about a gigabyte summed over its renderers, and one a core took the run's whole tree to 7.9 GiB on an eight-core
 * machine where one at a time takes 3.7 GiB, of which the Vite server holds 1.7 (the RSS summed over the run and every process under
 * it, Chromium's included); one a core under CI (`CI` set), on a runner that runs nothing else, CI's `e2e-stories` job; and as many as
 * `STORIES_WORKERS` asks anywhere, an ask it refuses throwing here, as the config loads.
 */
import { defineConfig, mergeConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import vite from './vite.config.ts';
import os from 'node:os';
import path from 'node:path';
import { withoutTheRouter } from './.storybook/router.ts';
import { pictureFile } from './.storybook/approved.ts';
import { candidate, referencePath } from './.storybook/candidates.ts';
import { scheme, schemePlugins } from './.storybook/schemeBuild.ts';
import { STORIES_WORKERS, storiesWorkersOf } from './.storybook/workers.ts';

/** The variable the pinned place sets (`test/e2e/stories/pinned.ts`): the stories are compared against their approved pictures. */
const PINNED = 'STORIES_PINNED';

/** The variable that has a run draw candidate pictures (`test/e2e/stories/pinned.ts`, `--candidates`) instead of comparing. */
const CANDIDATES_RUN = 'STORIES_CANDIDATES';

const bound = storiesWorkersOf({ ci: Boolean(process.env.CI), asked: process.env[STORIES_WORKERS], cores: os.availableParallelism() });
if (bound.kind === 'refused') throw new Error(bound.message);

export default mergeConfig(
  { ...vite, plugins: withoutTheRouter(vite.plugins) },
  defineConfig({
    test: {
      silent: 'passed-only',
      projects: [
        {
          test: {
            name: 'node',
            include: ['test/*.test.ts'],
            server: { deps: { inline: ['@material/material-color-utilities'] } },
            pool: 'forks',
            isolate: true,
            maxWorkers: 2,
            testTimeout: 120_000,
            hookTimeout: 120_000,
            setupFiles: ['../../tools/test-kit/seat.ts'],
          },
        },
        {
          test: {
            name: 'look',
            include: ['test/e2e/*.test.ts'],
            pool: 'forks',
            isolate: true,
            maxWorkers: 2,
            testTimeout: 120_000,
            hookTimeout: 120_000,
            setupFiles: ['../../tools/test-kit/seat.ts'],
          },
        },
        {
          extends: true,
          plugins: [storybookTest({ configDir: '.storybook', storybookScript: 'npm run storybook' })],
          css: { postcss: { plugins: schemePlugins() } },
          test: {
            name: 'storybook',
            maxWorkers: bound.workers,
            setupFiles: ['.storybook/compare.ts'],
            provide: { approvedCompare: process.env[PINNED] === '1', drawCandidates: process.env[CANDIDATES_RUN] === '1' },
            browser: {
              enabled: true,
              headless: true,
              provider: playwright({
                contextOptions: { colorScheme: 'dark', reducedMotion: 'reduce', timezoneId: 'UTC', locale: 'en-US' },
              }),
              instances: [{ browser: 'chromium' }],
              viewport: { width: 1280, height: 800 },
              commands: { scheme, candidate },
              expect: {
                toMatchScreenshot: {
                  comparatorName: 'pixelmatch',
                  comparatorOptions: { threshold: 0.1, includeAA: false, allowedMismatchedPixels: 0 },
                  resolveScreenshotPath: ({ arg, ext, root }) => referencePath(root, arg, ext, process.env[CANDIDATES_RUN] === '1'),
                  resolveDiffPath: ({ arg, ext, root, attachmentsDir }) =>
                    path.join(root, attachmentsDir, 'approved', `${pictureFile(arg)}${ext}`),
                },
              },
            },
          },
        },
      ],
    },
  }),
);
