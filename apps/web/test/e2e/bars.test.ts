/**
 * The look's scroll bars and a table in a cut frame, read in browsers that draw scroll bars, which the e2e's own hides: the page of
 * the look's stories, each opened alone in Storybook's static build (`stories/built.ts`), in a browser whose bars take room (`classic`)
 * and in one whose bars float (`overlay`).
 * The last row of a framed table draws no line and nothing of the table is painted in a cut corner; a table whose rows fit shows no
 * upright bar and a narrow one still scrolls sideways, its thumb off the cut; a bar is an 8-pixel lane the ground shows through, its
 * thumb in the look's inks while it scrolls, under the pointer and while held, in both kinds of browser and both schemes; and what
 * scrolls is marked while it scrolls. Each is refused for a fault put back. What scrolls sideways under its arrows is moved by the real
 * arrow keys, under reduced motion by a press at once, and to each end by presses made in a hurry; a strip of tabs slides to the tab that
 * is opened out of its sight, and under reduced motion is there at once.
 * `npm run e2e -- --look` runs this, and a whole `npm run e2e` first; it needs Chromium.
 */
import { afterAll, beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import type { Browser, Page } from 'playwright';
import { scratch } from 'test-kit/scratch';
import { WAITED } from '../waits.ts';
import { expectNone } from './checks.ts';
import { apart, coloursOf, edgesOf, spilledOver, type Rgb } from './pixels.ts';
import { openStory, serveBuilt, storybookFor, type Look } from './stories/built.ts';
import { launch, type Bars } from './visit.ts';

const built = scratch('nemia-bars-');
const browsers = {} as Record<Bars, Browser>;
let served: { at: string; close: () => void };
beforeAll(async () => {
  served = await serveBuilt(await storybookFor(scratch('nemia-bars-storybook-')));
  browsers.classic = await launch('classic');
  browsers.overlay = await launch('overlay');
}, WAITED.timeout);
afterAll(async () => {
  await browsers.classic?.close();
  await browsers.overlay?.close();
  served?.close();
});

const THEMES = ['light', 'dark'] as const;
const KINDS = ['classic', 'overlay'] as const;

/** A framed table of the cut frame's stories, by its name, and the box that scrolls it. */
const framed = (name: string) => `[data-framed="${name}"]`;
const boxOf = (name: string) => `${framed(name)} [data-table-box]`;

/** The story of each framed table, by the table's name. */
const TABLES = {
  one: 'look-cutframe--table-of-one-row',
  several: 'look-cutframe--table-of-several-rows',
  narrow: 'look-cutframe--table-narrower-than-its-columns',
} as const;

/** The box the scroll bars' stories draw shorter than what it holds: marked as the board marks it, and with nothing marking it. */
const SCROLLER = '[data-scroller]';
const MARKED = 'look-scrollbars--marked';
const UNMARKED = 'look-scrollbars--unmarked';

/** The story `id` opened alone in the browser of `kind`, in `theme`. */
const open = (kind: Bars, id: string, theme: 'light' | 'dark' = 'dark', look: Look = {}) =>
  openStory(browsers[kind], served.at, theme, id, look);

/** The colours of the named `points` in a picture of the window taken now, as `name`. */
const read = <K extends string>(kind: Bars, page: Page, name: string, points: Record<K, readonly [number, number]>) =>
  coloursOf(browsers[kind], page, path.join(built, `${name}.png`), points);

/** The line under each row of the framed table `name`, as its computed width, top to bottom. */
const linesOf = (page: Page, name: string) =>
  page.locator(`${framed(name)} tbody tr`).evaluateAll((rows) => rows.map((row) => getComputedStyle(row).borderBottomWidth));

/** The framed tables with the line under their last row put back. */
const LINED = '[data-framed] tbody tr:last-child { border-bottom-width: 1px !important; }';

test(
  'REFUSED: the last row of a framed table draws no line under it, with one row and with several; a line put back is seen',
  WAITED,
  async () => {
    const page = await open('classic', TABLES.one);
    const several = await open('classic', TABLES.several);
    try {
      assert.deepEqual(await linesOf(page, 'one'), ['0px'], 'one row: no line under it');
      assert.deepEqual(await linesOf(several, 'several'), ['1px', '1px', '0px'], 'several: a line under each row but the last');
      await page.addStyleTag({ content: LINED });
      assert.deepEqual(await linesOf(page, 'one'), ['1px'], 'the line put back is read');
    } finally {
      await page.context().close();
      await several.context().close();
    }
  },
);

/**
 * Where the framed table `name` paints over the ground in a cut corner of its frame, none when the ground shows through both, with
 * the pointer on its last row: two columns of pixels through the bottom-left cut, down to the frame's last row of pixels, where the
 * last row's line was, and a column through the top-right cut, beside the header.
 */
async function cutSpills(kind: Bars, page: Page, name: string, shot: string) {
  const { out } = await edgesOf(page, `${framed(name)} [data-cut-frame]`);
  await page
    .locator(`${framed(name)} tbody tr`)
    .last()
    .locator('td')
    .first()
    .hover();
  const rows = [1, 2, 3, 4, 5, 6];
  const points: Record<string, readonly [number, number]> = {
    ground: [out.left - 20, out.top - 20],
    edge: [Math.round((out.left + out.right) / 2), out.top + 1],
    lower: [Math.round((out.left + out.right) / 2), out.top + 2],
    ...Object.fromEntries(
      rows.flatMap((d) => [
        [`the bottom-left cut:${d}a`, [out.left + 3, out.bottom - d]],
        [`the bottom-left cut:${d}b`, [out.left + 10, out.bottom - d]],
        [`the top-right cut:${d}`, [out.right - 3, out.top + d]],
      ]),
    ),
  };
  const { ground, edge, lower, ...found } = await read(kind, page, shot, points);
  const seen = Math.max(apart(edge, ground), apart(lower, ground));
  assert.ok(seen > 8, `the frame's edge is read apart from the ground, on the row a box between two pixels is drawn from: ${seen}`);
  return spilledOver(found, ground, 3);
}

/** The framed tables with a ground of their own under the header's cells and the rows, as the kit draws a row by default. */
const GROUNDED = '[data-framed] :is(th, tbody tr) { background-color: var(--md-sys-color-surface) !important; }';

for (const theme of THEMES) {
  test(
    `REFUSED: nothing of a framed table is painted in its frame's cut corners, ${theme}; a line put back and a ground are each seen`,
    WAITED,
    async () => {
      const page = await open('classic', TABLES.one, theme);
      const several = await open('classic', TABLES.several, theme);
      try {
        for (const [name, on] of [
          ['one', page],
          ['several', several],
        ] as const)
          assert.deepEqual(await cutSpills('classic', on, name, `cut-${name}-${theme}`), [], `${name}: the ground shows through both cuts`);
        const lined = await page.addStyleTag({ content: LINED });
        assert.deepEqual(
          await cutSpills('classic', page, 'one', `cut-lined-${theme}`),
          ['the bottom-left cut'],
          'the line put back crosses the cut',
        );
        await lined.evaluate((style) => (style as HTMLStyleElement).remove());
        await page.addStyleTag({ content: GROUNDED });
        assert.deepEqual(
          await cutSpills('classic', page, 'one', `cut-grounded-${theme}`),
          ['the bottom-left cut', 'the top-right cut'],
          'a ground under the header and the row paints both cuts over',
        );
      } finally {
        await page.context().close();
        await several.context().close();
      }
    },
  );
}

/** What is wrong with the room the framed table `name` takes in its box, none when no bar is drawn that nothing scrolls. */
const roomFaultsOf = (page: Page, name: 'one' | 'several' | 'narrow') =>
  page.evaluate((name) => {
    const faults: string[] = [];
    const at = document.querySelector<HTMLElement>(`[data-framed="${name}"] [data-table-box]`)!;
    if (at.scrollHeight > at.clientHeight) faults.push(`${name}: ${at.scrollHeight} tall inside a box of ${at.clientHeight}`);
    if (at.offsetWidth !== at.clientWidth) faults.push(`${name}: an upright bar takes ${at.offsetWidth - at.clientWidth}`);
    if (name !== 'narrow') {
      if (at.offsetHeight !== at.clientHeight) faults.push(`${name}: a sideways bar takes ${at.offsetHeight - at.clientHeight}`);
      return faults;
    }
    if (at.scrollWidth <= at.clientWidth) faults.push('narrow: nothing to scroll sideways');
    if (at.offsetHeight - at.clientHeight !== 8) faults.push(`narrow: its sideways lane is ${at.offsetHeight - at.clientHeight}`);
    at.scrollLeft = 60;
    if (at.scrollLeft !== 60) faults.push(`narrow: scrolled sideways to ${at.scrollLeft}, not 60`);
    at.scrollLeft = 0;
    return faults;
  }, name);

/** What is wrong with the room each framed table takes, each in its own story's page of `pages`. */
const roomFaults = async (pages: Record<keyof typeof TABLES, Page>) =>
  (await Promise.all((['one', 'several', 'narrow'] as const).map((name) => roomFaultsOf(pages[name], name)))).flat();

/** The framed tables laid out as a table is by default: what it holds runs past its box. */
const UNCLIPPED = '[data-framed] table { overflow: visible !important; }';

test(
  'REFUSED: a framed table whose rows fit shows no scroll bar, and a narrow one scrolls sideways alone; a table left unclipped is seen',
  WAITED,
  async () => {
    const pages = {
      one: await open('classic', TABLES.one),
      several: await open('classic', TABLES.several),
      narrow: await open('classic', TABLES.narrow),
    };
    try {
      assert.deepEqual(await roomFaults(pages), [], 'no box is taller inside than it is, and no bar takes room where nothing scrolls');
      for (const page of Object.values(pages)) await page.addStyleTag({ content: UNCLIPPED });
      const faults = await roomFaults(pages);
      assert.ok(
        faults.some((fault) => fault.startsWith('one:') && fault.includes('tall inside')),
        `unclipped, the content is taller: ${faults.join('; ')}`,
      );
    } finally {
      for (const page of Object.values(pages)) await page.context().close();
    }
  },
);

/** A role of the theme as the page computes it, or what it computed when that is no plain colour. */
const inkOf = (page: Page, role: string) =>
  page.evaluate((role) => {
    const probe = document.createElement('i');
    probe.style.backgroundColor = `var(--md-sys-color-${role})`;
    document.body.append(probe);
    const said = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const found = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(said);
    if (!found) throw new Error(`the role ${role} computes to ${said}, no plain colour`);
    return [Number(found[1]), Number(found[2]), Number(found[3])] as [number, number, number];
  }, role);

/** Writes the mark of what scrolls on what `selector` finds, as the board's listener does while it scrolls, or takes it off. */
const mark = (page: Page, selector: string, word: 'shown' | 'rest' | null) =>
  page
    .locator(selector)
    .evaluate((found, word) => (word ? found.setAttribute('data-scroll-bar', word) : found.removeAttribute('data-scroll-bar')), word);

/**
 * Waits until the page, brought to a part by a scroll of the test's own, is marked as scrolling no more: two frames, in which a scroll
 * just made is heard, then for as long as the root's mark reads shown.
 */
async function pageAtRest(page: Page) {
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await expectNone(
    async () => ((await page.locator('html').getAttribute('data-scroll-bar')) === 'shown' ? 'its root is still marked shown' : null),
    'the page comes to rest',
  );
}

/**
 * What is wrong with the scroll bar of the story's box and of the page, none when each is the look's: an 8-pixel lane the ground
 * shows through at rest; the page's thumb in `outline` while the page is marked as scrolling, the box's unlit by it; and the box's
 * thumb in `outline` while marked, 4 pixels wide, in `on-surface-variant` under the pointer and `on-surface` while held, the lane's
 * whole width. Read with nothing moving, each mark placed by hand.
 */
async function barFaults(kind: Bars, page: Page, shot: string) {
  const faults: string[] = [];
  const says = (what: string, found: Rgb, wanted: Rgb) => {
    if (apart(found, wanted) > 3) faults.push(`${what}: ${found.join(' ')}, not ${wanted.join(' ')}`);
  };
  const { out } = await edgesOf(page, SCROLLER);
  await pageAtRest(page);
  const lanes = await page.evaluate((selector) => {
    const box = document.querySelector<HTMLElement>(selector)!;
    const root = document.documentElement;
    return {
      box: box.offsetWidth - box.clientWidth,
      page: innerWidth - root.clientWidth,
      thumb: Math.round(((scrollY + innerHeight / 2) / root.scrollHeight) * innerHeight),
    };
  }, SCROLLER);
  if (lanes.box !== 8) faults.push(`lane: the box's is ${lanes.box} wide`);
  if (lanes.page !== 8) faults.push(`lane: the page's is ${lanes.page} wide`);
  const [outline, variant, surface, floor] = await Promise.all(
    ['outline', 'on-surface-variant', 'on-surface', 'background'].map((role) => inkOf(page, role)),
  );
  const points = {
    ground: [out.right - 40, out.top + 20],
    thumb: [out.right - 4, out.top + 20],
    side: [out.right - 8, out.top + 20],
    lane: [out.right - 4, out.bottom - 20],
    page: [1280 - 4, lanes.thumb],
  } as const;
  const rest = await read(kind, page, `${shot}-rest`, points);
  says('rest: the thumb', rest.thumb, rest.ground);
  says('rest: the lane', rest.lane, rest.ground);
  says("rest: the page's thumb", rest.page, floor);
  await mark(page, 'html', 'shown');
  const paged = await read(kind, page, `${shot}-page`, points);
  says("shown: the page's thumb", paged.page, outline);
  says('shown: the thumb of a box in a page that scrolls', paged.thumb, rest.ground);
  await mark(page, 'html', null);
  await mark(page, SCROLLER, 'shown');
  const shown = await read(kind, page, `${shot}-shown`, points);
  says('shown: the thumb', shown.thumb, outline);
  says("shown: the thumb's side", shown.side, rest.ground);
  says('shown: the lane under the thumb', shown.lane, rest.ground);
  await page.locator(SCROLLER).evaluate((box) => box.setAttribute('data-autoscrolling', ''));
  const following = await read(kind, page, `${shot}-following`, points);
  says('following: the thumb of a box that follows its stream', following.thumb, rest.ground);
  await page.locator(SCROLLER).evaluate((box) => box.removeAttribute('data-autoscrolling'));
  await page.mouse.move(...points.thumb);
  const pointed = await read(kind, page, `${shot}-pointer`, points);
  says('pointer: the thumb', pointed.thumb, variant);
  says("pointer: the thumb's side", pointed.side, variant);
  await page.mouse.down();
  const held = await read(kind, page, `${shot}-held`, points);
  says('held: the thumb', held.thumb, surface);
  await page.mouse.up();
  await page.mouse.move(0, 0);
  await mark(page, SCROLLER, null);
  return faults;
}

/** The board's scroll bars as a browser draws them: its own width, and a thumb the page gives no ink. */
const UNSTYLED = `::-webkit-scrollbar { width: auto !important; height: auto !important; }
::-webkit-scrollbar-thumb { background-color: transparent !important; }`;

for (const kind of KINDS) {
  for (const theme of THEMES) {
    test(`REFUSED: a scroll bar is the look's in a browser whose bars are ${kind}, ${theme}; the rule undone is seen`, WAITED, async () => {
      const page = await open(kind, MARKED, theme, { still: true });
      try {
        assert.deepEqual(await barFaults(kind, page, `bar-${kind}-${theme}`), [], 'an 8-pixel lane, the ground at rest, the three inks');
        await page.addStyleTag({ content: UNSTYLED });
        const faults = (await barFaults(kind, page, `bar-${kind}-${theme}-undone`)).map((fault) => fault.split(':')[0]);
        assert.ok(faults.includes('shown') && faults.includes('pointer'), `undone, no ink is read: ${faults.join(' ')}`);
        if (kind === 'classic') assert.ok(faults.includes('lane'), `and the browser's own lane is no 8 pixels: ${faults.join(' ')}`);
      } finally {
        await page.context().close();
      }
    });
  }
}

/** The mark on what `selector` finds, awaited until it reads `word`. */
const marked = (page: Page, selector: string, word: string, what: string) =>
  expectNone(async () => {
    const found = await page.locator(selector).getAttribute('data-scroll-bar');
    return found === word ? null : `its mark reads ${found}`;
  }, what);

/** Turns the wheel over the middle of what `selector` finds, and waits until it has scrolled. */
async function wheelOver(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  assert.ok(box, `${selector} is drawn`);
  await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height, 800) / 2);
  await page.mouse.wheel(0, 120);
  await expectNone(
    async () => ((await page.locator(selector).evaluate((found) => found.scrollTop)) > 0 ? null : 'it has not scrolled'),
    `the wheel scrolls ${selector}`,
  );
}

