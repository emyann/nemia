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
import { boxOf, caught, COMES_MS, met, pageSlides, same, watched } from './caught.ts';
import { atRest } from './checks.ts';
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
 * Has every animation the browser runs on the page stand still, from now on: one that starts stays where it starts, however late a loaded
 * machine reads it. Answers the session that lets them go again.
 */
async function held(page: Page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Animation.enable');
  await session.send('Animation.setPlaybackRate', { playbackRate: 0 });
  return session;
}

/** The time between two frames `pressed` reads, in milliseconds. */
const FRAME_MS = 16;

/**
 * Presses the button called `press` in the story, or what `press` selects where it opens with an attribute (`[…]`), and reads
 * `count` frames, the first one in the same turn as the press: the items `watch` names, and the height of the box `box` names. The page
 * is one `stepped` opened, and its time stands still but for `FRAME_MS` between two reads, so a slow machine misses no part of a move: its
 * clock moves what Motion draws itself, and each animation the browser runs is moved with it, from its start: Motion starts one at the
 * held clock's time, which is ahead of the browser's own. The clock is held at a time still to come, and runs until it is: that time is
 * the test's whole timeout away, so no stall between the read and the hold can pass it before the runner ends the test.
 */
async function pressed(page: Page, press: string, watch: string, box: string, count: number) {
  const session = await held(page);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + WAITED.timeout);
  const read = (press: string | null) =>
    page.evaluate(
      ({ press, watch, box }) => {
        if (press !== null) {
          const button = press.startsWith('[')
            ? document.querySelector<HTMLElement>(press)
            : [...document.querySelectorAll('button')].find((one) => one.textContent === press);
          if (!button) throw new Error(`no button called ${press}`);
          button.click();
        }
        const items = [...document.querySelectorAll(watch)];
        return {
          count: items.length,
          leaving: items.filter((one) => one.hasAttribute('data-leaving')).length,
          reached: items.filter(
            (one) => one.hasAttribute('data-leaving') && one.hasAttribute('inert') && one.getAttribute('aria-hidden') === 'true',
          ).length,
          opacity: items.map((one) => Number(getComputedStyle(one).opacity)),
          height: items.map((one) => one.getBoundingClientRect().height),
          box: document.querySelector(box)?.getBoundingClientRect().height ?? 0,
          transform: items.map((one) => getComputedStyle(one).transform),
        } satisfies Frame;
      },
      { press, watch, box },
    );
  const step = async () => {
    await page.clock.runFor(FRAME_MS);
    await page.evaluate(async (ms) => {
      const running = document.getAnimations().filter((one) => one.playState === 'running');
      await Promise.all(
        running.map(async (one) => {
          const at = Math.max(0, Number(one.currentTime ?? 0)) + ms;
          const ends = at >= Number(one.effect?.getComputedTiming().endTime ?? 0);
          const over = new Promise((done) => {
            one.addEventListener('finish', done, { once: true });
            one.addEventListener('cancel', done, { once: true });
          });
          one.currentTime = at;
          if (ends) await over;
        }),
      );
    }, FRAME_MS);
  };
  const frames: Frame[] = [await read(press)];
  while (frames.length < count) {
    await step();
    frames.push(await read(null));
  }
  await session.send('Animation.setPlaybackRate', { playbackRate: 1 });
  await session.detach();
  await page.clock.resume();
  return frames;
}

/** How far right of its place, and how far below it, a computed `transform` (`matrix(a, b, c, d, x, y)`) draws a part, in pixels. */
const offsetOf = (transform = 'none') => transform.slice(7, -1).split(', ').slice(4).map(Number);
const slid = (transform?: string) => offsetOf(transform)[0] ?? 0;
const risen = (transform?: string) => offsetOf(transform)[1] ?? 0;

/**
 * A story opened, as the browser draws motion or told nothing may move, given to `run` and closed after; `clock` where `run` holds the
 * page's time.
 */
