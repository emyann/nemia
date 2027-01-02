/**
 * The moved reads over HTTP, on one seeded store served by an api started with `--no-tick` on a free port, each parsed against its words
 * in `objects`. `nemia record` prints a run's record and the parts beside it; `step` and `step --try` print a try's closeout a
 * field a line, and what its printer (`closeoutPrinted`) says of the answers the seed holds none of are rows of `CLOSEOUT_PRINTED`, typed
 * by the api's Schema; `nemia get runs <run>` prints the run off its object (`GET /api/runs/:name`), its steps' lines and what it asks of
 * you, under this machine's context and under a remote one pointed at the same api — each held to the lines the in-process reads printed
 * of the same seed before they were deleted. `nemia get runs` and `nemia get cards` print the server's `Table` of the runs and of the
 * cards (fc2e), asked with `TABLE_ACCEPT`, with `-l`, `--show-labels` and `-L` on a labelled run and card. Each read is seen asking the
 * api, by the request line the api says. `nemia get runs` over a runs list the api answers in pages, each but the last with a `continue`,
 * prints a line per run of every page (`everyPage`), the api's table cut into pages of two rows by a stand-in in front of it, and
 * `nemia get runs -A -o json|yaml` lists every run where the stand-in refuses a longer page as past the answer bound. A bare 404
 * — an api older than this client — exits 2 naming the restart; an unknown run exits 2 with the api's refusal; no api serving the store,
 * and none started (`NEMIA_DAEMON_START=off`), exits 2 naming `nemia up` and never `--local`.
 *
 * The store is a scratch folder (`test-kit/scratch`, which reaps what runs in it), never this machine's; the api writes no lease with
 * `--no-tick`, so the test writes the one the client reads, its `url` alone: a lease that names no holder. Every child is waited on for
 * its end, or for the line it says, never for a length of time.
 */
import {
  credentialKeptNow,
  freezeFolder,
  keepSteps,
  plantMarker,
  plantRun,
  taskJournalWritten,
  plantCard,
  plantFactory,
  standingPlanted,
} from 'agent-orchestrator/testing';
import { statusPassOver } from './served.ts';
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  CHECK_OUTPUT_PAGE,
  type CheckOutput,
  type Factory,
  type FactorySettings,
  LIST_PAGE,
  type StepCloseout,
  type StepTry,
} from 'objects';
import { ambient } from './ambient.ts';
import { configWritten } from '../src/context.ts';
import { checkOutputPrinted } from '../src/reads/check-output.ts';
import { closeoutPrinted } from '../src/reads/step.ts';
import { scratch } from 'test-kit/scratch';
import { parse } from 'yaml';

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');
const API = path.join(import.meta.dirname, '..', '..', 'api');

const root = scratch('nemia-cli-reads-');
const away = scratch('nemia-cli-home-');
const engineRoot = scratch('nemia-cli-engine-');

/** The environment of every child: the scratch stores and home, no telemetry, no daemon started on demand, the ceilings set. */
const ENV: NodeJS.ProcessEnv = (() => {
  return {
    ...ambient('NEMIA_ON_INSTALLED'),
    WF_ROOT: root,
    AE_ROOT: engineRoot,
    HOME: away,
    WF_VERIFY_REST: '1',
    WF_MAX_RUNS: '2',
    WF_MAX_CONCURRENT: '2',
    WF_DEFAULT_FACTORY_STARTS: '1',
    NEMIA_DAEMON_START: 'off',
  };
})();

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

const T0 = Date.parse('2026-09-12T00:10:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();

/** A task's journal, as the engine writes it. */
const journal = (taskId: string, events: object[]) =>
  taskJournalWritten(root, taskId, events.map((e) => `${JSON.stringify(e)}\n`).join(''));

/** A task the engine ran once and settled, which signed off with `closeout`. */
const settled = (taskId: string, closeout: object, s: number) =>
  journal(taskId, [
    { kind: 'filed', at: at(s), brief: `The brief of ${taskId}.`, cwd: root, maxAttempts: 1, harness: 'codex' },
    { kind: 'starting', at: at(s + 1), attempt: 1 },
    { kind: 'spawned', at: at(s + 1), attempt: 1 },
    { kind: 'ended', at: at(s + 9), attempt: 1, sessionId: `ae/${taskId}/1`, observed: 'done', reason: 'harness', closeout },
    { kind: 'settled', at: at(s + 9), outcome: 'succeeded' },
  ]);

const RUN = 'r-parity';
plantRun(
  root,
  RUN,
  JSON.stringify({
    id: RUN,
    place: { kind: 'folder' },
    workspace: root,
    brief: '# Hold the reads to the old path\n\nAnd say why.',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: at(0),
    stepsFiles: keepSteps(root, [
      { name: 'build', after: [], body: 'Build it.', workspace: 'folder', harness: 'codex' },
      { name: 'review', after: ['build'], body: 'Review it.', workspace: 'folder', harness: 'codex' },
    ]),
    steps: {
      build: { taskId: 't-build-2', tries: [{ taskId: 't-build-1', cause: 'fresh' }] },
      review: { taskId: 't-review' },
    },
    from: { inbox: 'hold-the-reads' },
  }),
);
/**
 * A run of one step not filed yet, beside `RUN`, with `more` on its record: a wait, a hold or a cancellation for `nemia get runs`
 * to word.
 */
const waitingRun = (id: string, more: object) =>
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      place: { kind: 'folder' },
      workspace: root,
      brief: `The run ${id}`,
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(60),
      stepsFiles: keepSteps(root, [{ name: 'build', after: [], body: 'Build it.', workspace: 'folder', harness: 'codex' }]),
      steps: { build: { taskId: null } },
      ...more,
    }),
  );
waitingRun('r-after', { after: ['r-missing'] });
waitingRun('r-held', {});
plantMarker(root, 'r-held', 'hold', JSON.stringify({ at: at(70), until: [RUN], why: 'merge conflicts', by: 'operator' }));
/** An output field longer than the ones the api answers unasked. */
const LONG = 'a line of the outline. '.repeat(120);
waitingRun('r-parked', {});
plantMarker(root, 'r-parked', 'hold', JSON.stringify({ at: at(71), until: [], why: 'folded into an intake', by: 'operator' }));
write(path.join(root, 'cordon'), JSON.stringify({ at: at(90), by: 'operator', why: 'a release' }));
waitingRun('r-cancelled', { cancelledAt: at(80), from: { inbox: 'called-off' } });
waitingRun('r-pruned', {});
plantMarker(root, 'r-pruned', 'pruned', JSON.stringify({ at: at(85), worktrees: [] }));
settled('t-build-1', { outcome: 'done', summary: 'A first cut.', needs: null, artifacts: [] }, 10);
settled('t-build-2', { outcome: 'done', summary: 'Built it.', needs: null, artifacts: ['NOTES.md'] }, 30);
settled('t-review', { outcome: 'blocked', summary: 'Half reviewed.', needs: 'Which database?', artifacts: [] }, 50);
plantMarker(root, RUN, 'labels', JSON.stringify({ team: 'core' }));
waitingRun('r-working', { steps: { build: { taskId: 't-working' } } });
journal('t-working', [
  { kind: 'filed', at: at(100), brief: 'The brief of t-working.', cwd: root, harness: 'codex', queued: false },
  { kind: 'starting', at: at(101), attempt: 1 },
  { kind: 'spawned', at: at(101), attempt: 1 },
  {
    kind: 'image',
    at: at(102),
    attempt: 1,
    image: path.join(root, 'releases', 'v1.2.0', 'packages', 'agent-runtime'),
    harnessVersion: '0.200.0',
  },
]);
/**
 * A run of the one step `build`, its task `taskId`, with `more` on its record and `step` on its step's: the seed of `nemia get runs`'s
 * lines around and under its table — the branches read long ago, a finished run's result branch, a run whose journal does not read,
 * and a step blocked asking two questions its folder's `output:` declares a field of.
 */
