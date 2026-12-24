/**
 * What `npm run e2e` holds a page to, as functions over a Playwright page — so each can be made to
 * refuse on its own (checks.test.ts), and not only be seen to pass.
 */
import type { Locator, Page, Request } from 'playwright';

/** `text` as a regular expression that matches it and nothing else. */
export const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** How long an element has to appear. The pages read an api on this machine; slower than this is a finding. */
export const WAIT_MS = 10_000;

/**
 * What a check found wrong, by its kind: the facts a refusal carries beside its words, so a test holds a check to what it found and not to
 * how it was said (`said`). `Said` is a page's own problem, as a sentence.
 */
export type Finding =
  | { kind: 'FeedUnanswered'; timeout: number }
  | { kind: 'NetworkBusy'; timeout: number; open: string[] }
  | { kind: 'NotVisible'; timeout: number }
  | { kind: 'NotLoaded'; timeout: number }
  | { kind: 'NeverCame'; timeout: number; showed: string[] }
  | { kind: 'NotAtRest'; why: 'gone' | 'reading' | 'moving' }
  | { kind: 'NoFrame' }
  | { kind: 'Outside'; names: string[] }
  | { kind: 'WrongPreference'; found: 'dark' | 'light' }
  | { kind: 'WrongGround'; color: string }
  | { kind: 'Count'; expected: number; found: number }
  | { kind: 'Texts'; expected: string[]; found: string[] }
  | { kind: 'Overlap'; pairs: Array<[string, string]> }
  | { kind: 'NothingToCompare'; counts: number[] }
  | { kind: 'Cut'; names: string[] }
  | { kind: 'NothingToLookAt'; of: string | null }
  | { kind: 'ThreeDeep'; sits: Array<{ text: string; boxes: string[] }> }
  | { kind: 'NotDrawn' }
  | { kind: 'OutOfView'; misses: Array<{ axis: 'down' | 'across'; from: number; to: number; viewFrom: number; viewTo: number }> }
  | { kind: 'OffScreen'; from: number; to: number; height: number }
  | { kind: 'NotLeftOf'; pairs: Array<[string, string]> }
  | { kind: 'NotBetween'; names: Array<{ name: string; one: string; other: string }> }
  | {
      kind: 'NotBeneath';
      problems: Array<{ problem: 'NotOnPage'; name: string } | { problem: 'NoLower' | 'RisesAbove'; name: string; other: string }>;
    }
  | { kind: 'NothingToStay' }
  | { kind: 'LeadNotOnPage' }
  | { kind: 'NothingFollows'; lead: string }
  | { kind: 'DidNotMove'; lead: string }
  | { kind: 'DidNotFollow'; lead: string; names: string[] }
  | { kind: 'MovedToo'; names: string[] }
  | { kind: 'NoDatetime' }
  | { kind: 'AgoForm'; words: string[] }
  | { kind: 'AgoRoom'; times: Array<{ words: string; width: number; room: number }> }
  | { kind: 'Instant'; expected: string[]; found: string | null }
  | { kind: 'Hover'; expected: string; found: string | null }
  | { kind: 'Said'; words: string };

/**
 * A finding as a sentence, which a refusal says after its assertion.
 * @param finding What the check found.
 */
