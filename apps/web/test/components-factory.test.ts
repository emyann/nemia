/**
 * The board's factory components (`src/components/factory/`), rendered to markup as a server renders them: what a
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
import { test } from 'vitest';
import assert from 'node:assert/strict';
import './tsx.ts';
import { filed, inboxCard, LISTED, pagedWith, routedWith, STORE_ANSWER } from './markup.fixture.ts';

const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { TemplateCard } = await import('../src/components/factory/TemplateCard.tsx');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { UnassignedStart } = await import('../src/components/factory/FactoryCardStart.tsx');

test('REFUSED: the start in no factory yet offers each factory a run starts in, the default left out, one that cannot start saying why', async () => {
  const { FactoryChoice } = await import('../src/components/factory/FactoryStart.tsx');
  const factories = [
    filed('default', { default: true, workflows: null }),
    filed('nemia'),
    filed('quay', { error: '/wf/factories/quay.json is not JSON' }),
  ];
  const html = await pagedWith(createElement(FactoryChoice, { factories }));
  assert.deepEqual(
    [...html.matchAll(/data-start-factory="([^"]+)"/g)].map((m) => m[1]),
    ['nemia', 'quay'],
  );
  assert.match(html, /data-start-factory="quay"[\s\S]*disabled=""[\s\S]*data-why-not[^>]*>The factory quay&#x27;s file does not read/);
  assert.doesNotMatch(html.slice(0, html.indexOf('data-start-factory="quay"')), /disabled=""|data-why-not/);
  assert.equal(
    [...html.matchAll(/<button[^>]*data-slot="button"[\s\S]*?data-slot="button-label"[^>]*>(nemia|quay)<\/span>/g)].length,
    2,
    "each factory the kit's button, which a press picks",
  );
  assert.doesNotMatch(html, /type="radio"/, 'refused: a radio, which an arrow key checks, and so picks, while moving past it');
  assert.match(await pagedWith(createElement(FactoryChoice, { factories: [factories[0]] })), /No factory is filed to start a run in/);
});

test('REFUSED: the start in a factory of several repositories offers no repository to pick: the workflow is picked, and the wiring places it', async () => {
  const { StartBar } = await import('../src/components/factory/FactoryStart.tsx');
  const factory = filed('quay', { worksOn: ['/code/a', '/code/b'], workflows: ['dev'], workflowRepos: { dev: 'b' } });
  const html = await pagedWith(createElement(StartBar, { factory: 'quay' }), [[['factories'], [factory]], STORE_ANSWER]);
  assert.doesNotMatch(html, /<option value="\/code\/a"/, 'refused: a repository a person picks, which the api would not run on');
  assert.match(
    html,
    /data-pick-workflow[\s\S]*data-placeholder="true">Pick what runs<\/span>[\s\S]*>Workflow<\/span>/,
    "the kit's select, nothing picked",
  );
  assert.match(html, /<option value="dev">dev<\/option><\/select>/, 'the workflows the factory offers, by name');
});

/** A factory's template as the api answers it: applied at `applied`, with `conditions`. */
const template = (applied: string | null, conditions: import('../src/lib/api/factories.ts').FactoryCondition[] = []) => ({
  source: '/drafts/team',
  version: 'v2',
  settings: { repo: '/work/repo', retries: 2 },
  applied,
  conditions,
});

test("a factory's Template card: where it is, the version wanted and applied, each parameter, and each condition, amiss in the destructive colour", () => {
  const html = renderToStaticMarkup(
    createElement(TemplateCard, {
      template: template('v1', [
        { type: 'Applied', status: 'False', reason: 'VersionDrift', message: 'the template is at v2, applied at v1' },
        { type: 'ConflictsPending', status: 'False', reason: 'NoUpgrade', message: 'nothing to merge' },
      ]),
    }),
  );
  assert.match(html, /data-template="\/drafts\/team"/);
  assert.match(html, />Template</);
  assert.match(html, /data-template-version="true">v2</);
  assert.match(html, /data-template-applied="v1">applied at <span[^>]*>v1</);
  assert.match(html, /data-param="repo"><dt[^>]*>repo<\/dt><dd[^>]*>\/work\/repo</);
  assert.match(html, /data-param="retries"><dt[^>]*>retries<\/dt><dd[^>]*>2</);
  assert.match(html, /data-condition="Applied" data-condition-status="False" data-amiss=""><span[^>]*data-color="error"/);
  assert.match(html, /VersionDrift<\/span><span[^>]*>the template is at v2, applied at v1</);
  assert.match(html, /data-condition="ConflictsPending" data-condition-status="False"><span[^>]*data-color="secondary"/);
  assert.doesNotMatch(html, /<(button|input|textarea)/, 'read-only: nothing to press or type in');
});