const oneStepRun = (id: string, taskId: string, more: object = {}, step: object = {}) =>
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      place: { kind: 'folder' },
      workspace: root,
      brief: `The run ${id}`,
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(200),
      stepsFiles: keepSteps(root, [{ name: 'build', after: [], body: 'Build it.', workspace: 'folder', harness: 'codex' }]),
      steps: { build: { taskId, ...step } },
      ...more,
    }),
  );
standingPlanted(root, at(0));
oneStepRun('r-merged', 't-merged', {}, { branch: 'wf/r-merged/build' });
settled('t-merged', { outcome: 'done', summary: 'Built it.', needs: null, artifacts: [] }, 210);
const outliner = path.join(root, 'outliner');
write(path.join(outliner, 'build.md'), '---\nkind: step\nworkspace: folder\nharness: codex\noutput: build.schema.json\n---\nOutline it.\n');
write(
  path.join(outliner, 'build.schema.json'),
  JSON.stringify({
    type: 'object',
    properties: { outline: { type: 'string', description: 'The outline.' } },
    required: ['outline'],
    additionalProperties: false,
  }),
);
oneStepRun('r-long', 't-long', { workflowDir: outliner, stepsFiles: freezeFolder(root, outliner) });
settled('t-long', { outcome: 'done', summary: 'Built it.', needs: null, artifacts: [], outline: LONG }, 215);
oneStepRun('r-unread', 't-unread', {}, { branch: 'wf/r-unread/build' });
taskJournalWritten(root, 't-unread', '{ this is no journal\n');
const asker = path.join(root, 'asker');
write(path.join(asker, 'plan.md'), '---\nkind: step\nworkspace: folder\nharness: codex\noutput: plan.schema.json\n---\nPlan it.\n');
write(
  path.join(asker, 'plan.schema.json'),
  JSON.stringify({
    type: 'object',
    properties: { open: { 'x-shape': 'questions', description: 'What is undecided.' } },
    required: ['open'],
    additionalProperties: false,
  }),
);
plantRun(
  root,
  'r-asking',
  JSON.stringify({
    id: 'r-asking',
    place: { kind: 'folder' },
    workspace: root,
    brief: 'The run r-asking',
    workflowDir: asker,
    stepsFiles: freezeFolder(root, asker),
    createdAt: at(300),
    steps: { plan: { taskId: 't-asking' } },
  }),
);
const question = (title: string) => ({
  title,
  body: 'Either.',
  options: [
    { label: 'one', meaning: 'One way.' },
    { label: 'two', meaning: 'Another.' },
  ],
  recommended: null,
  multiple: false,
});
settled(
  't-asking',
  { outcome: 'blocked', summary: 'Half.', needs: 'Two questions.', artifacts: [], open: [question('How?'), question('Where?')] },
  310,
);
plantCard(root, 'cache-the-views', "---\nworkflow: dev\nlabels:\n  team: core\n---\nCache the engine's views between passes.\n");
plantCard(root, 'tidy-the-docs', '---\nlabels:\n  team: docs\n---\nTidy the docs.\n');
plantCard(root, 'hold-the-reads', 'Hold the reads to the old path.\n');
plantCard(root, 'called-off', '---\nlabels:\n  team: gone\n---\nCalled off.\n');
plantFactory(
  root,
  'nightly',
  JSON.stringify({
    volumes: [{ path: root, readOnly: false }],
    schedules: { tidy: { cron: '0 3 * * *', brief: 'Tidy the docs.', since: at(0) } },
  }),
);

/** How a child ended, and what it said on each stream. */
type Said = { code: number | null; out: string; err: string };

