/**
 * The board's frame components (`src/components/frame/`), rendered to markup as a server renders them: what a
 * person is shown, without a browser.
 *
 * Node runs a test's TypeScript as it is, and not a component's JSX: `./tsx.ts` registers the hooks that load one. Registered before
 * the components are imported, so every import of one below is dynamic. `npm run e2e` looks at the same components on the pages.
 */
/**
 * The board's components, rendered to markup as a server renders them: what a person is shown, without a browser.
 *
 * Node runs a test's TypeScript as it is, and not a component's JSX: `./tsx.ts` registers the hooks that load one. Registered before
 * the components are imported, so every import of one below is dynamic. `npm run e2e` looks at the same components on the pages.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import './tsx.ts';
import { routedWith } from './markup.fixture.ts';

const { createElement } = await import('react');

/** The run each run's trail is of, by its id and what it is called. */
const RUN = { id: 'r-k3p9q', title: 'board: a deep page says where it is' };

/**
 * The levels of the trail `element` draws at `path`, in order: each one's name, its address (none for a level that leads nowhere) and
 * whether it is current.
 */
async function levelsAt(path: string, element: ReturnType<typeof createElement>) {
  const { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } = await import('@tanstack/react-router');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: [path] }) });
  await router.load();
  // oxlint-disable-next-line react/no-children-prop -- createElement's type wants `children` among the props, and a .ts file has no JSX.
  const html = renderToStaticMarkup(createElement(RouterContextProvider, { router, children: element }));
  return [...html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(([, inner = '']) => ({
    name: inner.replace(/<[^>]*>/g, ''),
    href: /href="([^"]*)"/.exec(inner)?.[1],
    current: /aria-current="page"/.test(inner),
  }));
}

test("a deep page's trail: each level leads up to its page, and the last is the page itself, current, and leads nowhere", async () => {
  const { DefinitionTrail } = await import('../src/components/agent/AgentParts.tsx');
  const { CardTrail } = await import('../src/components/inbox/CardPage.tsx');
  const { factoryLevel, Trail } = await import('../src/components/nav/Trail.tsx');
  const { RunTrail } = await import('../src/components/run/RunPage.tsx');
  const { WorkflowTrail } = await import('../src/components/workflow/WorkflowPage.tsx');
  const mill = { factory: 'mill' };
  const ran = `/factories/mill/runs/${RUN.id}`;
  const factory: Level = ['mill', '/factories/mill'];
  const runs: Level = ['Runs', '/factories/mill/runs'];
  type Level = [name: string, href?: string];
  const rows: [string, string, ReturnType<typeof createElement>, Level[]][] = [
    [
      "a factory's settings",
      '/factories/mill/settings',
      createElement(Trail, { levels: [...factoryLevel('mill'), { name: 'Settings' }] }),
      [factory, ['Settings']],
    ],
    [
      "a factory's proposal",
      '/factories/mill/proposals/nemia-w1d3n',
      createElement(Trail, {
        levels: [
          ...factoryLevel('mill'),
          { name: 'Proposals', to: { to: '/factories/$factory/proposals', params: mill } },
          { name: 'nemia-w1d3n' },
        ],
      }),
      [factory, ['Proposals', '/factories/mill/proposals'], ['nemia-w1d3n']],
    ],
    ['a run of a factory', ran, createElement(RunTrail, { runId: RUN.id, name: RUN.title }), [factory, runs, [RUN.title]]],
    [
      "a run at the store's level",
      `/runs/${RUN.id}`,
      createElement(RunTrail, { runId: RUN.id, name: RUN.title }),
      [['Runs', '/runs'], [RUN.title]],
    ],
    ['a run not read, by its id', ran, createElement(RunTrail, { runId: RUN.id }), [factory, runs, [RUN.id]]],
    [
      "a run's step",
      `${ran}/steps/implement`,
      createElement(RunTrail, { runId: RUN.id, name: RUN.title, step: 'implement' }),
      [factory, runs, [RUN.title, ran], ['implement']],
    ],
    [
      'a workflow on a repository',
      '/',
      createElement(WorkflowTrail, { from: 'repo', workflow: 'build', place: { ...mill, repo: '/src/nemia' } }),
      [factory, ['Workflows', '/factories/mill/workflows?repo=%2Fsrc%2Fnemia'], ['build']],
    ],
    [
      "a workflow's step",
      '/',
      createElement(WorkflowTrail, { from: 'repo', workflow: 'build', step: 'review', place: mill }),
      [factory, ['Workflows', '/factories/mill/workflows'], ['build', '/factories/mill/workflows/repo/build'], ['review']],
    ],
    [
      "a card of a factory's inbox",
      '/factories/mill/inbox/board-trail',
      createElement(CardTrail, { name: 'board-trail' }),
      [factory, ['Inbox', '/factories/mill/inbox'], ['board-trail']],
    ],
    [
      'an agent read in a factory',
      '/',
      createElement(DefinitionTrail, { kind: 'agent', name: 'reviewer', place: mill }),
      [factory, ['Agents', '/factories/mill/agents'], ['reviewer']],
    ],
    [
      "a skill at the store's level",
      '/',
      createElement(DefinitionTrail, { kind: 'skill', name: 'git', place: {} }),
      [['Skills', '/agents#skills'], ['git']],
    ],
  ];
  for (const [page, path, element, levels] of rows) {
    const last = levels.length - 1;
    const wanted = levels.map(([name, href], at) => ({ name, href, current: at === last }));
    assert.deepEqual(await levelsAt(path, element), wanted, page);
  }
});

