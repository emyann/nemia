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

/** How far right of its place, and how far below it, a computed `transform` (`matrix(a, b, c, d, x, y)`) draws a part, in pixels. */
const offsetOf = (transform = 'none') => transform.slice(7, -1).split(', ').slice(4).map(Number);
const slid = (transform?: string) => offsetOf(transform)[0] ?? 0;
const risen = (transform?: string) => offsetOf(transform)[1] ?? 0;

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

test('a card that leaves fades in place and is out of reach, the others closing the gap; a card that comes rises in', WAITED, async () => {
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
    assert.ok(
      came.some((frame) => risen(frame.transform.at(-1)) > 0),
      `and rises to its place: ${came.map((frame) => frame.transform.at(-1))}`,
    );
    assert.equal(came.at(-1)?.transform.at(-1), 'none', 'where it rests');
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

test(
  "a page's content comes in under a head that does not move, rising or along its tabs, and under reduced motion is drawn at once",
  WAITED,
  async () => {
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
    await opened('look-moving--page', true, async (page) => {
      const frames = await pressed(page, 'Next page', '[data-page-fade]', '[data-page-fade]', 20);
      assert.ok(
        frames.every((frame) => frame.opacity.every((opacity) => opacity === 1)),
        'the page is drawn whole at once',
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

/** A box in the window, as a move starts from it or ends on it. */
type At = { left: number; top: number; width: number; height: number };

/** Whether two boxes are the same to the pixel. */
const same = (a: At, b: At) => (['left', 'top', 'width', 'height'] as const).every((side) => Math.abs(a[side] - b[side]) <= 1);

/** The box of what `selector` finds first. */
const boxOf = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { left, top, width, height };
    });

/** What a caught move of a part is: how long it takes, and the part's box at the move's first and last instants. */
type Move = { ms: number; from: At; to: At };

/**
 * Presses `press`, by its selector or the function that does it, and catches the move of what `part` finds first at its first frame: held
 * still by the page itself, so that no loaded machine misses it, read at its two ends and let go. Where the part never moves, none.
 */
async function caught(page: Page, press: string | (() => Promise<void>), part: string) {
  const move = page.evaluate(
    (part) =>
      new Promise<{ ms: number; from: At; to: At } | null>((done) => {
        const box = (element: Element) => {
          const { left, top, width, height } = element.getBoundingClientRect();
          return { left, top, width, height };
        };
        let frames = 0;
        const look = () => {
          const element = document.querySelector(part);
          const moves = (element?.getAnimations() ?? []).filter((one) =>
            (one.effect as KeyframeEffect).getKeyframes().some((frame) => 'transform' in frame),
          );
          if (!element || moves.length === 0) return (frames += 1) > 60 ? done(null) : requestAnimationFrame(look);
          const all = element.getAnimations();
          const ms = Number(moves[0].effect?.getComputedTiming().duration);
          const at = moves[0].currentTime;
          const read = (time: number) => {
            for (const one of all) {
              one.pause();
              one.currentTime = time;
            }
            return box(element);
          };
          const [from, to] = [read(0), read(ms - 0.001)];
          for (const one of all) {
            one.currentTime = at;
            one.play();
          }
          return done({ ms, from, to });
        };
        look();
      }),
    part,
  );
  if (typeof press === 'string') await page.locator(press).first().click();
  else await press();
  return move satisfies Promise<Move | null>;
}

/** How much of its press's yellow the panel shows at each of `times` of its growth, in milliseconds, once it is caught growing. */
const yellowAt = (page: Page, times: readonly number[]) =>
  page.evaluate(
    (times) =>
      new Promise<{ colour: string; shown: number[] }>((done) => {
        const look = () => {
          const layer = document.querySelector('[data-morph] > [data-slot="morph-layer"]');
          const fade = layer
            ?.getAnimations({ subtree: true })
            .find(
              (one) =>
                (one.effect as KeyframeEffect).pseudoElement === '::before' && (one as CSSTransition).transitionProperty === 'opacity',
            );
          if (!layer || !fade) return requestAnimationFrame(look);
          fade.pause();
          const shown = times.map((time) => {
            fade.currentTime = time;
            return Number(getComputedStyle(layer, '::before').opacity);
          });
          fade.play();
          return done({ colour: getComputedStyle(layer, '::before').backgroundColor, shown });
        };
        look();
      }),
    times,
  );

/** The panel of what a press opens: the gate's modal, or a modal side sheet. */
const PANEL = '[data-slot="modal"], [data-slot="side-sheet-overlay"] > *';

/** The presses that open a sheet, each by its story and what is pressed in it; `yours` where the press is the yellow one. */
const SHEETS = [
  { id: 'run-approvemodal--button', press: '[data-approve]', yours: true },
  { id: 'store-newcardsheet--closed', press: '[data-new-card]', yours: true },
  { id: 'store-cardchain--two', press: 'button:has-text("Start chain")', yours: false },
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
        const yellow = yours ? yellowAt(page, [0, 40, 75]) : null;
        const grown = await caught(page, press, PANEL);
        assert.ok(grown && grown.ms === 300, `${id} grows in 300 ms: ${grown?.ms}`);
        assert.ok(same(grown.from, from), `${id} starts on its press: ${JSON.stringify([grown.from, from])}`);
        if (yellow) {
          const { colour, shown } = await yellow;
          const ground = await page.locator(`${press} [data-cut-shape]`).evaluate((shape) => getComputedStyle(shape).backgroundColor);
          assert.equal(colour, ground, `${id} starts in its press's yellow`);
          assert.ok(shown[0] === 1 && shown[1] < 1 && shown[2] === 0, `and it is gone by 75 ms: ${shown}`);
        }
        await page.waitForFunction((panel) => document.querySelector(panel)?.getAnimations({ subtree: true }).length === 0, PANEL);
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
      await page.waitForFunction(() => document.querySelector('[data-travelled]')?.getAnimations({ subtree: true }).length === 0);
      assert.ok(same(move.to, await boxOf(page, '[data-travelled]')), 'and it ends in its own place');
    } finally {
      await page.context().close();
    }
  }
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
          const came = page.evaluate(
            () =>
              new Promise<void>((done) => {
                const look = () => {
                  if (!document.querySelector('[data-arrives]')) return requestAnimationFrame(look);
                  for (const one of document.getAnimations()) if (one instanceof CSSAnimation) one.pause();
                  return done();
                };
                look();
              }),
          );
          await page.getByRole('button', { name: press }).click();
          await came;
          assert.deepEqual(await named(page, '[data-arrives]'), still ? [] : [edge, 'wait-ring 320 1'], `${id}, still ${still}`);
          assert.deepEqual(await named(page, '[data-wait-edge]:not([data-arrives])'), [], 'and no other row moves');
          await page.evaluate(() => document.getAnimations().forEach((one) => one.finish()));
          assert.deepEqual(await named(page, 'body'), [], 'then it is still');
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
        await page.waitForFunction(() => document.querySelector('[data-approve]')?.getAnimations({ subtree: true }).length === 0);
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

test('REFUSED: a page read for the first time rolls none of its counts', WAITED, async () => {
  for (const [id, head] of [
    ['pages-home--first-read', '[data-home-waiting]'],
    ['pages-rolespage--store', '[data-rolling-count]'],
  ] as const) {
    const page = await openStory(browser, served.at, 'dark', id);
    try {
      await page.addInitScript(() => {
        const played: string[] = [];
        Object.assign(window, { played });
        addEventListener('animationstart', (event) => played.push(event.animationName), { capture: true });
      });
      await page.reload();
      await page.locator(`body[data-story-finished="${id}"]`).waitFor({ state: 'attached' });
      await page.locator(head).first().waitFor();
      const played = await page.evaluate(() => (window as unknown as { played: string[] }).played);
      assert.deepEqual(
        played.filter((name) => /^(rolling|wait)-/.test(name)),
        [],
        `${id} is drawn as it was read`,
      );
    } finally {
      await page.context().close();
    }
  }
});