/** `nemia <argv>` on the store, waited on for its end. */
function nemia(argv: readonly string[], env: NodeJS.ProcessEnv = ENV) {
  const child = spawn(process.execPath, [CLI, ...argv], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

/**
 * The api on the store, `--no-tick`, on a free port: its url once it says it listens, and everything it said so far. The person's
 * credential is put in the store first, as a daemon's start puts it (`credentialKept`), which `--no-tick` does not run.
 */
async function startApi() {
  statusPassOver(ENV);
  credentialKeptNow(root);
  const child = spawn(process.execPath, ['src/main.ts', '--no-tick'], { cwd: API, env: { ...ENV, PORT: '0' } });
  let said = '';
  const ended = new Promise<void>((resolve) => child.on('close', () => resolve()));
  const url = await new Promise<string>((resolve, reject) => {
    const look = () => {
      const m = /api listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(said);
      if (m?.[1]) resolve(m[1]);
    };
    child.stdout.on('data', (chunk) => ((said += chunk), look()));
    child.stderr.on('data', (chunk) => ((said += chunk), look()));
    void ended.then(() => reject(new Error(`the api ended before it listened:\n${said}`)));
  });
  return {
    url,
    said: () => said,
    stop: async () => {
      child.kill();
      await ended;
    },
  } satisfies { url: string; said: () => string; stop: () => Promise<void> };
}

/** The lease the client reads: where the store is served, and nothing else of a holder. */
const lease = (url: string | undefined) => {
  const file = path.join(root, 'daemon.json');
  if (url === undefined) fs.rmSync(file, { force: true });
  else write(file, JSON.stringify({ url }));
};

const api = await startApi();
lease(api.url);
afterAll(() => api.stop());

/**
 * A laptop whose context in use is a remote daemon, the api serving the seeded store, with a token the store minted: its own store root
 * is never made, so what it prints came over HTTP.
 */
async function remote() {
  const minted = await nemia(['token', 'add', 'reads-laptop', '--user', 'owner']);
  assert.equal(minted.code, 0, minted.err);
  const token = /Authorization: Bearer (\S+)/.exec(minted.out)?.[1] ?? assert.fail(minted.out);
  const folder = scratch('nemia-cli-reads-laptop-');
  const env = {
    ...ENV,
    WF_ROOT: path.join(folder, 'store'),
    HOME: path.join(folder, 'home'),
    XDG_CONFIG_HOME: path.join(folder, 'config'),
  };
  configWritten({ contexts: [{ name: 'vps', server: api.url, token }], current: 'vps' }, env);
  return env;
}

test("`nemia get runs` prints the server's table of the runs: its columns of priority 0 under their names, a row per run", async () => {
  const before = api.said().length;
  const listed = await nemia(['get', 'runs']);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /^NAME +STATUS +BRIEF +COST +NOTE +WAITS$/m, "the server's columns, each name in capitals");
  assert.match(listed.out, /^r-parity .* Hold the reads to the old path /m, "a run's row: its name and its brief's first line");
  assert.match(listed.out, /^r-cancelled +cancelled +The run r-cancelled +cancelled$/m, 'a run called off says so in its note');
  assert.doesNotMatch(listed.out, /LABELS/, 'the labels are a column of priority 1, shown when asked');
  assert.match(
    api.said().slice(before),
    /\/api\/runs\b/,
    'a list with no -n asks the whole store, not default (get.ts getList: wholeStore)',
  );
});

/** What a list of runs was asked for a page: its `limit` and its `continue`. */
type PageAsk = { limit: string | null; continue: string | null };

/**
 * A stand-in in front of the api, the lease naming it until the test ends, which cuts the api's runs list into pages of `rows` at most
 * and refuses 422 one asked for more than `fits`, as the api does a page past its answer bound; each page asked of it is kept.
 */
const pagedRuns = async (t: { onTestFinished: (done: () => Promise<void>) => void }, rows: number, fits: number) => {
  const asks: PageAsk[] = [];
  const paging = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', api.url);
    const headers = Object.fromEntries(
      Object.entries(req.headers).flatMap(([key, value]) =>
        typeof value === 'string' && (key === 'accept' || key === 'authorization') ? [[key, value]] : [],
      ),
    );
    const runs = url.pathname === '/api/runs';
    const at = runs ? Number(url.searchParams.get('continue')?.slice('at-'.length) ?? 0) : 0;
    const limit = Number(url.searchParams.get('limit') ?? LIST_PAGE.byDefault);
    if (runs) {
      asks.push({ limit: url.searchParams.get('limit'), continue: url.searchParams.get('continue') });
      url.searchParams.delete('limit');
      url.searchParams.delete('continue');
    }
    if (runs && limit > fits) {
      const details = { causes: [{ reason: 'AnswerTooLong', field: 'query.limit' }] };
      res.writeHead(422, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          kind: 'Status',
          apiVersion: 'nemia/v1',
          status: 'Failure',
          code: 422,
          reason: 'Invalid',
          message: 'Too long.',
          details,
        }),
      );
      return;
    }
    void fetch(url, { headers }).then(async (answered) => {
      const text = await answered.text();
      const list: unknown = runs && answered.ok ? JSON.parse(text) : undefined;
      const key = typeof list === 'object' && list !== null ? ('rows' in list ? 'rows' : 'items') : undefined;
      const held: unknown = key === undefined ? undefined : (list as Record<string, unknown>)[key];
      if (key === undefined || !Array.isArray(held)) {
        res.writeHead(answered.status, { 'content-type': answered.headers.get('content-type') ?? 'application/json' });
        res.end(text);
        return;
      }
      const to = at + Math.min(rows, limit);
      const next = to < held.length ? { continue: `at-${to}` } : {};
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ...(list as object), metadata: next, [key]: held.slice(at, to) }));
    });
  });
  await new Promise<void>((resolve) => paging.listen(0, '127.0.0.1', resolve));
  const address = paging.address();
  assert.ok(address !== null && typeof address === 'object');
  lease(`http://127.0.0.1:${address.port}`);
  t.onTestFinished(async () => {
    lease(api.url);
    paging.closeAllConnections();
    await new Promise((resolve) => paging.close(resolve));
  });
  return asks;
};

test('`nemia get runs` over a runs list answered in pages prints a line per run of every page, asking the most a page holds', async (t) => {
  const ROWS = 2;
  const asks = await pagedRuns(t, ROWS, LIST_PAGE.most);
  const listed = await nemia(['get', 'runs']);
  assert.equal(listed.code, 0, listed.err);
  for (const run of ['r-parity', 'r-after', 'r-held', 'r-parked', 'r-cancelled', 'r-working', 'r-merged', 'r-unread', 'r-asking'])
    assert.match(listed.out, new RegExp(`^${run} `, 'm'), `${run}'s line, whichever page it was on`);
  assert.equal(listed.out.match(/^NAME +STATUS/gm)?.length, 1, 'one table, its columns named once');
  assert.ok(asks.length > 2, `it read on past the first page: ${JSON.stringify(asks)}`);
  assert.deepEqual(
    asks.map((ask) => ask.limit),
    asks.map(() => String(LIST_PAGE.most)),
    'each page asked for the most a page holds',
  );
  assert.deepEqual(
    asks.map((ask) => ask.continue),
    [null, ...asks.slice(1).map((_, i) => `at-${(i + 1) * ROWS}`)],
    'each page after the first asked with the continue the page before answered',
  );
});

test('`nemia get runs -A -o json` and `-o yaml` list every run past the answer bound, asking a smaller page', async (t) => {
  const whole = await nemia(['get', 'runs', '-A', '-o', 'name']);
  assert.equal(whole.code, 0, whole.err);
  const asks = await pagedRuns(t, LIST_PAGE.most, 4);
  for (const output of ['json', 'yaml']) {
    asks.length = 0;
    const listed = await nemia(['get', 'runs', '-A', '-o', output]);
    assert.equal(listed.code, 0, listed.err);
    const { items } = (output === 'json' ? JSON.parse(listed.out) : parse(listed.out)) as { items: Array<{ metadata: { name: string } }> };
    assert.deepEqual(
      items.map((run) => `runs/${run.metadata.name}`),
      whole.out.trim().split('\n'),
      `every run once, in the list's order, with -o ${output}`,
    );
    const limits = asks.map((ask) => Number(ask.limit));
    assert.equal(limits[0], LIST_PAGE.most, 'the most a page holds is asked first');
    const fitted = asks.filter((ask) => Number(ask.limit) <= 4);
    assert.ok(fitted.length > 1, 'more than one page fitted');
    assert.deepEqual(
      limits.slice(-fitted.length),
      Array.from({ length: fitted.length }, () => limits.at(-1)),
      'the size that fitted is kept',
    );
  }
});

test('`nemia get runs` says what waits on you: a step blocked in its word, with `nemia decide <run>`; a hold with what lifts it', async () => {
  const listed = await nemia(['get', 'runs']);
  assert.equal(listed.code, 0, listed.err);
  const row = listed.out.split('\n').find((line) => line.startsWith('r-parity '));
  assert.ok(row, listed.out);
  assert.match(row, /review succeeded · BLOCKED/, "the blocked step in its word, in the run's status");
  assert.match(row, /waiting on you: review — nemia decide r-parity/, 'what waits on you, and the command that answers it');
  assert.match(listed.out, /^r-held .*held until r-parity succeeds.*nemia hold r-held --off/m, 'a hold, and what lifts it');
  assert.match(listed.out, /^r-after .*waiting on you: .*r-missing/m, 'a run waited on that never lands');
  const wide = await nemia(['get', 'runs', '-o', 'wide']);
  assert.match(wide.out, /^NAME .* WAITS +LABELS +STEPS$/m, 'wide, each step');
  assert.match(wide.out, /^r-parity .*build unverified · done.*; review succeeded · BLOCKED/m, 'each step in its word');
});