/** The frame's tab strip at `path`, inside a router, around a page that reads `the page`. */
async function frameTabsAt(path: string) {
  const { FrameTabs } = await import('../src/components/frame/FrameTabs.tsx');
  // oxlint-disable-next-line react/no-children-prop -- createElement's type wants `children` among the props, and a .ts file has no JSX.
  return routedWith(createElement(FrameTabs, { path, children: createElement('p', { 'data-page': '' }, 'the page') }));
}

/**
 * The strip's tabs, in their order: each one's tag, `href`, name (the text it holds, whatever it is drawn in) and whether it is
 * selected.
 */
const tabsIn = (html: string) =>
  [
    ...(/role="tablist"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/.exec(html)?.[1] ?? '').matchAll(
      /<(a|div)\b([^>]*role="tab"[^>]*)>([\s\S]*?)<\/\1>/g,
    ),
  ].map(([, tag, attrs, inner]) => ({
    tag,
    href: /href="([^"]*)"/.exec(attrs ?? '')?.[1],
    name: (inner ?? '').replace(/<[^>]*>/g, ''),
    selected: /aria-selected="true"/.test(attrs ?? ''),
  }));

test("a tab's page is drawn under the strip of Settings' tabs, each a link to its own address, its own alone selected", async () => {
  const html = await frameTabsAt('/setup');
  assert.match(html, /role="tablist"[^>]*aria-label="Settings"|aria-label="Settings"[^>]*role="tablist"/, html);
  assert.deepEqual(tabsIn(html), [
    { tag: 'a', href: '/settings', name: 'Server', selected: false },
    { tag: 'a', href: '/setup', name: 'Setup', selected: true },
    { tag: 'a', href: '/tokens', name: 'Tokens', selected: false },
    { tag: 'a', href: '/roles', name: 'Roles', selected: false },
    { tag: 'a', href: '/audit', name: 'Audit log', selected: false },
  ]);
  assert.match(
    html,
    /<div[^>]*role="tabpanel"[^>]*>\s*<p data-page="">the page<\/p>/,
    `the page sits in the selected tab's panel: ${html}`,
  );
  assert.doesNotMatch(
    /<div[^>]*role="tabpanel"[^>]*>/.exec(html)?.[0] ?? '',
    /\btext-body-medium\b/,
    "the panel leaves the page's text its own size",
  );
});