test("a Template card draws AccessApplied True, the tree's access held, in the quiet colour, and False in the error colour", () => {
  const drawn = (status: 'True' | 'False', reason: 'AccessKept' | 'AccessTaken') =>
    renderToStaticMarkup(
      createElement(TemplateCard, {
        template: template('v2', [{ type: 'AccessApplied', status, reason, message: 'the access the tree carries' }]),
      }),
    );
  assert.match(drawn('True', 'AccessKept'), /data-condition="AccessApplied" data-condition-status="True"><span[^>]*data-color="secondary"/);
  assert.match(
    drawn('False', 'AccessTaken'),
    /data-condition="AccessApplied" data-condition-status="False" data-amiss=""><span[^>]*data-color="error"/,
  );
});

test('a Template card not rendered yet says the daemon renders it, and lists no condition', () => {
  const html = renderToStaticMarkup(createElement(TemplateCard, { template: template(null) }));
  assert.match(html, /data-template-applied="">not rendered yet: the daemon renders its tree on its next pass</);
  assert.doesNotMatch(html, /data-condition=/);
});

test('REFUSED: a schedule whose latest fire was refused draws why, whole, under its alert; one whose fire started its run draws none', async () => {
  const { ScheduleRow } = await import('../src/components/factory/FactorySchedules.tsx');
  const why =
    'dev: the factory nemia does not offer this workflow — it offers none yet. Attach it: nemia edit factories/nemia dev. Nothing was started.';
  const scheduled = (workflow: string, extra: Partial<import('../src/lib/api/factories.ts').FactorySchedule>) => ({
    workflow,
    cron: '0 9 * * 1',
    tz: 'America/Montreal',
    brief: 'Read the stats',
    next: '2026-10-12T13:00:00.000Z',
    last: null,
    refused: null,
    commands: { unschedule: `nemia delete schedules/${workflow} -n nemia` },
    ...extra,
  });
  const now = new Date('2026-10-06T00:00:00.000Z');
  const rows = [
    scheduled('dev', { refused: why }),
    scheduled('janitor', { last: { run: 'read-the-stats-k2v9', at: '2026-10-05T13:00:02.000Z' } }),
  ].map((schedule) => createElement(ScheduleRow, { key: schedule.workflow, schedule, now }));
  const html = await routedWith(createElement('div', null, ...rows));
  const [, dev = '', janitor = ''] = html.split(/data-factory-schedule="(?=dev"|janitor")/);
  assert.match(dev, /data-schedule-refused="true"[^]*Its latest fire started no run/, 'the refused fire under its alert');
  assert.ok(dev.includes(why), `and why, whole: ${dev}`);
  assert.match(janitor, /href="\/runs\/read-the-stats-k2v9"/, "the started fire's row, its last run a link to the run's page");
  assert.doesNotMatch(janitor, /data-schedule-refused/, 'and no alert');
});

test("FactoryTrust says each place that is not trusted, what is withheld and the api's line; nothing for a factory whose places are trusted", async () => {
  const { FactoryTrust } = await import('../src/components/factory/FactoryTrust.tsx');
  assert.equal(renderToStaticMarkup(createElement(FactoryTrust, { factory: filed('nemia') })), '');
  const place = { place: '/code/nemia', harness: 'A harness', withheld: 'the allow rules of its settings', never: null };
  const one = renderToStaticMarkup(createElement(FactoryTrust, { factory: filed('nemia', { untrusted: [place] }) }));
  assert.match(one, /data-untrusted="nemia"/);
  assert.match(one, /A place is not trusted/);
  assert.match(one, /data-untrusted-place="\/code\/nemia"/);
  assert.match(one, /is not trusted for A harness\. Withheld:.*the allow rules of its settings\./);
  assert.match(one, /Trust it:.*nemia factory trust nemia/);
  const home = { ...place, place: '/home/me', never: 'No trust is kept for a home directory.' };
  const never = renderToStaticMarkup(createElement(FactoryTrust, { factory: filed('nemia', { untrusted: [home] }) }));
  assert.match(never, /No trust is kept for a home directory\./);
  assert.doesNotMatch(never, /data-trust-command/, 'a place no line repairs is offered none');
  const two = renderToStaticMarkup(createElement(FactoryTrust, { factory: filed('nemia', { untrusted: [place, home] }) }));
  assert.match(two, /2 places are not trusted/);
  assert.match(two, /Trust them:/);
});

test('REFUSED: the start of a card that names no factory draws no start form before a factory is picked — a Factory list with nothing chosen; and with no factory to offer, the line that files one', async () => {
  const start = (factories: unknown[]) =>
    routedWith(createElement(UnassignedStart, { entry: inboxCard(), onStarted: () => {}, onRefused: () => {} }), [
      [['factories'], factories],
      STORE_ANSWER,
    ]);
  const html = await start(LISTED);
  assert.match(html, /data-start-unassigned="true"/);
  assert.match(
    html,
    /data-pick-factory[\s\S]*data-placeholder="true">Pick the factory it runs in<\/span>/,
    "the kit's select, nothing picked",
  );
  assert.match(html, /<option value="solo">solo<\/option><option value="pair">pair<\/option><\/select>/);
  assert.doesNotMatch(html, /<form|>Workflow<|aria-label="Start idea"/);
  const none = await start([LISTED[0]]);
  assert.match(none, /data-no-factory="true"[^>]*>A card starts in a factory, and the store has none yet: file one with /);
  assert.doesNotMatch(none, /<select|<form/);
});

test("a factory's Proposals page lists its rows, what waits first; a read that fails says what to do by its kind, never a dev command", async () => {
  const { FactoryProposals } = await import('../src/components/factory/FactoryProposals.tsx');
  const { proposalsQuery } = await import('../src/lib/api/proposals.ts');
  const { ReadRefusal, UnreadAnswer } = await import('../src/lib/api/read.ts');
  const drawn = (seed: (client: InstanceType<typeof QueryClient>) => void) => {
    const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    seed(client);
    return renderToStaticMarkup(
      createElement(QueryClientProvider, { client }, createElement(FactoryProposals, { factory: 'acme', choice: {} })),
    );
  };
  const listed = (name: string, phase: string, at: string, title: string) => ({
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: { name, namespace: 'acme', creationTimestamp: at, resourceVersion: '1' },
    spec: { title, objects: [{ kind: 'Hire', verb: 'create', metadata: { name: 'build.plan', namespace: 'acme' } }] },
    status: { phase, proposedBy: {}, changes: [], widens: phase === 'waiting' },
  });
  const rows = await routedWith(createElement(FactoryProposals, { factory: 'acme', choice: {} }), [
    [
      proposalsQuery('acme').queryKey,
      [
        listed('p-applied', 'applied', '2026-11-02T00:00:00Z', ''),
        listed('p-waiting', 'waiting', '2026-11-01T00:00:00Z', 'Hire a reviewer.'),
      ],
    ],
  ]);
  const waitingAt = rows.indexOf('data-factory-proposal="p-waiting"');
  assert.ok(waitingAt >= 0 && waitingAt > rows.indexOf('data-proposals-waiting'));
  assert.ok(waitingAt < rows.indexOf('data-proposals-day='));
  assert.ok(rows.indexOf('data-proposals-day=') < rows.indexOf('data-factory-proposal="p-applied"'));
  assert.match(rows, /Hire a reviewer\./);
  const failed = (error: Error) =>
    drawn((client) =>
      client
        .getQueryCache()
        .build(client, proposalsQuery('acme'))
        .setState({ status: 'error', error, fetchStatus: 'idle', errorUpdatedAt: 1, errorUpdateCount: 1, fetchFailureCount: 1 }),
    );
  for (const [error, kind] of [
    [new ReadRefusal('too long', 422), 'refused'],
    [new UnreadAnswer('GET /api/namespaces/acme/proposals', 'unread'), 'unread'],
    [new TypeError('fetch failed'), 'unanswered'],
  ] as const) {
    const line = failed(error);
    assert.match(line, new RegExp(`data-read-trouble="${kind}"`), error.name);
    assert.ok(line.includes(error.message), error.name);
    assert.ok(!line.includes('npm run'), error.name);
  }
});