test('`nemia get runs` says the pause first, and after the runs a line per schedule and the daemon last', async () => {
  const listed = await nemia(['get', 'runs']);
  assert.equal(listed.code, 0, listed.err);
  const lines = listed.out.trimEnd().split('\n');
  assert.match(
    lines[0] ?? '',
    /^Paus.* by operator: a release; .*nemia resume/,
    'the pause, first (get-runs.ts runsPrinted: pausedLines leads the lines)',
  );
  assert.match(
    lines[1] ?? '',
    /^ {3}r-working's build is finishing/,
    'each task finishing under it (get-runs.ts runsPrinted: pausedLines names each)',
  );
  assert.ok(
    lines.indexOf(lines.find((l) => l.startsWith('NAME ')) ?? '') > 0,
    'the table after it (get-runs.ts runsPrinted: tableLines follows the pause)',
  );
  const scheduled = lines.findIndex((l) => /^scheduled {2}nightly\/tidy {2}0 3 \* \* \* {2}next .* {2}last none$/.test(l));
  assert.ok(scheduled > 0, `a line per schedule (get-runs.ts runsPrinted: scheduleLines): ${listed.out}`);
  assert.ok(
    lines.findIndex((l) => l.startsWith('r-')) < scheduled,
    'after the runs (get-runs.ts runsPrinted: scheduleLines follows the table)',
  );
  assert.match(lines.at(-1) ?? '', /^daemon: /, 'the daemon, last (get-runs.ts runsPrinted: around.daemon.line ends the lines)');
});

test('`nemia get runs` says again what it said before the table: how old where the branches stand is, a step asking, a run unread, a result', async () => {
  const listed = await nemia(['get', 'runs']);
  assert.equal(listed.code, 0, listed.err);
  const lines = listed.out.trimEnd().split('\n');
  const stood = lines.findIndex((l) => /^where branches stand: read \d+d\d+h ago$/.test(l));
  assert.ok(stood > 0, `how long ago the last pass read where the branches stand (get-runs.ts runsPrinted: branchesLine): ${listed.out}`);
  assert.ok(lines.findIndex((l) => l.startsWith('r-')) < stood, 'after the runs');
  assert.ok(stood < lines.findIndex((l) => l.startsWith('scheduled ')), 'before the schedules');
  assert.match(listed.out, /^r-merged .*result: wf\/r-merged\/build — nemia decide r-merged$/m, "a finished run's result branch");
  const wide = await nemia(['get', 'runs', '-o', 'wide']);
  assert.equal(wide.code, 0, wide.err);
  assert.match(wide.out, /^r-asking .*plan succeeded · BLOCKED · asks 2 questions$/m, 'a step notes the questions it asks');
  assert.match(wide.out, /^r-unread .*unreadable: .*build unreadable wf\/r-unread\/build$/m, "an unread run's steps off its record");
  assert.match(wide.out, /^r-working .*build .*· on v1\.2\.0, codex 0\.200\.0$/m, 'what the session of a step at work runs on');
});

test('`nemia get runs -l <selector> --show-labels -L <key>`: the runs a selector takes, with their labels column and a column of the key', async () => {
  const listed = await nemia(['get', 'runs', '-l', 'team=core', '--show-labels', '-L', 'team']);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /^NAME +STATUS +BRIEF +COST +NOTE +WAITS +LABELS +TEAM$/m);
  assert.match(listed.out, /^r-parity .*factory=default,team=core,workflow=no-such-workflow +core$/m, "the run's labels, and its team");
  assert.doesNotMatch(listed.out, /^r-held /m, 'a run the selector does not take is not listed: it reached the api');
  const none = await nemia(['get', 'runs', '-l', 'team=nope']);
  assert.equal(none.code, 0, none.err);
  assert.match(none.out, /no run matches -l team=nope/);
});

test("`nemia get cards` prints the server's table of the cards in play, then how to start one; --all keeps every card", async () => {
  const before = api.said().length;
  const listed = await nemia(['get', 'cards']);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /^NAME +TITLE +WORKFLOW +REPO +FACTORY +QUEUED +WAITS +STATE +RUNS$/m, "the server's columns");
  assert.match(listed.out, /^hold-the-reads .*waiting on you +r-parity$/m, "a started card's state beside its run");
  assert.doesNotMatch(
    listed.out,
    /^called-off /m,
    'its run was called off: out of the cards in play (get-cards.ts selectorOf: status.inPlay=true)',
  );
  assert.match(
    listed.out,
    /start one: nemia start <name> /,
    'a card named as a start takes it on this machine and on another alike, never by a path of this store',
  );
  assert.match(api.said().slice(before), /\/api\/cards\b/, 'it asked the cards list');
  const all = await nemia(['get', 'cards', '--all']);
  assert.match(
    all.out,
    /^called-off .*cancelled +r-cancelled$/m,
    'listed with --all, in its phase (get-cards.ts selectorOf: --all drops status.inPlay=true)',
  );
  const gone = await nemia(['get', 'cards', '-l', 'team=gone']);
  assert.match(
    gone.out,
    /1 whose run ended/,
    'a selector only ended cards match says how many, and how to list them (get-cards.ts inboxSaid, endedCount)',
  );
  assert.match(gone.out, /nemia get cards --all/);
});

test("`nemia get cards` asks one page: --search, --phase, --sort and --limit are the list's own, and the last line names the next page", async () => {
  const page = await nemia(['get', 'cards', '--all', '--sort', 'name', '--limit', '1']);
  assert.equal(page.code, 0, page.err);
  assert.match(
    page.out,
    /^cache-the-views /m,
    'by name the first card leads the page (get-cards.ts cardsPrinted: orderBy from INBOX_SORTS)',
  );
  assert.doesNotMatch(page.out, /^(called-off|hold-the-reads) /m, 'and the page holds no more than the limit');
  assert.match(
    page.out,
    /nemia get cards --all --sort name --limit 1 --continue \S+/,
    'a page with more says where the next one is, asked with the words this one was (get-cards.ts cardsPrinted: words, inboxSaid next)',
  );
  assert.equal(page.out.split('\n').filter((line) => /^[a-z-]+ +/.test(line) && !line.startsWith('NAME')).length >= 1, true);
  const found = await nemia(['get', 'cards', '--all', '--search', 'HOLD', '--phase', 'waiting']);
  assert.equal(found.code, 0, found.err);
  assert.match(
    found.out,
    /^hold-the-reads /m,
    'the words and the phase narrow the page (get-cards.ts cardsPrinted: search, status.phase in fieldSelector)',
  );
  assert.doesNotMatch(found.out, /^cache-the-views /m);
  const none = await nemia(['get', 'cards', '--search', 'no-such-words']);
  assert.match(none.out, /no card of the inbox matches/);
  const refused = await nemia(['get', 'cards', '--sort', 'sideways']);
  assert.notEqual(refused.code, 0, 'a sort of none of the three is refused (get.ts valueOption)');
});

test('`nemia get cards -l … -L <key>`: the cards either selector takes, each with a column of the key off its labels', async () => {
  const either = await nemia(['get', 'cards', '-l', 'team=core', '-l', 'team=docs', '-L', 'team']);
  assert.equal(either.code, 0, either.err);
  assert.match(
    either.out,
    /^cache-the-views .* core$/m,
    'one selector takes a card, its team its column (get-cards.ts cardsPrinted: labelSelector, how.columns)',
  );
  assert.match(either.out, /^tidy-the-docs .* docs$/m, 'and another takes another');
  assert.doesNotMatch(either.out, /^hold-the-reads /m, 'and neither takes a card with no labels');
});

