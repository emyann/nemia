/**
 * The move of a store's run records into the run's tables (`runsMoved`): a run moves at the revisions its records held, with its stats
 * record worded again under its facts' stamp, its asks, words and labels as rows; what is left under the old prefixes is deleted, but
 * for the asks and markers of a run with no record, which `nemia delete runs` names; a second open moves nothing, and a record that
 * appears after a move is moved by the next open without touching the runs that moved before.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { Effect, Exit, Scope } from 'effect';
import { scratch } from 'test-kit/scratch';
import { keyspaceIn, type Keyspace } from '../keyspace/keyspace.store.ts';
import { askKeyOf, runKey, runMarkKey, runStatsKey, runStatusKey, saidKey } from './run-keys.ts';
import { runsMoved } from './moved.store.ts';

/** A fresh keyspace file of its own, opened. */
async function opened() {
  const file = path.join(scratch('wf-moved-'), 'db', 'state.db');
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

/** `value` written at `key` as a record of the old layout, the revision it took. */
const planted = async (keyspace: Keyspace, key: string, value: string) =>
  (await Effect.runPromise(keyspace.write(key, { verb: 'create', expected: null, value }))).revision;

const moved = (keyspace: Keyspace) => Effect.runPromise(runsMoved(keyspace));
const headOf = (keyspace: Keyspace) => Effect.runPromise(keyspace.head);

const RECORD = JSON.stringify({ factory: 'acme', createdAt: '2026-11-01T00:00:00.000Z' });
const ASK = JSON.stringify({ at: '2026-11-01T00:00:01.000Z' });
const STATUS = JSON.stringify({
  metadata: {
    name: 'aaaa',
    namespace: 'default',
    creationTimestamp: '2026-10-14T09:30:00.000Z',
    labels: { workflow: 'w', factory: 'acme' },
  },
  spec: { steps: [] },
  status: { phase: 'succeeded', state: 'finished', padding: '' },
});

/** The keys that are left in Kine's table under the old layout's prefixes, in order. */
const OLD_KEYS =
  "SELECT DISTINCT name FROM kine WHERE name LIKE '/registry/runs/%' OR name LIKE '/registry/asks/%' OR name LIKE '/registry/runmarks/%' OR name LIKE '/registry/runstatus/%' OR name LIKE '/registry/openruns/%' OR name = '/registry/openrunsbuilt' ORDER BY name";

test("a run moves at the revisions its records held, with its asks, words, labels and open mark, and its stats record is worded under its facts' stamp", async () => {
  const { file, keyspace, close } = await opened();
  const record = await planted(keyspace, runKey('aaaa'), RECORD);
  const ask = await planted(keyspace, askKeyOf('aaaa', 'approve-ship-1'), ASK);
  const cancelled = await planted(keyspace, runMarkKey('aaaa', 'cancelled'), '2026-11-01T00:00:02.000Z');
  const said = await planted(keyspace, saidKey('aaaa', 1), 'a word');
  const labels = await planted(keyspace, runMarkKey('aaaa', 'labels'), '{"team":"core"}');
  const status = await planted(keyspace, runStatusKey('aaaa'), STATUS);
  await planted(keyspace, '/registry/openruns/aaaa', '1');
  await planted(keyspace, runKey('bbbb'), RECORD);
  await planted(keyspace, '/registry/openrunsbuilt', '1');
  const former = `record=${record};approve-ship-1=${ask};mark:cancelled=${cancelled};mark:labels=${labels};mark:said/1=${said}`;
  await planted(keyspace, runStatsKey('aaaa'), JSON.stringify({ version: 3, stamp: former }));

  assert.equal(await moved(keyspace), 2);

  assert.deepEqual(
    raw(
      file,
      "SELECT name, revision, created_revision, stamp_revision, facts_revision, open, cancelled, labels, factory FROM runs WHERE name = 'aaaa'",
    ),
    [
      {
        name: 'aaaa',
        revision: status,
        created_revision: record,
        stamp_revision: labels,
        facts_revision: said,
        open: 1,
        cancelled: '2026-11-01T00:00:02.000Z',
        labels: '{"team":"core"}',
        factory: 'acme',
      },
    ],
  );
  assert.deepEqual(raw(file, "SELECT name, open FROM runs WHERE name = 'bbbb'"), [{ name: 'bbbb', open: 0 }], 'no mark, built: not open');
  assert.deepEqual(raw(file, "SELECT run, name, spent FROM run_asks WHERE run = 'aaaa'"), [
    { run: 'aaaa', name: 'approve-ship-1', spent: 0 },
  ]);
  assert.deepEqual(raw(file, "SELECT n, text FROM run_said WHERE run = 'aaaa'"), [{ n: 1, text: 'a word' }]);
  assert.deepEqual(raw(file, "SELECT key, value FROM labels WHERE kind = 'runs' AND name = 'aaaa' ORDER BY key"), [
    { key: 'factory', value: 'acme' },
    { key: 'workflow', value: 'w' },
  ]);
  assert.notEqual(raw(file, "SELECT status FROM runs WHERE name = 'aaaa'")[0]?.status, null, 'the observed status is in the row');
  assert.deepEqual(raw(file, OLD_KEYS), [], 'Kine holds nothing under the old prefixes');
  const stats = raw(file, "SELECT value FROM kine WHERE name = '/registry/runstats/aaaa' ORDER BY id DESC LIMIT 1")[0]?.value;
  assert.ok(
    String(stats).includes(`"stamp":"${said}"`),
    'the stats record stands under the facts stamp, so no finished run goes back to its journals',
  );
  await close();
});

test('a store that never built its open marks has every moved run open', async () => {
  const { file, keyspace, close } = await opened();
  await planted(keyspace, runKey('aaaa'), RECORD);
  assert.equal(await moved(keyspace), 1);
  assert.deepEqual(raw(file, 'SELECT name, open FROM runs'), [{ name: 'aaaa', open: 1 }]);
  await close();
});

test('a second open moves nothing and writes nothing', async () => {
  const { keyspace, close } = await opened();
  await planted(keyspace, runKey('aaaa'), RECORD);
  await planted(keyspace, askKeyOf('aaaa', 'approve-ship-1'), ASK);
  assert.equal(await moved(keyspace), 1);
  const head = await headOf(keyspace);
  assert.equal(await moved(keyspace), 0);
  assert.equal(await headOf(keyspace), head);
  await close();
});

test('the statuses and open marks of a run with no record are dropped, and its asks and markers are kept for the forget, which a second open leaves alone', async () => {
  const { file, keyspace, close } = await opened();
  await planted(keyspace, askKeyOf('ghost', 'approve-ship-1'), ASK);
  await planted(keyspace, runMarkKey('ghost', 'cancelled'), '2026-11-01T00:00:02.000Z');
  await planted(keyspace, runStatusKey('ghost'), STATUS);
  await planted(keyspace, '/registry/openruns/ghost', '1');
  await moved(keyspace);
  assert.deepEqual(raw(file, OLD_KEYS), [{ name: '/registry/asks/ghost/approve-ship-1' }, { name: '/registry/runmarks/ghost/cancelled' }]);
  const head = await headOf(keyspace);
  assert.equal(await moved(keyspace), 0);
  assert.equal(await headOf(keyspace), head, 'the strays that stay do not make the next open move again');
  await close();
});

test('a store whose only leftovers are the asks and markers of a run with no record reads as moved at its first open', async () => {
  const { keyspace, close } = await opened();
  await planted(keyspace, askKeyOf('ghost', 'approve-ship-1'), ASK);
  await planted(keyspace, runMarkKey('ghost', 'cancelled'), '2026-11-01T00:00:02.000Z');
  const head = await headOf(keyspace);
  assert.equal(await moved(keyspace), 0);
  assert.equal(await headOf(keyspace), head);
  await close();
});

test('a record that appears after a move is moved by the next open, and the run that moved before is not written again', async () => {
  const { file, keyspace, close } = await opened();
  await planted(keyspace, runKey('aaaa'), RECORD);
  await moved(keyspace);
  const before = raw(file, "SELECT revision, stamp_revision FROM runs WHERE name = 'aaaa'");
  await planted(keyspace, runKey('cccc'), RECORD);
  await planted(keyspace, askKeyOf('cccc', 'approve-ship-1'), ASK);
  assert.equal(await moved(keyspace), 1);
  assert.deepEqual(raw(file, "SELECT revision, stamp_revision FROM runs WHERE name = 'aaaa'"), before);
  assert.deepEqual(raw(file, "SELECT run FROM run_asks WHERE run = 'cccc'"), [{ run: 'cccc' }]);
  assert.deepEqual(raw(file, OLD_KEYS), []);
  await close();
});

test("a marker and an ask that arrive in Kine beside a run's row are merged into it by the next open", async () => {
  const { file, keyspace, close } = await opened();
  await planted(keyspace, runKey('aaaa'), RECORD);
  await moved(keyspace);
  await planted(keyspace, runMarkKey('aaaa', 'cancelled'), '2026-11-01T00:00:02.000Z');
  await planted(keyspace, askKeyOf('aaaa', 'approve-ship-1'), ASK);
  assert.equal(await moved(keyspace), 0);
  assert.deepEqual(raw(file, "SELECT cancelled FROM runs WHERE name = 'aaaa'"), [{ cancelled: '2026-11-01T00:00:02.000Z' }]);
  assert.deepEqual(raw(file, "SELECT name FROM run_asks WHERE run = 'aaaa'"), [{ name: 'approve-ship-1' }]);
  assert.deepEqual(raw(file, OLD_KEYS), []);
  await close();
});