test("the Library's pages are drawn under the strip named Library, each a link, the page's own alone selected", async () => {
  const html = await frameTabsAt('/add-ons');
  assert.match(html, /role="tablist"[^>]*aria-label="Library"|aria-label="Library"[^>]*role="tablist"/, html);
  assert.deepEqual(tabsIn(html), [
    { tag: 'a', href: '/templates', name: 'Templates', selected: false },
    { tag: 'a', href: '/add-ons', name: 'Add-ons', selected: true },
    { tag: 'a', href: '/library', name: 'Blocks', selected: false },
    { tag: 'a', href: '/catalogs', name: 'Catalogs', selected: false },
  ]);
});

test('a page with one view draws no strip: its page bare', async () => {
  for (const path of ['/stats', '/machinesx']) {
    const html = await frameTabsAt(path);
    assert.doesNotMatch(html, /role="tab/, `refused: ${path} has no tabs`);
    assert.equal(html, '<p data-page="">the page</p>', path);
  }
});

test('REFUSED: the sidebar is drawn folded only where the cookie keeps sidebar_state=false, whole', async () => {
  const { sidebarOpenOf } = await import('../src/lib/frameFold.ts');
  assert.equal(sidebarOpenOf('a=1; sidebar_state=false'), false);
  assert.equal(sidebarOpenOf('sidebar_state=false'), false);
  for (const open of ['', 'sidebar_state=true', 'sidebar_statex=false', 'xsidebar_state=false', 'a=sidebar_state=false'])
    assert.equal(sidebarOpenOf(open), true, open);
});

test("the person's fold is kept as the cookie the sidebar is read from, for a week across the board", async () => {
  const { sidebarCookie, sidebarOpenOf } = await import('../src/lib/frameFold.ts');
  for (const open of [true, false]) {
    const [pair, ...attributes] = sidebarCookie(open).split('; ');
    assert.equal(sidebarOpenOf(pair ?? ''), open);
    assert.deepEqual(attributes, ['path=/', `max-age=${60 * 60 * 24 * 7}`]);
  }
});

/** A piece of the readiness read, of `cost`, in `state`. */
const pieceOf = (name: string, cost: 'run' | 'server', state: 'met' | 'missing') => ({
  name,
  area: cost === 'run' ? ('harness' as const) : ('service' as const),
  state,
  message: `${name} is ${state}`,
  fixes: [],
  cost,
});

/** The setup banner at `/runs`, over a readiness read whose pieces are `pieces` and whose `ran` is `ran`. */
async function bannerOver(pieces: ReturnType<typeof pieceOf>[], ran: boolean) {
  const { SetupBanner } = await import('../src/components/frame/SetupBanner.tsx');
  const read = { ready: pieces.every((p) => p.state !== 'missing'), pieces, ran };
  return routedWith(createElement(SetupBanner, { path: '/runs' }), [[['readiness'], read]]);
}

/** The banner's words, its markup's tags taken out. */
const wordsOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the setup banner is raised by a missing piece a run waits on alone, says what the missing pieces cost, and "first run" only where no run was ever started', () => {
  test('REFUSED: a server whose factories have run, missing only linger, which no run waits on: no banner, so no "first run" nor "not ready"', async () => {
    const html = await bannerOver([pieceOf('claude-token', 'run', 'met'), pieceOf('linger', 'server', 'missing')], true);
    assert.equal(html, '', 'a piece advised is listed on Setup and raises no banner');
  });
  test('a server where no run was ever started, missing a piece a run waits on: before its first run', async () => {
    const said = wordsOf(await bannerOver([pieceOf('claude-token', 'run', 'missing'), pieceOf('linger', 'server', 'met')], false));
    assert.match(said, /first run/);
    assert.doesNotMatch(said, /no run waits on/);
  });
  test('a server whose factories have run, missing a piece a run waits on and one that keeps it up: each said apart', async () => {
    const said = wordsOf(await bannerOver([pieceOf('claude-token', 'run', 'missing'), pieceOf('linger', 'server', 'missing')], true));
    assert.match(said, /a piece a run waits on/);
    assert.match(said, /keeps the server up or open/);
    assert.doesNotMatch(said, /first run|not ready/);
  });
  test('REFUSED: a read with nothing missing draws no banner', async () => {
    assert.equal(await bannerOver([pieceOf('linger', 'server', 'met')], true), '');
  });
});

