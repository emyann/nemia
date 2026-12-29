/**
 * The board's reads and writes decode the api's answers where they enter (the objects' client, src/lib/api/objects.ts, with `decoded`
 * of read.ts): an answer that does not decode is refused with the route, the first wrong key, what was there and the fix; a key the board
 * does not know is dropped; a refusal of the api's stays in its words. Every read and write goes through the objects' client, whose
 * fetch is the board's only one (`test/structure.test.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { QueryClient } from '@tanstack/react-query';
import { Schema } from 'effect';
import { BUILT_APART, decoded, failureOf, ReadRefusal, troubleLine, troubleOf, UnreadAnswer, WriteRefusal } from '../src/lib/api/read.ts';
import { openRunsQuery, rowsOf, runsSelectedQuery, type OpenRuns } from '../src/lib/api/runs.ts';
import { agentOf, judged, runViewOf, sinceOf, type RunRow } from '../src/lib/api/judged.ts';
import type { StepView } from '../src/lib/runView.ts';
import { detail, runList, runObject, step } from './run.fixture.ts';
import { apiAnswers } from './network.ts';
import { refusal as statusOf } from '../.storybook/fixtures/refusal';

/** Every read answering `body` as JSON, with `status`, for the length of the test. */
function answering(t: { onTestFinished: (fn: () => void) => void }, body: unknown, status = 200) {
  apiAnswers(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
}

/** The attempts of a step whose session started at `startedAt` and ended at `endedAt`, null while it runs. */
const attempts = (startedAt: string, endedAt: string | null) =>
  ({
    count: 1,
    latest: {
      startedAt,
      ended: endedAt === null ? null : ('succeeded' as const),
      endedAt,
      reason: null,
      release: null,
      harness: null,
      model: null,
    },
  }) satisfies StepView['attempts'];

/** A check that started at `started` and ended at `ended`, null while it runs. */
const checked = (started: string, ended: string | null) =>
  ({
    name: 'check',
    command: 'npm test',
    started,
    ended,
    taskId: 't-c',
    verdict: null,
    unblock: null,
    oomKilled: null,
    refused: null,
  }) satisfies NonNullable<StepView['check']>;

/** The run `runViewOf` is shown: two steps, the first given an agent, its own fields `own`, in `namespace`. */
const object = (own: Partial<StepView>, namespace?: string) => {
  const view = detail({ id: 'r-1', steps: [step({ name: 'plan', ...own }), step({ name: 'land' })] });
  const graph = {
    roots: ['plan'],
    edges: [
      { from: 'plan', to: 'land', kind: 'after' as const },
      { from: 'plan', to: 'land', kind: 'consumes' as const, thing: 'plan' },
    ],
    nodes: [
      { name: 'plan', kind: 'step' as const },
      { name: 'land', kind: 'step' as const },
    ],
  };
  const run = runObject(view, { graph }, namespace);
  const [plan, land] = run.spec.steps;
  return {
    ...run,
    spec: {
      ...run.spec,
      steps: [
        { ...plan, name: 'plan', agent: 'planner' },
        { ...land, name: 'land' },
      ],
    },
  };
};

/** Every run of a list asked with no label (`runsSelectedQuery('')`), decoded as `rowsOf` makes it. */
const readRuns = () =>
  (runsSelectedQuery('').queryFn as unknown as (context: { signal: AbortSignal }) => Promise<RunRow[]>)({
    signal: new AbortController().signal,
  });

/** The frame read for `factory`, or for every factory, by a client that held none before. */
const readOpen = (factory?: string) => new QueryClient().fetchQuery(openRunsQuery(factory)) as Promise<OpenRuns>;

describe("runViewOf: the one view of a run off its object — its factory from its namespace, each step's agent (agentOf) and since (sinceOf)", () => {
  test("a step's since is the earliest start of its session or check that has not ended", () => {
    const plan = (own: Partial<StepView>) => runViewOf(object(own)).steps[0];
    assert.equal(
      sinceOf(plan({ attempts: attempts('2026-10-12T10:20:00.000Z', null), check: checked('2026-10-12T10:10:00.000Z', null) })),
      '2026-10-12T10:10:00.000Z',
    );
    assert.equal(sinceOf(plan({ attempts: attempts('2026-10-12T10:20:00.000Z', null) })), '2026-10-12T10:20:00.000Z');
    assert.equal(sinceOf(runViewOf(object({})).steps[1]), null, 'a step never tried has none');
    assert.equal(sinceOf(plan({ check: checked('2026-10-12T10:10:00.000Z', null) })), '2026-10-12T10:10:00.000Z', 'a running check alone');
    const ended = checked('2026-10-12T10:06:00.000Z', '2026-10-12T10:07:00.000Z');
    assert.equal(
      sinceOf(plan({ attempts: attempts('2026-10-12T10:20:00.000Z', null), check: ended })),
      '2026-10-12T10:20:00.000Z',
      'a check that ended is not at work',
    );
  });
  test('REFUSED: a step all of whose spans have ended has no since', () => {
    const run = object({
      attempts: attempts('2026-10-12T10:00:00.000Z', '2026-10-12T10:05:00.000Z'),
      check: checked('2026-10-12T10:06:00.000Z', '2026-10-12T10:07:00.000Z'),
    });
    assert.equal(sinceOf(runViewOf(run).steps[0]), null);
  });
  test("the factory is the run's namespace, none for the default factory's", () => {
    assert.equal(runViewOf(object({}, 'harbour')).factory, 'harbour');
    assert.equal(runViewOf(object({}, 'default')).factory, null);
    assert.equal(runViewOf(object({})).factory, null);
  });
  test("each step's agent is the one its spec froze, none for a step given none; the graph keeps no consumes edge", () => {
    const row = runViewOf(object({}));
    assert.deepEqual(
      row.steps.map((s) => [s.name, agentOf(s)]),
      [
        ['plan', 'planner'],
        ['land', null],
      ],
    );
    assert.deepEqual(row.graph.edges, [{ from: 'plan', to: 'land', kind: 'after' }]);
    assert.deepEqual([row.id, row.createdAt], ['r-1', '2026-09-30T05:00:00.000Z']);
  });
  test('a run the list could not judge is said unjudged: its name, its factory and why, and nothing judged of it', () => {
    const unjudged = { name: 'r-9', namespace: 'harbour', error: 'journal t-9 does not read', state: 'inFlight' as const };
    assert.deepEqual(rowsOf(runList([], {}, [unjudged, { name: 'r-8', namespace: 'default', error: 'x' }])), [
      { id: 'r-8', factory: null, unjudged: 'x' },
      { id: 'r-9', factory: 'harbour', unjudged: 'journal t-9 does not read' },
    ]);
  });
});

test('every run is the plain RunList whole, a label selector going with it, each run it could not judge a row in name order', async () => {
  const asked: string[] = [];
  apiAnswers(async (input) => {
    asked.push(String(input));
    const list = runList([runObject(detail({ id: 'r-2' }))], {}, [{ name: 'r-1', namespace: 'default', error: 'unread' }]);
    return new Response(JSON.stringify(list), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const rows = await readRuns();
  assert.deepEqual(
    rows.map((row) => [row.id, judged(row) ? null : row.unjudged]),
    [
      ['r-1', 'unread'],
      ['r-2', null],
    ],
  );
  await (runsSelectedQuery('team=blue').queryFn as unknown as (context: { signal: AbortSignal }) => Promise<RunRow[]>)({
    signal: new AbortController().signal,
  });
  assert.deepEqual(
    asked.map(decodeURIComponent),
    ['/api/runs?limit=500', '/api/runs?limit=500&labelSelector=team=blue'],
    'no state, no page: every page of the list, of the most a page holds',
  );
});

test("the frame is the RunList of the runs not finished, split by each run's state, with the list's counts and asOf", async () => {
  const asked: string[] = [];
  const clock = { wallMs: 6, sessionsMs: 1, checksMs: 1, personMs: 1, slotMs: 1, runsMs: 1, cardsMs: 0, restMs: 1 };
  const stepCosts = [
    { step: 'plan', cost: { usd: 1.5, measured: 1, unmeasured: 0, said: '$1.50' } },
    { step: 'land', cost: null },
  ];
  const parts = { wallMs: 5, clock, finishedAt: null, outcome: null };
  const list = runList(
    [
      runObject(detail({ id: 'r-1' }), { ...parts, state: 'waiting', stepCosts, waitingSince: '2026-10-12T11:57:00.000Z' }),
      runObject(detail({ id: 'r-3' }), { ...parts, state: 'inFlight', stepCosts: null, waitingSince: null }),
      runObject(detail({ id: 'r-4' }), { ...parts, state: 'onParts', stepCosts: null, waitingSince: null }),
    ],
    { asOf: '2026-10-12T12:00:00.000Z', counts: { waiting: 1, inFlight: 2, onParts: 1, finished: 7 } },
    [{ name: 'r-2', error: 'unread', state: 'inFlight' }],
  );
  apiAnswers(async (input) => {
    asked.push(String(input));
    return new Response(JSON.stringify(list), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const open = await readOpen();
  assert.equal(open.asOf, '2026-10-12T12:00:00.000Z');
  assert.deepEqual(open.counts, { waiting: 1, inFlight: 2, onParts: 1, finished: 7 });
  assert.deepEqual(
    open.waiting.map((run) => (judged(run) ? [run.id, run.wallMs, run.clock, run.stepCosts, run.waitingSince] : [run.id])),
    [['r-1', 5, clock, stepCosts, '2026-10-12T11:57:00.000Z']],
  );
  assert.deepEqual(
    open.inFlight.map((run) => (judged(run) ? [run.id, null, run.wallMs] : [run.id, run.unjudged])),
    [
      ['r-2', 'unread'],
      ['r-3', null, 5],
    ],
  );
  assert.deepEqual(
    open.onParts.map((run) => run.id),
    ['r-4'],
    'a run on its parts is listed once, apart from those in flight',
  );
  await readOpen('a b');
  assert.deepEqual(asked.map(decodeURIComponent), [
    '/api/runs?limit=500&fieldSelector=status.state!=finished',
    '/api/namespaces/a b/runs?limit=500&fieldSelector=status.state!=finished',
  ]);
  assert.deepEqual(openRunsQuery().queryKey, ['runs-open']);
  assert.deepEqual(openRunsQuery('a b').queryKey, ['runs-open', 'a b']);
});

test('REFUSED: a run whose status is no word the board knows is an answer unread, of the list', async (t) => {
  const run = runObject();
  (run.status as { status: string }).status = 'nonsense';
  answering(t, runList([run]));
  const err: unknown = await readRuns().then(
    () => assert.fail('a status of no word was read'),
    (e: unknown) => e,
  );
  assert.ok(err instanceof UnreadAnswer, String(err));
  assert.equal(err.route, 'GET /api/runs');
});

test('a read the api refused still rejects with its status and reason, not as an answer unread', async (t) => {
  answering(t, statusOf(404, 'no run x'), 404);
  const err: unknown = await readRuns().then(
    () => assert.fail('a 404 was read'),
    (e: unknown) => e,
  );
  assert.ok(err instanceof ReadRefusal && !(err instanceof UnreadAnswer), String(err));
  assert.deepEqual([err.status, err.reason], [404, 'NotFound']);
});

test("read.ts hands out the decode the objects' client reads every answer with, its three refusals, the api's ask for a token, a failed read's words, every page of a list, and nothing else", async () => {
  assert.deepEqual(Object.keys(await import('../src/lib/api/read.ts')).sort(), [
    'BUILT_APART',
    'ReadRefusal',
    'UnreadAnswer',
    'WriteRefusal',
    'askToken',
    'decoded',
    'everyPage',
    'failureOf',
    'onTokenAsked',
    'tokenAskOf',
    'tokenAsked',
    'troubleLine',
    'troubleOf',
    'troubleWords',
  ]);
});

test("a failed read is of the kind it failed by: the api's refusal, an answer this board does not read, or nothing having answered", () => {
  const kinds: Array<[unknown, string]> = [
    [new ReadRefusal('no run x', 404), 'refused'],
    [new WriteRefusal('held', 409), 'refused'],
    [new UnreadAnswer('GET /api/runs', 'unread'), 'unread'],
    [new TypeError('Failed to fetch'), 'unanswered'],
    ['a thrown string', 'unanswered'],
  ];
  for (const [error, kind] of kinds) {
    const failure = failureOf(error);
    assert.equal(failure.kind, kind, String(error));
    assert.equal(troubleOf(error).kind, kind, String(error));
  }
});

test("a failed read's line names what it read and carries the failure's own words, and adds no checkout's command", () => {
  for (const error of [
    new ReadRefusal('no factory acme', 404),
    new UnreadAnswer('GET /api/agents', 'unread'),
    new TypeError('Failed to fetch'),
  ]) {
    const line = troubleLine('the agents', error);
    assert.ok(line.includes('the agents'), line);
    assert.ok(line.includes(troubleOf(error).words), line);
    assert.ok(!line.includes('npm run'), line);
  }
});

test('an answer this board does not read is refused as unread, naming the place it failed at', () => {
  assert.throws(
    () => decoded('GET /api/runs', Schema.Struct({ name: Schema.String }), { name: 1 }),
    (err: unknown) => err instanceof UnreadAnswer && err.place?.path.join('.') === 'name' && err.place.input === 1,
  );
  assert.ok(!BUILT_APART.includes('npm run'));
});

test('a step file at an address the board does not read is an answer unread, never nothing having answered', async () => {
  const { QueryClient } = await import('@tanstack/react-query');
  const { stepFileQuery } = await import('../src/lib/api/steps.ts');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const error = await client.fetchQuery(stepFileQuery('/x')).then(
    () => null,
    (err: unknown) => err,
  );
  assert.ok(error instanceof UnreadAnswer, String(error));
  assert.equal(troubleOf(error).kind, 'unread');
  assert.equal(error.route, '/x');
  assert.equal(error.place, null, 'no decode refused: the address is not one the board reads');
});
