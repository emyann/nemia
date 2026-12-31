/**
 * The e2e's refusals, made to refuse. `npm run e2e -- --look` runs this, and a whole `npm run e2e` before it
 * looks at the real pages, so a check that cannot fail never gets to pass them. It needs Chromium (`npx playwright install chromium`),
 * which is why it is not part of `npm test`.
 */
import { afterAll, beforeAll, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium, type Browser, type Page } from 'playwright';
import {
  atRest,
  CHAT_STREAM,
  expectApart,
  expectBeneath,
  expectBetween,
  expectCount,
  expectDrawn,
  expectInside,
  expectInView,
  expectLeftOf,
  expectMovedAlone,
  expectMovedWith,
  expectTexts,
  expectTheme,
  expectTwoDeep,
  expectUncut,
  expectVisible,
  FEED_STREAM,
  feedAnswered,
  idle,
  QUIET_MS,
  type Finding,
  Refused,
  WAIT_MS,
  watch,
} from './checks.ts';
import { openFold, widthPast } from './board.ts';
import { watched } from './caught.ts';
import { until, WAITED } from '../waits.ts';

/** Whether a rejection is the `Refused` of `assertion` that found `finding`: the facts a check carries, never its words. */
const refusedWith = (assertion: string, finding: Finding) => (err: unknown) => {
  assert.ok(err instanceof Refused, String(err));
  assert.deepEqual(err.facts, { assertion, finding });
  return true;
};

let browser: Browser;
/**
 * A server on this machine, for what a route cannot fake: a stream held open — the feed's, and a run's: its headers and a comment, never an
 * end — and a request answered late, on a timer that does not hold the tests open. Its pages are `served`'s.
 */
let server: http.Server;
let origin: string;
const served = new Map<string, string>();
beforeAll(async () => {
  browser = await chromium.launch();
  server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://here');
    if (url.pathname === FEED_STREAM || url.pathname === '/api/runs/r-1/stream') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      res.write(': open\n\n');
      return;
    }
    if (url.pathname === '/api/slow')
      return void setTimeout(
        () => res.writeHead(200, { 'content-type': 'application/json' }).end('[]'),
        Number(url.searchParams.get('ms')),
      ).unref();
    if (url.pathname === '/api/slow-page')
      return void setTimeout(
        () => res.writeHead(200, { 'content-type': 'text/html' }).end('<p>there</p>'),
        Number(url.searchParams.get('ms')),
      ).unref();
    const html = served.get(url.pathname);
    if (html === undefined) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'text/html' }).end(html);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
});

/** `html` served from this machine, loaded in a page of its own and watched from before it loads. */
async function servedPage(html: string) {
  const route = `/page-${served.size + 1}`;
  served.set(route, html);
  const page = await (await browser.newContext()).newPage();
  const { problems } = watch(page);
  await page.goto(origin + route, { waitUntil: 'load' });
  return { page, problems };
}

/** A stream opened by the page, in `window.es` for the page to close, answered with its headers before this resolves. */
async function opened(page: Page, pathname: string) {
  await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname === pathname),
    page.evaluate((p) => {
      (window as unknown as { es: EventSource }).es = new EventSource(p);
    }, pathname),
  ]);
}

/** `html` at a made-up origin, with `/api/runs` answering `api` — no server, no port. */
async function pageWith(html: string, { theme = 'light', api = 200 }: { theme?: 'light' | 'dark'; api?: number } = {}) {
  const context = await browser.newContext({ colorScheme: theme });
  const page: Page = await context.newPage();
  const { problems } = watch(page);
  await page.route('http://e2e.test/**', (route) => {
    const { pathname } = new URL(route.request().url());
    // oxlint-disable-next-line landmines-testing/no-test-doubles -- the runner's check needs a page, not a board
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
    // oxlint-disable-next-line landmines-testing/no-test-doubles -- the api's status planted: the check needs no board
    if (pathname === '/api/runs') return route.fulfill({ status: api, contentType: 'application/json', body: '[]' });
    return route.abort('connectionrefused');
  });
  await page.goto('http://e2e.test/');
  return { page, problems };
}

test('a console error, an uncaught exception, a failed request and a 500 are each a problem', WAITED, async (t) => {
  const { problems } = await pageWith(
    `<p>ok</p><script>
    console.error('the graph did not draw');
    setTimeout(() => { throw new Error('boom'); });
    fetch('/api/runs');
    fetch('/api/gone').catch(() => {});
  </script>`,
    { api: 500 },
  );
  const want = [
    /^console error: the graph did not draw$/,
    /^uncaught: boom$/,
    /^request failed: GET http:\/\/e2e\.test\/api\/gone/,
    /^request answered 500: GET http:\/\/e2e\.test\/api\/runs$/,
  ];
  await until(
    t,
    () => want.every((pattern) => problems().some((p) => pattern.test(p))),
    () => `every one of ${want.join(', ')}; problems: ${problems().join(' | ')}`,
    { everyMs: 50 },
  );
  for (const pattern of want)
    assert.ok(
      problems().some((p) => pattern.test(p)),
      `${pattern} in:\n${problems().join('\n')}`,
    );
});