test("presenceWord: the machine bar says Nemia's session in a word, down first, then answering, then what she asks", async () => {
  const { presenceWord } = await import('../src/components/frame/MachineBar.tsx');
  const here = {
    runsWaiting: 0,
    asksWaiting: 0,
    notSent: false,
    down: false,
    resting: false,
    cannotStart: null,
    answering: false,
    unread: 0,
  };
  assert.equal(presenceWord(here), 'Nemia here');
  assert.equal(presenceWord({ ...here, down: true, answering: true }), 'Nemia down');
  assert.equal(presenceWord({ ...here, resting: true, asksWaiting: 1 }), 'Nemia resting');
  assert.equal(presenceWord({ ...here, answering: true, asksWaiting: 2 }), 'Nemia answering');
  assert.equal(presenceWord({ ...here, asksWaiting: 2, notSent: true }), 'Nemia asks 2');
  assert.equal(presenceWord({ ...here, notSent: true }), 'Nemia, not sent');
});

test("a failed read's one line is marked by its kind, names what it read, says the page's own next step after it, and no checkout's command", async () => {
  const { ReadTrouble } = await import('../src/components/frame/ReadTrouble.tsx');
  const { ReadRefusal, UnreadAnswer, troubleOf } = await import('../src/lib/api/read.ts');
  const kinds: Array<[Error, string]> = [
    [new ReadRefusal('no factory acme', 404), 'refused'],
    [new UnreadAnswer('GET /api/agents', 'unread'), 'unread'],
    [new TypeError('Failed to fetch'), 'unanswered'],
  ];
  for (const [error, kind] of kinds) {
    const html = await routedWith(createElement(ReadTrouble, { what: 'the agents', error, then: 'Then this.' }));
    assert.match(html, new RegExp(`<p [^>]*data-read-trouble="${kind}"`), kind);
    const words = troubleOf(error).words.replaceAll("'", '&#x27;');
    assert.ok(html.includes('the agents') && html.includes(words), html);
    assert.ok(html.indexOf(words) < html.indexOf('Then this.'), 'the next step comes after the words');
    assert.ok(!html.includes('npm run'), html);
  }
});

test("a page's grid fills its column between its edges, 24 pixels but on a phone, and a reading page's line is cut at its measure", async () => {
  const { FrameGrid } = await import('../src/components/frame/FrameGrid.tsx');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const boxes = (span: 'wide' | 'reading') => {
    // oxlint-disable-next-line react/no-children-prop -- createElement's type wants `children` among the props, and a .ts file has no JSX.
    const html = renderToStaticMarkup(createElement(FrameGrid, { span, children: 'page' }));
    return [...html.matchAll(/class="([^"]*)"/g)].map(([, at = '']) => at.split(' '));
  };
  const [edge = [], grid = [], wide = []] = boxes('wide');
  for (const at of ['w-full', 'px-3', '@lg/page:px-6']) assert.ok(edge.includes(at), at);
  for (const at of ['w-full', 'mx-auto', 'max-w-(--frame-max)']) assert.ok(grid.includes(at), at);
  assert.ok(!wide.includes('max-w-(--frame-measure)'));
  assert.ok(boxes('reading')[2]?.includes('max-w-(--frame-measure)'));
});