export function said(finding: Finding) {
  switch (finding.kind) {
    case 'FeedUnanswered':
      return `GET ${FEED_STREAM} has no answer after ${finding.timeout} ms`;
    case 'NetworkBusy':
      return finding.open.length
        ? `still in flight after ${finding.timeout} ms: ${finding.open.join(', ')}`
        : `never quiet for ${QUIET_MS} ms in ${finding.timeout} ms`;
    case 'NotVisible':
      return `not visible after ${finding.timeout} ms`;
    case 'NotLoaded':
      return `the image did not load: no pixels after ${finding.timeout} ms`;
    case 'NeverCame':
      return `it did not come in ${finding.timeout} ms: the page shows ${finding.showed.join(', ') || 'nothing of it'}`;
    case 'NotAtRest':
      return {
        gone: 'it is not on the page',
        reading: 'the page still draws what it reads',
        moving: 'it still moves',
      }[finding.why];
    case 'NoFrame':
      return 'the frame is not on the page';
    case 'Outside':
      return `${finding.names.join(', ')} ${finding.names.length > 1 ? 'are' : 'is'} outside it`;
    case 'WrongPreference':
      return `it prefers ${finding.found}`;
    case 'WrongGround':
      return `its background is ${finding.color}, which is not`;
    case 'Count':
      return `expected ${finding.expected}, found ${finding.found}`;
    case 'Texts':
      return `expected ${finding.expected.join(', ')}, found ${finding.found.length ? finding.found.join(', ') : 'nothing'}`;
    case 'Overlap':
      return `${finding.pairs.map(([a, b]) => `${a} and ${b}`).join(', ')} overlap`;
    case 'NothingToCompare':
      return `nothing to compare: ${finding.counts.length > 2 ? `${finding.counts.slice(0, -1).join(', ')} and ${finding.counts.at(-1)}` : finding.counts.join(' and ')} found`;
    case 'Cut':
      return `${finding.names.join(', ')} ${finding.names.length > 1 ? 'are' : 'is'} cut short`;
    case 'NothingToLookAt':
      return `nothing to look at: ${finding.of === null ? '0 found' : `no ${finding.of}`}`;
    case 'ThreeDeep':
      return `${finding.sits.map((s) => `"${s.text}" in ${s.boxes.join(' in ')}`).join(', ')} ${finding.sits.length > 1 ? 'sit' : 'sits'} three boxes deep or more`;
    case 'NotDrawn':
      return 'not drawn';
    case 'OutOfView':
      return finding.misses
        .map((m) => `${m.axis === 'across' ? 'across, ' : ''}it runs from ${m.from} to ${m.to}, the view from ${m.viewFrom} to ${m.viewTo}`)
        .join('; ');
    case 'OffScreen':
      return `it runs from ${finding.from} to ${finding.to} of a window ${finding.height} tall`;
    case 'NotLeftOf':
      return finding.pairs.map(([a, b]) => `${a} does not end left of ${b}`).join(', ');
    case 'NotBetween':
      return finding.names.map((n) => `${n.name} is not between ${n.one} and ${n.other}`).join(', ');
    case 'NotBeneath':
      return finding.problems
        .map((p) =>
          p.problem === 'NotOnPage'
            ? `${p.name} is not on the page`
            : p.problem === 'NoLower'
              ? `${p.name} reaches no lower than ${p.other}`
              : `${p.name} rises above the middle of ${p.other}`,
        )
        .join(', ');
    case 'NothingToStay':
      return 'nothing to stay put: 0 found';
    case 'LeadNotOnPage':
      return 'the element to follow is not on the page';
    case 'NothingFollows':
      return `nothing follows ${finding.lead}`;
    case 'DidNotMove':
      return `${finding.lead} did not move`;
    case 'DidNotFollow':
      return `${finding.names.join(', ')} did not move with ${finding.lead}`;
    case 'MovedToo':
      return `${finding.names.join(', ')} moved too`;
    case 'NoDatetime':
      return 'it has no datetime';
    case 'AgoForm':
      return `each time of the finished table says how long ago it was, as \`just now\` or one unit and \`ago\` — ${finding.words.map((w) => JSON.stringify(w)).join(', ')}`;
    case 'AgoRoom':
      return `each time has the room of its own cell — ${finding.times.map((t) => `${JSON.stringify(t.words)} is ${t.width}px in ${t.room}px`).join(', ')}`;
    case 'Instant':
      return `it reads ${JSON.stringify(finding.found)}`;
    case 'Hover':
      return `its title is ${JSON.stringify(finding.found)}`;
    case 'Said':
      return finding.words;
  }
}

/** A page that is not what it must be. The message is the assertion, then what was there instead; `facts` are the same, as data. */
export class Refused extends Error {
  readonly facts: { assertion: string; finding: Finding } | null;
  /**
   * @param message The assertion, then what was there instead.
   * @param facts The assertion and what the check found, where the check names them; none for a page's own sentence.
   */
  constructor(message: string, facts: { assertion: string; finding: Finding } | null = null) {
    super(message);
    this.facts = facts;
  }
}

/**
 * The refusal of `assertion` for what a check `found`: its message is the two, said.
 * @param assertion What the page must show.
 * @param found What the check found instead.
 */
export const refusedBy = (assertion: string, found: Finding | string) => {
  const finding: Finding = typeof found === 'string' ? { kind: 'Said', words: found } : found;
  return new Refused(`${assertion} — ${said(finding)}`, { assertion, finding });
};

/**
 * The workflow feed's stream, which the board may hold open from its root for as long as a page is open: never answered in full, so a
 * network that waits for it never idles (`idle` does not), and aborted by the browser whenever the page itself goes (`watch` lets that
 * one abort pass).
 */
export const FEED_STREAM = '/api/feed/stream';

/** Nemia's chat's stream, which the frame holds open for her face in the rail from the root of every page on the same terms. */
export const CHAT_STREAM = '/api/nemia/chat/stream';

/** The streams the frame holds open on every page: neither ever answers in full, and either is aborted when the page itself goes. */
const PAGE_STREAMS = [FEED_STREAM, CHAT_STREAM];
const isPageStream = (request: Request) => PAGE_STREAMS.includes(new URL(request.url()).pathname);
const isFeedStream = (request: Request) => new URL(request.url()).pathname === FEED_STREAM;