test(
  'REFUSED: what scrolls is marked shown while it scrolls and at rest after, a box and the page; with nothing listening no mark is written',
  WAITED,
  async () => {
    const page = await open('classic', MARKED);
    const unmarked = await open('classic', UNMARKED);
    try {
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await page.locator(SCROLLER).scrollIntoViewIfNeeded();
      await marked(page, 'html', 'rest', 'the page, brought back to the box at its head, comes to rest');
      await wheelOver(page, SCROLLER);
      await marked(page, SCROLLER, 'shown', 'a box that scrolls is marked shown');
      await marked(page, SCROLLER, 'rest', 'and at rest once it scrolls no more');
      await page.evaluate(() => scrollTo(0, 0));
      await marked(page, 'html', 'rest', 'the page, brought to its top, comes to rest');
      await wheelOver(page, 'html');
      await marked(page, 'html', 'shown', 'the page that scrolls is marked shown, on its root');
      await marked(page, 'html', 'rest', 'and at rest once it scrolls no more');
      await unmarked.locator(SCROLLER).scrollIntoViewIfNeeded();
      await wheelOver(unmarked, SCROLLER);
      assert.equal(
        await unmarked.locator(SCROLLER).getAttribute('data-scroll-bar'),
        null,
        'nothing listening, a box that scrolled has no mark',
      );
      assert.equal(await unmarked.locator('html').getAttribute('data-scroll-bar'), null, 'nor has the page');
    } finally {
      await page.context().close();
      await unmarked.context().close();
    }
  },
);