test('an image whose request failed is refused as not drawn, though its box is visible — and one that loaded is drawn', async () => {
  const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const { page } = await pageWith(
    `<img id="broken" src="/api/gone.png" alt="gone" width="40" height="40"><img id="drawn" src="${pixel}" alt="drawn" width="40" height="40">`,
  );
  await expectVisible(page.locator('#broken'), 'the broken image has a box');
  await assert.rejects(
    expectDrawn(page.locator('#broken'), 'the broken image is drawn', 500),
    refusedWith('the broken image is drawn', { kind: 'NotLoaded', timeout: 500 }),
  );
  await expectDrawn(page.locator('#drawn'), 'the loaded image is drawn');
});

test('a page that does none of those has no problems — or every page would fail, and the watch prove nothing', async () => {
  const { page, problems } = await pageWith('<p>ok</p><script>fetch("/api/runs")</script>');
  await idle(page);
  assert.deepEqual(problems(), []);
});

test('an element that is not on the page, or is there and hidden, is refused, naming the assertion', async () => {
  const { page } = await pageWith('<nav><a href="/">Factory</a></nav><p class="card" hidden>a card</p>');
  await expectVisible(page.getByRole('link', { name: 'Factory' }), 'the sidebar has Factory');
  await assert.rejects(
    expectVisible(page.getByRole('link', { name: 'Runs' }), 'the sidebar has Runs', 300),
    refusedWith('the sidebar has Runs', { kind: 'NotVisible', timeout: 300 }),
  );
  await assert.rejects(expectVisible(page.locator('.card'), 'the card', 300), Refused);
});

/**
 * A closed fold under what the page reads, whose press works as the board's does: a click counts where the pointer went down and came up
 * on the trigger. What is read comes in as the pointer goes down, or half a second after the load, whichever is first, and moves the fold
 * down: a press made while it was out comes up beside the trigger. `opens` for a fold that is open already and says so only then, which
 * what is read leaves where it was: a press made while it was out closes it.
 */
const foldUnderARead = (opens: boolean) => `<main><div id="read"><div data-slot="skeleton-group" style="height:20px">Reading</div></div>
  <div data-fold="detail"><button data-slot="disclosure-trigger" aria-expanded="false" style="height:24px">Detail</button></div></main>
  <script>
    const trigger = document.querySelector('button');
    let open = ${opens};
    const say = () => trigger.setAttribute('aria-expanded', String(open));
    const answered = () => { read.innerHTML = '<div style="height:${opens ? 20 : 200}px">what was read</div>'; say(); };
    trigger.addEventListener('pointerdown', () => { if (read.querySelector('[data-slot]')) answered(); });
    trigger.addEventListener('click', () => { open = !open; say(); });
    setTimeout(() => { if (read.querySelector('[data-slot]')) answered(); }, 500);
  </script>`;

test('openFold presses a fold once what the page reads has moved it, so its press is not lost, and never closes one that was opening', async () => {
  for (const opens of [false, true]) {
    const { page } = await pageWith(foldUnderARead(opens));
    const fold = await openFold(page.locator('main'), 'detail');
    assert.equal(await fold.locator('button').getAttribute('aria-expanded'), 'true', opens ? 'one opening stays open' : 'one closed opens');
  }
});

/** Has the page watch for `#part` to go, by its own frames, as a test of the look watches for a move. */
const goneFrom = (page: Page, timeout?: number) =>
  watched(
    page,
    'the part goes',
    '#part',
    page.evaluateHandle(() => {
      const seen: string[] = [];
      const look = () => (document.querySelector('#part') ? requestAnimationFrame(look) : seen.push('gone'));
      look();
      return seen;
    }),
    timeout,
  );

test(
  'REFUSED by watched: a move that never comes, with what the page shows; one over before it is asked for is answered',
  WAITED,
  async () => {
    const { page } = await pageWith(
      `<p id="part" data-state="open" style="position: absolute; left: 1px; top: 2px; width: 30px; height: 40px; margin: 0">here</p>
    <script>addEventListener('keydown', () => document.querySelector('#part').remove());</script>`,
    );
    const never = await goneFrom(page, 300);
    await assert.rejects(
      never(),
      refusedWith('the part goes', { kind: 'NeverCame', timeout: 300, showed: ['<p data-state="open"> at 1 2 30 40, moves: none'] }),
    );
    const goes = await goneFrom(page);
    await page.keyboard.press('Escape');
    await page.locator('#part').waitFor({ state: 'detached' });
    assert.equal(await goes(), 'gone');
  },
);

test('REFUSED by atRest: a part that is not there, one a read may still move, one that moves and one held by what moves; one with a loop in it is at rest', async () => {
  const slides = (loops: string) => `<style>@keyframes slide { to { opacity: 0.5 } }</style>
    <div style="animation: slide 60s ${loops}"><p id="part">a part</p></div>`;
  const why = async (html: string, found: 'gone' | 'reading' | 'moving') => {
    const { page } = await pageWith(html);
    await assert.rejects(
      atRest(page.locator('#part'), 'the part rests', 300),
      refusedWith('the part rests', { kind: 'NotAtRest', why: found }),
    );
  };
  await why('<p>another</p>', 'gone');
  await why('<p id="part">a part</p><div data-slot="skeleton-group">Reading</div>', 'reading');
  await why(
    `<p id="part">a part</p><script>
      const step = (at) => { part.style.translate = '0 ' + at % 50 + 'px'; requestAnimationFrame(() => step(at + 1)); };
      step(0);
    </script>`,
    'moving',
  );
  await why(slides('1'), 'moving');
  const { page } = await pageWith(slides('infinite'));
  await atRest(page.locator('#part'), 'a part in a loop rests');
});