test('`nemia get cards` refuses what is not its table: the flags of cards on runs, a card flag with -o json, and -o wide shows every column', async () => {
  const onRuns = await nemia(['get', 'runs', '--phase', 'done']);
  assert.equal(onRuns.code, 2, onRuns.err);
  assert.match(onRuns.err, /nemia get cards --phase/, 'get.ts refuseFlags: card-only flags name get cards');
  const asJson = await nemia(['get', 'cards', '--all', '-o', 'json']);
  assert.equal(asJson.code, 2, asJson.err);
  assert.match(asJson.err, /leave `-o json` out/, 'get.ts refuseFlags: a card flag narrows the table alone');
  const plain = await nemia(['get', 'cards']);
  const wide = await nemia(['get', 'cards', '-o', 'wide']);
  assert.equal(wide.code, 0, wide.err);
  const columnsOf = (out: string) => (out.split('\n')[0] ?? '').split(/ {2,}/);
  assert.deepEqual(
    columnsOf(wide.out).filter((column) => !columnsOf(plain.out).includes(column)),
    ['GATE', 'MODEL', 'LAST START', 'LABELS'],
    'get.ts askedOf: -o wide asks the columns of priority 1, which the plain table leaves out (get-cards.ts cardsPrinted: how)',
  );
});

test("`nemia record <run>` prints the run's record, its brief and each step body cut short, and, by --include, the lines kept beside it", async () => {
  const before = api.said().length;
  const raw = await nemia(['record', RUN, '--json']);
  assert.equal(raw.code, 0, raw.err);
  assert.equal(raw.err, '');
  const { record, ...beside } = JSON.parse(raw.out) as {
    record: { id: string; brief: string; stepsFiles?: string; workflow?: unknown; labels: object };
  };
  assert.deepEqual(beside, {}, 'no part beside the record, where none is asked');
  assert.equal(record.id, RUN);
  assert.equal(
    record.brief,
    '# Hold the reads to the old path\n\nAnd say why.…',
    'its brief as stored, heading kept, cut at 120 characters, marked',
  );
  assert.match(record.stepsFiles ?? '', /^[0-9a-f]{64}$/, 'its frozen steps named by their digest, which is all the record says of them');
  assert.equal(record.workflow, undefined, 'and none of their text');
  assert.deepEqual(record.labels, { team: 'core' });
  assert.match(api.said().slice(before), /\/api\/runs\/r-parity\/record\b/, 'it asked the record');
  const more = JSON.parse((await nemia(['record', RUN, '--include', 'record,lines', '--json'])).out) as object;
  assert.deepEqual(Object.keys(more), ['record', 'lines'], 'each part asked');
  const changed = await nemia(['record', RUN, '--include', 'changed', '--json']);
  assert.equal(changed.code, 0, changed.err);
  assert.deepEqual(JSON.parse(changed.out), { changed: { branches: [] } }, 'what it changed: no branch, for a run in a folder');
});

test("`nemia step <run> <step> [--try <n>]` prints a try's closeout a field a line: the latest by default, or the one named", async () => {
  for (const [argv, out, route] of [
    [['step', RUN, 'build'], 'try 2: done: Built it.\n\nartifacts:\n  NOTES.md\n', /\/api\/runs\/r-parity\/steps\/build\b/],
    [['step', RUN, 'build', '--try', '1'], 'try 1: done: A first cut.\n', /\/api\/runs\/r-parity\/steps\/build\b/],
    [['step', RUN, 'review'], 'try 1: blocked: Half reviewed.\nneeds: Which database?\n', /\/api\/runs\/r-parity\/steps\/review\b/],
  ] as const) {
    const before = api.said().length;
    const read = await nemia(argv);
    assert.equal(read.code, 0, read.err);
    assert.equal(read.out, out, argv.join(' '));
    assert.equal(read.err, '');
    assert.match(api.said().slice(before), route, 'it asked the api');
  }
});

test('`nemia step --fields <names> --json` answers a long field whole, left out where none is named; REFUSED without --json, which prints all', async () => {
  const outputOf = async (...more: string[]) => {
    const read = await nemia(['step', 'r-long', 'build', ...more, '--json']);
    assert.equal(read.code, 0, read.err);
    const { tries } = JSON.parse(read.out) as { tries: { closeout: { output: Record<string, unknown>; outputLeftOut?: string[] } }[] };
    return tries.at(-1)?.closeout;
  };
  assert.deepEqual((await outputOf())?.outputLeftOut, ['outline'], 'a long field is left out, and named');
  assert.equal((await outputOf('--fields', 'outline'))?.output.outline, LONG);
  assert.equal((await nemia(['step', 'r-long', 'build', '--fields', 'outline'])).code, 2);
});

test('each flag that narrows a read reaches the key it names, and `nemia step` lists the files a try handed on only where they are asked', async (t) => {
  const json = async (...argv: string[]) => {
    const read = await nemia([...argv, '--json']);
    assert.equal(read.code, 0, read.err);
    return JSON.parse(read.out) as { tries: { closeout: StepCloseout }[]; answer: unknown };
  };
  const counted = (await json('step', RUN, 'build', '--try', '2')).tries[0]?.closeout;
  assert.deepEqual([counted?.artifacts, counted?.artifactsLeftOut], [[], 1]);
  const narrowed = await json('step', RUN, 'build', '--try', '2', '--keys', 'tries.closeout.summary');
  assert.deepEqual(narrowed.answer, {
    tries: [{ try: 2, asked: { questions: 0, toDo: 0 }, closeout: { summary: 'Built it.', outputLeftOut: [], missing: [] } }],
  });
  const asked: string[] = [];
  const watching = http.createServer((req, res) => {
    asked.push(req.url ?? '');
    const { accept = '*/*', authorization = '' } = req.headers;
    void fetch(new URL(req.url ?? '/', api.url), { headers: { accept, authorization } }).then(async (answered) => {
      res.writeHead(answered.status, { 'content-type': answered.headers.get('content-type') ?? 'application/json' });
      res.end(await answered.text());
    });
  });
  await new Promise<void>((resolve) => watching.listen(0, '127.0.0.1', resolve));
  const address = watching.address();
  assert.ok(address !== null && typeof address === 'object');
  lease(`http://127.0.0.1:${address.port}`);
  t.onTestFinished(async () => {
    lease(api.url);
    watching.closeAllConnections();
    await new Promise((resolve) => watching.close(resolve));
  });
  await json('step', RUN, 'build', '--body-from', '3', '--body-limit', '7');
  await json('step', RUN, 'build', '--include', 'files', '--files-from', 'b.md', '--files-limit', '1');
  assert.equal((await nemia(['logs', RUN, 'build', '--tail', '5'])).code, 0);
  assert.equal((await nemia(['wait', '--dry-run', '--for', '1s'])).code, 0);
  const run = await nemia(['get', 'runs', RUN, '--keys', 'metadata.name', '-o', 'json']);
  assert.equal(run.code, 0, run.err);
  assert.deepEqual((JSON.parse(run.out) as { answer: unknown }).answer, { metadata: { name: RUN } });
  const included = await nemia(['get', 'factories', 'default', '--include', 'settings', '-o', 'json']);
  assert.equal(included.code, 0, included.err);
  assert.ok('settings' in (JSON.parse(included.out) as Factory).status);
  const settings = await nemia(['factory', 'settings', 'default', '--json']);
  assert.equal((JSON.parse(settings.out) as FactorySettings).factory, 'default', settings.err);
  for (const key of [
    /bodyFrom=3/,
    /bodyLimit=7/,
    /include=files\b.*filesFrom=b\.md&filesLimit=1/,
    /tail=5/,
    /dryRun=All/,
    /keys=metadata\.name/,
  ])
    assert.match(asked.join('\n'), key);
});