/** Where the sideways thumb of the narrow framed table, at its left end and marked as scrolling, is painted in the bottom-left cut. */
async function thumbInCut(page: Page, shot: string) {
  await mark(page, boxOf('narrow'), 'shown');
  const spills = await cutSpills('classic', page, 'narrow', shot);
  const { out } = await edgesOf(page, boxOf('narrow'));
  const { thumb, ground } = await read('classic', page, `${shot}-thumb`, {
    thumb: [out.left + 40, out.bottom - 5],
    ground: [out.left + 40, out.bottom - 20],
  });
  assert.ok(apart(thumb, ground) > 20, `the sideways thumb is drawn past the cut: ${thumb.join(' ')} on ${ground.join(' ')}`);
  return spills;
}

/** Lays what `selector` finds out again from nothing: a scroll bar already laid out keeps the track it had under a style added since. */
const laidOutAgain = (page: Page, selector: string) =>
  page.locator(selector).evaluate((found) => {
    const box = found as HTMLElement;
    box.style.display = 'none';
    void box.offsetHeight;
    box.style.display = '';
  });

/** The sideways scroll bars with their track from the box's very left. */
const UNSET_TRACK = '::-webkit-scrollbar-track { margin: 0 !important; }';

test(
  "REFUSED: the sideways thumb of a framed table starts past its frame's bottom-left cut; a track from the box's left is seen",
  WAITED,
  async () => {
    const page = await open('classic', TABLES.narrow, 'dark', { still: true });
    try {
      assert.deepEqual(await thumbInCut(page, 'thumb-clear'), [], 'the ground shows through the cut, the thumb beside it');
      await page.addStyleTag({ content: UNSET_TRACK });
      await laidOutAgain(page, boxOf('narrow'));
      assert.deepEqual(await thumbInCut(page, 'thumb-in-cut'), ['the bottom-left cut'], 'from the left, the thumb is painted in the cut');
    } finally {
      await page.context().close();
    }
  },
);

