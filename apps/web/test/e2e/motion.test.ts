/**
 * What moves in the look's stories, and that it holds still for a person who asked for reduced motion: each story opened alone in
 * Storybook's static build (`stories/built.ts`), once as the browser draws motion and once told nothing may move. The second needs the
 * browser's own media (`reducedMotion`), which a play function cannot set, so it is read here and not in `npm run stories`.
 * `npm run e2e -- --look` runs this, and a whole `npm run e2e` first; it needs Chromium.
 */
import { afterAll, beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { chromium, type Browser, type Page } from 'playwright';
import { scratch } from 'test-kit/scratch';
import { WAITED } from '../waits.ts';
import { builtIds, openStory, serveBuilt, storybookFor } from './stories/built.ts';

let browser: Browser;
let served: { at: string; close: () => void };
let ids: string[];
beforeAll(async () => {
  const dir = await storybookFor(scratch('nemia-motion-storybook-'));
  ids = builtIds(dir);
  served = await serveBuilt(dir);
  browser = await chromium.launch();
}, WAITED.timeout);
afterAll(async () => {
  await browser?.close();
  served?.close();
});

/** What moves on each graph of the page: where, whether on the pulse's own layer, and how. */
const animated = (page: Page) =>
  page.locator('[data-run-steps]').evaluateAll((rails) =>
    rails.flatMap((rail) =>
      [rail, ...rail.querySelectorAll('*')]
        .map((element) => ({ element, style: getComputedStyle(element) }))
        .filter(({ style }) => style.animationName !== 'none')
        .map(({ element, style }) => ({
          at: element.closest('[data-step]')?.getAttribute('data-mark') ?? 'the graph',
          layer: element.hasAttribute('data-step-pulse'),
          name: style.animationName,
          duration: style.animationDuration,
          count: style.animationIterationCount,
          easing: style.animationTimingFunction,
        })),
    ),
  );

test(
  'REFUSED: the step at work pulses on a layer of its own, and nothing else on a graph moves, nor it under reduced motion',
  WAITED,
  async () => {
    const rails = ids.filter((id) => id.startsWith('look-graphmark--'));
    assert.ok(rails.length >= 2, `the graph's stories are built: ${rails.join(' ')}`);
    const states: (string | null)[] = [];
    const moving: Awaited<ReturnType<typeof animated>> = [];
    const still: Awaited<ReturnType<typeof animated>> = [];
    for (const id of rails) {
      const page = await openStory(browser, served.at, 'dark', id);
      const held = await openStory(browser, served.at, 'dark', id, { still: true });
      try {
        states.push(
          ...(await page.locator('[data-run-steps] [data-step]').evaluateAll((bars) => bars.map((bar) => bar.getAttribute('data-mark')))),
        );
        moving.push(...(await animated(page)));
        still.push(...(await animated(held)));
      } finally {
        await page.context().close();
        await held.context().close();
      }
    }
    assert.ok(states.includes('yours') && states.includes('failure'), `the stories draw other states: ${states}`);
    const pulse = (at: string) => ({
      at,
      layer: true,
      name: 'step-pulse',
      duration: '2.4s',
      count: 'infinite',
      easing: 'cubic-bezier(0.2, 0, 0, 1)',
    });
    const at = states.filter((state) => state === 'alive');
    assert.ok(at.length > 0, `the stories draw a step at work: ${states}`);
    assert.deepEqual(moving, at.map(pulse), 'each step at work pulses, on its layer alone, and nothing else moves');
    assert.deepEqual(still, [], 'under reduced motion, nothing on a graph moves');
  },
);

/** The running line's title in Trace's story of it: the animation it runs and the image its text is painted with. */
const shimmerOf = (page: Page) =>
  page
    .locator('[data-status="running"] [data-slot="trace-title"]')
    .evaluate((title) => ({ animation: getComputedStyle(title).animationName, image: getComputedStyle(title).backgroundImage }));

test("a trace's running title shimmers, and holds still where the person asked for reduced motion", WAITED, async () => {
  const moving = await openStory(browser, served.at, 'dark', 'look-trace--running');
  const still = await openStory(browser, served.at, 'dark', 'look-trace--running', { still: true });
  try {
    const shimmer = await shimmerOf(moving);
    assert.equal(shimmer.animation, 'tw-shimmer', 'it shimmers');
    assert.match(shimmer.image, /gradient/);
    assert.deepEqual(await shimmerOf(still), { animation: 'none', image: 'none' });
  } finally {
    await moving.context().close();
    await still.context().close();
  }
});

/**
 * What one frame of a pressed story shows of the items `watch` names: how many, how many leave, their opacities and heights, and
 * the box's.
 */
type Frame = { count: number; leaving: number; reached: number; opacity: number[]; height: number[]; box: number; transform: string[] };

/**
 * Presses the button called `press` in the story, or what `press` selects where it opens with an attribute (`[…]`), and reads
 * `count` frames, the first one in the same turn as the press: the items `watch` names, and the height of the box `box` names.
 */
const pressed = (page: Page, press: string, watch: string, box: string, count: number) =>
  page.evaluate(
    async ({ press, watch, box, count }) => {
      const button = press.startsWith('[')
        ? document.querySelector<HTMLElement>(press)
        : [...document.querySelectorAll('button')].find((one) => one.textContent === press);
      if (!button) throw new Error(`no button called ${press}`);
      const frames: Frame[] = [];
      button.click();
      await new Promise<void>((done) => {
        const read = () => {
          const items = [...document.querySelectorAll(watch)];
          frames.push({
            count: items.length,
            leaving: items.filter((one) => one.hasAttribute('data-leaving')).length,
            reached: items.filter(
              (one) => one.hasAttribute('data-leaving') && one.hasAttribute('inert') && one.getAttribute('aria-hidden') === 'true',
            ).length,
            opacity: items.map((one) => Number(getComputedStyle(one).opacity)),
            height: items.map((one) => one.getBoundingClientRect().height),
            box: document.querySelector(box)?.getBoundingClientRect().height ?? 0,
            transform: items.map((one) => getComputedStyle(one).transform),
          });
          if (frames.length < count) requestAnimationFrame(read);
          else done();
        };
        read();
      });
      return frames;
    },
    { press, watch, box, count },
  );

/** A story opened, as the browser draws motion or told nothing may move, given to `run` and closed after. */
async function opened(id: string, still: boolean, run: (page: Page) => Promise<void>) {
  const page = await openStory(browser, served.at, 'dark', id, { still });
  try {
    await page.waitForFunction(() =>
      [...document.querySelectorAll('[data-moving], [data-page-fade]')].every(
        (item) =>
          !item.hasAttribute('data-leaving') && getComputedStyle(item).opacity === '1' && getComputedStyle(item).transform === 'none',
      ),
    );
    await run(page);
  } finally {
    await page.context().close();
  }
}

test('a card that leaves fades in place and is out of reach, the others closing the gap; a card that comes fades in', WAITED, async () => {
  await opened('look-moving--cards', false, async (page) => {
    const left = await pressed(page, 'Remove one', '[data-moving]', '[data-moving-box]', 40);
    assert.ok(
      left.some((frame) => frame.count === 4 && frame.leaving === 1),
      'the card is still drawn as it leaves',
    );
    assert.ok(
      left.every((frame) => frame.reached === frame.leaving),
      'and a leaving card is inert and hidden from the first frame it is marked',
    );
    assert.ok(
      left.some((frame) => frame.leaving === 1 && frame.opacity.some((opacity) => opacity < 1)),
      'the leaving card fades',
    );
    const last = left.at(-1);
    assert.deepEqual([last?.count, last?.leaving], [3, 0], 'it is gone by the last frame');
    assert.ok(
      last?.transform.every((transform) => transform === 'none'),
      `the others rest in their place: ${last?.transform}`,
    );
    const came = await pressed(page, 'Add one', '[data-moving]', '[data-moving-box]', 40);
    assert.ok(
      came.some((frame) => frame.opacity.some((opacity) => opacity < 1)),
      'the card that comes fades in',
    );
    assert.equal(came.at(-1)?.count, 4);
  });
  await opened('look-moving--cards', true, async (page) => {
    const left = await pressed(page, 'Remove one', '[data-moving]', '[data-moving-box]', 20);
    assert.ok(
      left.every((frame) => frame.leaving === 0) && left.at(-1)?.count === 3,
      'under reduced motion the card is gone at once, and none is ever leaving',
    );
    const came = await pressed(page, 'Add one', '[data-moving]', '[data-moving-box]', 20);
    assert.ok(
      came.every((frame) => frame.opacity.every((opacity) => opacity === 1)),
      'and the card that comes is drawn whole',
    );
  });
});

test('a row that leaves fades and folds, and the frame follows; under reduced motion it is gone at once', WAITED, async () => {
  await opened('look-moving--rows', false, async (page) => {
    const left = await pressed(page, 'Remove one', '[data-moving]', '[data-moving-box]', 40);
    const first = left[0];
    const leaving = left.filter((frame) => frame.leaving === 1);
    assert.ok(leaving.length > 0, 'the row is still drawn as it leaves, and out of reach');
    const folded = leaving.map((frame) => Math.min(...frame.height));
    assert.ok(Math.min(...folded) < Math.max(...(first?.height ?? [0])), `the row folds before it goes: ${folded}`);
    const last = left.at(-1);
    assert.ok(last && last.count === 2 && last.box < (first?.box ?? 0), 'the frame follows the fold');
  });
  await opened('look-moving--rows', true, async (page) => {
    const left = await pressed(page, 'Remove one', '[data-moving]', '[data-moving-box]', 20);
    assert.ok(left.every((frame) => frame.leaving === 0) && left.at(-1)?.count === 2, 'gone at once');
  });
});

test("the wall's row folds what a press on its switch brings and takes; under reduced motion each is at once", WAITED, async () => {
  const asked = (page: Page, count: number) => pressed(page, '[data-wall-switch] input', '[data-wall-folds="ask"]', '[data-wall]', count);
  const takenBack = (page: Page) => pressed(page, '[data-wall-switch] input', '[data-wall-folds="allowed"]', '[data-wall]', 40);
  await opened('store-wallrow--missing', false, async (page) => {
    const frames = await asked(page, 40);
    const heights = frames.flatMap((frame) => frame.height);
    const whole = heights.at(-1) ?? 0;
    assert.ok(whole > 0, 'the ask is open by the last frame');
    assert.ok(
      heights.some((height) => height < whole),
      `the ask folds open: ${heights}`,
    );
  });
  await opened('store-wallrow--missing', true, async (page) => {
    const heights = (await asked(page, 20)).flatMap((frame) => frame.height);
    assert.ok(heights.length > 0 && heights.every((height) => height === heights.at(-1)), `open at once: ${heights}`);
  });
  await opened('store-wallrow--bare', false, async (page) => {
    const frames = await takenBack(page);
    const boxes = frames.map((frame) => frame.box);
    const first = boxes[0];
    const last = boxes.at(-1);
    assert.ok(first !== undefined && last !== undefined, 'the row was watched');
    assert.ok(last < first && frames.at(-1)?.count === 0, `who allowed it is gone by the last frame: ${boxes}`);
    assert.ok(
      boxes.some((box) => box < first && box > last),
      `the row closes over it by degrees: ${boxes}`,
    );
  });
  await opened('store-wallrow--bare', true, async (page) => {
    const frames = await takenBack(page);
    assert.ok(frames.at(-1)?.count === 0 && frames.every((frame) => frame.leaving === 0), 'gone at once');
    assert.equal(new Set(frames.map((frame) => frame.box)).size, 2, 'the row is one height, then the other');
  });
});

test('the first page of a window is drawn whole at once, not faded in', WAITED, async () => {
  await opened('look-moving--page', false, async (page) => {
    await page.addInitScript(() => {
      const seen: number[] = [];
      Object.assign(window, { pageFadeSeen: seen });
      const watch = () => {
        const page = document.querySelector('[data-page-fade]');
        if (page) seen.push(Number(getComputedStyle(page).opacity));
        if (seen.length < 30) requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });
    await page.reload();
    await page.locator('[data-page-fade]').waitFor();
    await page.waitForFunction(() => (window as unknown as { pageFadeSeen: number[] }).pageFadeSeen.length >= 30);
    const seen = await page.evaluate(() => (window as unknown as { pageFadeSeen: number[] }).pageFadeSeen);
    assert.ok(
      seen.every((opacity) => opacity === 1),
      `the page is whole at its first frame: ${seen}`,
    );
  });
});

test("a page's content fades in under a head that does not, and under reduced motion is drawn at once", WAITED, async () => {
  await opened('look-moving--page', false, async (page) => {
    const frames = await pressed(page, 'Next page', '[data-page-fade], [data-page-head]', '[data-page-fade]', 40);
    const fades = frames.map((frame) => frame.opacity);
    assert.ok(
      fades.some(([, fade]) => (fade ?? 1) < 1),
      'the page fades in',
    );
    assert.ok(
      fades.every(([head]) => head === 1),
      'the head never fades',
    );
    assert.equal(fades.at(-1)?.[1], 1, 'and the page is whole by half a second');
  });
  await opened('look-moving--page', true, async (page) => {
    const frames = await pressed(page, 'Next page', '[data-page-fade]', '[data-page-fade]', 20);
    assert.ok(
      frames.every((frame) => frame.opacity.every((opacity) => opacity === 1)),
      'the page is drawn whole at once',
    );
  });
});

/** What a chart has drawn at this frame: each bar's height and the sparkline's lines' paths. */
const drawn = (page: Page) =>
  page.evaluate(() => ({
    heights: [...document.querySelectorAll('[data-bar] rect')].map((bar) => bar.getAttribute('height')),
    paths: [...document.querySelectorAll('[data-sparkline] path.recharts-line-curve')].map((line) => [
      line.getAttribute('d'),
      line.getAttribute('stroke-dasharray'),
      getComputedStyle(line).strokeDasharray,
    ]),
  }));

/** Resolves once the page has drawn frames for this long, which a timer of the test's own would not say. */
const framesFor = (page: Page, ms: number) =>
  page.evaluate(
    (span) =>
      new Promise<void>((done) => {
        const from = performance.now();
        const next = () => (performance.now() - from >= span ? done() : requestAnimationFrame(next));
        requestAnimationFrame(next);
      }),
    ms,
  );

test(
  'REFUSED: a chart is drawn whole at its first frame, and what is drawn at once is what stays, with motion allowed',
  WAITED,
  async () => {
    for (const [id, ready] of [
      ['look-chart--compare-bars-wide', '[data-bar] rect'],
      ['look-chart--sparkline-wide', '[data-sparkline] path.recharts-line-curve'],
    ] as const) {
      const page = await openStory(browser, served.at, 'dark', id);
      try {
        await page.waitForSelector(ready);
        const first = await drawn(page);
        await framesFor(page, 600);
        assert.deepEqual(await drawn(page), first, `${id} is the same 600 ms after it was first drawn`);
        assert.ok(first.heights.length + first.paths.length > 0, `${id} draws something`);
      } finally {
        await page.context().close();
      }
    }
  },
);

/** The Approve sheet once pressed open: what its panel moves by, whether it moves again after, from where, and the middle of its press. */
const sheetOf = async (page: Page) => {
  const press = (await page.locator('[data-approve]').boundingBox())!;
  await page.locator('[data-approve]').click();
  const panel = page.locator('[data-slot="modal"]');
  await panel.waitFor();
  const moves = await panel.evaluate((element) =>
    element.getAnimations().map((animation) => Number(animation.effect?.getComputedTiming().duration ?? 0)),
  );
  await panel.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
  const again = await panel.evaluate(
    (element) =>
      new Promise<number>((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => done([element, ...element.children].flatMap((one) => one.getAnimations()).length)),
        ),
      ),
  );
  const box = (await panel.boundingBox())!;
  const [x, y] = (await panel.evaluate((element) => getComputedStyle(element).transformOrigin)).split(' ').map(parseFloat);
  return { moves, again, from: [box.x + x, box.y + y], press: [press.x + press.width / 2, press.y + press.height / 2] };
};

test('REFUSED: the Approve sheet grows once from the middle of its press, and is drawn at once under reduced motion', WAITED, async () => {
  const id = ids.find((one) => one === 'run-approvemodal--button');
  assert.ok(id, 'the story of the button that opens the sheet is built');
  for (const still of [false, true]) {
    const page = await openStory(browser, served.at, 'dark', id, { still });
    try {
      const { moves, again, from, press } = await sheetOf(page);
      assert.equal(again, 0, "once whole it does not move again, by its own growth or the kit dialog's");
      if (still) {
        assert.deepEqual(moves, [], 'nothing moves for a person who asked for that');
        continue;
      }
      assert.ok(moves.length > 0 && moves.every((ms) => ms <= 350), `it grows, in 350 ms at most: ${moves}`);
      for (const axis of [0, 1]) assert.ok(Math.abs(from[axis] - press[axis]) <= 1, `it grows from ${from}, its press is at ${press}`);
    } finally {
      await page.context().close();
    }
  }
});

test('REFUSED: the count in a press rolls once when a press changes it, and changes at once under reduced motion', WAITED, async () => {
  const id = ids.find((one) => one === 'look-rollingcount--still');
  assert.ok(id, 'the story of the count is built');
  for (const still of [false, true]) {
    const page = await openStory(browser, served.at, 'dark', id, { still });
    try {
      const count = page.locator('[data-rolling-count]');
      const moves = () =>
        count.evaluate((element) =>
          element.getAnimations({ subtree: true }).map((one) => Number(one.effect?.getComputedTiming().duration ?? 0)),
        );
      assert.deepEqual(await moves(), [], 'at rest it does not move');
      await page.getByRole('button', { name: 'One less' }).click();
      const rolled = await moves();
      if (still) assert.deepEqual(rolled, [], 'nothing moves for a person who asked for that');
      else assert.ok(rolled.length === 2 && rolled.every((ms) => ms <= 350), `the figure that leaves and the one that comes: ${rolled}`);
      await count.and(page.locator('[data-rolling-count="still"]')).waitFor();
      assert.equal(await count.textContent(), '9');
    } finally {
      await page.context().close();
    }
  }
});

/** The line that comes with a tick. The tick itself is the kit's checkbox, which fades its own colours whatever a person asked for. */
const DONE_LINE = '[data-ask="protect"] :has(> [data-ask-done])';

test('REFUSED: a thing to do says it is done by one line that comes with its tick, and at once under reduced motion', WAITED, async () => {
  const id = ids.find((one) => one === 'run-approved--every-ask');
  assert.ok(id, 'the story of an approval with everything asked is built');
  for (const still of [false, true]) {
    const page = await openStory(browser, served.at, 'dark', id, { still });
    try {
      const moves = (at: string) =>
        page
          .locator(at)
          .first()
          .evaluate((element) =>
            element.getAnimations({ subtree: true }).map((one) => Number(one.effect?.getComputedTiming().duration ?? 0)),
          );
      assert.deepEqual(await moves('[data-approval]'), [], 'at rest nothing of the approval moves');
      await page.locator('[data-ask="protect"] label').click();
      await page.locator('[data-ask="protect"] [data-ask-done]').waitFor({ state: 'attached' });
      const came = await moves(DONE_LINE);
      if (still) assert.deepEqual(came, [], 'nothing moves for a person who asked for that');
      else assert.ok(came.length > 0 && came.every((ms) => ms <= 350), `the line comes in, in 350 ms at most: ${came}`);
      for (const wait of ['waits', 'met', 'never'])
        assert.deepEqual(await moves(`[data-ask-stands="${wait}"]`), [], `a wait that ${wait} does not move with it`);
    } finally {
      await page.context().close();
    }
  }
});