test('REFUSED: `nemia get --keys` on a list, on a kind that is no run and beside an -o that prints no keys, `--include` but on one factory, and `nemia wait` for no duration, exit 2', async () => {
  for (const argv of [
    ['get', 'runs', '--keys', 'status.phase'],
    ['get', 'cards', 'any', '--keys', 'spec'],
    ['get', 'runs', RUN, '--keys', 'status.phase', '-o', 'name'],
    ['get', 'runs', RUN, '--keys', 'status.phase', '-o', 'wide'],
    ['get', 'factories', '--include', 'settings'],
    ['get', 'runs', RUN, '--include', 'settings'],
    ['get', 'factories', 'default', '--include', 'other'],
    ['wait', '--dry-run', '--for', 'soon'],
  ])
    assert.equal((await nemia(argv)).code, 2, argv.join(' '));
});

/** A try's closeout with nothing but its outcome and summary, which each row of `CLOSEOUT_PRINTED` fills with what it holds. */
const bare: StepCloseout = {
  apiVersion: 'nemia/v1',
  outcome: 'done',
  summary: 'Built it.',
  body: null,
  needs: null,
  artifacts: [],
  values: [],
  refused: [],
  output: {},
  missing: [],
  replies: null,
  schema: {},
  tallies: [],
  questions: [],
  raw: {},
};

/**
 * What `closeoutPrinted` says of a decoded answer the seed above does not hold: each row a try as the api's Schema types it, a line each
 * of `said` holds, and each pair of `under` a line holding the first with the next line holding the second.
 */
const CLOSEOUT_PRINTED: readonly {
  what: string;
  read: Pick<StepTry, 'try' | 'closeout' | 'unreadable' | 'filesAnswered'>;
  said: readonly string[];
  under?: readonly (readonly [string, string])[];
  lines?: number;
}[] = [
  {
    what: 'each output field by its name and value, a string as it is and anything else as JSON',
    read: { try: 2, unreadable: null, closeout: { ...bare, output: { again: true, verdict: 'pass', findings: [{ file: 'a.ts' }] } } },
    said: ['output:', '  again: true', '  verdict: pass', '  findings: [{"file":"a.ts"}]'],
  },
  {
    what: 'a value it handed on by its name and value',
    read: {
      try: 2,
      unreadable: null,
      closeout: { ...bare, values: [{ name: 'pull request', value: 'https://example.test/pr/1', link: 'https://example.test/pr/1' }] },
    },
    said: ['values:', '  pull request: https://example.test/pr/1'],
  },
  {
    what: 'each file it handed on with its sentence under it, then its before: at the base, not paired, or a file it named, said there and not again',
    read: {
      try: 2,
      unreadable: null,
      closeout: {
        ...bare,
        artifacts: [
          {
            path: 'web/card.png',
            relativePath: 'web/card.png',
            says: 'The title wraps.',
            before: { path: 'web/card.png', from: 'base', url: '/b' },
          },
          { path: 'lone.png', relativePath: 'lone.png', before: { path: 'gone.png' } },
          { path: '/f/x-before.png', relativePath: 'x-before.png', says: 'As it was.', beforeOf: 'x-after.png' },
          { path: '/f/x-after.png', relativePath: 'x-after.png', before: { path: 'x-before.png', from: 'closeout', url: '/x' } },
        ],
      },
    },
    said: ['artifacts:'],
    under: [
      ['  web/card.png', '    The title wraps.'],
      ['    The title wraps.', "    before: web/card.png at the run's base"],
      ['  lone.png', '    before: gone.png (not paired)'],
      ['  /f/x-after.png', '    before: /f/x-before.png'],
      ['    before: /f/x-before.png', '      As it was.'],
    ],
    lines: 11,
  },
  {
    what: 'a file whose bytes are gone by its path and which it is',
    read: {
      try: 2,
      unreadable: null,
      closeout: {
        ...bare,
        artifacts: [
          { path: 'a.png', relativePath: 'a.png', state: 'removed', name: 'a.png', kind: 'image', size: 3 },
          { path: 'b.md', relativePath: 'b.md', state: 'lost', name: 'b.md', kind: 'text', size: null },
        ],
      },
    },
    said: ['artifacts:', '  a.png (removed)', '  b.md (lost)'],
  },
  {
    what: 'a before another file already has as not paired, and the before of a file that is itself a before under that one',
    read: {
      try: 2,
      unreadable: null,
      closeout: {
        ...bare,
        artifacts: [
          { path: 'c.png', relativePath: 'c.png', before: { path: 'b.png', from: 'closeout', url: '/b' } },
          { path: 'b.png', relativePath: 'b.png', says: 'The second cut.', before: { path: 'a.png' }, beforeOf: 'c.png' },
          { path: 'a.png', relativePath: 'a.png' },
          { path: 'd.png', relativePath: 'd.png', before: { path: 'b.png' } },
        ],
      },
    },
    said: ['artifacts:', '  a.png'],
    under: [
      ['  c.png', '    before: b.png'],
      ['      The second cut.', '      before: a.png (not paired)'],
      ['  d.png', '    before: b.png (not paired)'],
    ],
    lines: 10,
  },
  {
    what: "each reply to a finding, its answer on the finding's line and its why on the line under it",
    read: {
      try: 2,
      unreadable: null,
      closeout: {
        ...bare,
        replies: [
          { finding: 'the flag is unnamed', answer: "won't fix", why: 'the spec names it in the next card' },
          { finding: 'a test is missing', answer: 'fixed', why: 'added beside the printer' },
        ],
      },
    },
    said: ['replies:'],
    under: [
      ["won't fix: the flag is unnamed", 'the spec names it in the next card'],
      ['fixed: a test is missing', 'added beside the printer'],
    ],
  },
  {
    what: 'a try with no closeout yet says so in one line, naming the try and its step',
    read: { try: 3, closeout: null, unreadable: null },
    said: ['try 3', 'implement', 'no closeout yet'],
    lines: 1,
  },
  {
    what: 'a try whose closeout does not read says why in one line',
    read: { try: 1, closeout: null, unreadable: { error: 'Unexpected token } in JSON', raw: '{]' } },
    said: ['try 1', 'implement', 'Unexpected token } in JSON'],
    lines: 1,
  },
  {
    what: 'its body, after a blank line, where it says more than its summary',
    read: { try: 2, unreadable: null, closeout: { ...bare, body: 'Two names would do.' } },
    said: ['try 2: done: Built it.', 'Two names would do.'],
    lines: 3,
  },
  {
    what: 'a body that only repeats its summary, once',
    read: { try: 2, unreadable: null, closeout: { ...bare, body: 'Built it.' } },
    said: ['Built it.'],
    lines: 1,
  },
  {
    what: "its questions' titles on one line",
    read: {
      try: 2,
      unreadable: null,
      closeout: {
        ...bare,
        outcome: 'blocked',
        questions: [
          {
            field: 'questions',
            questions: [
              { title: 'Which flag name?', body: '', options: [], recommended: null, multiple: false },
              { title: 'Ship it behind a gate?', body: '', options: [], recommended: null, multiple: false },
            ],
          },
        ],
      },
    },
    said: ['Which flag name?', 'Ship it behind a gate?'],
  },
  {
    what: 'what it left out and what it was refused',
    read: { try: 2, unreadable: null, closeout: { ...bare, missing: ['verdict', 'findings'], refused: ['Bash(git push)'] } },
    said: ['verdict', 'findings', 'refused:', '  Bash(git push)'],
  },
  {
    what: 'each file answered at its gate with its answer and the words of a no, of a try with no closeout',
    read: {
      try: 1,
      unreadable: null,
      closeout: null,
      filesAnswered: [
        {
          at: '2026-12-27T18:48:00.000Z',
          actor: { kind: 'user', user: 'owner' },
          decided: { how: 'relayed', of: 'ann' },
          base: 'b',
          head: 'h',
          message: 'nearly',
          items: [
            { path: 'a.png', change: 'modified', content: '1', kind: 'image', before: '/b', after: '/a', answer: 'accept' },
            {
              path: 'b.md',
              change: 'added',
              content: '2',
              kind: 'text',
              before: null,
              after: '/a',
              answer: 'decline',
              message: 'too long',
            },
          ],
        },
      ],
    },
    said: [
      'no closeout yet',
      '2026-12-27T18:48:00.000Z',
      "on ann's word",
      'nearly',
      'accepted  modified  a.png',
      'declined  added  b.md: too long',
    ],
  },
];