/** The box that holds more sideways than it shows, with its arrows, at its start. */
const SIDE = 'look-sidescroll--more-after';

/** How far the box of `SIDE` is scrolled on the frame after its right arrow is pressed. */
const afterOneFrame = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done) => {
        document.querySelector<HTMLElement>('[aria-label="Scroll right"]')!.click();
        requestAnimationFrame(() => done(document.querySelector('[data-side-scroll]')!.scrollLeft));
      }),
  );

/** Presses the arrow `name` of `SIDE` three times, a frame apart: the third comes while the box is on its way to the end. */
const hurried = (page: Page, name: string) =>
  page.evaluate(async (label) => {
    for (let press = 0; press < 3; press++) {
      document.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click();
      await new Promise(requestAnimationFrame);
    }
  }, name);

test('what scrolls sideways reaches each end by presses in a hurry, the last made while it is on its way there', WAITED, async () => {
  const page = await open('overlay', SIDE);
  try {
    await hurried(page, 'Scroll right');
    await page.waitForFunction(() => document.querySelector('[data-side-scroll]')!.scrollLeft === 552);
    await hurried(page, 'Scroll left');
    await page.waitForFunction(() => document.querySelector('[data-side-scroll]')!.scrollLeft === 0);
  } finally {
    await page.context().close();
  }
});

