/**
 * The runs graph under a real wheel, a real mouse, real fingers and a window that changes size, on its page's story in Storybook's static
 * build: a plain wheel and one finger scroll the page past it, Ctrl or Cmd and the wheel and two fingers zoom it and leave the page, a
 * drag that starts on a run moves the view and picks nothing, and under reduced motion Fit, a pick and a list opened are there at
 * once. `npm run e2e -- --look` runs this; it launches Chromium.
 */
import assert from 'node:assert/strict';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { scratch } from 'test-kit/scratch';
import { WAITED } from '../waits.ts';
import { openStory, serveBuilt, storybookFor } from './stories/built.ts';

const STORY = 'pages-runsgraph--at-rest';

/** The page at 360 pixels, where the graph is larger than its room and the minimap is shown. */
const CROPPED = 'pages-runsgraph--narrow';

/** The graph alone, one of its runs with parts still to start. */
const PARTED = 'run-runsgraphplace--with-parts';

/** How far the graph's box stands from the window's top, how its ground is moved and zoomed, and how much the page itself is. */
const stands = (page: Page) =>
  page.evaluate(() => {
    const ground = new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')!).transform);
    return {
      top: Math.round(document.querySelector('.react-flow')!.getBoundingClientRect().top),
      x: Math.round(ground.e),
      y: Math.round(ground.f),
      zoom: Number(ground.a.toFixed(3)),
      page: window.visualViewport!.scale,
    };
  });

