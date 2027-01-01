/**
 * The recent passes as rows (`passes.store.ts`): the last `keep` of them, oldest first, one that does not read left out and said, and a
 * store that cannot be written losing that pass alone.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Logger } from 'effect';
import { scratch } from 'test-kit/scratch';
import { keyspaceFile } from '../keyspace/keyspace.store.ts';
import { PHASES, passCost, recentOf, type RecentPass } from './meter.ts';
import { recentPasses, recordRecentPass } from './passes.store.ts';

const pass = (ms: number, more: object = {}) => ({
  ...recentOf(
    passCost({
      at: new Date(Date.UTC(2026, 9, 5, 10, 0, ms)).toISOString(),
      ms,
      phases: Object.fromEntries(PHASES.map((p) => [p, { ms: 0, calls: 0, bytes: 0, reads: 0, spawned: 0 }])) as never,
      harnesses: {},
      records: 0,
      overheadMs: 0,
      runs: 4,
      tasks: 0,
      queued: 0,
      admitted: 0,
      waitMs: 1,
      load: 2,
    }),
  ),
  ...more,
});

/** A store that kept each of `passes`, at most `keep`, as the tick keeps them. */
const kept = (passes: readonly object[], keep?: number) => {
  const root = scratch('wf-recent-');
  for (const one of passes) Effect.runSync(recordRecentPass(root, one as RecentPass, keep));
  return root;
};

const read = (root: string) => {
  const said: string[] = [];
  const keeper = Logger.make(({ message }) => void said.push(String(message)));
  return { passes: Effect.runSync(recentPasses(root).pipe(Effect.provide(Logger.layer([keeper])))), said };
};

test('the last passes are kept to the limit, oldest first, and a store that kept none answers none', () => {
  assert.deepEqual(read(scratch('wf-recent-')).passes, []);
  const all = [1, 2, 3, 4, 5].map((ms) => pass(ms));
  assert.deepEqual(read(kept(all, 3)), { passes: all.slice(2), said: [] });
});

test('REFUSED: a pass that does not read is left out, and how many are is said once; those an older tick kept read', () => {
  const disk = (kind: object) => ({ at: 'x', free: 70, size: 100, entries: [{ part: 'runs', ...kind, bytes: 40, unread: 0 }] });
  const check = { factory: 'acme', workflow: 'make', step: 'build', agent: 'implementer' };
  const { waitMs: _w, load: _l, ...older } = pass(1);
  const good = [
    older,
    pass(2, { quota: { h: { w: 12.5 } }, checks: [check] }),
    pass(3, { disk: disk({ kind: 'pictures' }) }),
    pass(4, { disk: disk({}), later: 'a key of a newer tick' }),
  ];
  const bad = [pass(5, { ms: 'slow' }), pass(6, { quota: { h: { w: 'most' } } }), pass(7, { disk: disk({ kind: 'photos' }) })];
  const { passes, said } = read(kept([...good, ...bad]));
  assert.deepEqual(passes, good);
  assert.equal(said.length, 1);
  assert.match(said[0] ?? '', /^3 /);
});

test('a store that cannot be written loses that pass alone', () => {
  const root = kept([pass(1)]);
  const db = new DatabaseSync(keyspaceFile(root));
  db.exec("CREATE TRIGGER full BEFORE INSERT ON passes BEGIN SELECT RAISE(ABORT, 'full'); END");
  db.close();
  Effect.runSync(recordRecentPass(root, pass(2)));
  assert.deepEqual(read(root).passes, [pass(1)]);
});