test('a count that is not the count is refused, naming both', async () => {
  const { page } = await pageWith('<div class="node"></div><div class="node"></div>');
  await expectCount(page.locator('.node'), 2, 'a node per step');
  await assert.rejects(
    expectCount(page.locator('.node'), 3, 'a node per step', 300),
    refusedWith('a node per step', { kind: 'Count', expected: 3, found: 2 }),
  );
});

test('places out of their order are refused, naming both orders — and so are a place too few, one too many, and nothing at all', async () => {
  const { page } = await pageWith('<nav><a href="/inbox">Inbox</a><a href="/"> Factory </a><a href="/runs">Runs</a></nav>');
  const places = page.locator('nav a');
  await expectTexts(places, ['Inbox', 'Factory', 'Runs'], 'the menu starts with the Inbox');
  await assert.rejects(
    expectTexts(places, ['Factory', 'Inbox', 'Runs'], 'the menu starts with the Factory', 300),
    refusedWith('the menu starts with the Factory', {
      kind: 'Texts',
      expected: ['Factory', 'Inbox', 'Runs'],
      found: ['Inbox', 'Factory', 'Runs'],
    }),
  );
  await assert.rejects(
    expectTexts(places, ['Inbox', 'Factory', 'Runs', 'Workflows'], 'the menu has Workflows', 300),
    refusedWith('the menu has Workflows', {
      kind: 'Texts',
      expected: ['Inbox', 'Factory', 'Runs', 'Workflows'],
      found: ['Inbox', 'Factory', 'Runs'],
    }),
  );
  await assert.rejects(
    expectTexts(places, ['Inbox', 'Factory'], 'the menu has two places', 300),
    refusedWith('the menu has two places', { kind: 'Texts', expected: ['Inbox', 'Factory'], found: ['Inbox', 'Factory', 'Runs'] }),
  );
  await assert.rejects(
    expectTexts(page.locator('.gone'), ['Inbox'], 'the menu has the Inbox', 300),
    refusedWith('the menu has the Inbox', { kind: 'Texts', expected: ['Inbox'], found: [] }),
  );
});

test('a node hanging off the edge of its canvas is refused, naming it — as the run page was, photographed mid-fit', async () => {
  const { page } = await pageWith(`<div id="canvas" style="position:relative;width:200px;height:100px;overflow:hidden">
    <div class="node" data-id="implement" style="position:absolute;left:10px;top:10px;width:50px;height:20px"></div>
    <div class="node" data-id="respond" style="position:absolute;left:180px;top:10px;width:50px;height:20px"></div>
  </div>`);
  await expectInside(page.locator('.node[data-id="implement"]'), page.locator('#canvas'), 'every step is on the canvas');
  await assert.rejects(
    expectInside(page.locator('.node'), page.locator('#canvas'), 'every step is on the canvas'),
    refusedWith('every step is on the canvas', { kind: 'Outside', names: ['respond'] }),
  );
});

test('a state below the bottom of a scrolling view is refused, naming both spans — and taken once the view scrolls to it', async () => {
  const { page } = await pageWith(`<div id="view" style="margin-top:20px;height:200px;overflow-y:auto">
    <div style="height:600px;position:relative"><div id="state" style="position:absolute;top:400px;height:40px"></div></div>
  </div>`);
  const [state, view] = [page.locator('#state'), page.locator('#view')];
  await assert.rejects(
    expectInView(state, view, 'the lit state is in view', 300),
    refusedWith('the lit state is in view', {
      kind: 'OutOfView',
      misses: [{ axis: 'down', from: 420, to: 460, viewFrom: 20, viewTo: 220 }],
    }),
  );
  await view.evaluate((el) => (el.scrollTop = 300));
  await expectInView(state, view, 'the lit state is in view', 300);
});

test('a state right of a view that scrolls sideways is refused, and taken once the view scrolls to it', async () => {
  const { page } = await pageWith(`<div id="view" style="width:200px;height:100px;overflow-x:auto">
    <div style="width:600px;height:40px;position:relative"><div id="state" style="position:absolute;left:400px;width:40px;height:40px"></div></div>
  </div>`);
  const [state, view] = [page.locator('#state'), page.locator('#view')];
  await assert.rejects(expectInView(state, view, 'the lit state is in view', 300), Refused);
  await view.evaluate((el) => (el.scrollLeft = 300));
  await expectInView(state, view, 'the lit state is in view', 300);
});

test('a page that stays light in the dark is refused, and so is one nobody painted', async () => {
  const themed = '<style>body{background:white}@media (prefers-color-scheme: dark){body{background:oklch(0.145 0 0)}}</style><p>ok</p>';
  await expectTheme((await pageWith(themed, { theme: 'dark' })).page, 'dark');
  await expectTheme((await pageWith(themed)).page, 'light');

  await assert.rejects(
    expectTheme((await pageWith('<style>body{background:white}</style><p>ok</p>', { theme: 'dark' })).page, 'dark'),
    refusedWith('the page is dark', { kind: 'WrongGround', color: 'rgb(255, 255, 255)' }),
  );
  await assert.rejects(expectTheme((await pageWith('<p>unpainted</p>', { theme: 'dark' })).page, 'dark'), Refused);
  await assert.rejects(
    expectTheme((await pageWith(themed)).page, 'dark'),
    refusedWith('the browser prefers dark', { kind: 'WrongPreference', found: 'light' }),
    'a light browser asked to be judged dark is refused',
  );
});

