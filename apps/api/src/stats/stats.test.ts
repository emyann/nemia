/**
 * `GET /api/stats`: the flow numbers of every run in the store, whatever factory and repository the request is answered in, as the
 * package's `statsRun` answers them; kept to one factory or one repository by `ofFactory` and `ofRepo`, and refused with a 422 for a query
 * the package refuses.
 *
 * At shipped defaults: the api's own engine over a store this file seeds, the harness's fake `claude` (test/harness.ts) first on PATH.
 */
import { root } from '../../test/harness.ts';
import { keepSteps, plantMarker, plantRun, taskJournalWritten } from 'agent-orchestrator/testing';
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Schema } from 'effect';
import { statsRecorded, statsRun as flowNumbers } from 'agent-orchestrator';
import { Stats as StatsServed, StatsGroup, StatsIdle } from 'objects';
import { runWith } from '../../test/builtin-place.ts';
import type { Stats } from './stats.ts';
import { app, runtime } from '../app.ts';
import { Engine } from '../store.ts';

const e = await runtime.runPromise(Engine.useSync((engine) => engine));

/** A file written whole, by a rename over it: as a hand edit of a journal must be, since the engine reads one only past what it kept. */
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.new`, text);
  fs.renameSync(`${file}.new`, file);
};

/**
 * The journals `f` asks the engine for: a task it views, and each task a list answers, read or unreadable. What a request costs whether
 * or not the engine's reader reads their bytes again: it reads a journal only for what was appended since it last read it.
 */
async function journalsAsked<T>(f: () => Promise<T>) {
  const { view, list } = e;
  let asked = 0;
  Object.assign(e, {
    view: (taskId: string) => {
      asked++;
      return view(taskId);
    },
    list: (...args: unknown[]) =>
      Effect.map(Reflect.apply(list, e, args) as ReturnType<typeof list>, (listed) => {
        asked += listed.views.length + listed.unreadable.length;
        return listed;
      }),
  });
  try {
    return { value: await f(), asked };
  } finally {
    Object.assign(e, { view, list });
  }
}

const at = '2026-09-28T09:00:00.000Z';
const ended = '2026-09-28T10:00:00.000Z';
const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');

/** A task that ran an hour, signed off and was measured at `costUsd`, its end saying the skills its session loaded where given. */
const signedOff = (taskId: string, costUsd: number, skills?: string[]) =>
  taskJournalWritten(
    root,
    taskId,
    jsonl([
      { kind: 'filed', at, brief: 'Do it.', cwd: root, maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at, attempt: 1 },
      { kind: 'spawned', at, attempt: 1 },
      {
        kind: 'ended',
        at: ended,
        attempt: 1,
        sessionId: `ae/${taskId}/1`,
        observed: 'done',
        reason: 'harness',
        closeout: { outcome: 'done', summary: 'Did it.', needs: null, artifacts: [] },
        ...(skills ? { skills } : {}),
      },
      { kind: 'measured', at: ended, attempt: 1, usage: { costUsd } },
      { kind: 'settled', at: ended, outcome: 'succeeded' },
    ]),
  );

/** A finished run of one step on `repo`, in `factory` when one is named, its session's end saying the skills it loaded where given. */
function finished(id: string, repo: string, costUsd: number, factory?: string, skills?: string[]) {
  signedOff(`${id}-implement`, costUsd, skills);
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo,
      baseRef: 'abc',
      workspace: repo,
      branch: 'main',
      isolate: true,
      brief: `The brief of ${id}`,
      createdAt: at,
      workflowDir: path.join(repo, 'workflows', 'build'),
      stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.', harness: 'codex' }]),
      steps: { implement: { taskId: `${id}-implement` } },
      ...(factory ? { factory } : {}),
    }),
  );
}

finished('r-home', '/repos/home', 1);
finished('r-away', '/repos/away', 2, 'other', ['look', 'look']);
plantMarker(root, 'r-home', 'labels', JSON.stringify({ team: 'core' }));

/** A run of the review workflow on `/repos/home`, created at `createdAt`, its skill rendered as `text`: nothing of it ran. */
function reviewed(id: string, createdAt: string, text: string) {
  const hex = createHash('sha256').update(id).digest('hex');
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/repos/home',
      baseRef: 'abc',
      workspace: '/repos/home',
      branch: 'main',
      isolate: true,
      brief: `The brief of ${id}`,
      createdAt,
      workflowDir: '/repos/home/workflows/review',
      stepsFiles: keepSteps(root, [
        {
          name: 'review',
          after: [],
          body: 'You are Agora.\n\nReview it.',
          agent: { name: 'agora', keys: [], body: 'Review it.', given: {}, instructions: 'You are Agora.', skills: ['review-a-change'] },
        },
      ]),
      steps: {},
      agentFiles: { review: hex },
    }),
  );
  write(
    path.join(root, 'frozen', hex, 'nemia-agora', 'skills', 'review-a-change', 'SKILL.md'),
    `---\nname: review-a-change\ndescription: Review a change.\n---\n${text}\n`,
  );
}

reviewed('m-1', '2026-09-26T09:00:00.000Z', 'Read the diff.');
reviewed('m-2', '2026-09-27T09:00:00.000Z', 'Read the diff, then run the suite.');

const TALLY_DAY = '2026-09-24';

/** A run of a step that tallies its issues, in the factory `tallies`, its session signing `issues` on `TALLY_DAY`, or none. */
function tallied(id: string, issues?: object[]) {
  const day = (hour: number) => `${TALLY_DAY}T${String(hour).padStart(2, '0')}:00:00.000Z`;
  taskJournalWritten(
    root,
    `${id}-triage`,
    jsonl([
      { kind: 'filed', at: day(10), brief: 'Sort them.', cwd: root, maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at: day(10), attempt: 1 },
      { kind: 'spawned', at: day(10), attempt: 1 },
      {
        kind: 'ended',
        at: day(11),
        attempt: 1,
        sessionId: `ae/${id}-triage/1`,
        observed: 'done',
        reason: 'harness',
        closeout: { outcome: 'done', summary: 'Sorted.', needs: null, artifacts: [], ...(issues ? { issues } : {}) },
      },
      { kind: 'settled', at: day(11), outcome: 'succeeded' },
    ]),
  );
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/repos/triage',
      baseRef: 'abc',
      workspace: '/repos/triage',
      branch: 'main',
      isolate: true,
      brief: `The brief of ${id}`,
      createdAt: day(9),
      workflowDir: '/repos/triage/workflows/triage',
      stepsFiles: keepSteps(root, [{ name: 'triage', after: [], body: 'Sort them.', harness: 'codex', tally: ['issues', 'issues.open'] }]),
      steps: { triage: { taskId: `${id}-triage` } },
      factory: 'tallies',
    }),
  );
}

tallied('t-signed', [{ open: true }, { open: false }, { open: true }]);
tallied('t-unsigned');

const TOPIC_DAY = '2026-09-20';

/** A run of the step `note` in the factory `tallies`, on `TOPIC_DAY`, counting each topic its closeout names (`topics.name=*`). */
function topical(id: string, topics: object[]) {
  const hour = (h: number) => `${TOPIC_DAY}T${String(h).padStart(2, '0')}:00:00.000Z`;
  taskJournalWritten(
    root,
    `${id}-note`,
    jsonl([
      { kind: 'filed', at: hour(10), brief: 'Note them.', cwd: root, maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at: hour(10), attempt: 1 },
      { kind: 'spawned', at: hour(10), attempt: 1 },
      {
        kind: 'ended',
        at: hour(11),
        attempt: 1,
        sessionId: `ae/${id}-note/1`,
        observed: 'done',
        reason: 'harness',
        closeout: { outcome: 'done', summary: 'Noted.', needs: null, artifacts: [], topics },
      },
      { kind: 'settled', at: hour(11), outcome: 'succeeded' },
    ]),
  );
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/repos/triage',
      baseRef: 'abc',
      workspace: '/repos/triage',
      branch: 'main',
      isolate: true,
      brief: `The brief of ${id}`,
      createdAt: hour(9),
      workflowDir: '/repos/triage/workflows/notes',
      stepsFiles: keepSteps(root, [{ name: 'note', after: [], body: 'Note them.', harness: 'codex', tally: ['topics.name=*'] }]),
      steps: { note: { taskId: `${id}-note` } },
      factory: 'tallies',
    }),
  );
}

topical('t-topics', Array.from({ length: 12 }, (_, i) => Array.from({ length: i + 1 }, () => ({ name: `topic-${i + 1}` }))).flat());

const MEMORY_DAY = '2026-09-30';

/**
 * A finished run of one step in the factory `memory` on `MEMORY_DAY`, its try's row holding `memory` as written: a row written before
 * v1.92.0 holds no `inUsePeakBytes`, so the row is rewritten in place as that version left it.
 */
function remembered(id: string, memory: object) {
  const hour = (h: number) => `${MEMORY_DAY}T${String(h).padStart(2, '0')}:00:00.000Z`;
  taskJournalWritten(
    root,
    `${id}-implement`,
    jsonl([
      { kind: 'filed', at: hour(10), brief: 'Do it.', cwd: root, maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at: hour(10), attempt: 1 },
      { kind: 'spawned', at: hour(10), attempt: 1 },
      {
        kind: 'ended',
        at: hour(11),
        attempt: 1,
        sessionId: `ae/${id}-implement/1`,
        observed: 'done',
        reason: 'harness',
        closeout: { outcome: 'done', summary: 'Did it.', needs: null, artifacts: [] },
      },
      { kind: 'settled', at: hour(11), outcome: 'succeeded' },
    ]),
  );
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/repos/memory',
      baseRef: 'abc',
      workspace: '/repos/memory',
      branch: 'main',
      isolate: true,
      brief: `The brief of ${id}`,
      createdAt: hour(9),
      workflowDir: '/repos/memory/build',
      stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.', harness: 'codex' }]),
      steps: { implement: { taskId: `${id}-implement` } },
      factory: 'memory',
    }),
  );
  return () => {
    const db = new DatabaseSync(path.join(root, 'db', 'state.db'));
    try {
      db.prepare("UPDATE tries SET doc = json_set(doc, '$.memory', json(?)) WHERE run = ?").run(JSON.stringify(memory), id);
    } finally {
      db.close();
    }
  };
}

const GI = 1024 ** 3;
const memoryRows = [
  remembered('r-before-in-use', { peakBytes: 2 * GI, askedBytes: GI }),
  remembered('r-in-use', { peakBytes: 3 * GI, inUsePeakBytes: 2 * GI, askedBytes: GI }),
];

await runWith(e, statsRecorded());

for (const rewritten of memoryRows) rewritten();

const asked = async (query: string) => {
  const res = await app.request(`/api/stats${query}`);
  return { status: res.status, body: (await res.json()) as Stats & { message?: string; reason?: string } };
};

describe('GET /api/stats: what it counts over a store of several factories, null never 0, the change marks and the tallies, and the keys it refuses', () => {
  test('GET /api/stats counts every run in the store, of every factory and repository, as the package counts them', async () => {
    const { status, body } = await asked('?from=2026-09-28&to=2026-09-28&by=factory');
    assert.equal(status, 200, body.message);
    assert.deepEqual(
      body.groups.map((g) => [g.key, g.total.tries, g.steps[0]?.costUsd]),
      [
        ['default', 1, 1],
        ['memory', 0, undefined],
        ['other', 1, 2],
        ['tallies', 0, undefined],
      ],
      'a run of another factory, on a repository the api does not serve, is counted; one with no try that day is a group of none',
    );
    assert.deepEqual(body, await runWith(e, flowNumbers({ from: '2026-09-28', to: '2026-09-28', by: 'factory' })));
  });
  test('GET /api/stats answers the calls refused per try as null, never 0, where no end says them, and a measured 0 where one does', async () => {
    const { body } = await asked('?from=2026-09-28&to=2026-09-28&ofFactory=default');
    assert.equal(body.all.total.tries, 1, 'one try ended, its end saying neither its skills nor its denials');
    assert.equal(body.all.total.deniedPerTry, null);
    assert.equal(body.all.days[0].deniedPerTry, null);
    assert.deepEqual([body.all.steps[0].deniedCalls, body.all.steps[0].deniedTries, body.all.steps[0].denials], [null, 0, []]);
    const other = await asked('?from=2026-09-28&to=2026-09-28&ofFactory=other');
    assert.equal(
      other.body.all.total.deniedPerTry,
      0,
      'an end that says its skills and no denials was denied none, as the runtime reads it',
    );
  });
  test('GET /api/stats answers the skills loaded per try as null, never 0, where no end says them, and counts each where one does', async () => {
    const { body } = await asked('?from=2026-09-28&to=2026-09-28&ofFactory=default');
    assert.equal(body.all.total.tries, 1);
    assert.equal(body.all.total.skillsPerTry, null);
    assert.equal(body.all.days[0].skillsPerTry, null);
    assert.deepEqual([body.all.steps[0].skillLoads, body.all.steps[0].skillTries, body.all.steps[0].skills], [null, 0, []]);
    const other = await asked('?from=2026-09-28&to=2026-09-28&ofFactory=other');
    assert.equal(other.body.all.total.skillsPerTry, 2);
    const { skillLoads, skillTries, skills } = other.body.all.steps[0];
    assert.deepEqual(
      { skillLoads, skillTries, skills },
      {
        skillLoads: 2,
        skillTries: 1,
        skills: [{ skill: 'look', count: 2, tries: 1, offered: null, listed: null, perTurn: null, touched: null, loadedWhenTouched: null }],
      },
    );
  });
  test('GET /api/stats keeps one factory with ofFactory and one repository with ofRepo, compared as strings', async () => {
    const other = await asked('?ofFactory=other');
    assert.deepEqual([other.body.all.total.tries, other.body.filters], [1, { factory: 'other' }]);
    const home = await asked(`?ofRepo=${encodeURIComponent('/repos/home')}`);
    assert.deepEqual([home.body.all.total.tries, home.body.filters], [1, { repo: '/repos/home' }]);
    const none = await asked(`?ofRepo=${encodeURIComponent('/repos/home/')}`);
    assert.equal(none.body.all.total.tries, 0, 'a path is not resolved: /repos/home/ is not /repos/home');
  });
  test('GET /api/stats answers the change marks as the package does: a rendered skill that differs from the run before', async () => {
    const { status, body } = await asked('?workflow=review');
    assert.equal(status, 200, body.message);
    assert.deepEqual(
      body.all.marks.map((m) => [m.day, m.run, m.kind, m.name, m.since]),
      [['2026-09-27', 'm-2', 'skill', 'review-a-change', 'm-1']],
    );
    assert.deepEqual(body, await runWith(e, flowNumbers({ workflow: 'review' })));
  });
  test('GET /api/stats answers each tally a step froze, per day and over the range, as null — never 0 — where no closeout measured it', async () => {
    const { status, body } = await asked(`?ofFactory=tallies&from=2026-09-23&to=${TALLY_DAY}`);
    assert.equal(status, 200, body.message);
    assert.deepEqual(body.all.tallies, [
      {
        step: 'triage',
        tally: 'issues',
        total: { sum: 3, tries: 1, runs: 1 },
        days: [
          { day: '2026-09-23', sum: null, tries: 0, runs: 0 },
          { day: TALLY_DAY, sum: 3, tries: 1, runs: 1 },
        ],
      },
      {
        step: 'triage',
        tally: 'issues.open',
        total: { sum: 2, tries: 1, runs: 1 },
        days: [
          { day: '2026-09-23', sum: null, tries: 0, runs: 0 },
          { day: TALLY_DAY, sum: 2, tries: 1, runs: 1 },
        ],
      },
    ]);
    assert.equal(body.all.total.tries, 2, 'the run whose closeout signed no issues is a try, and measured no tally');
    const none = await asked('?ofFactory=other');
    assert.deepEqual(none.body.all.tallies, [], 'a step that declares no tally has no row');
  });
  test('GET /api/stats keeps the 10 most counted values of a tally key by default, and says how many it left out and their sum', async () => {
    const { status, body } = await asked(`?ofFactory=tallies&from=${TOPIC_DAY}&to=${TOPIC_DAY}`);
    assert.equal(status, 200, body.message);
    assert.equal(body.tally, null);
    assert.deepEqual(
      body.all.tallies.map((row) => [row.step, row.tally, row.total.sum]),
      Array.from({ length: 10 }, (_, i) => ['note', `topics.name=topic-${i + 3}`, i + 3]),
    );
    assert.deepEqual(body.all.talliesLeft, [{ step: 'note', key: 'topics.name', values: 2, sum: 3 }]);
  });
  test('GET /api/stats answers a tally key asked whole with every value of it, and none left out', async () => {
    const { status, body } = await asked(`?ofFactory=tallies&from=${TOPIC_DAY}&to=${TOPIC_DAY}&by=workflow&tally=topics.name`);
    assert.equal(status, 200, body.message);
    assert.equal(body.tally, 'topics.name');
    for (const group of [body.all, ...body.groups.filter((g) => g.key === 'notes')]) {
      assert.equal(group.tallies.length, 12);
      assert.deepEqual(group.talliesLeft, []);
    }
    assert.equal((await asked('?tally=')).status, 422, 'an empty tally key is refused');
  });
  test('GET /api/stats refuses a key to go by it does not know, and a day that is not one, with a 422 naming what it takes', async () => {
    const colour = await asked('?by=colour');
    assert.deepEqual([colour.status, colour.body.reason], [422, 'Invalid']);
    const day = await asked('?from=2026-13-40');
    assert.equal(day.status, 422);
    assert.equal(day.body.reason, 'Invalid');
  });
});

describe('GET /api/stats?view=: one view for each tab, against the same number of days before the range', () => {
  const VIEWS = ['headline', 'overview', 'factories', 'steps', 'agents', 'skills', 'checks'] as const;
  const viewAsked = async (view: string, more = '') => {
    const res = await app.request(`/api/stats?view=${view}&from=2026-09-28&to=2026-09-28${more}`);
    return {
      status: res.status,
      body: (await res.json()) as {
        view: string;
        message?: string;
        before?: unknown;
        insights?: unknown;
        factory?: { workflows: number; agents: number } | null;
      },
    };
  };
  test('each view answers as itself, with no tallies, and the tabs compare with the days before', async () => {
    for (const view of VIEWS) {
      const { status, body } = await viewAsked(view);
      assert.equal(status, 200, body.message);
      assert.equal(body.view, view);
      assert.equal('tallies' in body || 'all' in body, false, `${view} carries none of the whole read`);
      if (view !== 'headline') assert.deepEqual(body.before, { from: '2026-09-27', to: '2026-09-27' }, view);
    }
  });
  test('the factories view carries the machine and no one factory', async () => {
    const { status, body } = await viewAsked('factories');
    assert.equal(status, 200, body.message);
    const answer = body as typeof body & { machine?: unknown; factory?: unknown };
    assert.equal(typeof answer.machine, 'object');
    assert.equal('factory' in answer, false);
  });
  test('the whole read is the default view, and says so', async () => {
    assert.equal((await asked('?from=2026-09-28&to=2026-09-28')).body.view, 'all');
  });
  test("the overview of one factory counts its workflows and agents as the factory's lists do", async () => {
    const { status, body } = await viewAsked('overview', '&ofFactory=default');
    assert.equal(status, 200, body.message);
    const count = async (kind: string) =>
      ((await (await app.request(`/api/namespaces/default/${kind}`)).json()) as { items: unknown[] }).items.length;
    assert.deepEqual(body.factory, { workflows: await count('workflows'), agents: await count('agents') });
    assert.equal((await viewAsked('overview')).body.factory, null, 'with no factory there is none to count');
    assert.ok(Array.isArray(body.insights), 'the overview answers its Insights');
  });
  test('a view with a key to go by or a tally key, and a view that is none, are refused: a 422 naming what to drop, and a 400 for a view that is none', async () => {
    assert.equal((await viewAsked('steps', '&by=agent')).status, 422);
    assert.equal((await viewAsked('skills', '&tally=x')).status, 422);
    assert.equal((await viewAsked('nope')).status, 400, 'a view that is none fails the closed list the query declares');
  });
});

test('GET /api/stats?selector= keeps the facts of the runs one of its selectors takes by their labels, and a malformed one is a 422', async () => {
  const day = '?from=2026-09-28&to=2026-09-28';
  const tries = async (query: string) => {
    const { status, body } = await asked(`${day}${query}`);
    assert.equal(status, 200, body.message);
    return body.all.total.tries;
  };
  assert.equal(await tries('&selector=team%3Dcore'), 1, 'the try of r-home, labelled team=core by a person');
  assert.equal(await tries('&selector=factory%3Dother'), 1, 'a closed key selects as a person key does');
  assert.equal(await tries('&selector=team%3Dcore&selector=factory%3Dother'), 2, 'two selectors are either');
  assert.equal(await tries('&selector=team%3Dinfra'), 0, 'and none where it takes no run');
  const refused = await asked(`${day}&selector=No%2Fpe%3Dx`);
  assert.equal(refused.status, 422);
  assert.equal(refused.body.reason, 'Invalid');
});

test('GET /api/stats?labelSelector= keeps the facts as the former key does, given again for another, beside it or alone', async () => {
  const day = '?from=2026-09-28&to=2026-09-28';
  const tries = async (query: string) => {
    const { status, body } = await asked(`${day}${query}`);
    assert.equal(status, 200, body.message);
    return body.all.total.tries;
  };
  assert.equal(await tries('&labelSelector=team%3Dcore'), 1, 'the try of r-home, labelled team=core by a person');
  assert.equal(await tries('&labelSelector=team%3Dcore&labelSelector=factory%3Dother'), 2, 'two label queries are either');
  assert.equal(await tries('&labelSelector=team%3Dcore&selector=factory%3Dother'), 2, 'and either beside the former key');
  assert.equal(await tries('&labelSelector=team%3Dinfra'), 0, 'and none where it takes no run');
  const refused = await asked(`${day}&labelSelector=No%2Fpe%3Dx`);
  assert.equal(refused.status, 422);
  assert.equal(refused.body.reason, 'Invalid');
});

test('GET /api/stats opens no journal: a label put on a run sends no read to a journal', async () => {
  const first = await asked('');
  const again = await journalsAsked(() => asked(''));
  assert.equal(again.asked, 0, 'the rows answered every run');
  assert.deepEqual(again.value, first);
  plantMarker(root, 'r-home', 'labels', JSON.stringify({ team: 'infra' }));
  const labelled = await journalsAsked(() => asked('?from=2026-09-28&to=2026-09-28&selector=team%3Dinfra'));
  assert.equal(labelled.asked, 0, 'a label is read where it lives');
  assert.equal(labelled.value.body.all.total.tries, 1, 'the run is taken by the label it was given after its rows were written');
});

test("GET /api/stats answers a long-lived session's memory off its rows, in the whole read and the steps view, and opens no journal", async () => {
  await asked('');
  const db = new DatabaseSync(path.join(root, 'db', 'state.db'));
  try {
    db.exec(
      `INSERT INTO session_attempts (task, filed_at, attempt, kind, name, factory, ended, day, asked_bytes, peak_bytes, in_use_peak_bytes) VALUES
        ('watch-1', '${at}', 1, 'program', 'watch', 'mill', 1, '2026-09-28', 100, 90, 50),
        ('watch-1', '${at}', 2, 'program', 'watch', 'mill', 0, NULL, 100, NULL, NULL)`,
    );
  } finally {
    db.close();
  }
  for (const view of ['all', 'steps']) {
    const { value, asked: journals } = await journalsAsked(async () =>
      app.request(`/api/stats?view=${view}&from=2026-09-28&to=2026-09-28&ofFactory=mill`),
    );
    assert.equal(value.status, 200);
    const answer = Schema.decodeUnknownSync(StatsServed)(await value.json());
    assert.deepEqual(
      'sessions' in answer ? answer.sessions.map((s) => [s.kind, s.name, s.factory, s.memory.tries, s.memory.inUse.maxBytes]) : view,
      [['program', 'watch', 'mill', 1, 50]],
    );
    assert.equal(journals, 0, view);
  }
});

describe('GET /api/stats?view=idle: how long each factory, and all of them together, sat idle and why', () => {
  const HOUR = 3_600_000;
  beforeAll(async () => {
    await asked('');
    const db = new DatabaseSync(path.join(root, 'db', 'state.db'));
    const put = db.prepare('INSERT INTO activity_spans (factory, from_ms, to_ms, seen_ms, state, idle_since_ms) VALUES (?, ?, ?, ?, ?, ?)');
    const span = (day: string, factory: string, from: number, to: number, state: string) => {
      const at = (hour: number) => Date.parse(`${day}T00:00:00.000Z`) + hour * HOUR;
      put.run(factory, at(from), at(to), at(to), state, state === 'busy' ? null : at(from));
    };
    try {
      span('2026-08-10', 'quay', 8, 9, 'busy');
      span('2026-08-10', 'quay', 9, 10, 'outside');
      span('2026-08-10', 'quay', 10, 11, 'busy');
      span('2026-08-11', 'quay', 8, 10, 'busy');
      span('2026-08-11', 'quay', 10, 12, 'person');
      span('2026-08-11', 'loom', 8, 9, 'empty');
      span('2026-08-11', 'loom', 9, 11, 'busy');
      span('2026-08-11', 'loom', 11, 12, 'empty');
      span('2026-08-11', '', 8, 11, 'busy');
      span('2026-08-11', '', 11, 12, 'person');
    } finally {
      db.close();
    }
  });
  const idleOn = async (day: string, more = '') => {
    const { value, asked: journals } = await journalsAsked(async () => app.request(`/api/stats?view=idle&from=${day}&to=${day}${more}`));
    assert.equal(value.status, 200);
    assert.equal(journals, 0, 'no journal is opened');
    return Schema.decodeUnknownSync(StatsIdle)(await value.json());
  };
  const factoryOf = (answer: StatsIdle, name: string) => answer.factories.find((f) => f.factory === name)?.range;
  test('a factory whose only run waited an hour outside reads one hour idle, all of it outside', async () => {
    const range = factoryOf(await idleOn('2026-08-10'), 'quay');
    assert.deepEqual(range, {
      measuredMs: 3 * HOUR,
      idleMs: HOUR,
      share: 1 / 3,
      emptyMs: 0,
      personMs: 0,
      outsideMs: HOUR,
      heldMs: 0,
    });
  });
  test('two factories at work at different times: together they were idle less than either', async () => {
    const answer = await idleOn('2026-08-11');
    assert.deepEqual(
      [answer.total.range.idleMs, factoryOf(answer, 'quay')?.idleMs, factoryOf(answer, 'loom')?.idleMs],
      [HOUR, 2 * HOUR, 2 * HOUR],
    );
  });
  test('ofFactory keeps one factory', async () => {
    assert.deepEqual(
      (await idleOn('2026-08-11', '&ofFactory=loom')).factories.map((f) => f.factory),
      ['loom'],
    );
  });
  test('a day before anything was measured answers no share, never 0', async () => {
    assert.equal((await idleOn('2026-08-01')).total.range.share, null);
  });
  test('REFUSED: a filter that no idle time is of is a 422 naming it', async () => {
    const res = await app.request('/api/stats?view=idle&agent=grace');
    const body = (await res.json()) as { reason: string; details?: { causes?: { field: string }[] } };
    assert.deepEqual([res.status, body.reason], [422, 'Invalid']);
    assert.match(JSON.stringify(body.details?.causes), /agent/);
  });
});

describe('GET /api/stats over a session recorded before the in-use figure, and one after', () => {
  const read = async (query: string) => {
    const res = await app.request(`/api/stats?from=${MEMORY_DAY}&to=${MEMORY_DAY}&ofFactory=memory${query}`);
    const body: unknown = await res.json();
    return { status: res.status, body };
  };
  const inUseOf = (group: unknown) => Schema.decodeUnknownSync(StatsGroup)(group).memory?.map((m) => [m.step, m.tries, m.inUse]);
  const ONE_MEASURED = [['implement', 2, { measured: 1, medianBytes: 2 * GI, p90Bytes: 2 * GI, maxBytes: 2 * GI, aboveAsked: 1 }]];
  test('the whole read answers 200, as the served schema decodes it, the earlier session counted as not measured in use', async () => {
    const { status, body } = await read('');
    assert.equal(status, 200, JSON.stringify(body));
    const answer = Schema.decodeUnknownSync(StatsServed)(body);
    assert.equal(answer.view, 'all');
    assert.deepEqual(inUseOf((answer as { all: unknown }).all), ONE_MEASURED);
  });
  test('the whole read by workflow answers 200, each group decoded as the served schema reads it', async () => {
    const { status, body } = await read('&by=workflow');
    assert.equal(status, 200, JSON.stringify(body));
    const answer = Schema.decodeUnknownSync(StatsServed)(body) as { groups: readonly { key: string }[] };
    assert.deepEqual(
      answer.groups.map((g) => [g.key, inUseOf(g)]),
      [['build', ONE_MEASURED]],
    );
  });
});
