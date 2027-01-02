/**
 * The ceilings the last pass ran with as a row (`ceilings.store.ts`): read back as the last pass wrote them, written only when they moved,
 * and a store that cannot be written losing them alone.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Logger } from 'effect';
import { scratch } from 'test-kit/scratch';
import { keyspaceFile } from '../keyspace/keyspace.store.ts';
import { lastCeilings, recordCeilings } from './ceilings.store.ts';

const last = (root: string) => Effect.runSync(lastCeilings(root));

/** The ceilings `c` recorded at `root`: how many lines the log then says. */
const recorded = (root: string, c: { sessions: number; runs: number }) => {
  let said = 0;
  const keeper = Logger.make(() => void said++);
  Effect.runSync(recordCeilings(root, c).pipe(Effect.provide(Logger.layer([keeper]))));
  return said;
};

test('the ceilings read back as the last pass wrote them, and a read before any pass makes no database', () => {
  const root = scratch('wf-ceilings-');
  assert.equal(last(root), undefined);
  assert.equal(fs.existsSync(keyspaceFile(root)), false);
  assert.equal(recorded(root, { sessions: 4, runs: 2 }), 0);
  assert.deepEqual(last(root), { sessions: 4, runs: 2 });
  assert.equal(recorded(root, { sessions: 4, runs: 0 }), 0);
  assert.deepEqual(last(root), { sessions: 4, runs: 0 });
});

test('a pass writes its ceilings only when they moved, and a store that cannot be written loses them alone, said in the log', () => {
  const root = scratch('wf-ceilings-');
  recorded(root, { sessions: 4, runs: 2 });
  const db = new DatabaseSync(keyspaceFile(root));
  db.exec("CREATE TRIGGER full BEFORE INSERT ON pass_ceilings BEGIN SELECT RAISE(ABORT, 'full'); END");
  db.close();
  assert.equal(recorded(root, { sessions: 4, runs: 2 }), 0, 'nothing is written');
  assert.equal(recorded(root, { sessions: 5, runs: 2 }), 1);
  assert.deepEqual(last(root), { sessions: 4, runs: 2 });
});