test('a card under a graph is refused, naming both — and so is a comparison with nothing on one side', async () => {
  const { page } = await pageWith(`<div style="position:relative">
    <div class="card" data-id="beside" style="position:absolute;left:0;top:0;width:100px;height:50px"></div>
    <div class="step" data-id="run/implement" style="position:absolute;left:90px;top:10px;width:100px;height:50px"></div>
    <div class="step" data-id="run/review" style="position:absolute;left:300px;top:10px;width:100px;height:50px"></div>
  </div>`);
  await expectApart(page.locator('.card'), page.locator('[data-id="run/review"]'), 'the card is clear of the graph');
  await assert.rejects(
    expectApart(page.locator('.card'), page.locator('.step'), 'the card is clear of the graph', 300),
    refusedWith('the card is clear of the graph', { kind: 'Overlap', pairs: [['beside', 'run/implement']] }),
  );
  await assert.rejects(
    expectApart(page.locator('.gone'), page.locator('.step'), 'the card is clear of the graph', 300),
    refusedWith('the card is clear of the graph', { kind: 'NothingToCompare', counts: [0, 2] }),
  );
});

test('a step left behind when its card moves is refused, naming it — and so is a card that never moved', async () => {
  const { page } = await pageWith(`<div id="card" data-id="run" style="position:absolute;left:0;top:0;width:100px;height:50px"></div>
    <div class="step" data-id="run/implement" style="position:absolute;left:150px;top:0;width:100px;height:50px"></div>
    <div class="step" data-id="run/review" style="position:absolute;left:300px;top:0;width:100px;height:50px"></div>`);
  const down = (selector: string) => () =>
    page.evaluate((s) => {
      document.querySelectorAll<HTMLElement>(s).forEach((el) => (el.style.top = `${parseFloat(el.style.top) + 40}px`));
    }, selector);
  await expectMovedWith(page.locator('.step'), page.locator('#card'), down('#card, .step'), 'the steps move with the card');
  await assert.rejects(
    expectMovedWith(page.locator('.step'), page.locator('#card'), down('#card, [data-id="run/implement"]'), 'the steps move with the card'),
    refusedWith('the steps move with the card', { kind: 'DidNotFollow', lead: 'run', names: ['run/review'] }),
  );
  await assert.rejects(
    expectMovedWith(page.locator('.step'), page.locator('#card'), async () => {}, 'the steps move with the card'),
    refusedWith('the steps move with the card', { kind: 'DidNotMove', lead: 'run' }),
  );
});

test('a step that moves when it should stay put is refused, naming it — and so is nothing to stay put', async () => {
  const { page } =
    await pageWith(`<div class="step" data-id="run/implement" style="position:absolute;left:150px;top:0;width:100px;height:50px"></div>
    <div class="step" data-id="run/review" style="position:absolute;left:300px;top:0;width:100px;height:50px"></div>
    <div class="lane" data-id="run/tokens" style="position:absolute;left:150px;top:100px;width:100px;height:50px"></div>
    <div class="lane" data-id="run/theme" style="position:absolute;left:300px;top:100px;width:100px;height:50px"></div>`);
  const down = (selector: string) => () =>
    page.evaluate((s) => {
      document.querySelectorAll<HTMLElement>(s).forEach((el) => (el.style.top = `${parseFloat(el.style.top) + 40}px`));
    }, selector);
  const [review, implement] = [page.locator('[data-id="run/review"]'), page.locator('[data-id="run/implement"]')];
  await expectMovedWith(review, implement, down('.step'), 'review moves with implement, and the other lane stays', page.locator('.lane'));
  await assert.rejects(
    expectMovedWith(
      review,
      implement,
      down('.step, [data-id="run/theme"]'),
      'review moves with implement, and the other lane stays',
      page.locator('.lane'),
    ),
    refusedWith('review moves with implement, and the other lane stays', { kind: 'MovedToo', names: ['run/theme'] }),
  );
  await assert.rejects(
    expectMovedWith(review, implement, down('.step'), 'review moves with implement, and the other lane stays', page.locator('.gone')),
    refusedWith('review moves with implement, and the other lane stays', { kind: 'NothingToStay' }),
  );
});

test('a step dragged alone that takes the step after it along is refused, naming that step — and so is a step that never moved', async () => {
  const { page } =
    await pageWith(`<div class="step" data-id="run/implement" style="position:absolute;left:150px;top:0;width:100px;height:50px"></div>
    <div class="step" data-id="run/review" style="position:absolute;left:300px;top:0;width:100px;height:50px"></div>`);
  const down = (selector: string) => () =>
    page.evaluate((s) => {
      document.querySelectorAll<HTMLElement>(s).forEach((el) => (el.style.top = `${parseFloat(el.style.top) + 40}px`));
    }, selector);
  const [review, implement] = [page.locator('[data-id="run/review"]'), page.locator('[data-id="run/implement"]')];
  await expectMovedAlone(implement, down('[data-id="run/implement"]'), 'implement moves alone, and review stays', review);
  await assert.rejects(
    expectMovedAlone(implement, down('.step'), 'implement moves alone, and review stays', review),
    refusedWith('implement moves alone, and review stays', { kind: 'MovedToo', names: ['run/review'] }),
  );
  await assert.rejects(
    expectMovedAlone(implement, async () => {}, 'implement moves alone, and review stays', review),
    refusedWith('implement moves alone, and review stays', { kind: 'DidNotMove', lead: 'run/implement' }),
  );
});