test('what scrolls sideways is moved by the arrow keys, and under reduced motion a press lands at once', WAITED, async () => {
  const page = await open('overlay', SIDE);
  const still = await open('overlay', SIDE, 'dark', { still: true });
  try {
    await page.locator('[data-side-scroll]').focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('[data-side-scroll]')!.scrollLeft > 0);
    assert.equal(await afterOneFrame(still), 432, 'one frame after the press, the box is where it goes');
    assert.ok((await afterOneFrame(page)) < 432, 'and with motion allowed it is still on its way');
  } finally {
    await page.context().close();
    await still.context().close();
  }
});

/** The strip of tabs that do not fit, at its start with its first tab open. */
const STRIP = 'look-striptablist--at-start';

/** How far the tabs of `STRIP` are scrolled on each of the `frames` after its last tab, out of sight, is opened. */
const slideOf = (page: Page, frames: number) =>
  page.evaluate(async (count) => {
    const list = document.querySelector('[role="tablist"]')!;
    [...list.querySelectorAll<HTMLElement>('[role="tab"]')].at(-1)!.click();
    const lefts: number[] = [];
    for (let frame = 0; frame < count; frame++) {
      await new Promise(requestAnimationFrame);
      lefts.push(list.scrollLeft);
    }
    return { lefts, end: list.scrollWidth - list.clientWidth };
  }, frames);

