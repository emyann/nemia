/**
 * The move of a store's stats records (`/registry/runstats/<id>`) into the rows of the run's tries, checks and figures (`triesMoved`):
 * a record of each version carries its figures into the rows, a step's tries numbered by their order; a record of a run not yet finished
 * (`partial:`) and one of a run with no row are dropped; a second open moves nothing.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { Effect, Exit, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { keyspaceIn, type Keyspace } from '../keyspace/keyspace.store.ts';
import { runKey, RUNSTATS_PREFIX } from './run-keys.ts';
import { runsMoved } from './moved.store.ts';
import { triesMoved } from './tries-moved.store.ts';

/** A fresh keyspace file of its own, opened. */
async function opened() {
  const file = path.join(scratch('wf-tries-moved-'), 'db', 'state.db');
  const scope = Scope.makeUnsafe();
  const keyspace = await Effect.runPromise(keyspaceIn(file, scope));
  return { file, keyspace, close: () => Effect.runPromise(Scope.close(scope, Exit.void)) };
}

/** The raw rows `sql` selects from `file`. */
function raw(file: string, sql: string) {
  const db = new DatabaseSync(file);
  try {
    return db
      .prepare(sql)
      .all()
      .map((row) => ({ ...row }));
  } finally {
    db.close();
  }
}

/** `value` written at `key` as a record of the old layout. */
const planted = (keyspace: Keyspace, key: string, value: string) =>
  Effect.runPromise(keyspace.write(key, { verb: 'create', expected: null, value }));

const RECORD = JSON.stringify({ factory: 'acme', createdAt: '2026-11-01T00:00:00.000Z' });

/** A stats record of `version`, its tries and run as given. */
const stats = (version: number, more: Record<string, unknown>) =>
  JSON.stringify({
    version,
    stamp: '7',
    keys: { factory: 'acme', workflow: 'w', repo: null },
    unreadable: false,
    frozen: { day: '2026-11-01', at: '2026-11-01T00:00:00.000Z', workflowDir: '/w', items: [] },
    tries: [],
    runs: [],
    ...more,
  });

const TRY = {
  day: '2026-11-01',
  step: 'implement',
  agent: 'implementer',
  ranMs: 10,
  checkMs: 3,
  costUsd: 2,
  gateWaitMs: null,
  denied: [],
  tallies: [],
};

test('a record of each version moves into rows, its tries numbered by their order in the step, and nothing is left under the old prefix', async () => {
  const { file, keyspace, close } = await opened();
  for (const id of ['aaaa', 'bbbb', 'cccc']) await planted(keyspace, runKey(id), RECORD);
  await Effect.runPromise(runsMoved(keyspace));
  await planted(
    keyspace,
    `${RUNSTATS_PREFIX}aaaa`,
    stats(3, {
      tries: [
        { ...TRY, check: 'refused', checks: [{ name: 'check', ms: 3, verdict: 'refused' }] },
        { ...TRY, check: 'passed', checks: [{ name: 'check', ms: 3, verdict: 'passed' }] },
      ],
      runs: [{ day: '2026-11-01', steps: ['implement'], agents: ['implementer'], rounds: [], merged: true, costUsd: 4, wallMs: 100 }],
    }),
  );
  await planted(keyspace, `${RUNSTATS_PREFIX}bbbb`, stats(2, { unreadable: true }));
  await planted(keyspace, `${RUNSTATS_PREFIX}cccc`, JSON.stringify({ ...JSON.parse(stats(3, {})), stamp: 'partial:3' }));
  await planted(keyspace, `${RUNSTATS_PREFIX}ghost`, stats(3, {}));

  assert.equal(await Effect.runPromise(triesMoved(keyspace)), 4);

  assert.deepEqual(raw(file, "SELECT step, try, ended, verdict, cost_usd FROM tries WHERE run = 'aaaa' ORDER BY try"), [
    { step: 'implement', try: 1, ended: 1, verdict: 'refused', cost_usd: 2 },
    { step: 'implement', try: 2, ended: 1, verdict: 'passed', cost_usd: 2 },
  ]);
  assert.deepEqual(raw(file, "SELECT try, name, verdict FROM checks WHERE run = 'aaaa' ORDER BY try"), [
    { try: 1, name: 'check', verdict: 'refused' },
    { try: 2, name: 'check', verdict: 'passed' },
  ]);
  assert.deepEqual(raw(file, 'SELECT run, workflow, unreadable, merged, cost_usd FROM run_facts ORDER BY run'), [
    { run: 'aaaa', workflow: 'w', unreadable: 0, merged: 1, cost_usd: 4 },
    { run: 'bbbb', workflow: 'w', unreadable: 1, merged: null, cost_usd: null },
  ]);
  assert.deepEqual(
    raw(
      file,
      "SELECT name FROM kine WHERE name LIKE '/registry/runstats/%' AND deleted = 0 AND id = (SELECT MAX(k2.id) FROM kine AS k2 WHERE k2.name = kine.name)",
    ),
    [],
    'Kine holds no stats record, the unfinished one and the run-less one dropped',
  );
  await close();
});

test('a second open moves nothing, and a row the pass wrote is kept over a record that came after it', async () => {
  const { file, keyspace, close } = await opened();
  await planted(keyspace, runKey('aaaa'), RECORD);
  await Effect.runPromise(runsMoved(keyspace));
  await planted(keyspace, `${RUNSTATS_PREFIX}aaaa`, stats(3, { tries: [{ ...TRY, check: null, checks: [] }] }));
  assert.equal(await Effect.runPromise(triesMoved(keyspace)), 1);
  assert.equal(await Effect.runPromise(triesMoved(keyspace)), 0);
  const db = new DatabaseSync(file);
  db.exec("UPDATE tries SET cost_usd = 9 WHERE run = 'aaaa'");
  db.close();
  await planted(keyspace, `${RUNSTATS_PREFIX}aaaa`, stats(3, { tries: [{ ...TRY, check: null, checks: [] }] }));
  await Effect.runPromise(triesMoved(keyspace));
  assert.deepEqual(raw(file, "SELECT cost_usd FROM tries WHERE run = 'aaaa'"), [{ cost_usd: 9 }]);
  await close();
});