async function opened(id: string, still: boolean, run: (page: Page) => Promise<void>, clock = false) {
  const page = await openStory(browser, served.at, 'dark', id, { still, clock });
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

/** A story opened on a clock `pressed` holds. */
const stepped = (id: string, still: boolean, run: (page: Page) => Promise<void>) => opened(id, still, run, true);

test('a card that leaves fades in place and is out of reach, the others closing the gap; a card that comes rises in', WAITED, async () => {
  await stepped('look-moving--cards', false, async (page) => {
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
    assert.ok(
      came.some((frame) => risen(frame.transform.at(-1)) > 0),
      `and rises to its place: ${came.map((frame) => frame.transform.at(-1))}`,
    );
    assert.equal(came.at(-1)?.transform.at(-1), 'none', 'where it rests');
    assert.equal(came.at(-1)?.count, 4);
  });
  await stepped('look-moving--cards', true, async (page) => {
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

test('words sent rise in once, and do not move again when they are taken; under reduced motion they are drawn whole', WAITED, async () => {
  const story = 'run-talk--sent';
  await stepped(story, false, async (page) => {
    const came = await pressed(page, 'Send', '[data-chat-arriving]', '[data-chat-talk]', 40);
    assert.ok(
      came.some((frame) => frame.opacity.some((opacity) => opacity < 1) && risen(frame.transform.at(-1)) > 0),
      `the words fade and rise in: ${came.map((frame) => frame.transform.at(-1))}`,
    );
    assert.equal(came.at(-1)?.transform.at(-1), 'none', 'and rest in their place');
    const taken = await pressed(page, 'Take', '[data-chat-bubble="person"]', '[data-chat-talk]', 20);
    assert.equal(new Set(taken.map((frame) => frame.count)).size, 1, 'the words taken stand where they stood, drawn once throughout');
    assert.equal(await page.locator('[data-chat-arriving]').count(), 0, 'and nothing of them moves');
  });
  await stepped(story, true, async (page) => {
    const came = await pressed(page, 'Send', '[data-chat-arriving]', '[data-chat-talk]', 20);
    assert.ok(
      came.every((frame) => frame.opacity.every((opacity) => opacity === 1) && frame.transform.every((at) => at === 'none')),
      'under reduced motion the words are drawn at once',
    );
  });
});

test('words said to a step not filed rise in once from their send; under reduced motion they are drawn whole', WAITED, async () => {
  const story = 'run-sessionnotfiled--sending';
  await stepped(story, false, async (page) => {
    await page.getByRole('textbox', { name: 'Message' }).fill('And say so in the notes.');
    const came = await pressed(page, '[aria-label="Send"]', '[data-session-arriving]', '[data-session-talk]', 40);
    assert.ok(
      came.some((frame) => frame.opacity.some((opacity) => opacity < 1) && risen(frame.transform.at(-1)) > 0),
      `the words fade and rise in: ${came.map((frame) => frame.transform.at(-1))}`,
    );
    assert.deepEqual([came.at(-1)?.count, came.at(-1)?.transform.at(-1)], [2, 'none'], 'and rest in their place');
  });
  await stepped(story, true, async (page) => {
    await page.getByRole('textbox', { name: 'Message' }).fill('And say so in the notes.');
    const came = await pressed(page, '[aria-label="Send"]', '[data-session-arriving]', '[data-session-talk]', 20);
    assert.ok(
      came.every((frame) => frame.opacity.every((opacity) => opacity === 1) && frame.transform.every((at) => at === 'none')),
      'under reduced motion the words are drawn at once',
    );
  });
});

test('a row that leaves fades and folds, and the frame follows; under reduced motion it is gone at once', WAITED, async () => {
  await stepped('look-moving--rows', false, async (page) => {
    const left = await pressed(page, 'Remove one', '[data-moving]', '[data-moving-box]', 40);
    const first = left[0];
    const leaving = left.filter((frame) => frame.leaving === 1);
    assert.ok(leaving.length > 0, 'the row is still drawn as it leaves, and out of reach');
    const folded = leaving.map((frame) => Math.min(...frame.height));
    assert.ok(Math.min(...folded) < Math.max(...(first?.height ?? [0])), `the row folds before it goes: ${folded}`);
    const last = left.at(-1);
    assert.ok(last && last.count === 2 && last.box < (first?.box ?? 0), 'the frame follows the fold');
  });
  await stepped('look-moving--rows', true, async (page) => {
    const left = await pressed(page, 'Remove one', '[data-moving]', '[data-moving-box]', 20);
    assert.ok(left.every((frame) => frame.leaving === 0) && left.at(-1)?.count === 2, 'gone at once');
  });
});

test('a file removed folds out of the Files page, its gap closed; under reduced motion it is gone at once', WAITED, async () => {
  const story = 'pages-filespage--wide';
  const removed = async (page: Page, count: number) => {
    const files = page.locator('[data-files-page] li[data-file]');
    const before = await files.count();
    await page.locator('[data-files-page] li[data-file]').last().locator('[data-file-away="remove"]').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove', exact: true }).waitFor();
    return { before, frames: await pressed(page, 'Remove', '[data-files-page] li[data-file]', '[data-files-page] ul', count) };
  };
  await stepped(story, false, async (page) => {
    const { before, frames } = await removed(page, 120);
    const leaving = frames.filter((frame) => frame.leaving === 1);
    assert.ok(leaving.length > 0, 'the row is still drawn as it leaves');
    assert.ok(
      leaving.every((frame) => frame.reached === 1),
      'and out of reach',
    );
    const folded = leaving.map((frame) => Math.min(...frame.height));
    assert.ok(Math.min(...folded) < Math.min(...(frames[0]?.height ?? [0])), `the row folds before it goes: ${folded}`);
    const last = frames.at(-1);
    assert.ok(last?.count === before - 1 && last.box < (frames[0]?.box ?? 0), 'and the frame closes the gap');
  });
  await stepped(story, true, async (page) => {
    const { before, frames } = await removed(page, 60);
    assert.ok(frames.every((frame) => frame.leaving === 0) && frames.at(-1)?.count === before - 1, 'gone at once');
  });
});

test('a factory pressed on a file draws the list again at once: no row leaves, none folds', WAITED, async () => {
  await stepped('pages-filespage--wide', false, async (page) => {
    const before = await page.locator('[data-files-page] li[data-file]').count();
    const frames = await pressed(page, '[data-file-factory]', '[data-files-page] li[data-file]', '[data-files-page] ul', 60);
    assert.ok((frames.at(-1)?.count ?? before) < before, 'the list is narrowed');
    assert.ok(
      frames.every((frame) => frame.leaving === 0),
      `no row is drawn leaving: ${frames.map((frame) => frame.leaving)}`,
    );
  });
});

test("a problem whose fix was written folds out of the check's list; under reduced motion it is gone at once", WAITED, async () => {
  const story = 'run-stepcheck--folds';
  await stepped(story, false, async (page) => {
    const left = await pressed(page, 'Write spec', '[data-problem]', '[data-step-check] ul', 40);
    assert.ok(
      left.some((frame) => frame.leaving === 1 && frame.opacity.some((opacity) => opacity < 1)),
      'the row fades as it leaves',
    );
    assert.deepEqual([left.at(-1)?.count, left.at(-1)?.leaving], [2, 0], 'it is gone by the last frame');
    assert.ok((left.at(-1)?.box ?? 0) < (left[0]?.box ?? 0), 'and the list has closed the gap');
  });
  await stepped(story, true, async (page) => {
    const left = await pressed(page, 'Write spec', '[data-problem]', '[data-step-check] ul', 20);
    assert.ok(left.every((frame) => frame.leaving === 0) && left.at(-1)?.count === 2, 'gone at once, none ever leaving');
  });
});

test('REFUSED: what is under the waiting row turns back as it folds or opens, or moves at all under reduced motion', WAITED, async () => {
  const story = 'run-waitingrow--five';
  const fold = (page: Page) => pressed(page, '[data-fold]', '[data-waiting-list]', '[data-side-scroll]', 22);
  await stepped(story, false, async (page) => {
    for (const [what, way] of [
      ['folds', -1],
      ['opens', 1],
    ] as const) {
      const frames = await fold(page);
      const boxes = frames.map((frame) => Math.round(frame.box));
      assert.ok(
        boxes.every((box, i) => i === 0 || (box - boxes[i - 1]) * way >= 0),
        `the row ${what} one way: ${boxes}`,
      );
      assert.ok(new Set(boxes).size > 4, `and is seen to: ${boxes}`);
      assert.deepEqual([frames.at(-1)?.count, frames.at(-1)?.leaving], [1, 0], 'one list is left within 350 ms');
    }
  });
  await stepped(story, true, async (page) => {
    for (const what of ['folds', 'opens']) {
      const frames = await fold(page);
      const boxes = frames.slice(2).map((frame) => frame.box);
      assert.equal(new Set(boxes).size, 1, `under reduced motion the row ${what} at once: ${boxes}`);
      assert.ok(frames.every((frame) => frame.leaving === 0 && frame.opacity.every((opacity) => opacity === 1)));
    }
  });
});

/**
 * Presses the scan's press `name` and reads the scan once a frame until the press `then` has stood alone and still for ten: whether what it
 * said before was seen leaving, and the faintest it was drawn.
 */
const scanPressed = async (page: Page, name: string, then: string) => {
  await page.getByRole('button', { name, exact: true }).waitFor();
  return page.evaluate(
    async ({ name, then }) => {
      const at = (press: string) => document.querySelector<HTMLElement>(`[data-scan-press="${press}"]:not([data-leaving] *)`);
      const seen = { left: false, faintest: 1 };
      at(name.replace('Scan again', 'ScanAgain'))!.click();
      for (let still = 0; still < 10;) {
        await new Promise((next) => {
          requestAnimationFrame(next);
        });
        const items = [...document.querySelectorAll('[data-scan-block] > div > *, [data-scan-line] > div > *')];
        const faint = Math.min(1, ...items.map((item) => Number(getComputedStyle(item).opacity)));
        const leaves = items.some((item) => item.hasAttribute('data-leaving'));
        seen.left ||= leaves;
        seen.faintest = Math.min(seen.faintest, faint);
        still = at(then) !== null && !leaves && faint === 1 ? still + 1 : 0;
      }
      return seen;
    },
    { name, then },
  );
};

test(
  'REFUSED: a press of the scan changes nothing over, one that ends by itself moves, or either under reduced motion',
  WAITED,
  async () => {
    for (const [story, name, then] of [
      ['store-storagescan--block', 'Scan', 'Stop'],
      ['store-storagescan--line', 'Scan again', 'Stop'],
    ] as const) {
      await opened(story, false, async (page) => {
        const { left, faintest } = await scanPressed(page, name, then);
        assert.ok(left && faintest < 1, `${story}: what it said fades as the other comes`);
      });
      await opened(story, true, async (page) => {
        assert.deepEqual(await scanPressed(page, name, then), { left: false, faintest: 1 }, `${story}: at once`);
      });
    }
    await opened('store-storagescan--rescanning', false, async (page) => {
      assert.deepEqual(
        await scanPressed(page, 'Stop', 'ScanAgain'),
        { left: false, faintest: 1 },
        'a scan that had ended is drawn at once',
      );
    });
  },
);

/**
 * Has the waiting row of the story read again, without the run `gone` where one is named, scrolled `by` in the same turn, and says how far
 * off its place each run that stays was drawn, once a frame until it has been still for ten.
 */
const readAgain = (page: Page, gone: string, by: number) =>
  page.evaluate(
    async ({ gone, by }) => {
      const box = document.querySelector('[data-side-scroll]')!;
      const seen: Record<string, string[]> = {};
      box.scrollLeft += by;
      window.dispatchEvent(new CustomEvent('story-runs-read', { detail: gone }));
      for (let still = 0; still < 10;) {
        await new Promise((next) => {
          requestAnimationFrame(next);
        });
        const items = [...box.querySelectorAll<HTMLElement>('[data-item]')];
        const off = items.filter((item) => !item.hasAttribute('data-leaving') && getComputedStyle(item).transform !== 'none');
        for (const item of off) (seen[item.dataset.item!] ??= []).push(getComputedStyle(item).transform);
        still = off.length === 0 && !items.some((item) => item.dataset.item === gone) ? still + 1 : 0;
      }
      return seen;
    },
    { gone, by },
  );

test('REFUSED: a card slides when the scrolled row is read again; one that goes has the next close its gap', WAITED, async () => {
  await opened('run-waitingrow--five', false, async (page) => {
    const ids = await page.locator('[data-item]').evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.item!));
    assert.equal(ids.length, 5);
    assert.deepEqual(await readAgain(page, '', 0), {}, 'read again, nothing moves');
    assert.deepEqual(await readAgain(page, '', -200), {}, 'nor as it scrolls');
    const moved = await readAgain(page, ids[2], 0);
    assert.deepEqual(Object.keys(moved).sort(), ids.slice(3).sort(), 'those after the run that went travel, and no other');
    assert.ok(
      Object.values(moved).every((offsets) => offsets.every((at) => slid(at) > 0 && risen(at) === 0)),
      'from their own places, along the row',
    );
  });
});

/** What the waiting row says is in view, and what is: the first and last run whole in its box, and how many it holds. */
const sideSays = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('[data-side-scroll]')!;
    const room = box.getBoundingClientRect();
    const items = [...box.querySelectorAll('[data-item]')].map((item) => item.getBoundingClientRect());
    const shown = items.map((at) => at.left >= room.left - 1 && at.right <= room.right + 1);
    return {
      said: document.querySelector('[data-side-said]')?.textContent,
      stands: `${shown.indexOf(true) + 1}–${shown.lastIndexOf(true) + 1} of ${items.length}`,
      left: Math.round(box.scrollLeft),
    };
  });

test(
  'REFUSED: the waiting row says a count it does not show, once the run in view has gone and the next took its place',
  WAITED,
  async () => {
    await opened('run-waitingrow--five', false, async (page) => {
      const ids = await page.locator('[data-item]').evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.item!));
      await readAgain(page, ids[2], 0);
      const { said, stands } = await sideSays(page);
      assert.equal(said, stands);
      assert.match(stands, /of 4$/);
    });
  },
);