for (const { what, read, said, under = [], lines } of CLOSEOUT_PRINTED) {
  test(`\`nemia step\` prints ${what}`, () => {
    const printed = closeoutPrinted(read, 'implement');
    for (const fact of said)
      assert.ok(
        printed.some((line) => line.includes(fact)),
        `a line holds ${fact}: ${printed.join('\n')}`,
      );
    for (const [line, next] of under) {
      const at = printed.findIndex((l) => l.includes(line));
      assert.ok(at >= 0, `a line holds ${line}: ${printed.join('\n')}`);
      assert.ok(printed[at + 1]?.includes(next), `the line under ${line} holds ${JSON.stringify(next)}: ${printed.join('\n')}`);
    }
    if (lines !== undefined) assert.equal(printed.length, lines, printed.join('\n'));
  });
}

/** A page of a check's output as the api's Schema types it: two lines of stdout of a check that ended, the whole stream. */
const page: CheckOutput = {
  try: 2,
  taskId: 'c-1',
  stream: 'stdout',
  running: false,
  partial: false,
  lines: [
    { n: 4, text: 'not ok 4 - parses' },
    { n: 9, text: 'FAIL 9' },
  ],
  total: 12,
};
const AGAIN = 'nemia check-output r s --try 2';

test('`nemia check-output` prints a page with no match as its lines are, and says nothing more where none is left', () => {
  assert.deepEqual(checkOutputPrinted(page, AGAIN), { stdout: ['not ok 4 - parses', 'FAIL 9'], stderr: [] });
});

test('`nemia check-output --match` prints each line after its number in the stream', () => {
  assert.deepEqual(checkOutputPrinted({ ...page, matched: 2 }, AGAIN).stdout, ['4:not ok 4 - parses', '9:FAIL 9']);
});

test('`nemia check-output` says on stderr the --from to read on from where lines are left, and that a check still runs', () => {
  const { stderr } = checkOutputPrinted({ ...page, running: true, next: 10 }, AGAIN);
  assert.ok(
    stderr.some((line) => line.includes(`${AGAIN} --from 10`)),
    stderr.join('\n'),
  );
  assert.equal(stderr.length, 2, stderr.join('\n'));
});

test('`nemia check-output` says on stderr the --before to read back from where lines are held before the page', () => {
  const { stderr } = checkOutputPrinted({ ...page, matched: 40, before: 4 }, AGAIN);
  assert.ok(
    stderr.some((line) => line.includes(`${AGAIN} --before 4`)),
    stderr.join('\n'),
  );
  assert.equal(stderr.length, 1, stderr.join('\n'));
});

test('`nemia check-output` asked no page prints the stream whole, reading on from each next in pages of the most', async (t) => {
  const asks: Array<{ from: string | null; limit: string | null }> = [];
  const LINES = CHECK_OUTPUT_PAGE.most * 2 + 7;
  const paging = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', api.url);
    if (!url.pathname.endsWith('/check/output')) {
      const headers = Object.fromEntries(
        Object.entries(req.headers).flatMap(([key, value]) =>
          typeof value === 'string' && (key === 'accept' || key === 'authorization') ? [[key, value]] : [],
        ),
      );
      void fetch(url, { headers }).then(async (answered) => {
        res.writeHead(answered.status, { 'content-type': answered.headers.get('content-type') ?? 'application/json' });
        res.end(await answered.text());
      });
      return;
    }
    const from = url.searchParams.get('from');
    const limit = url.searchParams.get('limit');
    asks.push({ from, limit });
    const start = Number(from ?? 1);
    const end = Math.min(LINES + 1, start + Number(limit ?? CHECK_OUTPUT_PAGE.byDefault));
    const lines = Array.from({ length: end - start }, (_, i) => ({ n: start + i, text: `line ${start + i}` }));
    const read = {
      try: 2,
      taskId: 'c-long',
      stream: 'stdout',
      running: false,
      partial: false,
      lines,
      total: LINES,
      ...(end <= LINES ? { next: end } : {}),
      ...(start > 1 ? { before: start } : {}),
    } satisfies CheckOutput;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(read));
  });
  await new Promise<void>((resolve) => paging.listen(0, '127.0.0.1', resolve));
  const address = paging.address();
  assert.ok(address !== null && typeof address === 'object');
  lease(`http://127.0.0.1:${address.port}`);
  t.onTestFinished(async () => {
    lease(api.url);
    paging.closeAllConnections();
    await new Promise((resolve) => paging.close(resolve));
  });
  const read = await nemia(['check-output', 'r-long', 'implement', '--try', '2']);
  assert.equal(read.code, 0, read.err);
  assert.deepEqual(
    read.out.split('\n').filter((line) => line !== ''),
    Array.from({ length: LINES }, (_, i) => `line ${i + 1}`),
    'every line printed once, in order',
  );
  assert.deepEqual(
    asks.map((ask) => ask.limit),
    asks.map(() => String(CHECK_OUTPUT_PAGE.most)),
    'each page asked for the most a page holds',
  );
  assert.deepEqual(
    asks.map((ask) => ask.from),
    [null, String(CHECK_OUTPUT_PAGE.most + 1), String(CHECK_OUTPUT_PAGE.most * 2 + 1)],
    'each page after the first read on from the next the page before answered',
  );
  assert.doesNotMatch(read.err, /--from|--before/);
});

