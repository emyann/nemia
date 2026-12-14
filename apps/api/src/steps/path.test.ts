/**
 * A step's task's path through the runtime's lifecycle over HTTP: GET /api/runs/:id/steps/:step?include=path, the current try's by
 * default and
 * an earlier try's by number, held to the journal this file seeds.
 *
 * At shipped defaults: the api's own engine over the harness's store (`root`), which this file seeds, and its fake `claude` first on PATH.
 * The path is read off the journal alone, so no harness is asked.
 */
import { root } from '../../test/harness.ts';
import { keepSteps, plantRun, taskJournalWritten } from 'agent-orchestrator/testing';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import path from 'node:path';
import { lifecycleGraph } from 'agent-orchestrator';
import { app } from '../app.ts';
import { LIFECYCLE_STATES, type StepPath } from 'objects';

const T0 = Date.parse('2026-09-29T08:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');
const journal = (taskId: string, events: object[]) => taskJournalWritten(root, taskId, jsonl(events));

const filed = (extra: object = {}) => ({ kind: 'filed', at: at(0), brief: 'Do it.', cwd: root, harness: 'codex', ...extra });
/** One attempt of turn `n` of a task, from its intent to its signed end at seconds `s` on. */
const turn = (n: number, s: number) => [
  { kind: 'starting', at: at(s), attempt: n },
  { kind: 'spawned', at: at(s + 1), attempt: n },
  {
    kind: 'ended',
    at: at(s + 2),
    attempt: n,
    sessionId: `ae/t/${n}`,
    nativeId: `native-${n}`,
    observed: 'done',
    reason: 'harness',
    closeout: { outcome: 'done', summary: 'Did it.', needs: null, artifacts: [] },
  },
];

const PLAIN = [{ name: 'implement', after: [], body: 'Implement it.', harness: 'codex' }];
const writeRun = (id: string, steps: Record<string, object>) =>
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: root,
      baseRef: 'main',
      workspace: root,
      branch: 'main',
      isolate: false,
      brief: `The brief of ${id}`,
      createdAt: at(0),
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, PLAIN),
      steps,
    }),
  );

journal('r-retried-1', [filed(), ...turn(1, 1), { kind: 'settled', at: at(4), outcome: 'failed' }]);
journal('r-retried-2', [filed(), { kind: 'starting', at: at(10), attempt: 1 }, { kind: 'spawned', at: at(11), attempt: 1 }]);
writeRun('r-retried', { implement: { taskId: 'r-retried-2', tries: [{ taskId: 'r-retried-1', cause: 'retries' }] } });

journal('r-held-1', [
  filed({ holdOpen: true }),
  ...turn(1, 1),
  { kind: 'input', at: at(5), text: 'Once more.' },
  ...turn(2, 6),
  { kind: 'input', at: at(10), text: 'And again.' },
  { kind: 'starting', at: at(11), attempt: 3 },
]);
writeRun('r-held', {
  implement: {
    taskId: 'r-held-1',
    tries: [
      { taskId: 'r-held-1', cause: 'continue' },
      { taskId: 'r-held-1', cause: 'recheck' },
      { taskId: 'r-held-1', cause: 'continue' },
    ],
  },
});

writeRun('r-unfiled', {});

journal('r-spoiled-1', [filed(), { kind: 'measured', at: at(1), attempt: 1, usage: { responses: 'three' } }]);
writeRun('r-spoiled', { implement: { taskId: 'r-spoiled-1' } });

const get = async (url: string) => {
  const res = await app.request(url);
  const answered = (await res.json()) as { path?: StepPath; message?: string };
  return {
    status: res.status,
    body: (res.status === 200 ? answered.path : answered) as StepPath & {
      message?: string;
      reason?: string;
      details?: { causes?: unknown[]; kind?: string; name?: string };
    },
  };
};
const words = (p: StepPath) => p.path.map((s) => `${s.state} <- ${s.event}`);

