/**
 * The sweep that packs settled tasks' journals (`journalsPackedOnce`), at times handed to it, over a scratch store: which journals it
 * packs and which it leaves whole, that a second pass finds nothing, and that a run is judged the same once its tasks are packed. When
 * it packs is `packDue`'s, proved by `contracts/pack-due.contract.ts`; what a pack keeps is held by `task-events.store.test.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { runOver } from '../../test/placed.ts';
import { journalsPackedAt, keepSteps, plantRun, runRecord, taskEntriesOf, taskEntriesWritten } from '../../testing.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { engine, runWith as runEngine } from '../runtime-client.ts';
import { judgedNow } from '../summary/summary.verb.ts';
import { packsOf } from './packs.ts';
import { taskEventRows } from './task-events.store.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const said = (ms: number) => new Date(ms).toISOString();

/** The entries of a task that ran once and settled at `ms`, signing off with `closeout`. */
const ran = (taskId: string, ms: number, closeout: object) => {
  const at = said(ms);
  return [
    { kind: 'filed', at, brief: `The brief of ${taskId}.`, cwd: '/code/app', maxAttempts: 1, harness: 'codex' },
    { kind: 'starting', at, attempt: 1 },
    { kind: 'spawned', at, attempt: 1 },
    { kind: 'ended', at, attempt: 1, sessionId: `ae/${taskId}/1`, observed: 'done', reason: 'harness', closeout },
    { kind: 'settled', at, outcome: 'succeeded' },
  ];
};
const DONE = { outcome: 'done', summary: 'It is done.', needs: null, artifacts: [] };
const BLOCKED = { outcome: 'blocked', summary: 'Half of it is done.', needs: 'Which database?', artifacts: [] };

/** The tasks' rows of the store `root`. */
const rowsAt = (root: string) => taskEventRows(keyspaceAt(keyspaceFile(root)));
const marked = (root: string, tasks: readonly string[]) =>
  Effect.runSync(rowsAt(root).mark(tasks.map((taskId) => ({ taskId, attempts: 1 }))));
/** The tasks whose journal is packed, in order. */
const packedIn = (root: string) => [...Effect.runSync(rowsAt(root).summaries).keys()].sort();

test('every journal past its hold is packed once the oldest is a day past it; one not settled, or written to since, stays whole', async () => {
  const root = scratch('wf-pack-');
  taskEntriesWritten(root, 'old', ran('old', T0, DONE));
  taskEntriesWritten(root, 'later', ran('later', T0 + 20 * HOUR, DONE));
  taskEntriesWritten(root, 'recent', ran('recent', T0 + 2 * DAY, DONE));
  taskEntriesWritten(root, 'open', ran('open', T0, DONE).slice(0, 3));
  taskEntriesWritten(root, 'asked', ran('asked', T0, DONE));
  marked(root, ['old', 'later', 'recent', 'asked']);
  taskEntriesWritten(root, 'asked', [{ kind: 'said', at: said(T0), attempt: 1, text: 'One more thing.', after: null }]);
  const none = { journals: 0, bytes: 0, packs: 0, packed: 0 };
  assert.deepEqual(await journalsPackedAt(root, T0 + 4 * DAY), none, 'the slack is not past yet');
  assert.deepEqual(packedIn(root), []);
  const swept = await journalsPackedAt(root, T0 + 4 * DAY + 1);
  assert.deepEqual([swept.journals, swept.packs], [2, 1]);
  assert.deepEqual(packedIn(root), ['later', 'old'], "the day's journals go together");
  assert.deepEqual(taskEntriesOf(root, 'later'), ran('later', T0 + 20 * HOUR, DONE));
  assert.deepEqual(await journalsPackedAt(root, T0 + 4 * DAY + 1), none, 'a second pass finds nothing to pack');
});

test('a pack holds the tasks that fit it, in their order, and a task larger than one is alone', () => {
  const sized = (id: string, bytes: number) => ({ id, bytes });
  const cut = packsOf([sized('a', 6), sized('b', 4), sized('c', 1), sized('d', 30), sized('e', 9), sized('f', 1)], 10);
  assert.deepEqual(
    cut.map((pack) => pack.map((task) => task.id)),
    [['a', 'b'], ['c'], ['d'], ['e', 'f']],
  );
});

test('a run judged again by a new engine once its tasks are packed answers as it did', async () => {
  const root = scratch('wf-pack-judged-');
  const env = { ...process.env, WF_ROOT: root };
  const steps = [
    { name: 'plan', kind: 'step' as const, after: [], body: 'Plan it.', harness: 'codex' },
    { name: 'build', kind: 'step' as const, after: ['plan'], body: 'Build it.', harness: 'codex' },
  ];
  const step = (name: string) => ({ taskId: `r-old-${name}`, workspace: root, branch: '', filedAt: said(T0), try: 1, triesBefore: 0 });
  plantRun(
    root,
    'r-old',
    JSON.stringify({
      id: 'r-old',
      brief: 'Judge it again',
      createdAt: said(T0),
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, steps),
      workspace: root,
      place: { kind: 'folder' },
      steps: { plan: step('plan'), build: step('build') },
    }),
  );
  taskEntriesWritten(root, 'r-old-plan', ran('r-old-plan', T0, DONE));
  taskEntriesWritten(root, 'r-old-build', ran('r-old-build', T0, BLOCKED));
  marked(root, ['r-old-plan', 'r-old-build']);
  const runWith = runOver(runEngine, () => testPlace().layer, env);
  const judged = async () => {
    const e = engine(env);
    return runWith(e, judgedNow(e, root, [runRecord(root, 'r-old')]));
  };
  const before = await judged();
  assert.match(JSON.stringify(before), /Which database/, 'the judgement rests on what the journal says');
  assert.equal((await journalsPackedAt(root, T0 + 5 * DAY)).journals, 2);
  assert.deepEqual(await judged(), before);
});
