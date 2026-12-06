/**
 * Draws the board's PNG icons from `icons/icon.svg`, the one source of the mark: `npm run icons`, from `apps/web`.
 * `public/favicon.svg` is the same mark cropped and simplified by hand for 16 px: redraw it with `icon.svg`, since this script does not. It writes
 * `public/icon-192.png`, `public/icon-512.png` and `public/apple-touch-icon.png` (180) with Playwright's Chromium, and the files are
 * committed, so a build draws nothing. Run it again when the icon changes, and edit no PNG by hand.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const SIZES = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'apple-touch-icon.png', size: 180 },
] as const;

const root = path.resolve(import.meta.dirname, '..');
const svg = (await readFile(path.join(root, 'icons/icon.svg'), 'utf8')).trim();
const browser = await chromium.launch();
try {
  for (const { file, size } of SIZES) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<!doctype html><style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await writeFile(path.join(root, 'public', file), await page.screenshot({ type: 'png', omitBackground: false }));
    await page.close();
  }
} finally {
  await browser.close();
}