/** A page's requests in flight, the frame's streams left out; when one last started or ended; whether the feed's stream answered. */
type Flights = { open: Set<Request>; last: number; fed: boolean };
const flights = new WeakMap<Page, Flights>();

/**
 * Counts `page`'s requests in flight from now on, once however often it is called: from before a page loads, by `watch` and for every page
 * visit.ts opens, so a request begun before `idle` is called is counted. A page `idle` is the first to track counts from then.
 *
 * A page that navigates or reloads leaves its requests in flight behind, and Playwright (1.62) says nothing more of them: no
 * `requestfinished`, no `requestfailed`. So once the page's own navigation has committed, every request in flight but that navigation's is
 * let go — those the old document asked for while the navigation was on its way too, as its polls may — which is what Playwright's own
 * `networkidle` does at a commit. The new document asks for nothing before its commit. A same-document navigation (`history.pushState`)
 * asks for nothing, and lets nothing go. It also notes when the feed's stream answers its headers, forgotten at each such commit, for
 * `feedAnswered`.
 */
export function track(page: Page) {
  if (flights.has(page)) return;
  const f: Flights = { open: new Set(), last: performance.now(), fed: false };
  let uncommittedNavigation: Request | undefined;
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) uncommittedNavigation = request;
    if (isPageStream(request)) return;
    f.open.add(request);
    f.last = performance.now();
  });
  const done = (request: Request) => {
    if (f.open.delete(request)) f.last = performance.now();
  };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  page.on('response', (response) => {
    if (isFeedStream(response.request())) f.fed = true;
  });
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame() || uncommittedNavigation === undefined) return;
    for (const request of f.open) if (request !== uncommittedNavigation) f.open.delete(request);
    uncommittedNavigation = undefined;
    f.fed = false;
    f.last = performance.now();
  });
  flights.set(page, f);
}

/**
 * Once the feed's stream of `page`'s current document has answered its headers: at once if it already has, as `track` saw it from before
 * the page loaded, else when it does. What the board says of the feed is judged from then, since a loaded machine answers the stream late
 * and the board says `connecting` until it does. A stream unanswered after `timeout`, the api's bound as `idle`'s, is refused, naming it.
 */
export async function feedAnswered(page: Page, timeout = 30_000) {
  track(page);
  if (flights.get(page)!.fed) return;
  try {
    await page.waitForResponse((response) => isFeedStream(response.request()), { timeout });
  } catch {
    throw refusedBy("the feed's stream is answered", { kind: 'FeedUnanswered', timeout });
  }
}

/** How long no request may be in flight for the network to be idle: Playwright's `networkidle`'s half a second. */
export const QUIET_MS = 500;

/**
 * Once no request but the feed's stream has been in flight on `page` for `QUIET_MS`, counted from no earlier than the call: what a person
 * would see once whatever the last action started has been answered. Playwright's `networkidle` in its place waits on every request, the
 * stream too, and never fires; and a `waitForLoadState('networkidle')` after a click answers at once, however much the click set going. A
 * network still busy after `timeout` is refused, naming what is in flight.
 */
