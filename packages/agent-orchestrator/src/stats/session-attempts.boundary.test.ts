/**
 * The pass's write of the long-lived sessions' rows (`session_attempts`), walked through the step itself (`tickRun`) over the runtime's own
 * engine, its journal the store's rows as the daemon's is, and a harness the test signs by hand: its subject is what the runtime's own
 * `tick` reports and leaves out, a task that settled, and the engine's stand-in keeps no `tick`. Each test has a store of its own.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect } from 'effect';
import { Engine, type Sighting } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import { asyncOps, type AsyncRunner, plainEngine, secretsStandIn } from '../../test/promised.ts';
import type { Env } from '../config/config.store.ts';
import { keyspaceFile } from '../keyspace/keyspace.store.ts';
import { runWith as runEngine, taskStoreOps } from '../runtime-client.ts';
import { tickRun } from '../tick/tick.verb.ts';
import { freshWorkingSet } from '../tick/working-set.verb.ts';
import { mintToken } from '../token/token.store.ts';
import { ATTEMPTS_HELD_SQL } from './rows.store.ts';
import { sessionAttemptsWritten } from './session-attempts.verb.ts';

const ROOT = scratch('wf-session-attempts-');

const place = eachTest(testPlace);

const MI = 1024 ** 2;

const LIMITED = { limits: { memory: '1Gi' }, requests: { memory: '512Mi' } };

const MEMORY = { limitBytes: 1024 * MI, peakBytes: 700 * MI, inUsePeakBytes: 300 * MI, oomKills: 0, oom: 0 };

/**
 * The engine of the store `home`, its journal the store's rows, and a harness whose sessions work until `end` or a stop ends them with
 * what their cgroup said.
 */
const engineAt = (home: string) => {
  const sessions = new Map<string, Sighting>();
  let views = 0;
  const runner: AsyncRunner = {
    async spawn({ name }) {
      sessions.set(name, { sessionId: name, nativeId: name, state: 'working', busy: true });
    },
    async observe() {
      return new Map(sessions);
    },
    async stop(id) {
      const s = sessions.get(id);
      if (s) sessions.set(id, { ...s, state: 'canceled', busy: false, memory: MEMORY });
    },
    async logs() {
      return '';
    },
  };
  const release = (s: Sighting) => Effect.sync(() => void sessions.delete(s.sessionId));
  const claude = { ...asyncOps(runner), release };
  const e = plainEngine(
    Engine.layer({
      secrets: secretsStandIn,
      root: path.join(home, 'engine'),
      journal: taskStoreOps(home),
      harnesses: { claude },
      defaultHarness: 'claude',
    }),
  );
  const counted = {
    ...e,
    view: (id: string) =>
      Effect.suspend(() => {
        views++;
        return e.view(id);
      }),
  };
  const end = (name: string) => {
    const s = sessions.get(name);
    assert.ok(s, name);
    sessions.set(name, { ...s, state: 'completed', busy: false, exitCode: 0, memory: MEMORY });
  };
  return { e: counted, end, viewed: () => views };
};

/** A store of its own, its engine, and the step over it (`pass`), which `restarted` runs from a fresh working set. */
const store = () => {
  const home = fs.mkdtempSync(path.join(ROOT, 'store-'));
  const env: Env = { ...process.env, WF_ROOT: home, WF_MAX_CONCURRENT: '10000', WF_MAX_RUNS: undefined };
  const runWith = runOver(runEngine, () => place().layer, env);
  const h = engineAt(home);
  let workingSet = freshWorkingSet();
  const pass = () => runWith(h.e, tickRun({ repo: home, workingSet }));
  const restarted = () => (workingSet = freshWorkingSet());
  const rows = () => {
    const db = new DatabaseSync(keyspaceFile(home));
    try {
      return db.prepare('SELECT * FROM session_attempts ORDER BY task, filed_at, attempt').all();
    } finally {
      db.close();
    }
  };
  const file = (id: string, more: object = { resources: LIMITED, restartPolicy: 'Always' }) =>
    Effect.runPromise(h.e.file({ id, brief: 'be on', cwd: home, ...more }));
  const settled = async (id: string) => {
    await Effect.runPromise(h.e.stop(id));
    for (let n = 0; n < 4; n++) await pass();
    assert.ok((await Effect.runPromise(h.e.view(id))).state.settled, `${id} settled`);
  };
  const forget = (id: string) => Effect.runPromise(h.e.forget([id], { yes: true }));
  const written = () =>
    runWith(
      h.e,
      Effect.flatMap(Effect.orDie(h.e.tick()), (t) => sessionAttemptsWritten(h.e, t.views)),
    );
  return { ...h, home, pass, restarted, rows, file, settled, forget, written };
};