/** The middle of the run `csan` in the window. */
const onRun = async (page: Page) => {
  const box = (await page.locator('[data-graph-run$="csan"]').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** The middle of the minimap, once it is scrolled into the window. */
const onMap = async (page: Page) => {
  const map = page.locator('[data-minimap][data-shown="true"] svg');
  await map.scrollIntoViewIfNeeded();
  const box = (await map.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Waits until `stands` keeps `holds`, and gives it. */
const until = async (page: Page, holds: (now: Awaited<ReturnType<typeof stands>>) => boolean) => {
  let now = await stands(page);
  for (let looks = 0; looks < 60 && !holds(now); looks += 1) {
    await page.evaluate(() => new Promise(requestAnimationFrame));
    now = await stands(page);
  }
  return now;
};

/** What `stands` says once two looks in a row, ten frames apart, say the same: a flung page has come to rest. */
const atRest = async (page: Page) => {
  let [was, now] = [null as Awaited<ReturnType<typeof stands>> | null, await stands(page)];
  while (was === null || was.top !== now.top) {
    for (let frames = 0; frames < 10; frames += 1) await page.evaluate(() => new Promise(requestAnimationFrame));
    [was, now] = [now, await stands(page)];
  }
  return now;
};

describe('the runs graph', WAITED, () => {
  let browser: Browser;
  let served: Awaited<ReturnType<typeof serveBuilt>>;
  beforeAll(async () => {
    served = await serveBuilt(await storybookFor(scratch('nemia-runs-graph-storybook-')));
    browser = await chromium.launch();
  }, WAITED.timeout);
  afterAll(async () => {
    await browser?.close();
    served?.close();
  });

  test('a plain wheel scrolls the page and leaves the zoom; Ctrl and the wheel zoom the graph and leave the page', async () => {
    const page = await openStory(browser, served.at, 'dark', STORY);
    const { x, y } = await onRun(page);
    const was = await stands(page);
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 120);
    const scrolled = await until(page, (now) => now.top !== was.top);
    assert.ok(scrolled.top < was.top, 'the page scrolled');
    assert.deepEqual({ ...scrolled, top: was.top }, was, 'and nothing else');
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -200);
    const zoomed = await until(page, (now) => now.zoom !== was.zoom);
    await page.keyboard.up('Control');
    assert.ok(zoomed.zoom > was.zoom, 'the graph is zoomed');
    assert.equal(zoomed.page, 1);
    await page.keyboard.down('Meta');
    await page.mouse.wheel(0, -100);
    const larger = await until(page, (now) => now.zoom !== zoomed.zoom);
    assert.ok(larger.zoom > zoomed.zoom, 'and so by Cmd');
    assert.deepEqual([larger.top, larger.page], [zoomed.top, 1], 'which leaves the page');
    const map = await onMap(page);
    await page.mouse.move(map.x, map.y);
    const shown = await atRest(page);
    await page.mouse.wheel(0, -100);
    for (let frames = 0; frames < 10; frames += 1) await page.evaluate(() => new Promise(requestAnimationFrame));
    assert.deepEqual(await atRest(page), shown, 'over the minimap it does nothing');
    await page.keyboard.up('Meta');
    await page.context().close();
  });

  test('one finger scrolls the page and leaves the graph; two zoom it and leave the page', async () => {
    const page = await openStory(browser, served.at, 'dark', STORY);
    const fingers = await page.context().newCDPSession(page);
    await fingers.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    await page.reload();
    await page.locator(`body[data-story-finished="${STORY}"]`).waitFor({ state: 'attached' });
    const { x, y } = await onRun(page);
    const was = await stands(page);
    await fingers.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const up of [15, 30, 45, 60, 75, 90])
      await fingers.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - up }] });
    await fingers.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until(page, (now) => now.top !== was.top);
    const scrolled = await atRest(page);
    assert.ok(scrolled.top < was.top, 'the page scrolled');
    assert.deepEqual({ ...scrolled, top: was.top }, was, 'and nothing else');
    const at = await onRun(page);
    const two = (apart: number) => [
      { x: at.x - apart, y: at.y, id: 0 },
      { x: at.x + apart, y: at.y, id: 1 },
    ];
    await fingers.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(30) });
    for (const apart of [40, 55, 70]) await fingers.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(apart) });
    await fingers.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const zoomed = await until(page, (now) => now.zoom !== was.zoom);
    assert.ok(zoomed.zoom > was.zoom, 'the graph is zoomed');
    assert.deepEqual([zoomed.top, zoomed.page], [scrolled.top, 1], 'and the page is not');
    await page.context().close();
  });

  test('one finger on the minimap moves the view and leaves the page', async () => {
    const page = await openStory(browser, served.at, 'dark', CROPPED);
    const fingers = await page.context().newCDPSession(page);
    await fingers.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    await page.reload();
    await page.locator(`body[data-story-finished="${CROPPED}"]`).waitFor({ state: 'attached' });
    const { x, y } = await onMap(page);
    const was = await atRest(page);
    await fingers.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const on of [5, 10, 15, 20])
      await fingers.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + on, y: y - on }] });
    await fingers.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const moved = await until(page, (now) => now.x !== was.x);
    assert.ok(moved.x < was.x, 'the view went with the finger');
    assert.deepEqual([moved.top, moved.zoom], [was.top, was.zoom]);
    await page.context().close();
  });

  test('the whole graph is shown again as its room changes, after a press that moves nothing too, until a drag moves the view', async () => {
    const page = await openStory(browser, served.at, 'dark', STORY);
    const { width, height } = page.viewportSize()!;
    const whole = page.locator('button[aria-disabled="true"]', { hasText: 'Fit' });
    const wide = await stands(page);
    await page.setViewportSize({ width: width - 200, height });
    const narrower = await until(page, (now) => now.zoom !== wide.zoom);
    assert.ok(narrower.zoom < wide.zoom, 'untouched, it is taken again');
    await whole.waitFor();
    const ground = (await page.locator('.react-flow').boundingBox())!;
    await page.mouse.click(ground.x + 8, ground.y + 8);
    await page.setViewportSize({ width, height });
    assert.deepEqual(await until(page, (now) => now.zoom === wide.zoom), wide, 'after a press on the ground too');
    await whole.waitFor();
    await page.mouse.move(ground.x + 8, ground.y + 8);
    await page.mouse.down();
    await page.mouse.move(ground.x + 48, ground.y + 38, { steps: 4 });
    await page.mouse.up();
    const dragged = await stands(page);
    await page.setViewportSize({ width: width - 200, height });
    const left = await atRest(page);
    assert.deepEqual([left.x, left.y, left.zoom], [dragged.x, dragged.y, dragged.zoom], 'dragged, it stays where it was put');
    await page.context().close();
  });

  test('a drag that starts on a run moves the view and picks nothing; a press on it does', async () => {
    const page = await openStory(browser, served.at, 'dark', STORY);
    const picked = page.locator('[data-graph-run][aria-pressed="true"]');
    const { x, y } = await onRun(page);
    const was = await stands(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 30, { steps: 4 });
    await page.mouse.up();
    const moved = await stands(page);
    assert.deepEqual([moved.x - was.x, moved.y - was.y, moved.zoom], [40, 30, was.zoom]);
    for (let frames = 0; frames < 15; frames += 1) await page.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await picked.count(), 0, 'nor once a press held back would have come');
    await page.mouse.click(x + 40, y + 30);
    await picked.waitFor({ state: 'attached' });
    assert.match((await picked.getAttribute('data-graph-run'))!, /csan$/);
    await page.context().close();
  });

  test('a press that slips by a pixel or two still picks the run', async () => {
    const page = await openStory(browser, served.at, 'dark', STORY);
    const { x, y } = await onRun(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 1, y);
    await page.mouse.move(x + 2, y + 1);
    await page.mouse.up();
    await page.locator('[data-graph-run$="csan"][aria-pressed="true"]').waitFor({ state: 'attached' });
    await page.context().close();
  });

  test('under reduced motion a step of the zoom and Fit are there at once', async () => {
    const page = await openStory(browser, served.at, 'dark', STORY, { still: true });
    const was = await stands(page);
    const press = (name: string) =>
      page.getByRole('button', { name }).evaluate((button: HTMLElement) => {
        button.click();
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
    await press('Zoom in');
    assert.ok((await stands(page)).zoom > was.zoom);
    await press('Fit');
    assert.deepEqual(await stands(page), was);
    await page.context().close();
  });

  test('under reduced motion a run picked and a list of parts opened are there at once', async () => {
    const page = await openStory(browser, served.at, 'dark', PARTED, { still: true });
    const drawn = () =>
      page.evaluate(() => [
        document.querySelector<HTMLElement>('.react-flow__viewport')!.style.transform,
        ...[...document.querySelectorAll('[data-shape]')].map((shape) => Math.round(shape.getBoundingClientRect().height)),
      ]);
    const was = await drawn();
    for (const name of [/9 parts to come/, /^csan/]) {
      await page.getByRole('button', { name }).evaluate((button: HTMLElement) => {
        button.click();
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      const now = await drawn();
      assert.notDeepEqual(now, was);
      for (let frames = 0; frames < 5; frames += 1) await page.evaluate(() => new Promise(requestAnimationFrame));
      assert.deepEqual(await drawn(), now, String(name));
    }
    await page.context().close();
  });
});