test('REFUSED: a glide an arrow began goes on once the row has been put elsewhere, as the fold does', WAITED, async () => {
  await opened('run-waitingrow--five', false, async (page) => {
    const stood = await page.evaluate(async () => {
      const box = document.querySelector('[data-side-scroll]')!;
      const frames = async (count: number) => {
        for (let i = 0; i < count; i += 1) await new Promise((next) => requestAnimationFrame(next));
      };
      const from = box.scrollLeft;
      document.querySelector<HTMLElement>('[aria-label="Scroll left"]')!.click();
      for (let i = 0; i < 60 && box.scrollLeft === from; i += 1) await frames(1);
      const glided = box.scrollLeft;
      box.scrollLeft = 900;
      await frames(40);
      return { from, glided, left: box.scrollLeft };
    });
    assert.ok(stood.glided < stood.from && stood.glided > 0, `put elsewhere on its way: ${JSON.stringify(stood)}`);
    assert.equal(stood.left, 900);
  });
});

test(
  'REFUSED: the row loses the place a person scrolled to as it opens and the short rows are gone before it has a height',
  WAITED,
  async () => {
    await stepped('run-waitingrow--five', false, async (page) => {
      const before = await sideSays(page);
      assert.ok(before.left > 0, 'the row stands scrolled');
      await page.clock.pauseAt((await page.evaluate(() => Date.now())) + WAITED.timeout);
      for (const drawn of ['lines', 'cards']) {
        await page.locator('[data-fold]').evaluate((button: HTMLElement) => button.click());
        for (const ms of [...Array<number>(24).fill(1), ...Array<number>(40).fill(FRAME_MS)]) {
          await page.clock.runFor(ms);
          await page.evaluate(() => {
            for (const one of document.getAnimations()) if (Number.isFinite(one.effect?.getComputedTiming().endTime)) one.finish();
          });
        }
        assert.equal(await page.locator('[data-waiting-list]').getAttribute('data-waiting-list'), drawn, 'one list is left');
      }
      assert.deepEqual(await sideSays(page), before);
    });
  },
);

test("a condition's line unfolds its message from its chevron's press, and at once under reduced motion", WAITED, async () => {
  const open = (page: Page) => pressed(page, '[data-waits-on] button', '[data-condition-message]', '[data-waits-on]', 40);
  await stepped('look-conditionline--every-state', false, async (page) => {
    const boxes = (await open(page)).map((frame) => frame.box);
    const [first, last] = [boxes[0], boxes.at(-1)!];
    assert.ok(last > first, 'the message is open by the last frame');
    assert.ok(
      boxes.some((box) => box > first && box < last),
      `the line grows by degrees: ${boxes}`,
    );
  });
  await stepped('look-conditionline--every-state', true, async (page) => {
    const boxes = (await open(page)).map((frame) => frame.box);
    assert.ok(new Set(boxes).size <= 2, `open at once: ${boxes}`);
  });
});

test(
  'an item pressed unfolds from its row as the one before it folds; side by side it takes its place at once, and under reduced motion so does either',
  WAITED,
  async () => {
    const press = (page: Page) => pressed(page, '[data-item="A short one"] button', '[data-item-detail]', '[data-items]', 40);
    await stepped('run-items--long-text-narrow', false, async (page) => {
      const frames = await press(page);
      const both = frames.filter((frame) => frame.leaving === 1);
      assert.ok(both.length > 0 && both.every((frame) => frame.reached === 1), 'the one left folds, out of reach');
      const come = frames.map((frame) => frame.opacity.at(-1) ?? 1);
      assert.ok(
        come.some((opacity) => opacity > 0 && opacity < 1),
        `the one picked comes by degrees: ${come}`,
      );
      const boxes = frames.map((frame) => frame.box);
      assert.ok(
        boxes.some((box) => box < boxes[0] && box > boxes.at(-1)!),
        `the list closes the gap by degrees: ${boxes}`,
      );
      assert.equal(frames.at(-1)?.count, 1);
    });
    await stepped('run-items--long-text', false, async (page) => {
      const frames = await press(page);
      const drawn = frames.map((frame) => frame.height.filter((height) => height > 0).length);
      assert.ok(Math.max(...drawn) === 1, `never two over each other: ${drawn}`);
      assert.equal(frames.at(-1)?.opacity[0], 1);
    });
    for (const id of ['run-items--long-text-narrow', 'run-items--long-text'])
      await stepped(id, true, async (page) => {
        const frames = await press(page);
        assert.ok(
          frames.every((frame) => frame.leaving === 0 && frame.opacity.every((opacity) => opacity === 1)),
          `${id}: nothing fades`,
        );
        assert.ok(new Set(frames.map((frame) => frame.box)).size <= 2, `${id}: drawn at once: ${JSON.stringify(frames.slice(0, 6))}`);
      });
  },
);

/** How often each table is opened: a row drawn as two Motion elements loses its fade in about one press of seven, never in
 *  each, so `test/motion.test.ts` refuses that row in the source. */
const OPENED = 6;

test(
  "REFUSED: a table's row that leaves goes without its fade, on the Inbox's list too; under reduced motion it is gone at once",
  WAITED,
  async () => {
    for (const [id, press, watch, count] of [
      ['look-moving--table-rows', 'Remove one', '[data-moving]', 3],
      ['store-inboxcard--list', '[data-lose-card]', 'tr[data-card]', 4],
    ] as const) {
      for (let time = 0; time < OPENED; time += 1)
        await stepped(id, false, async (page) => {
          for (let held = count; held > 1; held -= 1) {
            const left = await pressed(page, press, watch, 'table', 30);
            const fading = left.filter((frame) => frame.leaving === 1);
            const shown = fading.map((frame) => frame.opacity.at(-1) ?? 1);
            assert.ok(
              fading.every((frame) => frame.count === held) && shown.some((opacity) => opacity < 1 && opacity > 0),
              `${id}: the row that leaves fades, or is drawn by a second Motion element (give the kit's Row a plain tr by render): ${shown}`,
            );
            assert.ok(
              fading.every((frame) => frame.opacity.slice(0, -1).every((opacity) => opacity === 1)),
              `${id}: and it alone does`,
            );
            assert.deepEqual([left.at(-1)?.count, left.at(-1)?.leaving], [held - 1, 0], `${id}: it is gone by the last frame`);
          }
        });
      await stepped(id, true, async (page) => {
        const left = await pressed(page, press, watch, 'table', 20);
        assert.ok(left.every((frame) => frame.leaving === 0) && left.at(-1)?.count === count - 1, `${id}: gone at once`);
      });
    }
  },
);

/**
 * How each row `watch` names is moved from its place, in each of the `count` frames painted after the button called `press` is pressed:
 * read after the paint, since the kit's rows are put at their old place and let go within one frame, before it is painted.
 */
const painted = (page: Page, press: string, watch: string, count: number) =>
  page.evaluate(
    async ({ press, watch, count }) => {
      const button = [...document.querySelectorAll('button')].find((one) => one.textContent === press);
      if (!button) throw new Error(`no button called ${press}`);
      const frames: string[][] = [];
      const { port1, port2 } = new MessageChannel();
      button.click();
      await new Promise<void>((done) => {
        port1.onmessage = () => {
          frames.push([...document.querySelectorAll(watch)].map((one) => getComputedStyle(one).transform));
          if (frames.length < count) requestAnimationFrame(() => port2.postMessage(null));
          else done();
        };
        requestAnimationFrame(() => port2.postMessage(null));
      });
      port1.close();
      return frames;
    },
    { press, watch, count },
  );

