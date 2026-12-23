/**
 * A short clip of a motion, for a person who reviews it, since a still cannot show a move: `node test/e2e/stories/clip.ts --story <id>
 * --press <selector> [--theme light] --out <dir>`, from `apps/web`, opens the story alone in Storybook's static build (the one
 * `LOOK_STORYBOOK` names, else one it builds), presses what the selector finds with motion allowed, and records what Chromium draws until
 * half a second after. It writes `clip-<id>-<theme>.gif`, played at a quarter of its speed, and `clip-<id>-<theme>.png`, its frames side by
 * side, each with its time since the press in milliseconds. How many frames there are is the machine's; no test runs it, and it asserts
 * nothing.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import sharp from 'sharp';
import { openStory, serveBuilt, storybookFor } from './built.ts';

/** How many times slower than it was drawn the clip plays. */
const SLOWER = 4;

/** How long after the press it records, in milliseconds: past the longest move, so its rest is seen. */
const RECORDS = 500;

/** How wide a frame of the clip is, in pixels. */
const CLIP_WIDE = 960;

/** The strip: how wide a frame of it is, how tall the line of its time, in pixels, and how many stand on a row. */
const STRIP = { wide: 480, line: 24, row: 4 };

/** One frame Chromium drew: its picture, and when, in milliseconds since the press. */
type Shot = { picture: Buffer; at: number };

/** Presses what `press` finds on `page`, and answers what stood before it and each frame drawn after, by Chromium's screencast. */
async function shotsOf(page: Page, press: string) {
  const cdp = await page.context().newCDPSession(page);
  const drawn: Shot[] = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    drawn.push({ picture: Buffer.from(data, 'base64'), at: (metadata.timestamp ?? 0) * 1000 });
    void cdp.send('Page.screencastFrameAck', { sessionId });
  });
  await page.evaluate(() =>
    addEventListener('pointerup', () => (document.body.dataset.clipPressed = String(Date.now())), { capture: true, once: true }),
  );
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  await page.locator(press).first().click();
  const pressed = await page.evaluate(
    (span) =>
      new Promise<number>((done) => {
        const from = Number(document.body.dataset.clipPressed);
        const next = () => (Date.now() - from >= span ? done(from) : requestAnimationFrame(next));
        next();
      }),
    RECORDS,
  );
  await cdp.send('Page.stopScreencast');
  const shots = drawn.map(({ picture, at }) => ({ picture, at: Math.round(at - pressed) }));
  const before = shots.filter(({ at }) => at <= 0).length;
  return shots.slice(Math.max(before - 1, 0));
}

/** Writes the clip of `shots` as `file`, each frame held until the next was drawn, the last for a second. */
async function writeClip(shots: readonly Shot[], file: string) {
  const frames = await Promise.all(shots.map(({ picture }) => sharp(picture).resize({ width: CLIP_WIDE }).png().toBuffer()));
  const delay = shots.map(({ at }, i) => (i + 1 < shots.length ? Math.max(20, (shots[i + 1].at - at) * SLOWER) : 1000));
  await sharp(frames, { join: { animated: true } })
    .gif({ delay, loop: 0 })
    .toFile(file);
}

/** Writes the strip of `shots` as `file`, its frames in rows, each under its time. */
async function writeStrip(shots: readonly Shot[], file: string) {
  const { width, height } = await sharp(shots[0].picture).metadata();
  const tall = Math.round((height * STRIP.wide) / width);
  const cells = await Promise.all(
    shots.map(async ({ picture, at }, i) => {
      const [left, top] = [(i % STRIP.row) * STRIP.wide, Math.floor(i / STRIP.row) * (tall + STRIP.line)];
      const said = `<svg width="${STRIP.wide}" height="${STRIP.line}"><text x="6" y="17" font-size="14" font-family="monospace" fill="white">${at} ms</text></svg>`;
      const frame = await sharp(picture).resize(STRIP.wide, tall).png().toBuffer();
      return [
        { input: Buffer.from(said), left, top },
        { input: frame, left, top: top + STRIP.line },
      ];
    }),
  );
  const rows = Math.ceil(shots.length / STRIP.row);
  const sheet = { width: STRIP.wide * Math.min(STRIP.row, shots.length), height: rows * (tall + STRIP.line) };
  await sharp({ create: { ...sheet, channels: 3, background: 'black' } })
    .composite(cells.flat())
    .png()
    .toFile(file);
}

const { values } = parseArgs({
  options: { story: { type: 'string' }, press: { type: 'string' }, theme: { type: 'string', default: 'dark' }, out: { type: 'string' } },
});
const { story, press, theme, out } = values;
if (!story || !press || !out || (theme !== 'dark' && theme !== 'light'))
  throw new Error('say what to record: --story <id> --press <selector> [--theme dark|light] --out <dir>');
fs.mkdirSync(out, { recursive: true });
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-clip-storybook-'));
const served = await serveBuilt(await storybookFor(folder));
const browser = await chromium.launch();
try {
  const shots = await shotsOf(await openStory(browser, served.at, theme, story), press);
  const file = path.join(out, `clip-${story}-${theme}`);
  await writeClip(shots, `${file}.gif`);
  await writeStrip(shots, `${file}.png`);
  console.log(`clip: ${file}.gif, ${file}.png (${shots.length} frames)`);
} finally {
  await browser.close();
  served.close();
  fs.rmSync(folder, { recursive: true, force: true });
}
