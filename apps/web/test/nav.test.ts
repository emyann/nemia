/**
 * Where each page sits in the frame (src/components/nav/nav.ts): its seat, read from its path alone — the store's level under a line of
 * the sidebar, or one factory's under a place of its own — what the sidebar lights, where its lines lead, and the tabs of Settings and
 * of the Library.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  FACTORY_PLACES,
  headOf,
  placeHref,
  runsListOf,
  tokensPageOf,
  seatOf,
  STORE_LINES,
  storeLitOf,
  tabsOf,
} from '../src/components/nav/nav.ts';

describe("STORE_LINES and FACTORY_PLACES: the sidebar's store lines and an open factory's places, in their order", () => {
  test('Home and Waiting above the factories, Library, Files, Storage and Stats at the foot, each leading to its page', () => {
    assert.deepEqual(
      STORE_LINES.top.map((line) => [line.label, line.href]),
      [
        ['Home', '/'],
        ['Waiting', '/runs'],
      ],
    );
    assert.deepEqual(
      STORE_LINES.foot.map((line) => [line.label, line.href]),
      [
        ['Library', '/templates'],
        ['Files', '/files'],
        ['Storage', '/storage'],
        ['Stats', '/stats'],
      ],
    );
  });
  test('an open factory lists its Inbox, Runs, Proposals, Workflows, Agents, Skills, MCP, Permissions and Stats, its Settings no line among them', () => {
    assert.deepEqual(
      FACTORY_PLACES.map((place) => place.label),
      ['Inbox', 'Runs', 'Proposals', 'Workflows', 'Agents', 'Skills', 'MCP', 'Permissions', 'Stats'],
    );
  });
});

describe('seatOf: each page of the seat table at its level, under its destination or place', () => {
  test('a page of the store sits under the sidebar’s line that holds it', () => {
    const rows: [string, string][] = [
      ['/', 'home'],
      ['/welcome', 'home'],
      ['/welcome/factory', 'home'],
      ['/runs', 'waiting'],
      ['/runs/r-1', 'waiting'],
      ['/runs/r-1/steps/s', 'waiting'],
      ['/runs/r-1/steps/s/session', 'waiting'],
      ['/labels/k/v', 'waiting'],
      ['/inbox', 'waiting'],
      ['/inbox/card', 'waiting'],
      ['/workflows', 'library'],
      ['/workflows/repo/dev/review', 'library'],
      ['/agents', 'library'],
      ['/agents/new', 'library'],
      ['/agents/user/a', 'library'],
      ['/agents/skills/new', 'library'],
      ['/agents/skills/user/s', 'library'],
      ['/settings', 'account'],
      ['/setup', 'account'],
      ['/tokens', 'account'],
      ['/roles', 'account'],
      ['/audit', 'account'],
      ['/library', 'library'],
      ['/library/x', 'library'],
      ['/files', 'files'],
      ['/storage', 'storage'],
      ['/stats', 'stats'],
      ['/nemia', 'nemia'],
      ['/chat', 'chat'],
      ['/new-factory', 'newFactory'],
    ];
    for (const [path, place] of rows) assert.deepEqual(seatOf(path), { level: 'store', place }, path);
  });
  test('a page under /factories/<name> sits in that factory, at the place its next segment names, its name decoded', () => {
    const rows: [string, string][] = [
      ['/factories/kit', 'runs'],
      ['/factories/kit/settings', 'settings'],
      ['/factories/kit/roles', 'settings'],
      ['/factories/kit/proposals', 'proposals'],
      ['/factories/kit/proposals/p', 'proposals'],
      ['/factories/kit/runs', 'runs'],
      ['/factories/kit/runs/r-1', 'runs'],
      ['/factories/kit/runs/r-1/steps/s', 'runs'],
      ['/factories/kit/runs/r-1/steps/s/session', 'runs'],
      ['/factories/kit/inbox', 'inbox'],
      ['/factories/kit/inbox/card', 'inbox'],
      ['/factories/kit/workflows', 'workflows'],
      ['/factories/kit/workflows/repo/dev/review', 'workflows'],
      ['/factories/kit/agents', 'agents'],
      ['/factories/kit/agents/a', 'agents'],
      ['/factories/kit/skills', 'skills'],
      ['/factories/kit/skills/s', 'skills'],
      ['/factories/kit/mcp', 'mcp'],
      ['/factories/kit/first-folder', 'runs'],
    ];
    for (const [path, place] of rows) assert.deepEqual(seatOf(path), { level: 'factory', factory: 'kit', place }, path);
    assert.deepEqual(seatOf('/factories/a%20b/runs'), { level: 'factory', factory: 'a b', place: 'runs' });
  });
  test('REFUSED: an address no route has, or one that only begins with a destination’s name, has no seat', () => {
    for (const path of [
      '/nowhere',
      '/welcomex',
      '/chatx',
      '/new-factoryx',
      '/agentsx',
      '/workflowsx',
      '/libraryx',
      '/runsx',
      '/filesx',
      '/storagex',
      '/statsx',
      '/settingsx',
      '/factories',
      '/factories/kit/nowhere',
    ])
      assert.equal(seatOf(path), undefined, path);
  });
});

describe('storeLitOf and placeHref: what the sidebar lights, and where a place leads', () => {
  test('a store page lights its own line, the account block on a Settings tab, and nothing on a factory’s page or on her chat’s', () => {
    assert.equal(storeLitOf(seatOf('/')), 'home');
    assert.equal(storeLitOf(seatOf('/runs')), 'waiting');
    assert.equal(storeLitOf(seatOf('/inbox')), 'waiting');
    assert.equal(storeLitOf(seatOf('/agents/skills/new')), 'library');
    assert.equal(storeLitOf(seatOf('/workflows')), 'library');
    assert.equal(storeLitOf(seatOf('/tokens')), 'account');
    assert.equal(storeLitOf(seatOf('/factories/kit/runs/r-1')), undefined, 'the factory’s own line is open');
    assert.equal(storeLitOf(seatOf('/nemia')), 'nemia', 'her level line says her page');
    assert.equal(storeLitOf(seatOf('/chat')), undefined, 'her face says her chat');
    assert.equal(storeLitOf(undefined), undefined);
  });
  test('each place leads under its factory’s path, the name escaped', () => {
    assert.equal(placeHref('runs', 'a b/c'), '/factories/a%20b%2Fc/runs');
    for (const place of FACTORY_PLACES)
      assert.deepEqual(seatOf(placeHref(place.id, 'kit')), { level: 'factory', factory: 'kit', place: place.id });
  });
});

/** What the head says at `path`: each level's name and the address the router builds of it, then the page's name, none for a thing. */
async function headAt(path: string, kept?: Parameters<typeof headOf>[1]) {
  const { createMemoryHistory, createRootRoute, createRouter } = await import('@tanstack/react-router');
  const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: [path] }) });
  const { levels, name } = headOf(path, kept);
  return { levels: levels.map((level) => [level.name, router.buildLocation(level.to).href]), name };
}