describe('REFUSED: a path asked of a try that is not a whole number or not yet, a run or a step there is not, a journal that does not read', () => {
  test('REFUSED: a try that is not a whole number from 1 is 400, and one past the current is 404', async () => {
    for (const asked of ['x', '0', '1.5', '-1', '01']) {
      const { status, body } = await get(`/api/runs/r-retried/steps/implement?include=path&try=${asked}`);
      assert.equal(status, 400, asked);
      assert.equal(body.reason, 'BadRequest', asked);
      assert.deepEqual(body.details?.causes, [{ reason: 'FieldValueInvalid', field: 'query.try' }], asked);
    }
    const { status, body } = await get('/api/runs/r-retried/steps/implement?include=path&try=3');
    assert.equal(status, 404);
    assert.equal(body.reason, 'NotFound');
    assert.deepEqual(body.details?.causes, [{ reason: 'FieldValueNotFound', field: 'query.try' }]);
    assert.deepEqual([body.details?.kind, body.details?.name], ['Run', 'r-retried']);
  });
  test('REFUSED: a run or a step there is not is 404', async () => {
    assert.equal((await get('/api/runs/r-none/steps/implement?include=path')).status, 404);
    assert.equal((await get('/api/runs/r-retried/steps/review?include=path')).status, 404);
  });
  test('REFUSED: a journal that does not read is 502, naming the task', async () => {
    const { status, body } = await get('/api/runs/r-spoiled/steps/implement?include=path');
    assert.equal(status, 502);
    assert.match(body.message ?? '', /Could not read the journal of task r-spoiled-1 \(step 'implement', try 1\)/);
  });
});

describe("A person reads a step's path, try by try: none before it is filed, the current try's states, an earlier try to its end, and a held try to the answer that reopened it", () => {
  const s = story(test);
  s.test('a step not filed yet has no task and an empty path', async () => {
    const { status, body } = await get('/api/runs/r-unfiled/steps/implement?include=path');
    assert.equal(status, 200);
    assert.deepEqual(body, { taskId: null, try: 1, path: [], lifecycle: lifecycleGraph() });
  });
  s.test("the current try's path by default: each state the journal says, the entry that moved it and when", async () => {
    const { status, body } = await get('/api/runs/r-retried/steps/implement?include=path');
    assert.equal(status, 200);
    assert.deepEqual([body.taskId, body.try], ['r-retried-2', 2]);
    assert.deepEqual(body.path, [
      { state: 'submitted', event: 'filed', at: at(0) },
      { state: 'starting', event: 'starting', at: at(10) },
      { state: 'working', event: 'spawned', at: at(11) },
    ]);
    assert.deepEqual(
      body.lifecycle,
      lifecycleGraph(),
      "and the lifecycle it walks, as the runtime's code has it, for the board to draw it on",
    );
  });
  s.test('an earlier try by number is its own task, to its end', async () => {
    const { status, body } = await get('/api/runs/r-retried/steps/implement?include=path&try=1');
    assert.equal(status, 200);
    assert.deepEqual([body.taskId, body.try], ['r-retried-1', 1]);
    assert.deepEqual(words(body), [
      'submitted <- filed',
      'starting <- starting',
      'working <- spawned',
      'ending <- ended',
      'failed <- settled',
    ]);
    const current = await get('/api/runs/r-retried/steps/implement?include=path&try=2');
    assert.deepEqual(
      current.body,
      (await get('/api/runs/r-retried/steps/implement?include=path')).body,
      'the current try, asked by number',
    );
  });
  s.test('an earlier try of a task held open runs to the answer that opened the next turn; a recheck is the same turn', async () => {
    const first = (await get('/api/runs/r-held/steps/implement?include=path&try=1')).body;
    assert.deepEqual(words(first), ['submitted <- filed', 'starting <- starting', 'working <- spawned', 'input-required <- ended']);
    const second = (await get('/api/runs/r-held/steps/implement?include=path&try=2')).body;
    assert.deepEqual(words(second), [
      ...words(first),
      'submitted <- input',
      'starting <- starting',
      'working <- spawned',
      'input-required <- ended',
    ]);
    assert.deepEqual(
      (await get('/api/runs/r-held/steps/implement?include=path&try=3')).body.path,
      second.path,
      'a recheck replaced only the check',
    );
    const current = (await get('/api/runs/r-held/steps/implement?include=path')).body;
    assert.deepEqual([current.try, words(current).slice(-2)], [4, ['submitted <- input', 'starting <- starting']]);
  });
});

test("objects' words for a task's lifecycle states are the runtime's, in its table's order: the `Api`'s StepPath says no other", () => {
  assert.deepEqual([...LIFECYCLE_STATES], lifecycleGraph().states);
});