test('an edge back that runs beside its steps, or over them, is refused, naming both — and so is a comparison with nothing on one side', async () => {
  const { page } = await pageWith(`<div style="position:relative">
    <div class="step" data-id="implement" style="position:absolute;left:0;top:100px;width:100px;height:60px"></div>
    <div class="step" data-id="review" style="position:absolute;left:300px;top:100px;width:100px;height:80px"></div>
    <div class="edge" data-id="loop:review->implement" style="position:absolute;left:50px;top:160px;width:300px;height:60px"></div>
    <div class="beside" data-id="beside" style="position:absolute;left:50px;top:145px;width:300px;height:30px"></div>
    <div class="over" data-id="over" style="position:absolute;left:50px;top:40px;width:300px;height:200px"></div>
  </div>`);
  await expectBeneath(page.locator('.edge'), page.locator('.step'), 'the edge back runs beneath the row');
  await assert.rejects(
    expectBeneath(page.locator('.beside'), page.locator('.step'), 'the edge back runs beneath the row'),
    refusedWith('the edge back runs beneath the row', {
      kind: 'NotBeneath',
      problems: [{ problem: 'NoLower', name: 'beside', other: 'review' }],
    }),
    'an edge level with the row reaches no lower than review, the taller of the two, and is refused',
  );
  await assert.rejects(
    expectBeneath(page.locator('.over'), page.locator('.step'), 'the edge back runs beneath the row'),
    refusedWith('the edge back runs beneath the row', {
      kind: 'NotBeneath',
      problems: [
        { problem: 'RisesAbove', name: 'over', other: 'implement' },
        { problem: 'RisesAbove', name: 'over', other: 'review' },
      ],
    }),
    'an edge lower than both steps and over them too rises above the middle of each, and is refused',
  );
  await assert.rejects(
    expectBeneath(page.locator('.gone'), page.locator('.step'), 'the edge back runs beneath the row'),
    refusedWith('the edge back runs beneath the row', { kind: 'NothingToCompare', counts: [0, 2] }),
  );
});

test('a card that does not end left of one that waits on it is refused, naming both — and so is nothing to compare', async () => {
  const { page } = await pageWith(`<div class="parent" data-id="a" style="position:absolute;left:0;top:0;width:100px;height:50px"></div>
    <div class="child" data-id="b" style="position:absolute;left:150px;top:0;width:100px;height:50px"></div>
    <div class="under" data-id="c" style="position:absolute;left:80px;top:60px;width:100px;height:50px"></div>`);
  await expectLeftOf(page.locator('.parent'), page.locator('.child'), 'a is left of b');
  await assert.rejects(
    expectLeftOf(page.locator('.parent'), page.locator('.under'), 'a is left of c', 300),
    refusedWith('a is left of c', { kind: 'NotLeftOf', pairs: [['a', 'c']] }),
    'c, begun before a ends a row down, is not left of it though not over it either, and is refused',
  );
  await assert.rejects(
    expectLeftOf(page.locator('.child'), page.locator('.parent'), 'b is left of a', 300),
    refusedWith('b is left of a', { kind: 'NotLeftOf', pairs: [['b', 'a']] }),
  );
  await assert.rejects(
    expectLeftOf(page.locator('.gone'), page.locator('.child'), 'nothing is left of b', 300),
    refusedWith('nothing is left of b', { kind: 'NothingToCompare', counts: [0, 1] }),
  );
});

test('a card not level with the middle of the two it is joined to is refused, naming it — level with one of them included — and so is nothing to compare', async () => {
  const { page } = await pageWith(`<div id="b" data-id="b" style="position:absolute;left:100px;top:0;width:100px;height:50px"></div>
    <div id="c" data-id="c" style="position:absolute;left:100px;top:200px;width:100px;height:50px"></div>
    <div class="middle" data-id="d" style="position:absolute;left:250px;top:100px;width:100px;height:50px"></div>
    <div class="level" data-id="e" style="position:absolute;left:250px;top:0;width:100px;height:50px"></div>
    <div class="below" data-id="f" style="position:absolute;left:250px;top:300px;width:100px;height:50px"></div>`);
  await expectBetween(page.locator('.middle'), page.locator('#b'), page.locator('#c'), 'd is between b and c');
  await assert.rejects(
    expectBetween(page.locator('.level'), page.locator('#b'), page.locator('#c'), 'e is between b and c', 300),
    refusedWith('e is between b and c', { kind: 'NotBetween', names: [{ name: 'e', one: 'b', other: 'c' }] }),
  );
  await assert.rejects(
    expectBetween(page.locator('.middle, .below'), page.locator('#c'), page.locator('#b'), 'd and f are between c and b', 300),
    refusedWith('d and f are between c and b', { kind: 'NotBetween', names: [{ name: 'f', one: 'c', other: 'b' }] }),
  );
  await assert.rejects(
    expectBetween(page.locator('.middle'), page.locator('#gone'), page.locator('#c'), 'd is between', 300),
    refusedWith('d is between', { kind: 'NothingToCompare', counts: [1, 0, 1] }),
  );
});