describe("headOf: a place is named in the head, a thing by its page under the levels that lead to it, each a link; the factory's own level is the head's", () => {
  const library = ['Library', '/templates'];
  const [runs, inbox, settings] = ['runs', 'inbox', 'settings'].map((one) => [
    one.charAt(0).toUpperCase() + one.slice(1),
    `/factories/kit/${one}`,
  ]);

  test('a place says its own name', async () => {
    const rows: [string, string, string[][]?][] = [
      ['/', 'Home'],
      ['/runs', 'Runs'],
      ['/inbox', 'Inbox'],
      ['/files', 'Files'],
      ['/storage', 'Storage'],
      ['/stats', 'Stats'],
      ['/nemia', 'Nemia'],
      ['/chat', 'Nemia'],
      ['/new-factory', 'New factory'],
      ['/templates', 'Library'],
      ['/add-ons', 'Library'],
      ['/library', 'Library'],
      ['/catalogs', 'Library'],
      ['/settings', 'Settings'],
      ['/tokens', 'Settings'],
      ['/roles', 'Settings'],
      ['/workflows', 'Workflows', [library]],
      ['/agents', 'Agents', [library]],
      ['/factories/kit', 'Runs'],
      ['/factories/kit/runs', 'Runs'],
      ['/factories/kit/proposals', 'Proposals'],
      ['/factories/kit/agents', 'Agents'],
      ['/factories/kit/mcp', 'MCP'],
      ['/factories/kit/settings', 'Settings'],
      ['/factories/kit/roles', 'Roles', [settings]],
    ];
    for (const [path, name, levels = []] of rows) assert.deepEqual(await headAt(path), { levels, name }, path);
  });

  test('a thing says the way to it, and no name', async () => {
    const storeRun = ['r-1', '/runs/r-1'];
    const run = ['r-1', '/factories/kit/runs/r-1'];
    const rows: [string, (string[] | undefined)[], Parameters<typeof headOf>[1]?][] = [
      ['/runs/r-1', [['Runs', '/runs']]],
      ['/labels/k/v', [['Runs', '/runs']]],
      ['/runs/r-1/steps/plan', [['Runs', '/runs'], storeRun]],
      ['/factories/kit/runs/r-1', [runs]],
      ['/factories/kit/runs/r-1/steps/plan', [runs, run]],
      [
        '/factories/kit/runs/r-1/steps/plan/session',
        [runs, run, ['plan', '/factories/kit/runs/r-1/steps/plan?try=plan%3A2']],
        { tries: 'plan:2' },
      ],
      ['/inbox/card', [['Inbox', '/inbox']]],
      ['/factories/kit/inbox/card', [inbox]],
      ['/factories/kit/proposals/p', [['Proposals', '/factories/kit/proposals']]],
      ['/agents/new', [library, ['Agents', '/agents']]],
      ['/agents/user/a', [library, ['Agents', '/agents']]],
      ['/agents/skills/new', [library, ['Skills', '/agents#skills']]],
      ['/agents/skills/user/s', [library, ['Skills', '/agents#skills']]],
      ['/factories/kit/agents/note-writer', [['Agents', '/factories/kit/agents']]],
      ['/factories/kit/skills/s', [['Skills', '/factories/kit/skills']]],
      ['/workflows/repo/dev', [library, ['Workflows', '/workflows']]],
      [
        '/workflows/repo/dev/review',
        [library, ['Workflows', '/workflows?repo=%2Fsrc'], ['dev', '/workflows/repo/dev?repo=%2Fsrc']],
        { repo: '/src' },
      ],
      [
        '/factories/kit/workflows/repo/dev/review/edit',
        [
          ['Workflows', '/factories/kit/workflows?repo=%2Fsrc'],
          ['dev', '/factories/kit/workflows/repo/dev?repo=%2Fsrc'],
          ['review', '/factories/kit/workflows/repo/dev/review?repo=%2Fsrc'],
        ],
        { repo: '/src' },
      ],
      ['/templates/sdlc', [library, ['Templates', '/templates']]],
      ['/templates/mill@acme', [library, ['Catalogs', '/catalogs'], ['acme', '/catalogs/acme']]],
      ['/add-ons/github', [library, ['Add-ons', '/add-ons']]],
      ['/catalogs/acme', [library, ['Catalogs', '/catalogs']]],
      ['/factories/kit/volume', [settings]],
      ['/inbox/100%', [['Inbox', '/inbox']]],
      [
        '/runs/100%/steps/plan',
        [
          ['Runs', '/runs'],
          ['100%', '/runs/100%25'],
        ],
      ],
    ];
    for (const [path, levels, kept] of rows) assert.deepEqual(await headAt(path, kept), { levels, name: undefined }, path);
  });

  test("the welcome, a factory's first folder and an address no route has: nothing", async () => {
    for (const path of ['/welcome', '/welcome/card', '/factories/kit/first-folder', '/nowhere'])
      assert.deepEqual(await headAt(path), { levels: [], name: undefined }, path);
  });
});