test("REFUSED: a table's rows travel to another order", WAITED, async () => {
  await opened('look-moving--table-order', false, async (page) => {
    await page.waitForLoadState('networkidle');
    for (const _ of ['once', 'and back']) {
      const frames = await painted(page, 'Reverse', '[data-ordered]', 30);
      assert.ok(
        frames.every((rows) => rows.length === 4 && rows.every((at) => at === 'none')),
        `each row stands in its place: ${frames.map((rows) => rows.join(' '))}`,
      );
    }
  });
});

test(
  'a duty a person skips fades and folds, and the rows below close the gap; under reduced motion it is gone at once',
  WAITED,
  async () => {
    const skipped = async (page: Page, count: number) => {
      await page.locator('[data-width="1280"] [data-skip-question]').waitFor();
      return pressed(page, 'Skip', '[data-width="360"] [data-owes]', '[data-width="360"] [data-run-owes]', count);
    };
    await stepped('run-runowes--asking', false, async (page) => {
      const frames = await skipped(page, 90);
      const first = frames[0];
      const leaving = frames.filter((frame) => frame.leaving === 1);
      assert.ok(leaving.length > 0, 'the row is still drawn as it leaves');
      const folded = leaving.map((frame) => Math.min(...frame.height));
      assert.ok(Math.min(...folded) < Math.min(...(first?.height ?? [])), `the row folds before it goes: ${folded}`);
      const last = frames.at(-1);
      assert.ok(last && last.count === 2 && last.box < (first?.box ?? 0), 'the two others stay, and the box closes over the gap');
    });
    await stepped('run-runowes--asking', true, async (page) => {
      const frames = await skipped(page, 60);
      assert.ok(frames.every((frame) => frame.leaving === 0) && frames.at(-1)?.count === 2, 'gone at once');
    });
  },
);