test('a name cut short by the room beside it is refused, naming it — and so is nothing to look at', async () => {
  const { page } = await pageWith(`<p style="display:flex;width:120px">
      <span class="whole" style="flex-shrink:0">implement</span>
      <span class="cut" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0">implement</span>
      <span style="flex-shrink:0">waiting on the-other-side-runs-e2e6</span>
    </p>`);
  await expectUncut(page.locator('.whole'), 'the name is whole');
  await assert.rejects(
    expectUncut(page.locator('.cut'), 'the name is whole', 300),
    refusedWith('the name is whole', { kind: 'Cut', names: ['implement'] }),
  );
  await assert.rejects(
    expectUncut(page.locator('.gone'), 'the name is whole', 300),
    refusedWith('the name is whole', { kind: 'NothingToLookAt', of: null }),
  );
});

test("idle resolves with the feed's stream open, which never ends — and only once nothing else has been in flight for its half a second", async () => {
  const { page } = await servedPage('<p>ok</p>');
  await opened(page, FEED_STREAM);
  const from = performance.now();
  await idle(page, 3_000);
  assert.ok(
    performance.now() - from >= QUIET_MS,
    `quiet for ${QUIET_MS} ms counted from the call, not from the last request — it took ${performance.now() - from} ms`,
  );
});

test('idle counts its quiet on a clock that does not step: the wall clock stepped a minute ahead once it waits still leaves it its half a second', async () => {
  const { page } = await servedPage('<p>ok</p>');
  await opened(page, FEED_STREAM);
  const wall = Date.now.bind(Date);
  const from = performance.now();
  const waited = idle(page, 3_000);
  // oxlint-disable-next-line landmines-testing/no-test-doubles -- the clock: a minute on, past the wait's wall deadline
  vi.spyOn(Date, 'now').mockImplementation(() => wall() + 60_000);
  await waited;
  assert.ok(
    performance.now() - from >= QUIET_MS,
    `quiet for ${QUIET_MS} ms as a monotonic clock counts it, whatever the wall clock says — it took ${performance.now() - from} ms`,
  );
});

test("idle waits for any other request: one answered late, and a stream that is not the feed's, which it refuses at its timeout, naming it", async () => {
  const { page } = await servedPage('<p>ok</p>');
  await opened(page, FEED_STREAM);
  const from = performance.now();
  await page.evaluate(() => void fetch('/api/slow?ms=1200'));
  await idle(page, 5_000);
  assert.ok(
    performance.now() - from >= 1_200 + QUIET_MS,
    `idle waited for the late answer, then for quiet — it took ${performance.now() - from} ms`,
  );

  await opened(page, '/api/runs/r-1/stream');
  await assert.rejects(
    idle(page, 1_000),
    refusedWith('the network idles', { kind: 'NetworkBusy', timeout: 1_000, open: [`GET ${origin}/api/runs/r-1/stream`] }),
  );
});

test("feedAnswered resolves once the feed's stream answers: at once for one answered before the call, else when it is", async () => {
  const opens = `<p>ok</p><script>window.es = new EventSource('${FEED_STREAM}')</script>`;
  const { page } = await servedPage(opens);
  await page.waitForFunction(() => (window as unknown as { es: EventSource }).es.readyState === EventSource.OPEN);
  await feedAnswered(page, 1);

  const { page: later } = await servedPage('<p>ok</p>');
  const answered = feedAnswered(later, 5_000);
  await later.evaluate((p) => {
    (window as unknown as { es: EventSource }).es = new EventSource(p);
  }, FEED_STREAM);
  await answered;
});

test("REFUSED by feedAnswered: a feed's stream never answered, and one answered only before the page's reload, each naming the stream", async () => {
  const want = refusedWith("the feed's stream is answered", { kind: 'FeedUnanswered', timeout: 300 });
  const { page } = await servedPage('<p>ok</p>');
  await assert.rejects(feedAnswered(page, 300), want);

  const opens = `<p>ok</p><script>window.es = new EventSource('${FEED_STREAM}')</script>`;
  const { page: reloaded } = await servedPage(opens);
  await reloaded.waitForFunction(() => (window as unknown as { es: EventSource }).es.readyState === EventSource.OPEN);
  served.set(new URL(reloaded.url()).pathname, '<p>ok</p>');
  await reloaded.reload({ waitUntil: 'load' });
  await assert.rejects(feedAnswered(reloaded, 300), want);
});

test("the board closing the feed's stream while it stays on the page is a failed request the watch counts", WAITED, async (t) => {
  const { page, problems } = await servedPage('<p>ok</p>');
  await opened(page, FEED_STREAM);
  await page.evaluate(() => (window as unknown as { es: EventSource }).es.close());
  const want = `request failed: GET ${origin}${FEED_STREAM} — net::ERR_ABORTED`;
  await until(
    t,
    () => problems().includes(want),
    () => `${want}; problems: ${problems().join(' | ')}`,
    { everyMs: 50 },
  );
  assert.deepEqual(problems(), [want]);
});