test("tabsOf: a tab's page has the strip of its place, in its order, and any other page none", () => {
  for (const path of ['/settings', '/setup', '/tokens', '/roles', '/audit']) {
    assert.equal(tabsOf(path)?.label, 'Settings', path);
    assert.deepEqual(
      tabsOf(path)?.tabs.map((tab) => tab.label),
      ['Server', 'Setup', 'Tokens', 'Roles', 'Audit log'],
      path,
    );
  }
  for (const path of ['/templates', '/add-ons', '/library', '/catalogs']) {
    assert.equal(tabsOf(path)?.label, 'Library', path);
    assert.deepEqual(
      tabsOf(path)?.tabs.map((tab) => tab.label),
      ['Templates', 'Add-ons', 'Blocks', 'Catalogs'],
      path,
    );
    assert.deepEqual(
      tabsOf(path)?.tabs.map((tab) => tab.to),
      ['/templates', '/add-ons', '/library', '/catalogs'],
      path,
    );
  }
  for (const path of [
    '/settings/x',
    '/setupx',
    '/agents',
    '/workflows',
    '/agents/new',
    '/agents/skills/new',
    '/workflows/repo/dev',
    '/library/x',
    '/',
    '/runs',
    '/stats',
    '/factories/kit/skills',
    '/factories/kit/mcp',
    '/factories/kit/workflows',
    '/factories/kit/agents',
    '/factories/kit/settings',
  ])
    assert.equal(tabsOf(path), undefined, `refused: ${path} is no tab's page`);
});

test('tokensPageOf: only Settings > Tokens', () => {
  for (const path of ['/tokens', '/tokens/']) assert.equal(tokensPageOf(path), true);
  for (const path of ['/tokensx', '/roles', '/factories/x/tokens']) assert.equal(tokensPageOf(path), false);
});

test("runsListOf: a factory's Runs list names its factory, decoded; a run's page, the store's runs and any other page none", () => {
  assert.deepEqual(runsListOf('/factories/kit/runs'), { factory: 'kit' });
  assert.deepEqual(runsListOf('/factories/kit/runs/'), { factory: 'kit' });
  assert.deepEqual(runsListOf('/factories/a%20b/runs'), { factory: 'a b' });
  for (const path of [
    '/factories/kit/runs/r-1',
    '/factories/kit/runs/r-1/steps/s',
    '/runs',
    '/factories/kit/inbox',
    '/factories/kit',
    '/factories/runs',
  ])
    assert.equal(runsListOf(path), undefined, `refused: ${path} is no factory's Runs list`);
});