export async function idle(page: Page, timeout = 30_000) {
  track(page);
  const f = flights.get(page)!;
  const from = performance.now();
  const end = from + timeout;
  while (f.open.size || performance.now() - Math.max(f.last, from) < QUIET_MS) {
    if (performance.now() >= end) {
      const open = [...f.open].map((r) => `${r.method()} ${r.url()}`);
      throw refusedBy('the network idles', { kind: 'NetworkBusy', timeout, open });
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/**
 * Everything a page does that it must not: a console error, an uncaught exception, a request that failed
 * or was answered 400 or worse. Listened for from before the page loads, and read with `problems()`.
 *
 * One failure passes: a stream the frame holds open on every page (`PAGE_STREAMS`: the workflow feed's, and Nemia's chat's) aborted
 * (`net::ERR_ABORTED`) once the page it was opened on was left — the window navigated or reloaded after it opened (the navigation
 * committed after it, as `track` reads a page left), or the router moved to another address, which takes down a part the address does
 * not draw, Nemia's side sheet on her own page among them. That is how a browser and the board end a request nothing reads any more,
 * though Playwright 1.62 reports none of a navigation's, and a later one may. A stream the board closes while the address stands is
 * counted, as any other failure is.
 *
 * A second passes: a `fetch` that failed with `net::ERR_ABORTED`, a read the board aborted itself (a newer read replaced it, nothing
 * reads it any more, or it reached its bound). A fetch ends that way only by the page's own abort; a real failure has a code of its own,
 * which is counted.
 */
export function watch(page: Page) {
  track(page);
  const seen: string[] = [];
  let order = 0;
  let navigated = 0;
  let leaving = false;
  const opened = new WeakMap<Request, { order: number; address: string }>();
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) leaving = true;
    else if (isPageStream(request)) opened.set(request, { order: ++order, address: page.url() });
  });
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame() || !leaving) return;
    navigated = ++order;
    leaving = false;
  });
  page.on('console', (message) => {
    if (message.type() === 'error') seen.push(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => seen.push(`uncaught: ${error.message}`));
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText;
    if (request.resourceType() === 'fetch' && reason === 'net::ERR_ABORTED') return;
    const was = opened.get(request);
    if (reason === 'net::ERR_ABORTED' && was !== undefined && (navigated > was.order || page.url() !== was.address)) return;
    seen.push(`request failed: ${request.method()} ${request.url()} — ${reason ?? 'no reason given'}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) seen.push(`request answered ${response.status()}: ${response.request().method()} ${response.url()}`);
  });
  return { problems: () => [...seen] } satisfies { problems: () => string[] };
}

/** The element is on the page and visible, within `timeout`. */
export async function expectVisible(locator: Locator, assertion: string, timeout = WAIT_MS) {
  try {
    await locator.first().waitFor({ state: 'visible', timeout });
  } catch {
    throw refusedBy(assertion, { kind: 'NotVisible', timeout });
  }
}

/**
 * `part` stands at rest, within `timeout`: what a helper waits for before it presses, or before it hands over a part it opened to be
 * pressed in. Playwright presses what has kept its box for two frames, and a part does between two moves: the pointer then goes down on it
 * and comes up beside it, which presses nothing. At rest is, over three frames in a row: on the page with a size, in the same box and
 * as open or closed as it was (`aria-expanded`); no animation or transition of it, of what it holds or of what holds it running, but
 * those that never end (a face's, a skeleton's); and nothing the page draws while a read is out (`Reading`'s skeletons), since what
 * the read brings moves what stands beside it.
 * @param part The part, the first of those matched.
 * @param assertion What the page asserts by it, for the refusal.
 * @param timeout How long it has to come to rest.
 */
export async function atRest(part: Locator, assertion: string, timeout = WAIT_MS) {
  await expectNone(
    async () => {
      const why = await part.first().evaluateAll(async ([own]) => {
        if (!own) return 'gone';
        const box = () => own.getBoundingClientRect();
        const stands = () => [box().x, box().y, box().width, box().height, own.getAttribute('aria-expanded')].join();
        const reading = () => [...document.querySelectorAll('[data-slot="skeleton-group"]')].some((group) => group.checkVisibility());
        const moving = () =>
          document.getAnimations().some(({ effect, playState, timeline }) => {
            const target = effect instanceof KeyframeEffect ? effect.target : null;
            if (!target || playState !== 'running' || timeline !== document.timeline) return false;
            return effect?.getTiming().iterations !== Infinity && (target.contains(own) || own.contains(target));
          });
        const was = stands();
        for (let frame = 0; frame < 3; frame += 1) {
          if (reading()) return 'reading';
          if (box().width === 0 || box().height === 0 || moving()) return 'moving';
          await new Promise(requestAnimationFrame);
          if (!own.isConnected) return 'gone';
          if (stands() !== was) return 'moving';
        }
        return null;
      });
      return why === null ? null : ({ kind: 'NotAtRest', why } satisfies Finding);
    },
    assertion,
    timeout,
  );
}

/**
 * The image is drawn, within `timeout`: visible, loaded, and with pixels. A broken image's box is visible all the same, so
 * `expectVisible` alone passes an image whose request failed.
 */
export async function expectDrawn(image: Locator, assertion: string, timeout = WAIT_MS) {
  const until = performance.now() + timeout;
  await expectVisible(image, assertion, timeout);
  const drawn = () =>
    image.first().evaluate((element) => element instanceof HTMLImageElement && element.complete && element.naturalWidth > 0);
  let ok = await drawn();
  while (!ok && performance.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    ok = await drawn();
  }
  if (!ok) throw refusedBy(assertion, { kind: 'NotLoaded', timeout });
}

/** As many elements match as `count`, within `timeout`. */
export async function expectCount(locator: Locator, count: number, assertion: string, timeout = WAIT_MS) {
  await expectNone(
    async () => {
      const found = await locator.count();
      return found === count ? null : ({ kind: 'Count', expected: count, found } satisfies Finding);
    },
    assertion,
    timeout,
  );
}

/** The elements matched read `texts`, one each and in that order, within `timeout`: a menu's places, the first one first. */
export async function expectTexts(locator: Locator, texts: readonly string[], assertion: string, timeout = WAIT_MS) {
  await expectNone(
    async () => {
      const found = (await locator.allTextContents()).map((text) => text.trim());
      if (found.length === texts.length && found.every((text, i) => text === texts[i])) return null;
      return { kind: 'Texts', expected: [...texts], found } satisfies Finding;
    },
    assertion,
    timeout,
  );
}

/**
 * Every element matched lies inside `frame`'s box, give or take a pixel for borders that round onto its edge: a node on its canvas, not
 * hanging off the edge.
 */
export async function expectInside(elements: Locator, frame: Locator, assertion: string) {
  const box = await frame.boundingBox();
  if (!box) throw refusedBy(assertion, { kind: 'NoFrame' });
  const outside: string[] = [];
  for (const [i, element] of (await elements.all()).entries()) {
    const b = await element.boundingBox();
    const name = (await element.getAttribute('data-id')) ?? `#${i + 1}`;
    const inside =
      b && b.x >= box.x - 1 && b.y >= box.y - 1 && b.x + b.width <= box.x + box.width + 1 && b.y + b.height <= box.y + box.height + 1;
    if (!inside) outside.push(name);
  }
  if (outside.length) throw refusedBy(assertion, { kind: 'Outside', names: outside });
}

/**
 * Once every canvas on the page has stopped moving. React Flow animates a fit — on load, and when a panel
 * opening beside the canvas changes its width — and a screenshot or a position read mid-flight shows
 * nodes off the edge that a person, a moment later, would not see. Not an assertion: a canvas still
 * moving after `timeout` is taken as it is, and `expectInside` says what that looks like.
 */
export async function settled(page: Page, timeout = 3_000) {
  const transforms = () =>
    page.locator('.react-flow__viewport').evaluateAll((viewports) => viewports.map((v) => (v as HTMLElement).style.transform).join(' | '));
  const until = performance.now() + timeout;
  let last = await transforms();
  for (let still = 0; still < 3 && performance.now() < until;) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const now = await transforms();
    still = now === last ? still + 1 : 0;
    last = now;
  }
}