test('a tab its strip hides slides into view as it opens, and under reduced motion is there on the next frame', WAITED, async () => {
  const page = await open('overlay', STRIP);
  const still = await open('overlay', STRIP, 'dark', { still: true });
  try {
    const slid = await slideOf(page, 4);
    assert.ok(
      slid.lefts.at(-1)! > 0 && slid.lefts.at(-1)! < slid.end,
      `on its way over several frames: ${slid.lefts.join(' ')} of ${slid.end}`,
    );
    await page.waitForFunction((end) => document.querySelector('[role="tablist"]')!.scrollLeft === end, slid.end);
    const at = await slideOf(still, 2);
    assert.equal(at.lefts.at(-1), at.end, 'under reduced motion it is there at once');
  } finally {
    await page.context().close();
    await still.context().close();
  }
});

/** How many arrows `STRIP` draws on each of twelve frames after its last tab is opened, in a column as wide as its tabs. */
const arrowsWhereAllFit = (page: Page) =>
  page.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    const tabs = [...document.querySelectorAll<HTMLElement>('[role="tab"]')];
    const whole = tabs.reduce((sum, tab) => sum + tab.getBoundingClientRect().width, 0);
    document.querySelector<HTMLElement>('[data-column]')!.style.width = `${Math.ceil(whole)}px`;
    while (document.querySelector('[data-side-ends] button')) await frame();
    tabs.at(-1)!.click();
    const drawn: number[] = [];
    for (let count = 0; count < 12; count++) {
      await frame();
      drawn.push(document.querySelectorAll('[data-side-ends] button').length);
    }
    return drawn;
  });

test('tabs that just fit draw no arrow while the line under the open one travels to a narrower last tab', WAITED, async () => {
  const page = await open('overlay', STRIP);
  try {
    assert.deepEqual(new Set(await arrowsWhereAllFit(page)), new Set([0]));
  } finally {
    await page.context().close();
  }
});