const figures = (rows: ReturnType<ReturnType<typeof store>['rows']>) =>
  rows.map((r) => [r.task, r.attempt, r.ended, r.asked_bytes, r.peak_bytes, r.in_use_peak_bytes]);

const today = () => new Date().toISOString().slice(0, 10);

test('an attempt has an open row once it starts and its memory once it ends', async () => {
  const s = store();
  await s.file('on');
  await s.pass();
  assert.deepEqual(figures(s.rows()), [['on', 1, 0, 512 * MI, null, null]]);
  s.end('ae/on/1');
  await s.pass();
  assert.deepEqual(figures(s.rows())[0], ['on', 1, 1, 512 * MI, 700 * MI, 300 * MI]);
  assert.equal(s.rows()[0]?.day, today());
});

test('a session that settled, which the runtime reports no more, has its last figures, by a daemon restarted too', async () => {
  for (const restart of [false, true]) {
    const s = store();
    await s.file('on');
    await s.pass();
    if (restart) s.restarted();
    await s.settled('on');
    assert.deepEqual(figures(s.rows()), [['on', 1, 1, 512 * MI, 700 * MI, 300 * MI]], restart ? 'restarted' : 'one daemon');
  }
});

test('a step on which nothing moved opens no write transaction and views no task', async () => {
  const s = store();
  await s.file('on');
  await s.file('off');
  await s.pass();
  await s.settled('off');
  const viewed = s.viewed();
  const db = new DatabaseSync(keyspaceFile(s.home));
  try {
    db.exec('BEGIN IMMEDIATE');
    assert.equal(await s.written(), 0, 'it opened no write transaction, which would wait for the lock held here');
    assert.equal(s.viewed(), viewed);
  } finally {
    db.close();
  }
});

test('the rows a step reads are found by index, the open ones and those of the tasks running, never by a scan of the table', async () => {
  const s = store();
  await s.pass();
  const db = new DatabaseSync(keyspaceFile(s.home));
  try {
    const plan = db
      .prepare(`EXPLAIN QUERY PLAN ${ATTEMPTS_HELD_SQL}`)
      .all('[]')
      .map((row) => String(row.detail))
      .filter((line) => line.includes('session_attempts'));
    assert.equal(plan.length, 2, plan.join('; '));
    assert.ok(plan[0]?.includes('session_attempts_open_index'), plan[0]);
    assert.ok(plan[1]?.startsWith('SEARCH') && plan[1].includes('(task=?)'), plan[1]);
  } finally {
    db.close();
  }
});

test('a task forgotten before its end was read has its row closed as not measured and is not looked for again; filed again, it has rows of its own', async () => {
  const s = store();
  await s.file('on');
  await s.pass();
  await Effect.runPromise(s.e.stop('on'));
  for (let n = 0; n < 4; n++) await Effect.runPromise(s.e.tick());
  await s.forget('on');
  assert.equal(await s.written(), 1);
  assert.deepEqual(figures(s.rows()), [['on', 1, 1, 512 * MI, null, null]]);
  const viewed = s.viewed();
  assert.equal(await s.written(), 0);
  assert.equal(s.viewed(), viewed);
  await s.file('on');
  await s.pass();
  assert.deepEqual(
    s.rows().map((r) => [r.task, r.attempt, r.ended]),
    [
      ['on', 1, 1],
      ['on', 1, 0],
    ],
  );
});

test("a job and a session with no memory limit have no row, and a row says who its session is, off the task's token", async () => {
  const s = store();
  const token = { run: null, workflow: null, step: null, attempt: 1 };
  mintToken(s.home, { ...token, agent: 'nemia', holds: 'agent', factory: null, task: 'nemia-1' });
  mintToken(s.home, { ...token, agent: 'watch', holds: 'program', factory: 'mill', task: 'program-1' });
  await s.file('job', { resources: LIMITED });
  await s.file('free', { restartPolicy: 'Always' });
  for (const id of ['nemia-1', 'program-1', 'by-hand']) await s.file(id);
  await s.pass();
  assert.deepEqual(
    s.rows().map((r) => [r.task, r.kind, r.name, r.factory]),
    [
      ['by-hand', 'task', 'by-hand', null],
      ['nemia-1', 'agent', 'nemia', null],
      ['program-1', 'program', 'watch', 'mill'],
    ],
  );
});
