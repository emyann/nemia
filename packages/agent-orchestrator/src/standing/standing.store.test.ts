/** Where the branches stood, as rows (`standing.store.ts`): a row that does not read is refused, and the next write mends it. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { refusedFor } from '../../test/assessed.ts';
import { keyspaceFile } from '../keyspace/keyspace.store.ts';
import { readStanding, writeStanding, type StoodRead } from './standing.store.ts';

const AT = '2026-10-01T00:00:00.000Z';
const unread = (repo: string) => ({ repo, base: 'main', unread: 'the place refused' }) satisfies StoodRead;

test('what a pass wrote reads back, one no longer asked of gone; a row that does not read is REFUSED until the next pass', () => {
  const root = scratch('wf-standing-');
  assert.equal(Effect.runSync(readStanding(root)), undefined);
  Effect.runSync(writeStanding(root, AT, [unread('/a'), unread('/b')]));
  Effect.runSync(writeStanding(root, '2026-10-02T00:00:00.000Z', [unread('/a')]));
  const kept = { at: '2026-10-02T00:00:00.000Z', places: [unread('/a')] };
  assert.deepEqual(Effect.runSync(readStanding(root)), kept);
  const db = new DatabaseSync(keyspaceFile(root));
  db.exec("UPDATE standing_places SET doc = '{}'");
  db.close();
  assert.throws(() => Effect.runSync(readStanding(root)), refusedFor('Invalid', 'FieldValueInvalid', { field: 'standing_places' }));
  Effect.runSync(writeStanding(root, kept.at, kept.places));
  assert.deepEqual(Effect.runSync(readStanding(root)), kept);
});