test(
  "the feed's stream left by the page's own reload is not counted — and one opened after that reload, then closed by the page, is",
  WAITED,
  async (t) => {
    const opens = `<p>ok</p><script>window.es = new EventSource('${FEED_STREAM}')</script>`;
    const { page, problems } = await servedPage(opens);
    const isStream = (r: { url: () => string }) => new URL(r.url()).pathname === FEED_STREAM;
    await page.waitForFunction(() => (window as unknown as { es: EventSource }).es.readyState === EventSource.OPEN);
    const [reopened] = await Promise.all([page.waitForResponse(isStream, { timeout: 5_000 }), page.reload({ waitUntil: 'load' })]);
    assert.ok(reopened.ok());
    await idle(page, 3_000);
    assert.deepEqual(
      problems(),
      [],
      "the stream the reload left is not counted — which Playwright 1.62, reporting nothing of a request its page left, passes with or without the watch's rule; the next test is where the rule allows and refuses",
    );

    await page.evaluate(() => (window as unknown as { es: EventSource }).es.close());
    const want = `request failed: GET ${origin}${FEED_STREAM} — net::ERR_ABORTED`;
    await until(t, () => problems().length > 0, 'a problem, once the page closes its stream', { everyMs: 50 });
    assert.deepEqual(problems(), [want]);
  },
);

test('the watch lets a page stream be aborted once the page it opened on is left — by a navigation committed after it, or by the router moving to another address — and counts every other failure', () => {
  const main = {};
  const emitter = new EventEmitter();
  let address = 'http://e2e.test/';
  const page = Object.assign(emitter, { mainFrame: () => main, url: () => address }) as unknown as Page;
  const request = (pathname: string, { navigation = false, error = 'net::ERR_ABORTED', type = 'eventsource' } = {}) => ({
    resourceType: () => type,
    url: () => `http://e2e.test${pathname}`,
    method: () => 'GET',
    isNavigationRequest: () => navigation,
    frame: () => main,
    failure: () => ({ errorText: error }),
  });
  const failed = (pathname: string, error = 'net::ERR_ABORTED') => `request failed: GET http://e2e.test${pathname} — ${error}`;
  const navigate = (frame: object = main) => {
    emitter.emit('request', { ...request('/', { navigation: true }), frame: () => frame });
    emitter.emit('framenavigated', frame);
  };
  const { problems } = watch(page);
  const seen = () => problems().length;

  const left = request(FEED_STREAM);
  emitter.emit('request', left);
  navigate();
  emitter.emit('requestfailed', left);
  assert.deepEqual(problems(), [], 'a stream opened, then left by the page reloading, is let abort');

  const late = request(FEED_STREAM);
  emitter.emit('request', request('/', { navigation: true }));
  emitter.emit('request', late);
  emitter.emit('framenavigated', main);
  emitter.emit('requestfailed', late);
  assert.deepEqual(
    problems(),
    [],
    'a stream opened by the page it leaves while the navigation is on its way, before the commit, is let abort',
  );

  const closed = request(FEED_STREAM);
  emitter.emit('request', closed);
  emitter.emit('requestfailed', closed);
  assert.deepEqual(
    problems(),
    [failed(FEED_STREAM)],
    'a stream opened after that navigation and aborted with no other, closed by the board, is counted',
  );

  const broken = request(FEED_STREAM, { error: 'net::ERR_INCOMPLETE_CHUNKED_ENCODING' });
  const other = request('/api/runs/r-1/stream');
  emitter.emit('request', broken);
  emitter.emit('request', other);
  navigate();
  emitter.emit('requestfailed', broken);
  emitter.emit('requestfailed', other);
  assert.equal(seen(), 3, 'a stream failed some other way than an abort after a navigation, and another stream aborted, are both counted');
  assert.deepEqual(problems().slice(1), [failed(FEED_STREAM, 'net::ERR_INCOMPLETE_CHUNKED_ENCODING'), failed('/api/runs/r-1/stream')]);

  const framed = request(FEED_STREAM);
  emitter.emit('request', framed);
  navigate({});
  emitter.emit('requestfailed', framed);
  assert.equal(seen(), 4, "a navigation of a frame inside the page is not the page's own: the stream's abort is counted");
  const pending = request(FEED_STREAM);
  emitter.emit('request', pending);
  emitter.emit('request', request('/', { navigation: true }));
  emitter.emit('framenavigated', {});
  emitter.emit('requestfailed', pending);
  emitter.emit('framenavigated', main);
  assert.equal(
    seen(),
    5,
    "a frame's commit while the page's own navigation is on its way does not leave the page: the stream's abort is counted",
  );

  const pushed = request(FEED_STREAM);
  emitter.emit('request', pushed);
  emitter.emit('framenavigated', main);
  emitter.emit('requestfailed', pushed);
  assert.equal(seen(), 6, "a same-document navigation (pushState) asks for nothing and leaves nothing: the stream's abort is counted");

  const moved = request(CHAT_STREAM);
  emitter.emit('request', moved);
  address = 'http://e2e.test/chat';
  emitter.emit('requestfailed', moved);
  assert.equal(seen(), 6, 'a page stream the router left behind by moving to another address is let abort: nothing reads it there');

  const standing = request(CHAT_STREAM);
  emitter.emit('request', standing);
  emitter.emit('requestfailed', standing);
  assert.deepEqual(problems().slice(6), [failed(CHAT_STREAM)], 'and one the board closes while that address stands is counted');

  const replaced = request('/api/runs?fieldSelector=status.state!%3Dfinished', { type: 'fetch' });
  emitter.emit('request', replaced);
  emitter.emit('requestfailed', replaced);
  assert.equal(seen(), 7, 'a fetch the board aborted is not counted');
  const refused = request('/api/runs', { type: 'fetch', error: 'net::ERR_INSUFFICIENT_RESOURCES' });
  emitter.emit('request', refused);
  emitter.emit('requestfailed', refused);
  assert.deepEqual(
    problems().slice(7),
    [failed('/api/runs', 'net::ERR_INSUFFICIENT_RESOURCES')],
    'a fetch that failed some other way is counted',
  );
});