test("the wall's row folds what a press on its switch brings and takes; under reduced motion each is at once", WAITED, async () => {
  const asked = (page: Page, count: number) => pressed(page, '[data-wall-switch] input', '[data-wall-folds="ask"]', '[data-wall]', count);
  const takenBack = (page: Page) => pressed(page, '[data-wall-switch] input', '[data-wall-folds="allowed"]', '[data-wall]', 40);
  await stepped('store-wallrow--missing', false, async (page) => {
    const frames = await asked(page, 40);
    const heights = frames.flatMap((frame) => frame.height);
    const whole = heights.at(-1) ?? 0;
    assert.ok(whole > 0, 'the ask is open by the last frame');
    assert.ok(
      heights.some((height) => height < whole),
      `the ask folds open: ${heights}`,
    );
  });
  await stepped('store-wallrow--missing', true, async (page) => {
    const heights = (await asked(page, 20)).flatMap((frame) => frame.height);
    assert.ok(heights.length > 0 && heights.every((height) => height === heights.at(-1)), `open at once: ${heights}`);
  });
  await stepped('store-wallrow--bare', false, async (page) => {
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
  await stepped('store-wallrow--bare', true, async (page) => {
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

test(
  "a page's content comes in under a head that does not move, rising or along its tabs, and under reduced motion is drawn at once",
  WAITED,
  async () => {
    await stepped('look-moving--page', false, async (page) => {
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
      const ways = async (press: string) =>
        (await pressed(page, press, '[data-page-fade]', '[data-page-fade]', 40)).map((frame) => frame.transform[0]);
      const rises = frames.map((frame) => frame.transform[1]);
      assert.ok(rises.some((at) => risen(at) > 0) && rises.every((at) => slid(at) === 0), `it rises: ${rises}`);
      const forward = await ways('Tab after');
      assert.ok(
        forward.some((at) => slid(at) > 0) && forward.every((at) => slid(at) >= 0 && risen(at) === 0),
        `from the right: ${forward}`,
      );
      const back = await ways('Tab before');
      assert.ok(back.some((at) => slid(at) < 0) && back.every((at) => slid(at) <= 0 && risen(at) === 0), `from the left: ${back}`);
    });
    await stepped('look-moving--page', true, async (page) => {
      const frames = await pressed(page, 'Next page', '[data-page-fade]', '[data-page-fade]', 20);
      assert.ok(
        frames.every((frame) => frame.opacity.every((opacity) => opacity === 1)),
        'the page is drawn whole at once',
      );
    });
  },
);

test(
  'the view a choice opens slides in along its strip, the way the person went, once; under reduced motion it is there at once',
  WAITED,
  async () => {
    const VIEW = '[data-slide-along]';
    const ways = async (page: Page, press: string) => {
      await page.locator(`${VIEW}[data-slide-along="changes"]`).waitFor();
      await page.waitForFunction((view) => document.querySelector(view)?.getAnimations().length === 0, VIEW);
      return pressed(page, press, VIEW, VIEW, 40);
    };
    await stepped('look-moving--along', false, async (page) => {
      const forward = (await ways(page, 'checks')).map((frame) => frame.transform[0]);
      assert.ok(
        forward.some((at) => slid(at) > 0) && forward.every((at) => slid(at) >= 0 && risen(at) === 0),
        `from the right: ${forward}`,
      );
      assert.equal(slid(forward.at(-1)), 0, 'and it rests in its place');
    });
    await stepped('look-moving--along', false, async (page) => {
      const back = (await ways(page, 'spec')).map((frame) => frame.transform[0]);
      assert.ok(back.some((at) => slid(at) < 0) && back.every((at) => slid(at) <= 0 && risen(at) === 0), `from the left: ${back}`);
    });
    await stepped('look-moving--along', true, async (page) => {
      const frames = await ways(page, 'checks');
      assert.ok(
        frames.every((frame) => frame.opacity.every((opacity) => opacity === 1) && frame.transform.every((at) => slid(at) === 0)),
        'drawn whole at once',
      );
    });
  },
);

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

/**
 * Has the page watch for the panel growing, before the press, and answer how much of its press's yellow it shows at each of `times` of
 * its growth, in milliseconds.
 */
const yellowAt = (page: Page, times: readonly number[]) =>
  watched(
    page,
    "the panel's yellow fades as it grows",
    '[data-morph] > [data-slot="morph-layer"]',
    page.evaluateHandle((times) => {
      const seen: { colour: string; shown: number[] }[] = [];
      const look = () => {
        const layer = document.querySelector('[data-morph] > [data-slot="morph-layer"]');
        const fade = layer
          ?.getAnimations({ subtree: true })
          .find(
            (one) => (one.effect as KeyframeEffect).pseudoElement === '::before' && (one as CSSTransition).transitionProperty === 'opacity',
          );
        if (!layer || !fade) return requestAnimationFrame(look);
        fade.pause();
        const shown = times.map((time) => {
          fade.currentTime = time;
          return Number(getComputedStyle(layer, '::before').opacity);
        });
        fade.play();
        return seen.push({ colour: getComputedStyle(layer, '::before').backgroundColor, shown });
      };
      look();
      return seen;
    }, times),
  );

/** The panel of what a press opens: the gate's modal, or a modal side sheet. */
const PANEL = '[data-slot="modal"], [data-slot="side-sheet-overlay"] > *';

/** The presses that open a sheet, each by its story and what is pressed in it; `yours` where the press is the yellow one. */
const SHEETS = [
  { id: 'run-approvemodal--button', press: '[data-approve]', yours: true },
  { id: 'store-newcardsheet--closed', press: '[data-new-card]', yours: true },
  { id: 'store-cardchain--two', press: 'button:has-text("Start chain")', yours: false },
  { id: 'run-viewersheet--from-its-press', press: '[aria-label="Open wide"]', yours: false },
  { id: 'factory-serversbehind--behind', press: '[data-server-update="files"]', yours: false },
] as const;

test(
  'REFUSED: a sheet grows out of its press and shrinks back into it, once, and is drawn at once under reduced motion',
  WAITED,
  async () => {
    for (const { id, press, yours } of SHEETS) {
      assert.ok(ids.includes(id), `the story ${id} is built`);
      const page = await openStory(browser, served.at, 'dark', id);
      try {
        const from = await boxOf(page, press);
        const yellow = yours ? await yellowAt(page, [0, 40, 75]) : null;
        const grown = await caught(page, press, PANEL);
        assert.ok(grown && grown.ms === 300, `${id} grows in 300 ms: ${grown?.ms}`);
        assert.ok(same(grown.from, from), `${id} starts on its press: ${JSON.stringify([grown.from, from])}`);
        if (yellow) {
          const { colour, shown } = await yellow();
          const ground = await page.locator(`${press} [data-cut-shape]`).evaluate((shape) => getComputedStyle(shape).backgroundColor);
          assert.equal(colour, ground, `${id} starts in its press's yellow`);
          assert.ok(shown[0] === 1 && shown[1] < 1 && shown[2] === 0, `and it is gone by 75 ms: ${shown}`);
        }
        await atRest(page.locator(PANEL), `${id} has grown`, COMES_MS);
        const back = await caught(page, () => page.keyboard.press('Escape'), PANEL);
        assert.ok(
          back && back.ms === 200 && same(back.to, from),
          `${id} goes back to its press in 200 ms: ${JSON.stringify([back, from])}`,
        );
      } finally {
        await page.context().close();
      }
      const held = await openStory(browser, served.at, 'dark', id, { still: true });
      try {
        assert.equal(await caught(held, press, PANEL), null, `${id} does not move for a person who asked for that`);
      } finally {
        await held.context().close();
      }
    }
  },
);

test('REFUSED: a card becomes the head of the run it started, once, and of no other, its page whole around it', WAITED, async () => {
  const start = '[data-travels] button';
  for (const [id, press, moves, still] of [
    ['look-travelled--card', start, true, false],
    ['look-travelled--card-narrow', start, true, false],
    ['look-travelled--card', 'button:has-text("Open the run")', false, false],
    ['look-travelled--card', 'button:has-text("Start another")', false, false],
    ['look-travelled--card', start, false, true],
  ] as const) {
    const page = await openStory(browser, served.at, 'dark', id, { still });
    try {
      const from = await boxOf(page, '[data-travels]');
      const move = await caught(page, press, '[data-travelled]');
      if (!moves) {
        assert.equal(move, null, `${press} of ${id}, still ${still}, moves no head`);
        continue;
      }
      assert.ok(move && move.ms === 300, `the head travels in 300 ms: ${move?.ms}`);
      assert.ok(same(move.from, from), `it starts on its card: ${JSON.stringify([move.from, from])}`);
      const around = await page
        .locator('[data-page-fade]')
        .evaluate((element) => [getComputedStyle(element).opacity, element.getAnimations().length]);
      assert.deepEqual(around, ['1', 0], 'the page around it is whole and does not move');
      await atRest(page.locator('[data-travelled]'), 'the head has travelled', COMES_MS);
      assert.ok(same(move.to, await boxOf(page, '[data-travelled]')), 'and it ends in its own place');
    } finally {
      await page.context().close();
    }
  }
});

/** The surface of what grew in place, which alone changes size, from the box of what was pressed to its own. */
const GROWN = '[data-slot="grow-surface-surface"]';

/**
 * Has the page watch for the next growth or fold of the surface, `move`, before the press, hold it at its first frame
 * and answer it: how long it takes, and the surface's box, ground and cut at its two ends; none where it is drawn at once.
 */
const growth = (page: Page, move: string) =>
  watched(
    page,
    move,
    GROWN,
    page.evaluateHandle((part) => {
      const seen: ({ ms: number; ends: { box: DOMRect; ground: string; cut: string; shape: string }[] } | null)[] = [];
      const was = document.querySelector(part) !== null;
      const look = () => {
        const surface = document.querySelector(part);
        const moves = surface?.getAnimations() ?? [];
        if (was !== (surface !== null) && moves.length === 0) return seen.push(null);
        if (!surface || moves.length === 0) return requestAnimationFrame(look);
        const ms = Math.max(...moves.map((one) => Number(one.effect?.getComputedTiming().endTime)));
        const ends = [0, ms - 0.001].map((time) => {
          for (const one of moves) {
            one.pause();
            one.currentTime = time;
          }
          const { backgroundColor, borderTopRightRadius } = getComputedStyle(surface);
          const shape = getComputedStyle(surface).getPropertyValue('corner-top-right-shape');
          return { box: surface.getBoundingClientRect().toJSON(), ground: backgroundColor, cut: borderTopRightRadius, shape };
        });
        for (const one of moves) {
          one.currentTime = 0;
          one.play();
        }
        return seen.push({ ms, ends });
      };
      look();
      return seen;
    }, GROWN),
  );

test(
  'REFUSED: a FAB grows where it stands from its own box, yellow and cut, into the frame, and folds back; at once under reduced motion',
  WAITED,
  async () => {
    const id = 'store-addcatalog--grown';
    for (const still of [false, true]) {
      const page = await openStory(browser, served.at, 'dark', id, { still });
      try {
        await page.keyboard.press('Escape');
        await met(page, 'what the story grew has folded', GROWN, (timeout) => page.locator(GROWN).waitFor({ state: 'detached', timeout }));
        const fab = page.getByRole('button', { name: 'Add a catalog' });
        const [from, yellow] = [
          await boxOf(page, '[data-variant="fab"]'),
          await fab.evaluate((it) => getComputedStyle(it).backgroundColor),
        ];
        const grows = await growth(page, 'the FAB grows once it is pressed');
        await fab.click({ timeout: COMES_MS });
        const grown = await grows();
        await page.locator('[data-cut-dialog][data-settled]').waitFor({ timeout: COMES_MS });
        assert.equal(await page.locator(GROWN).evaluate((one) => one.getAnimations().length), 0, 'its second beat waits for its landing');
        const plate = await boxOf(page, GROWN);
        const folds = await growth(page, 'the frame folds on Escape');
        await page.keyboard.press('Escape');
        const folded = await folds();
        if (still) {
          assert.deepEqual([grown, folded], [null, null], 'nothing moves for a person who asked for that');
          continue;
        }
        assert.ok(grown && folded, 'it grows and it folds');
        assert.deepEqual([grown.ms, folded.ms], [300, 200]);
        const [first, last] = grown.ends;
        assert.ok(first && same(first.box, from), `it starts on the FAB: ${JSON.stringify([first?.box, from])}`);
        assert.deepEqual([first.ground, first.cut], [yellow, '16px'], "in the FAB's yellow and its cut");
        assert.ok(last && same(last.box, plate) && last.cut.startsWith('18'), `and ends as the frame, in its cut: ${last?.cut}`);
        const back = folded.ends[1];
        assert.ok(back && same(back.box, from), `it folds into the FAB: ${JSON.stringify([back?.box, from])}`);
      } finally {
        await page.context().close();
      }
    }
  },
);

/** What grows in place, by its story, its press and the window's width: from the FAB, and from a button. */
const GROWS = [
  ['store-addcatalog--grown', 'Add a catalog', 1707],
  ['store-addcatalog--grown', 'Add a catalog', 390],
  ['factory-declineproposal--declining', 'Decline', 1707],
  ['factory-declineproposal--declining', 'Decline', 390],
  ['run-gaterolehandon--grown', 'Hand on', 1707],
  ['run-gaterolehandon--grown', 'Hand on', 390],
] as const;

test('REFUSED: what grows in place widens the window at a frame of its growth or its fold, wide or narrow', WAITED, async () => {
  const past: string[] = [];
  for (const [id, press, width] of GROWS) {
    const page = await openStory(browser, served.at, 'dark', id);
    try {
      await page.setViewportSize({ width, height: 800 });
      await page.keyboard.press('Escape');
      await met(page, 'nothing is grown', GROWN, (timeout) => page.locator(GROWN).waitFor({ state: 'detached', timeout }));
      const grows = await pageSlides(page, () => page.getByRole('button', { name: press }).click());
      assert.equal(await page.locator(GROWN).count(), 1, `${press} of ${id} has grown at ${width}`);
      const folds = await pageSlides(page, () => page.keyboard.press('Escape'));
      assert.equal(await page.locator(GROWN).count(), 0, `${press} of ${id} has folded at ${width}`);
      const [growing, folding] = [grows, folds].map((frames) => Math.max(...frames.map(({ over }) => over)));
      if (growing || folding) past.push(`${press} of ${id} at ${width}: ${growing} px growing, ${folding} px folding`);
    } finally {
      await page.context().close();
    }
  }
  assert.deepEqual(past, [], 'the window never scrolls sideways');
});

/** Every animation a stylesheet names in what `within` finds, its own layers and pseudo-elements too: which, for how long, how often. */
const named = (page: Page, within: string) =>
  page.locator(within).evaluateAll((all) =>
    all
      .flatMap((element) => element.getAnimations({ subtree: true }))
      .filter((one) => one instanceof CSSAnimation)
      .map((one) => {
        const { duration, iterations } = one.effect!.getComputedTiming();
        return `${one.animationName} ${Number(duration)} ${iterations}`;
      })
      .sort(),
  );

test(
  'REFUSED: what newly waits draws its edge and one ring, once, in an empty list too, and what waited already does not',
  WAITED,
  async () => {
    for (const [id, press, edge] of [
      ['look-arriving--waiting', 'One more waits', 'wait-edge 240 1'],
      ['look-arriving--none-yet', 'One more waits', 'wait-edge 240 1'],
      ['look-arriving--no-ask', 'It asks', 'wait-frame 240 1'],
    ] as const) {
      for (const still of [false, true]) {
        const page = await openStory(browser, served.at, 'dark', id, { still });
        try {
          assert.deepEqual(await named(page, 'body'), [], 'what waited at the first read does not move');
          const rings = await page.locator('[data-wait-ring]').count();
          const came = await watched(
            page,
            `${id} draws what newly waits`,
            still ? '[data-wait-ring]' : '[data-arrives]',
            page.evaluateHandle(
              ([still, rings]) => {
                const seen: true[] = [];
                const look = () => {
                  const there = still
                    ? document.querySelectorAll('[data-wait-ring]').length > Number(rings)
                    : document.querySelector('[data-arrives]');
                  if (!there) return requestAnimationFrame(look);
                  for (const one of document.getAnimations()) if (one instanceof CSSAnimation) one.pause();
                  return seen.push(true);
                };
                look();
                return seen;
              },
              [still, rings] as const,
            ),
          );
          await page.getByRole('button', { name: press }).click();
          await came();
          assert.deepEqual(
            await named(page, still ? 'body' : '[data-arrives]'),
            still ? [] : [edge, 'wait-ring 320 1'],
            `${id}, still ${still}`,
          );
          assert.deepEqual(await named(page, '[data-wait-edge]:not([data-arrives])'), [], 'and no other row moves');
          await page.evaluate(() => document.getAnimations().forEach((one) => one.finish()));
          await met(page, `${id} has arrived`, '[data-arrives]', (timeout) =>
            page.locator('[data-arrives]').waitFor({ state: 'detached', timeout }),
          );
          await page.evaluate(() =>
            document.querySelectorAll('[data-wait-ring]').forEach((ring) => ring.replaceWith(ring.cloneNode(true))),
          );
          assert.deepEqual(await named(page, 'body'), [], 'then it is still, what is drawn again in it too');
        } finally {
          await page.context().close();
        }
      }
    }
  },
);

test(
  'REFUSED: the look’s cut button dips to 97 % while it is held, its own box unchanged, and not under reduced motion',
  WAITED,
  async () => {
    for (const still of [false, true]) {
      const page = await openStory(browser, served.at, 'dark', 'run-approvemodal--button', { still });
      try {
        const button = page.locator('[data-approve]');
        const rest = await boxOf(page, '[data-approve]');
        await button.hover();
        await page.mouse.down();
        await page.locator('[data-approve][data-pressed]').waitFor();
        await atRest(page.locator('[data-approve]'), 'the button has dipped', COMES_MS);
        const shape = await boxOf(page, '[data-approve] [data-cut-shape]');
        assert.ok(Math.abs(shape.width / rest.width - (still ? 1 : 0.97)) < 0.002, `the shape is drawn at ${shape.width / rest.width}`);
        assert.ok(same(await boxOf(page, '[data-approve]'), rest), 'what takes the press keeps its box');
        await page.mouse.up();
      } finally {
        await page.context().close();
      }
    }
  },
);

test('REFUSED: a count rolls once when it changes, on a badge too, and changes at once under reduced motion', WAITED, async () => {
  for (const [id, still, left] of [
    ['look-rollingcount--still', false, '9'],
    ['look-rollingcount--still', true, '9'],
    ['look-countbadge--still', false, '2'],
    ['look-countbadge--still', true, '2'],
  ] as const) {
    assert.ok(ids.includes(id), 'the story of the count is built');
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
      else assert.ok(rolled.length === 2 && rolled.every((ms) => ms === 160), `the figure that leaves and the one that comes: ${rolled}`);
      await count.and(page.locator('[data-rolling-count="still"]')).waitFor();
      assert.equal(await count.textContent(), left);
    } finally {
      await page.context().close();
    }
  }
});

/** The line that comes with a tick. The tick itself is the kit's checkbox, which fades its own colours whatever a person asked for. */
const DONE_LINE = '[data-ask="protect"] :has(> [data-ask-done])';

/** How many frames a part has to start its move in once it is drawn: Motion starts one a frame or two after. */
const STARTS_IN = 10;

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
      await page.waitForLoadState('networkidle');
      assert.deepEqual(await moves('[data-approval]'), [], 'at rest nothing of the approval moves');
      await held(page);
      await page.locator('[data-ask="protect"] label').click();
      await page.locator('[data-ask="protect"] [data-ask-done]').waitFor({ state: 'attached' });
      await page.evaluate(async (frames) => {
        for (let i = 0; i < frames; i += 1) await new Promise((drawn) => requestAnimationFrame(drawn));
      }, STARTS_IN);
      const came = await moves(DONE_LINE);
      if (still) assert.deepEqual(came, [], 'nothing moves for a person who asked for that');
      else {
        assert.notDeepEqual(came, [], `the line moves as it comes: nothing moved in the ${STARTS_IN} frames after it was drawn`);
        assert.ok(
          came.every((ms) => ms <= 350),
          `the line comes in, in 350 ms at most: its moves take ${came.join(', ')} ms`,
        );
      }
      for (const wait of ['waits', 'met', 'never'])
        assert.deepEqual(await moves(`[data-ask-stands="${wait}"]`), [], `a wait that ${wait} does not move with it`);
    } finally {
      await page.context().close();
    }
  }
});

/** Loads the story `id` again and waits for its play to end, the CSS animations that start from its first frame on kept for `played`. */
const playedAgain = async (page: Page, id: string) => {
  await page.addInitScript(() => {
    const played: string[] = [];
    Object.assign(window, { played });
    addEventListener('animationstart', (event) => played.push(event.animationName), { capture: true });
  });
  await page.reload();
  await page.locator(`body[data-story-finished="${id}"]`).waitFor({ state: 'attached' });
};

/** The counts that rolled and the arrivals that played since `playedAgain`, in order. */
const played = async (page: Page) =>
  (await page.evaluate(() => (window as unknown as { played: string[] }).played)).filter((name) => /^(rolling|wait)-/.test(name));

test(
  'REFUSED: a try the person asked for announces nothing on its run, and the step does once it waits on them again',
  WAITED,
  async () => {
    const id = 'run-runask--asked-for-again';
    await opened(id, false, async (page) => {
      await playedAgain(page, id);
      await page.getByRole('button', { name: 'Read again' }).click();
      await page.locator('[data-run-ask="sent"]').waitFor();
      await framesFor(page, 100);
      assert.deepEqual(await played(page), [], 'the step stopped waiting on them');
      await page.getByRole('button', { name: 'Read again' }).click();
      await page.locator('[data-run-ask="gate"]').waitFor();
      await framesFor(page, 100);
      assert.ok((await played(page)).includes('wait-frame'), 'it waits on them again');
    });
  },
);

test('REFUSED: a page read for the first time rolls none of its counts', WAITED, async () => {
  for (const [id, head] of [
    ['pages-home--first-read', '[data-home-waiting]'],
    ['pages-rolespage--store', '[data-rolling-count]'],
    ['pages-factory-agent--first-read', '[data-skill-tile]'],
  ] as const) {
    const page = await openStory(browser, served.at, 'dark', id);
    try {
      await playedAgain(page, id);
      await page.locator(head).first().waitFor();
      assert.deepEqual(await played(page), [], `${id} is drawn as it was read`);
    } finally {
      await page.context().close();
    }
  }
});

/** What moves in the story's group in the turn after its unchosen choice is pressed: each cut's and ground's transition, and its time. */
const moved = (page: Page) =>
  page.evaluate(async () => {
    const group = document.querySelector('[role="radiogroup"]')!;
    const choice = [...group.querySelectorAll<HTMLElement>('[role="radio"], label')].find(
      (one) => one.getAttribute('aria-checked') !== 'true' && !one.hasAttribute('data-selected'),
    )!;
    choice.click();
    await new Promise(requestAnimationFrame);
    return group
      .getAnimations({ subtree: true })
      .filter((one) => one instanceof CSSTransition && ['clip-path', 'background-color'].includes(one.transitionProperty))
      .map((one) => ({ what: (one as CSSTransition).transitionProperty, time: Number(one.effect?.getComputedTiming().duration) }));
  });

test('a choice made opens its cut in 200 ms, its ground turning over; under reduced motion it is drawn at once', WAITED, async () => {
  for (const id of ['look-choicegroup--words', 'look-radiotile--chosen', 'run-questions--open-several']) {
    await opened(id, false, async (page) => {
      const moves = await moved(page);
      const times = moves.filter(({ what }) => what === 'clip-path').map(({ time }) => time);
      assert.ok(
        moves.some(({ what }) => what === 'background-color'),
        `${id}'s ground turns over`,
      );
      assert.ok(times.length > 0 && times.every((time) => time === 200), `${id} moves in 200 ms: ${times}`);
    });
    await opened(id, true, async (page) => assert.deepEqual(await moved(page), [], `${id} is drawn at once`));
  }
});

/** What moves in the strip in the turn after its second plate is pressed: each property that a transition runs on, and its time. */
const plateMoved = (page: Page) =>
  page.evaluate(async () => {
    const strip = document.querySelector('[data-slot="carousel"]')!;
    strip.querySelectorAll<HTMLElement>('[data-slot="carousel-item-container"]')[1].click();
    await new Promise(requestAnimationFrame);
    return strip
      .getAnimations({ subtree: true })
      .filter((one) => one instanceof CSSTransition)
      .map((one) => ({ what: one.transitionProperty, time: Number(one.effect?.getComputedTiming().duration) }));
  });

test('a file chosen opens its plate’s cut in 200 ms; under reduced motion it is drawn at once', WAITED, async () => {
  const id = 'look-filesframe--every-kind';
  await opened(id, false, async (page) => {
    const moves = await plateMoved(page);
    const cuts = moves.filter(({ what }) => what === 'clip-path');
    assert.equal(cuts.length, 4, `the edge and the ground of the plate chosen and of the one left: ${JSON.stringify(moves)}`);
    assert.ok(
      moves.every(({ time }) => time === 200),
      `each in 200 ms: ${JSON.stringify(moves)}`,
    );
  });
  await opened(id, true, async (page) => assert.deepEqual(await plateMoved(page), [], 'and at once'));
});

/** The moves a switch started since `listened`, kept on it: what moved, for how long and by which curve. */
type Turning = HTMLElement & { ran?: { what: string; time: string; curve: string }[] };

/**
 * Presses the switch named `name` with the mouse and answers what that moved, once every move it started has ended: the time and the
 * curve of each transition of a cut, how many of the ticks', how many in all, and the plate's cut at rest, by the shape its line is
 * clipped to.
 */
async function turned(page: Page, name: string) {
  const held = page.locator('[data-slot="switch"]', { hasText: name });
  const was = await held.evaluate((element: Turning) => {
    const listening = element.ran !== undefined;
    element.ran = [];
    if (listening) return element.hasAttribute('data-selected');
    element.addEventListener('transitionrun', ({ target, pseudoElement, propertyName }) => {
      const style = getComputedStyle(target as Element, pseudoElement);
      const at = style.transitionProperty.split(', ').indexOf(propertyName);
      const curve = style.transitionTimingFunction.split(/, (?![^(]*\))/)[at] ?? '';
      if (!propertyName.startsWith('--'))
        element.ran?.push({ what: propertyName, time: style.transitionDuration.split(', ')[at] ?? '', curve });
    });
    return element.hasAttribute('data-selected');
  });
  await held.click();
  await page.locator(`[data-slot="switch"]${was ? ':not([data-selected])' : '[data-selected]'}`, { hasText: name }).waitFor();
  return held.evaluate(async (element: Turning) => {
    await Promise.allSettled(element.getAnimations({ subtree: true }).map((one) => one.finished));
    await new Promise(requestAnimationFrame);
    const ran = element.ran ?? [];
    const plate = element.dataset.labelPosition === 'start' ? element.querySelector('[data-slot="switch-track"]')! : element;
    return {
      cuts: ran.filter(({ what }) => what === 'clip-path').map(({ time, curve }) => `${time} ${curve}`),
      ticks: ran.filter(({ what }) => what === 'scale').length,
      moved: ran.map(({ what }) => what),
      shape: getComputedStyle(plate, '::before').clipPath,
    };
  });
}

test("a switch's cut opens once a press and closes once, in 300 ms; under reduced motion it is drawn at once", WAITED, async () => {
  const curve = '0.3s cubic-bezier(0.34, 1.45, 0.5, 1)';
  for (const [name, layers, cut] of [
    ['Skills', 2, 10],
    ['Allow bare', 1, 9],
  ] as const) {
    const open = (shape: string) => shape.includes(`100% ${cut}px`);
    await opened('look-pendingswitch--turns', false, async (page) => {
      const on = await turned(page, name);
      assert.deepEqual([on.cuts, on.ticks], [Array(layers).fill(curve), 1], `${name}: each layer of the plate opens once, its ticks too`);
      assert.ok(open(on.shape), `${name}, on, is cut: ${on.shape}`);
      const off = await turned(page, name);
      assert.deepEqual([off.cuts, off.ticks], [Array(layers).fill(curve), 1], `${name}: and closes once`);
      assert.ok(!open(off.shape), `${name}, off, is square: ${off.shape}`);
    });
    await opened('look-pendingswitch--turns', true, async (page) => {
      const on = await turned(page, name);
      assert.deepEqual(on.moved, [], `${name}: nothing moves`);
      assert.ok(open(on.shape), `${name} is cut at once: ${on.shape}`);
    });
  }
});

test("a refused command's words unfold under it from the press, and under reduced motion are drawn at once", WAITED, async () => {
  const again = async (page: Page) => {
    await page
      .getByRole('button', { name: /Labels/ })
      .first()
      .click();
    await page.getByRole('option', { name: 'work=docs' }).click();
    await page.waitForFunction(() => document.querySelector('[data-fix-refused]') === null);
    return pressed(page, '[data-fix-press]', '[data-fix-refused]', '[data-fix-commands]', 90);
  };
  const drawn = (frame: Frame) => frame.opacity.every((one) => one === 1) && frame.leaving === 0;
  await stepped('run-blocked--second-refused', false, async (page) => {
    const frames = await again(page);
    assert.ok(
      frames.some((frame) => !drawn(frame)),
      'the words come by degrees',
    );
  });
  await stepped('run-blocked--second-refused', true, async (page) => {
    const frames = await again(page);
    assert.ok(frames.at(-1)!.count > 0, 'refused again, the words are there');
    assert.ok(frames.every(drawn), 'and never half drawn');
  });
});

test('a refused start opens under its press and folds once its way out went; under reduced motion each is at once', WAITED, async () => {
  const story = 'run-refusalbox--from-its-press';
  const start = (page: Page) => pressed(page, 'Start', '[data-refused]', '[data-width]', 40);
  const wayOut = async (page: Page) => {
    await page.getByRole('button', { name: /Workflows/ }).click();
    await page.getByRole('option', { name: 'tidy' }).click();
    await page.getByRole('button', { name: 'Pick a workflow', disabled: false }).waitFor();
    return pressed(page, 'Pick a workflow', '[data-refused]', '[data-width]', 60);
  };
  const drawn = (frame: Frame) => frame.opacity.every((one) => one === 1) && frame.leaving === 0;
  await stepped(story, false, async (page) => {
    const came = await start(page);
    assert.ok(!came.every(drawn), 'the refusal comes by degrees');
    assert.ok(drawn(came.at(-1)!), 'and rests whole');
    const went = await wayOut(page);
    assert.ok(
      went.some((frame) => frame.leaving === 1),
      'its way out gone, it leaves by degrees',
    );
    assert.equal(went.at(-1)?.count, 0);
  });
  await stepped(story, true, async (page) => {
    const came = await start(page);
    assert.ok(came.at(-1)!.count === 1 && came.every(drawn), 'under reduced motion it is never half drawn');
    const went = await wayOut(page);
    assert.ok(went.at(-1)?.count === 0 && went.every(drawn), 'and is gone at once');
  });
});

/** A transition of the FAB menu's: the part and the property that moved, when it had ended, and its curve. */
type MenuMove = { part: string; what: string; ends: number; curve: string };

/** Opens the FAB menu of the story and answers what that moved, once the menu is at rest and both its items are drawn whole. */
async function menuOpened(page: Page) {
  await page.evaluate(() => {
    const ran: MenuMove[] = [];
    (window as unknown as { ran: MenuMove[] }).ran = ran;
    document.addEventListener('transitionrun', ({ target, propertyName }) => {
      const part = (target as HTMLElement).dataset.slot ?? '';
      const move = (target as Element).getAnimations().find((one) => (one as CSSTransition).transitionProperty === propertyName);
      if (!part.startsWith('fab-menu') || !move?.effect) return;
      ran.push({
        part,
        what: propertyName,
        ends: Number(move.effect.getComputedTiming().endTime),
        curve: move.effect.getTiming().easing ?? '',
      });
    });
  });
  await page.locator('[data-slot="fab-menu-fab"]').click();
  await page.locator('[data-slot="fab-menu-item"]').first().waitFor();
  return page.evaluate(async () => {
    const items = [...document.querySelectorAll('[data-slot="fab-menu-item"]')];
    const { ran } = window as unknown as { ran: MenuMove[] };
    await Promise.allSettled(document.getAnimations().map((one) => one.finished));
    return { ran, whole: items.map((one) => getComputedStyle(one)).map(({ opacity, translate }) => `${opacity} ${translate}`) };
  });
}

test("a FAB menu's items slide in and end within 350 ms, with no bounce; under reduced motion they are drawn at once", WAITED, async () => {
  await opened('look-floatingaction--menu', false, async (page) => {
    const { ran, whole } = await menuOpened(page);
    const slid = ran.filter(({ part, what }) => part === 'fab-menu-item' && what === 'translate');
    assert.equal(slid.length, 2, `each item slides once: ${JSON.stringify(ran)}`);
    assert.ok(
      ran.every(({ ends }) => ends <= 350),
      `none runs past 350 ms: ${JSON.stringify(ran)}`,
    );
    const past = (curve: string) => (curve.match(/cubic-bezier\((.*)\)/)?.[1] ?? '').split(',').some((at) => Number(at) > 1);
    assert.deepEqual(
      ran.filter(({ curve }) => past(curve)),
      [],
      'no curve passes its end',
    );
    assert.deepEqual(whole, ['1 none', '1 none'], 'and both stand whole');
  });
  await opened('look-floatingaction--menu', true, async (page) => {
    const { ran, whole } = await menuOpened(page);
    assert.deepEqual(ran, [], 'nothing moves');
    assert.deepEqual(whole, ['1 none', '1 none'], 'and both stand whole at once');
  });
});

test('a dialog opened from an item of a FAB menu grows out of its floating button', WAITED, async () => {
  await opened('factory-addaccess--both', false, async (page) => {
    const fab = page.locator('[data-slot="fab-menu-fab"]');
    await fab.click();
    const item = page.locator('[data-slot="fab-menu-item"]').first();
    await atRest(item, 'the menu is open', COMES_MS);
    const from = await boxOf(page, '[data-slot="fab-menu-fab"]');
    const move = await caught(page, () => item.click(), '[data-slot="modal"]');
    assert.ok(move, 'the dialog moves');
    assert.ok(move.ms <= 350, `within 350 ms: ${move.ms}`);
    assert.ok(same(move.from, from), `from the button's box: ${JSON.stringify(move.from)} against ${JSON.stringify(from)}`);
  });
});

/**
 * Has the page catch what an open dialog moves once it has settled, and where its mark is at each tenth of its way, in pixels from
 * its place.
 */
const secondBeat = (page: Page) =>
  watched(
    page,
    'the dialog has settled',
    '[data-cut-dialog][data-settled]',
    page.evaluateHandle(() => {
      const seen: { moves: { name: string; ends: number }[]; mark: { x: number; y: number }[] }[] = [];
      const look = () => {
        const dialog = document.querySelector('[data-cut-dialog][data-settled]');
        const mark = dialog?.querySelector('[data-tab-mark]');
        if (!dialog || !mark) return requestAnimationFrame(look);
        const moves = dialog.getAnimations({ subtree: true });
        const drop = mark.getAnimations().find((one) => one instanceof CSSAnimation);
        drop?.pause();
        const at = (tenth: number) => {
          if (drop) drop.currentTime = tenth * 32;
          const [x, y = '0'] = getComputedStyle(mark).translate.split(' ');
          return { x: Number.parseFloat(x ?? '0') || 0, y: Number.parseFloat(y) };
        };
        return seen.push({
          mark: Array.from({ length: 10 }, (_, tenth) => at(tenth)),
          moves: moves.map((one) => ({
            name: [...((one.effect as KeyframeEffect).target as Element).attributes].map(({ name }) => name).join(' '),
            ends: Number(one.effect?.getComputedTiming().endTime),
          })),
        });
      };
      look();
      return seen;
    }),
  );

/** The story of a press that a dialog, or a form in its frame, grows from, and where its mark drops from. */
const DROPS = [
  { id: 'look-cutdialog--opens', press: '[data-opens]', from: 'before its title' },
  { id: 'look-cutdialogform--opens-tall', press: '[data-opens]', from: 'just above its tab' },
  { id: 'look-floatingaction--at-rest', press: '[data-variant="fab"]', from: 'before its title' },
] as const;

test(
  "REFUSED: a dialog's mark, tab and ticks move for longer than 350 ms from its landing, or its mark past its tab by more than 3 pixels",
  WAITED,
  async () => {
    for (const { id, press, from } of DROPS) {
      const page = await openStory(browser, served.at, 'dark', id);
      try {
        const beat = await secondBeat(page);
        await page.locator(press).click();
        const { moves, mark } = await beat();
        for (const part of ['data-tab-plate', 'data-tab-hatch', 'data-tab-mark', 'data-dialog-tick'])
          assert.ok(
            moves.some(({ name }) => name.includes(part)),
            `${id}: ${part} moves: ${JSON.stringify(moves)}`,
          );
        assert.deepEqual(
          moves.filter(({ ends }) => ends > 350),
          [],
          `${id}: every move ends within 350 ms of the landing`,
        );
        const start = mark[0];
        if (from === 'before its title') assert.ok(start.y < -60 && start.y > -200, `${id} drops from ${from}: ${start.y}`);
        else assert.deepEqual(start, { x: 0, y: -120 }, `${id} drops from ${from}`);
        const lowest = Math.max(...mark.map(({ y }) => y));
        assert.ok(lowest > 0 && lowest <= 3, `${id} passes its place by 3 pixels at most: ${lowest}`);
      } finally {
        await page.context().close();
      }
      const held = await openStory(browser, served.at, 'dark', id, { still: true });
      try {
        const beat = await secondBeat(held);
        await held.locator(press).click();
        const { moves, mark } = await beat();
        assert.deepEqual(moves, [], `${id}: nothing of it moves for a person who asked for that`);
        assert.ok(
          mark.every(({ x, y }) => x === 0 && y === 0),
          `${id}: its mark is in its tab`,
        );
      } finally {
        await held.context().close();
      }
    }
  },
);

/** Whether the tab of the open dialog is filled with its colour, once what moves it is over. */
const armed = async (page: Page) => {
  const plate = page.locator('[data-tab-plate]');
  await plate.evaluate((one) => Promise.allSettled(one.getAnimations().map((move) => move.finished)));
  return plate.evaluate((one) => getComputedStyle(one).fill === getComputedStyle(one).stroke);
};

test(
  "a dialog's tab fills while its action is under the pointer or has the keyboard's focus, and not while it is out",
  WAITED,
  async () => {
    const page = await openStory(browser, served.at, 'dark', 'look-cutdialog--opens');
    try {
      await page.locator('[data-opens]').click();
      await page.locator('[data-cut-dialog][data-settled]').waitFor();
      assert.equal(await armed(page), false, 'at rest it is an outline');
      const action = page.getByRole('button', { name: 'Approve', exact: true });
      await action.hover();
      assert.equal(await armed(page), true, 'under the pointer it is filled');
      await page.mouse.move(0, 0);
      assert.equal(await armed(page), false, 'and an outline again');
      await page.keyboard.press('Shift+Tab');
      assert.equal(await action.evaluate((one) => one === document.activeElement), true, 'the action has the focus');
      assert.equal(await armed(page), true, 'and the tab is filled');
    } finally {
      await page.context().close();
    }
    const out = await openStory(browser, served.at, 'dark', 'look-cutdialog--pending');
    try {
      await out.locator('[data-cut-dialog][data-settled]').waitFor();
      await out.getByRole('button', { name: /Approve/ }).hover({ force: true });
      assert.equal(await armed(out), false, 'an action that is out fills nothing');
    } finally {
      await out.context().close();
    }
  },
);

test("Enter in a field of a dialog's form sends it, its press in the deck", WAITED, async () => {
  const page = await openStory(browser, served.at, 'dark', 'look-cutdialogform--opens-tall');
  try {
    await page.locator('[data-opens]').click();
    await page.getByRole('textbox', { name: 'Name' }).fill('Market');
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  } finally {
    await page.context().close();
  }
});