/**
 * Resolves once every face the page has asked for is loaded: a face that swaps in after a width was measured moves what was measured.
 * The faces are the board's own files, so the wait ends with their requests.
 */
export const facesLoaded = (page: Page) => page.evaluate(async () => void (await document.fonts.ready));

/**
 * The page is in the theme asked for: the browser prefers it, and the page's ground is dark in the dark
 * and light in the light. Without the second half, both screenshots of a page could be the same picture. The ground's colour is read
 * back as sRGB off a pixel painted with it, whatever its space (Tailwind's are oklch); a ground nobody painted is the browser's white.
 */
export async function expectTheme(page: Page, theme: 'light' | 'dark') {
  const seen = await page.evaluate(() => {
    const color = getComputedStyle(document.body).backgroundColor;
    const pixel = document.createElement('canvas').getContext('2d')!;
    pixel.fillStyle = color;
    pixel.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
    const luminance = a === 0 ? 1 : (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return { color, luminance, prefersDark: matchMedia('(prefers-color-scheme: dark)').matches };
  });
  if (seen.prefersDark !== (theme === 'dark')) {
    throw refusedBy(`the browser prefers ${theme}`, { kind: 'WrongPreference', found: seen.prefersDark ? 'dark' : 'light' });
  }
  if (seen.luminance < 0.5 !== (theme === 'dark')) {
    throw refusedBy(`the page is ${theme}`, { kind: 'WrongGround', color: seen.color });
  }
}

type Boxed = { name: string; box: { x: number; y: number; width: number; height: number } | null };

/** Each element matched, by its `data-id` (else its place), and where it is on the page. */
const boxesOf = async (elements: Locator) =>
  Promise.all(
    (await elements.all()).map(async (element, i) => ({
      name: (await element.getAttribute('data-id')) ?? `#${i + 1}`,
      box: await element.boundingBox(),
    })),
  );

/**
 * No element of `these` overlaps one of `those`, within `timeout`: a card moved out from under a graph, not
 * left beneath it. Polled, because the floor is laid out again a render after whatever moved it. Nothing
 * matched on either side is refused too: an overlap between nothing and something proves nothing.
 */
export async function expectApart(these: Locator, those: Locator, assertion: string, timeout = WAIT_MS) {
  const problem = async () => {
    const [a, b] = await Promise.all([boxesOf(these), boxesOf(those)]);
    if (!a.length || !b.length) return { kind: 'NothingToCompare', counts: [a.length, b.length] } satisfies Finding | null;
    const over = a.flatMap((one) =>
      b
        .filter(
          (other) =>
            one.box &&
            other.box &&
            one.box.x < other.box.x + other.box.width &&
            other.box.x < one.box.x + one.box.width &&
            one.box.y < other.box.y + other.box.height &&
            other.box.y < one.box.y + one.box.height,
        )
        .map((other) => [one.name, other.name] satisfies [string, string]),
    );
    return (over.length ? { kind: 'Overlap', pairs: over } : null) satisfies Finding | null;
  };
  await expectNone(problem, assertion, timeout);
}

/**
 * Every element matched shows its text whole: none is cut short by the room it was given (`truncate`, an ellipsis), within `timeout`.
 * Nothing matched is refused too.
 */
export async function expectUncut(elements: Locator, assertion: string, timeout = WAIT_MS) {
  await expectNone(
    async () => {
      const cut = await elements.evaluateAll((all) =>
        all.flatMap((element, i) =>
          (element as HTMLElement).scrollWidth > (element as HTMLElement).clientWidth + 1
            ? [(element as HTMLElement).dataset.id ?? element.textContent ?? `#${i + 1}`]
            : [],
        ),
      );
      const found = await elements.count();
      if (!found) return { kind: 'NothingToLookAt', of: null } satisfies Finding;
      return cut.length ? ({ kind: 'Cut', names: cut } satisfies Finding) : null;
    },
    assertion,
    timeout,
  );
}

/**
 * No text of a view sits in a box in a box in a box (`DESIGN.md`, *Neutrals: the surface ladder*: a view is two boxes deep at most;
 * what would be a third box is a rule or a gap), within `timeout`. Counted up from each text the view shows, to `root` (the page's own
 * view, `main[data-frame-page]`, by default): a box is an element laid out as a block that paints a ground other than the one it stands
 * on, draws a hairline on all four sides, or is a cut frame (`data-cut-frame`, whose ground is a layer beside what it holds). A
 * control's own fill is its rung, no box: a button, a field (a kit field's container, its label in its notch included), a tag, a chip,
 * a sticker, and all they hold; a link and a row are no box themselves, but a box they hold is counted; and a dialog, a menu, a
 * listbox or a popover over the page starts a count of its own. The refusal names each text and the boxes it sits in. Nothing to look
 * at is refused too.
 */
export async function expectTwoDeep(page: Page, assertion: string, root = 'main[data-frame-page]', timeout = WAIT_MS) {
  await expectNone(
    () =>
      page.evaluate((under) => {
        const view = document.querySelector(under);
        if (!view) return { kind: 'NothingToLookAt', of: under } satisfies Finding;
        const control =
          'button,input,select,textarea,[role=button],[role=tab],[role=option],[role=checkbox],[role=radio],[role=switch],[role=menuitem],[role=slider],[data-slot=tag],[data-slot=chip],[data-cut-tag],[data-cut-field],[data-sticker],[data-slot=text-field-container],[data-slot=number-field-container],[data-slot=combo-box-container],[data-slot=phone-field-container]';
        const whole = 'a,[role=link],[role=row]';
        const own = '[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[role=tooltip],[popover]';
        const clear = (colour: string) => colour === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(colour);
        const sides = ['Top', 'Right', 'Bottom', 'Left'] as const;
        const groundOf = (element: Element | null) => {
          for (let at = element; at; at = at.parentElement) {
            const layer = at.hasAttribute('data-cut-frame') ? at.querySelector(':scope > * > [data-cut-ground]') : at;
            const colour = layer ? getComputedStyle(layer).backgroundColor : 'transparent';
            if (!clear(colour)) return colour satisfies string;
          }
          return getComputedStyle(document.body).backgroundColor satisfies string;
        };
        const isBox = (element: Element) => {
          if (element.hasAttribute('data-cut-frame')) return true;
          const style = getComputedStyle(element);
          if (style.display.startsWith('inline') || style.display === 'contents') return false;
          const ruled = sides.every(
            (side) =>
              parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && !clear(style[`border${side}Color`]),
          );
          return ruled || (!clear(style.backgroundColor) && style.backgroundColor !== groundOf(element.parentElement));
        };
        const named = (element: Element) =>
          [
            element.tagName.toLowerCase(),
            ...[...element.attributes].filter((one) => one.name.startsWith('data-')).map((one) => `[${one.name}]`),
          ]
            .join('')
            .concat(
              ` (${(element.getAttribute('class') ?? '')
                .split(/\s+/)
                .filter((word) => /^(bg|border|rounded)/.test(word))
                .join(' ')})`,
            );
        const deep = new Map<string, { text: string; boxes: string[] }>();
        const texts = document.createTreeWalker(view, NodeFilter.SHOW_TEXT);
        for (let text = texts.nextNode(); text; text = texts.nextNode()) {
          const words = text.textContent?.trim() ?? '';
          const holder = text.parentElement;
          if (!words || !holder || !holder.checkVisibility() || holder.closest('[aria-hidden=true]')) continue;
          const boxes: string[] = [];
          for (let at: Element | null = holder; at && at !== view && !at.matches(own); at = at.parentElement)
            if (!at.closest(control) && !at.matches(whole) && isBox(at))
              boxes.push(at.hasAttribute('data-cut-frame') ? 'a cut frame' : named(at));
          if (boxes.length > 2) deep.set(`"${words.slice(0, 40)}" in ${boxes.join(' in ')}`, { text: words.slice(0, 40), boxes });
        }
        return deep.size ? ({ kind: 'ThreeDeep', sits: [...deep.values()] } satisfies Finding) : null;
      }, root),
    assertion,
    timeout,
  );
}

/**
 * Polls `problem` every 100 ms until it says none, and refuses with what it said last once `timeout` passes: for a floor laid out a render
 * after what moved it, and any state a page waits for: a page polls through this, never a loop of its own.
 *
 * @param problem what is wrong now, or null once the state is there
 * @param assertion what the page must show, said first in the refusal
 * @param timeout how long the state has to come; slower than `WAIT_MS` is a finding
 * @throws `Refused`, `<assertion> — <what problem said last>`
 */
export async function expectNone(problem: () => Promise<Finding | string | null>, assertion: string, timeout = WAIT_MS) {
  const end = performance.now() + timeout;
  let found = await problem();
  while (found && performance.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    found = await problem();
  }
  if (found) throw refusedBy(assertion, found);
}

/**
 * `element` lies whole inside `frame`'s box, within `timeout`: a state a scrolling body brought into view, not one below its bottom edge.
 * Both boxes are relative to the viewport.
 */
export async function expectInView(element: Locator, frame: Locator, assertion: string, timeout = WAIT_MS) {
  await expectNone(
    async () => {
      const [box, view] = await Promise.all([element.boundingBox(), frame.boundingBox()]);
      if (!box || !view) return { kind: 'NotDrawn' } satisfies Finding;
      const misses: Extract<Finding, { kind: 'OutOfView' }>['misses'] = [];
      if (!(box.y >= view.y - 1 && box.y + box.height <= view.y + view.height + 1))
        misses.push({
          axis: 'down',
          from: Math.round(box.y),
          to: Math.round(box.y + box.height),
          viewFrom: Math.round(view.y),
          viewTo: Math.round(view.y + view.height),
        });
      if (!(box.x >= view.x - 1 && box.x + box.width <= view.x + view.width + 1))
        misses.push({
          axis: 'across',
          from: Math.round(box.x),
          to: Math.round(box.x + box.width),
          viewFrom: Math.round(view.x),
          viewTo: Math.round(view.x + view.width),
        });
      return misses.length ? ({ kind: 'OutOfView', misses } satisfies Finding) : null;
    },
    assertion,
    timeout,
  );
}

/**
 * Every element of `left` ends left of where every element of `right` begins, within `timeout`: a card left of each card that waits on
 * it. Nothing matched on either side is refused too.
 */
export async function expectLeftOf(left: Locator, right: Locator, assertion: string, timeout = WAIT_MS) {
  await expectNone(
    async () => {
      const [a, b] = await Promise.all([boxesOf(left), boxesOf(right)]);
      if (!a.length || !b.length) return { kind: 'NothingToCompare', counts: [a.length, b.length] } satisfies Finding;
      const wrong = a.flatMap((one) =>
        b
          .filter((other) => !one.box || !other.box || one.box.x + one.box.width > other.box.x)
          .map((other) => [one.name, other.name] satisfies [string, string]),
      );
      return wrong.length ? ({ kind: 'NotLeftOf', pairs: wrong } satisfies Finding) : null;
    },
    assertion,
    timeout,
  );
}

/**
 * `element` is wholly in the window, as the page is scrolled, within `timeout`: a page opened on something is scrolled to it. A top in the
 * window is not enough — the run page's inspector starts 40 pixels above the bottom of an unscrolled 800 — so its bottom must be in it too.
 * `boundingBox` is relative to the viewport.
 */
export async function expectOnScreen(element: Locator, assertion: string, timeout = WAIT_MS) {
  await expectNone(
    async () => {
      const [box, height] = await Promise.all([element.boundingBox(), element.page().evaluate(() => window.innerHeight)]);
      if (!box) return { kind: 'NotDrawn' } satisfies Finding;
      return box.y >= 0 && box.y + box.height <= height
        ? null
        : ({ kind: 'OffScreen', from: Math.round(box.y), to: Math.round(box.y + box.height), height } satisfies Finding);
    },
    assertion,
    timeout,
  );
}

/**
 * The vertical middle of every element of `middle` lies strictly between the middles of `one` and `other`, within `timeout`: a card level
 * with the middle of the two it is joined to, as a diamond's top and bottom are with its sides. Nothing matched is refused too.
 */
export async function expectBetween(middle: Locator, one: Locator, other: Locator, assertion: string, timeout = WAIT_MS) {
  const centre = (b: Boxed) => (b.box ? b.box.y + b.box.height / 2 : Number.NaN);
  await expectNone(
    async () => {
      const [m, [o], [p]] = await Promise.all([boxesOf(middle), boxesOf(one), boxesOf(other)]);
      const counts = [m.length, o ? 1 : 0, p ? 1 : 0];
      if (!m.length || !o || !p) return { kind: 'NothingToCompare', counts } satisfies Finding;
      const [top, bottom] = [Math.min(centre(o), centre(p)), Math.max(centre(o), centre(p))];
      const wrong = m.filter((b) => !(top < centre(b) && centre(b) < bottom)).map((b) => ({ name: b.name, one: o.name, other: p.name }));
      return wrong.length ? ({ kind: 'NotBetween', names: wrong } satisfies Finding) : null;
    },
    assertion,
    timeout,
  );
}

/**
 * Every element of `these` runs beneath every element of `row`: it reaches lower than the lowest of them, and rises no
 * higher than the middle of any — a loop's edge back curved under its steps, not over them or through them. Nothing
 * matched on either side is refused too.
 */
export async function expectBeneath(these: Locator, row: Locator, assertion: string) {
  const [under, over] = await Promise.all([boxesOf(these), boxesOf(row)]);
  if (!under.length || !over.length) throw refusedBy(assertion, { kind: 'NothingToCompare', counts: [under.length, over.length] });
  type Problem = Extract<Finding, { kind: 'NotBeneath' }>['problems'][number];
  const problems = under.flatMap(({ name, box }) => {
    if (!box) return [{ problem: 'NotOnPage', name } satisfies Problem];
    return over.flatMap((other) => {
      if (!other.box) return [{ problem: 'NotOnPage', name: other.name } satisfies Problem];
      if (box.y + box.height <= other.box.y + other.box.height) return [{ problem: 'NoLower', name, other: other.name } satisfies Problem];
      if (box.y < other.box.y + other.box.height / 2) return [{ problem: 'RisesAbove', name, other: other.name } satisfies Problem];
      return [] as Problem[];
    });
  });
  if (problems.length) throw refusedBy(assertion, { kind: 'NotBeneath', problems });
}

/**
 * While `move` runs, `leader` moves, and every element of `followers` moves by as much: an open run's steps
 * dragged with its card. And every element of `still`, when it is given, stays where it was: the cards and steps
 * beside what was dragged. Nothing matched in `still` is refused too. A pixel of slack for positions that round differently.
 */
export async function expectMovedWith(followers: Locator, leader: Locator, move: () => Promise<void>, assertion: string, still?: Locator) {
  const [lead] = await boxesOf(leader);
  const before = await boxesOf(followers);
  const staying = still ? await boxesOf(still) : [];
  if (still && !staying.length) throw refusedBy(assertion, { kind: 'NothingToStay' });
  await move();
  const [led] = await boxesOf(leader);
  const after = new Map((await boxesOf(followers)).map(({ name, box }) => [name, box]));
  const stayed = new Map(still ? (await boxesOf(still)).map(({ name, box }) => [name, box]) : []);
  if (!lead?.box || !led?.box) throw refusedBy(assertion, { kind: 'LeadNotOnPage' });
  if (!before.length) throw refusedBy(assertion, { kind: 'NothingFollows', lead: lead.name });
  const dx = led.box.x - lead.box.x;
  const dy = led.box.y - lead.box.y;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) throw refusedBy(assertion, { kind: 'DidNotMove', lead: lead.name });
  const behind = before.filter(({ name, box }) => {
    const now = after.get(name);
    return !box || !now || Math.abs(now.x - box.x - dx) > 1 || Math.abs(now.y - box.y - dy) > 1;
  });
  if (behind.length) throw refusedBy(assertion, { kind: 'DidNotFollow', lead: lead.name, names: behind.map((f) => f.name) });
  const strayed = staying.filter(({ name, box }) => {
    const now = stayed.get(name);
    return !box || !now || Math.abs(now.x - box.x) > 1 || Math.abs(now.y - box.y) > 1;
  });
  if (strayed.length) throw refusedBy(assertion, { kind: 'MovedToo', names: strayed.map((s) => s.name) });
}

/**
 * While `move` runs, `moved` moves, and every element of `still` stays where it was: a card or a step on the Factory dragged alone,
 * and what waits on it left behind. Nothing matched in `still` is refused, as `moved` not moving is.
 */
export const expectMovedAlone = (moved: Locator, move: () => Promise<void>, assertion: string, still: Locator) =>
  expectMovedWith(moved, moved, move, assertion, still);