/**
 * The lines the in-process `nemia get runs <run>` printed of each seeded run, between the pause and the standing line, before it was
 * deleted.
 */
const ONE_RUN: Readonly<Record<string, readonly string[]>> = {
  'r-parity': [
    'r-parity  Hold the reads to the old path',
    '   build          unverified · done      · try 2, fresh, on your word',
    '                  Built it.',
    '   review         succeeded · BLOCKED  ',
    '                  Half reviewed.',
    '   → waiting on you: review  —  nemia decide r-parity',
  ],
  'r-parked': [
    'r-parked  The run r-parked',
    '   build          pending              ',
    '   → held until a person lifts it (why: folded into an intake; by operator)  —  nemia hold r-parked --off lifts it',
  ],
  'r-working': ['r-working  The run r-working', '   build          starting               · on v1.2.0, codex 0.200.0'],
  'r-asking': [
    'r-asking  The run r-asking',
    '   plan           succeeded · BLOCKED    · asks 2 questions',
    '                  Half.',
    '   → waiting on you: plan  —  nemia decide r-asking',
  ],
  'r-held': [
    'r-held  The run r-held',
    '   build          pending              ',
    '   → held until r-parity succeeds (why: merge conflicts; by operator)  —  nemia hold r-held --off lifts it',
  ],
  'r-merged': [
    'r-merged  The run r-merged',
    '   build          unverified · done    wf/r-merged/build',
    '                  Built it.',
    '   → result: wf/r-merged/build  —  nemia decide r-merged',
  ],
  'r-after': [
    'r-after  The run r-after',
    '   build          waiting on r-missing (no such run) ',
    '   → waiting on you: The store has no run r-missing.  —  nemia decide r-after',
  ],
  'r-cancelled': ['r-cancelled  The run r-cancelled  (cancelled)', '   build          pending              '],
  'r-pruned': ['r-pruned  The run r-pruned  (pruned)', '   build          pending              '],
};

test("`nemia get runs <run>` prints the run off its object, its steps and what it asks, under this machine's context and a remote one", async () => {
  const away = await remote();
  for (const [context, env] of [
    ['local', ENV],
    ['remote', away],
  ] as const)
    for (const [run, lines] of Object.entries(ONE_RUN)) {
      const before = api.said().length;
      const listed = await nemia(['get', 'runs', run], env);
      assert.equal(listed.code, 0, `${context} ${run}: ${listed.err}`);
      const out = listed.out.split('\n');
      const head = out.indexOf(lines[0] ?? '');
      assert.ok(head > 0, `${context}: ${run}'s head line, after the pause:\n${listed.out}`);
      assert.deepEqual(out.slice(head, head + lines.length), lines, `${context}: ${run}'s lines`);
      assert.match(out[0] ?? '', /^Paus.* by operator: a release; .*nemia resume/, 'the pause, first');
      assert.match(out.at(-2) ?? '', /^daemon: /, 'the daemon, last');
      assert.match(api.said().slice(before), new RegExp(`/api/runs/${run}\\b`), 'it asked the run');
    }
  assert.equal(fs.existsSync(away.WF_ROOT ?? ''), false, "nothing read or made on the laptop's own store");
});

test('REFUSED: `nemia get runs <run>` beside -l, and -o with an output get does not print, exit 2 naming what to type, before anything is asked', async () => {
  const both = await nemia(['get', 'runs', RUN, '-l', 'team=core']);
  assert.equal(both.code, 2, both.err);
  assert.match(both.err, new RegExp(`nemia get runs ${RUN}\``));
  const odd = await nemia(['get', 'runs', '-o', 'table']);
  assert.equal(odd.code, 2, odd.err);
  assert.match(odd.err, /json, yaml, name or wide/, 'get.ts: outputOf names the outputs it prints');
});

test("REFUSED: an unknown run is the api's refusal, exit 2, naming the command that lists the runs", async () => {
  const shown = await nemia(['record', 'no-such-run']);
  assert.equal(shown.code, 2, shown.err);
  assert.match(shown.err, /no-such-run/);
  assert.match(shown.err, /nemia get runs/);
  assert.equal(shown.out, '');
});

test('REFUSED: a bare 404 — an api older than this nemia, that serves none of its reads — exits 2 naming `nemia service restart`', async (t) => {
  const old = http.createServer((_req, res) => {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('404 Not Found');
  });
  await new Promise<void>((resolve) => old.listen(0, '127.0.0.1', resolve));
  const address = old.address();
  assert.ok(address !== null && typeof address === 'object');
  lease(`http://127.0.0.1:${address.port}`);
  t.onTestFinished(async () => {
    lease(api.url);
    await new Promise((resolve) => old.close(resolve));
  });
  const listed = await nemia(['get', 'runs']);
  assert.equal(listed.code, 2, listed.err);
  assert.match(listed.err, /nemia service restart/);
  assert.equal(listed.out, '');
});

test('REFUSED: with no api serving the store and none started, each read exits 2 naming `nemia up`, never `--local`', async (t) => {
  lease(undefined);
  t.onTestFinished(() => lease(api.url));
  for (const argv of [
    ['record', RUN],
    ['step', RUN, 'build'],
    ['get', 'runs'],
    ['get', 'cards'],
  ]) {
    const read = await nemia(argv);
    assert.equal(read.code, 2, `${argv.join(' ')}: ${read.err}`);
    assert.match(read.err, /`nemia up`/, argv.join(' '));
    assert.doesNotMatch(read.err, /--local/, argv.join(' '));
    assert.equal(read.out, '', argv.join(' '));
  }
});

test('`nemia step --keys tries.closeout.output --fields <name>` prints how many questions the step asks beside it, and `nemia approve` of it with no answer is refused, exit 2, naming each and the answer to type', async () => {
  plantRun(
    root,
    'r-gated',
    JSON.stringify({
      id: 'r-gated',
      place: { kind: 'folder' },
      workspace: root,
      brief: 'The run r-gated',
      workflowDir: asker,
      stepsFiles: freezeFolder(root, asker),
      createdAt: at(300),
      gates: ['plan'],
      steps: { plan: { taskId: 't-gated' } },
    }),
  );
  settled('t-gated', { outcome: 'done', summary: 'Half.', needs: null, artifacts: [], open: [question('How?'), question('Where?')] }, 310);
  const read = await nemia(['step', 'r-gated', 'plan', '--keys', 'tries.closeout.output', '--fields', 'open', '--json']);
  assert.equal(read.code, 0, read.err);
  const { answer } = JSON.parse(read.out) as { answer: { tries: { asked: unknown }[] } };
  assert.deepEqual(answer.tries[0]?.asked, { questions: 2, toDo: 0 });
  const unheld = await nemia(['step', 'r-gated', 'plan', '--fields', 'questions', '--json']);
  assert.equal(unheld.code, 2, unheld.err);
  assert.match(unheld.err, /\bopen\b/, 'the field it holds');
  const approved = await nemia(['approve', 'r-gated', 'plan']);
  assert.equal(approved.code, 2, approved.err);
  for (const said of ['How?', 'Where?', 'nemia decide r-gated', '--answer']) assert.ok(approved.err.includes(said), approved.err);
});
