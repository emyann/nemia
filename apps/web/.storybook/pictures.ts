/**
 * How a story's picture is compared (`pictureMatcher`): the options of `toMatchScreenshot` in the stories project (`vitest.config.ts`),
 * and in a scratch board's (`test/e2e/redraw.test.ts`).
 */
import path from 'node:path';
import type { BrowserConfigOptions } from 'vitest/node';
import { APPROVED, pictureFile } from './approved.ts';

/** The options a Vitest config takes for `toMatchScreenshot`. */
type Matcher = NonNullable<NonNullable<BrowserConfigOptions['expect']>['toMatchScreenshot']>;

/**
 * The comparison of a story's picture: strict but for anti-aliasing, against its approved picture (`APPROVED`), a difference's files
 * left under the attachments folder by the picture's own name.
 */
export const pictureMatcher = {
  comparatorName: 'pixelmatch',
  comparatorOptions: { threshold: 0.1, includeAA: false, allowedMismatchedPixels: 0 },
  resolveScreenshotPath: ({ arg, ext, root }) => path.join(root, APPROVED, `${pictureFile(arg)}${ext}`),
  resolveDiffPath: ({ arg, ext, root, attachmentsDir }) => path.join(root, attachmentsDir, 'approved', `${pictureFile(arg)}${ext}`),
} satisfies Matcher;