test('idle lets go of the requests a page left behind when it reloaded or navigated, those its old document asked for on the way included, of which Playwright says nothing more — and of none on a pushState', async () => {
  const { page } = await servedPage('<p>ok</p>');
  await page.evaluate(() => void fetch('/api/slow?ms=60000'));
  await page.reload({ waitUntil: 'load' });
  await idle(page, 3_000);

  const asked: string[] = [];
  let navigating = false;
  page.on('request', (r) => {
    if (r.isNavigationRequest()) navigating = true;
    else if (navigating) asked.push(r.url());
  });
  await page.evaluate(() => void setInterval(() => void fetch('/api/slow?ms=60000'), 50));
  await page.goto(`${origin}/api/slow-page?ms=800`, { waitUntil: 'load' });
  assert.ok(asked.length > 0, 'the old document asked for something between the navigation and its commit — or this proves nothing');
  await idle(page, 3_000);

  const from = performance.now();
  const slow = page.waitForRequest((r) => new URL(r.url()).search === '?ms=1200', { timeout: WAIT_MS });
  await page.evaluate(() => {
    void fetch('/api/slow?ms=1200');
    history.pushState({}, '', '/elsewhere');
  });
  await slow;
  await page.waitForURL(`${origin}/elsewhere`, { timeout: WAIT_MS });
  await idle(page, 5_000);
  assert.ok(
    performance.now() - from >= 1_200,
    `idle waited for the request asked for before the pushState — it took ${performance.now() - from} ms`,
  );
});

test('text in a frame, an inset and an inset again is refused, naming it — a frame and an inset, a control in an inset and a popover pass', async () => {
  const frame = 'background:rgb(28,28,30)';
  const inset = 'background:rgb(33,33,35);padding:8px';
  const deeper = 'background:rgb(40,40,42);padding:8px';
  const { page } = await pageWith(`<main data-frame-page>
      <div data-cut-frame="none"><div style="${inset}"><div style="${deeper}"><p>Third box text</p></div></div></div>
      <div style="${frame}"><div style="${inset}"><p>Second box text</p><button style="background:rgb(54,54,56)">Press</button></div></div>
      <div style="${frame}"><div style="${inset}"><div data-slot="text-field-container" style="border:1px solid gray"><label>Its notch</label><input></div></div></div>
      <div style="${frame}"><div role="row"><div style="${inset}"><div style="${deeper}"><p>Row box text</p></div></div></div></div>
      <div style="${frame}"><div style="${inset}"><div role="dialog" style="${inset}"><p>Over the page</p></div></div></div>
      <div style="${frame}"><div style="${inset};border-bottom:1px solid gray"><span style="background:gray">inline mark</span></div></div>
    </main>`);
  await assert.rejects(expectTwoDeep(page, 'two boxes deep', 'main[data-frame-page]', 300), (err: unknown) => {
    assert.ok(err instanceof Refused);
    assert.equal(err.facts?.finding.kind, 'ThreeDeep');
    const sits = err.facts?.finding.kind === 'ThreeDeep' ? err.facts.finding.sits : [];
    assert.deepEqual(
      sits.map((s) => s.text),
      ['Third box text', 'Row box text'],
    );
    return true;
  });
  await page.evaluate(() => {
    document.querySelector('[data-cut-frame] > div > div')?.removeAttribute('style');
    document.querySelector('[role=row] > div')?.removeAttribute('style');
  });
  await expectTwoDeep(page, 'two boxes deep', 'main[data-frame-page]', 300);
  await assert.rejects(expectTwoDeep(page, 'two boxes deep', 'main#gone', 300), (err: Error) => err instanceof Refused);
});

test("a width read after a resize is the resized layout's, a sidebar on its way out counted for nothing — and a page truly too wide is still read so", async () => {
  const { page } = await pageWith(`<body style="margin:0;display:flex">
      <aside style="flex:0 0 272px">Sidebar</aside>
      <main data-frame-page style="flex:1;min-width:0;overflow:auto"><div style="width:200px">Block</div></main>
      <script>
        const aside = document.querySelector('aside');
        const laidOut = () => { aside.style.display = innerWidth < 768 ? 'none' : ''; };
        addEventListener('resize', () => requestAnimationFrame(() => requestAnimationFrame(laidOut)));
      </script>
    </body>`);
  const narrowed = async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator('aside').waitFor({ state: 'visible' });
    await page.setViewportSize({ width: 360, height: 800 });
    return widthPast(page);
  };
  const read: number[] = [];
  for (let time = 0; time < 10; time += 1) read.push(await narrowed());
  assert.deepEqual(read, Array<number>(10).fill(0));

  await page.evaluate(() => document.querySelector('main > div')?.setAttribute('style', 'width:400px'));
  assert.equal(await narrowed(), 40);
});
