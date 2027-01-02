/**
 * The recent passes as rows (`passes.store.ts`): the last `keep` of them, oldest first, one that does not read left out and said, and a
 * store that cannot be written losing that pass alone; and what the last pass cost, read as none where it does not read.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Logger } from 'effect';
import { scratch } from 'test-kit/scratch';
import { keyspaceFile } from '../keyspace/keyspace.store.ts';
import { PHASES, passCost, RECENT_KEPT, recentOf, type RecentPass } from './meter.ts';
import { lastDiskReading, lastPassCost, recentPasses, recordRecentPass } from './passes.store.ts';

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
  for (const one of passes) Effect.runSync(recordRecentPass(root, one as RecentPass, keep === undefined ? {} : { keep }));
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

/** A reading of the disk as an older tick kept it, and as this one does, its names said apart. */
const READING = { at: 'x', free: 70, size: 100, entries: [{ part: 'other', kind: 'unknown', bytes: 40, unread: 0 }] };
const SAID = { ...READING, items: [{ kind: 'unknown', name: 'backups', bytes: 40, unread: 0 }] };
const lastOf = (root: string) => Effect.runSync(lastDiskReading(root));

test('the last reading of the disk outlives the passes kept after it with none, and no longer than the next', () => {
  assert.equal(lastOf(scratch('wf-recent-')), undefined);
  assert.equal(lastOf(kept([pass(1, { disk: READING })])), undefined, 'one that says no name apart answers nothing');
  const silent = Array.from({ length: RECENT_KEPT + 2 }, (_, n) => pass(n + 2));
  const root = kept([pass(1, { disk: SAID }), ...silent]);
  assert.deepEqual(lastOf(root), SAID);
  assert.deepEqual(read(root).passes, silent.slice(-RECENT_KEPT), 'and is none of the recent passes');
  const next = { ...SAID, at: 'y' };
  Effect.runSync(recordRecentPass(root, pass(500, { disk: next }) as RecentPass));
  assert.deepEqual(lastOf(root), next);
  const db = new DatabaseSync(keyspaceFile(root));
  const held = db.prepare('SELECT count(*) AS n FROM passes').get();
  db.close();
  assert.deepEqual({ ...held }, { n: RECENT_KEPT }, 'the reading before it is let go');
});

test('REFUSED: a pass of a newer release whose disk holds a kind not known here is left out alone, and refuses nothing', () => {
  const newer = { ...SAID, entries: [...SAID.entries, { part: 'other', kind: 'holograms', bytes: 1, unread: 0 }] };
  const root = kept([pass(1, { disk: SAID }), pass(2, { disk: newer }), pass(3)]);
  assert.deepEqual(read(root).passes, [pass(1, { disk: SAID }), pass(3)]);
  assert.equal(lastOf(root), undefined, 'the newest reading does not read, so there is none until the next sweep');
  Effect.runSync(recordRecentPass(root, pass(4, { disk: SAID }) as RecentPass));
  assert.deepEqual(lastOf(root), SAID);
});

/** A pass's cost as the meter writes one: every phase, and two harnesses observed. */
const COST = passCost({
  at: '2026-09-25T10:00:00.000Z',
  ms: 212,
  phases: Object.fromEntries(PHASES.map((p) => [p, { ms: 10, calls: 1, bytes: 100, reads: 1, spawned: 0 }])) as Parameters<
    typeof passCost
  >[0]['phases'],
  harnesses: { claude: { calls: 1, ms: 118, listed: 3, spawned: 1 }, check: { calls: 1, ms: 2, listed: 40, spawned: 0, unread: 1 } },
  records: 12,
  overheadMs: 0.4,
  runs: 40,
  tasks: 5,
  queued: 2,
  admitted: 1,
  waitMs: 1500,
  load: 0.25,
});

test('a store that cannot be written loses that pass alone', () => {
  const root = kept([pass(1)]);
  const db = new DatabaseSync(keyspaceFile(root));
  db.exec("CREATE TRIGGER full BEFORE INSERT ON passes BEGIN SELECT RAISE(ABORT, 'full'); END");
  db.close();
  Effect.runSync(recordRecentPass(root, pass(2), { cost: COST }));
  assert.deepEqual(read(root).passes, [pass(1)]);
  assert.equal(Effect.runSync(lastPassCost(root)), undefined, 'what it cost goes with it');
});

/** What the store reads of the last pass's cost where its row holds `doc`. */
const costOf = (doc: string) => {
  const root = kept([pass(1)]);
  const db = new DatabaseSync(keyspaceFile(root));
  db.prepare('INSERT INTO pass_cost (id, doc) VALUES (1, ?)').run(doc);
  db.close();
  return Effect.runSync(lastPassCost(root));
};

describe('what the last pass cost reads back; REFUSED, read as none, where it does not read', () => {
  const text = JSON.stringify(COST);
  const { place: _, ...noPlace } = COST.phases;
  const unobserved = ['harness `claude`: claude agents: timed out'];
  const refused: readonly (readonly [string, string])[] = [
    ['half a file', text.slice(0, text.length / 2)],
    ['another shape', '[]'],
    ['the ceilings', JSON.stringify({ sessions: 2, runs: 0 })],
    ['a phase missing', JSON.stringify({ ...COST, phases: noPlace })],
    ['a time below zero', JSON.stringify({ ...COST, ms: -1 })],
    ['a phase count that is not one', JSON.stringify({ ...COST, phases: { ...COST.phases, act: { ...COST.phases.act, bytes: 'many' } } })],
    ['harnesses not a record', JSON.stringify({ ...COST, harnesses: [] })],
    [
      "a harness's count that is not one",
      JSON.stringify({ ...COST, harnesses: { claude: { calls: 1, ms: 1, listed: 'all', spawned: 0 } } }),
    ],
    ['what it saw, not a count', JSON.stringify({ ...COST, queued: 'two' })],
    ['a reason it could not read a harness that is not words', JSON.stringify({ ...COST, unobserved: [1] })],
    ['those reasons not a list', JSON.stringify({ ...COST, unobserved: 'harness `claude`: down' })],
  ];
  for (const [name, written] of refused) test(`a cost: ${name}`, () => assert.equal(costOf(written), undefined));
  test('a cost reads back as written, with a key a newer meter writes, what it could not read, or none of what it saw', () => {
    assert.deepEqual(costOf(JSON.stringify({ ...COST, later: 1 })), { ...COST, later: 1 }, 'the row is read whole');
    assert.deepEqual(costOf(JSON.stringify({ ...COST, unobserved })), { ...COST, unobserved });
    const { runs: _runs, tasks: _tasks, queued: _queued, admitted: _admitted, ...older } = COST;
    assert.deepEqual(costOf(JSON.stringify(older)), older, 'one an older tick wrote');
  });
  test('each pass writes its cost over the last, one that gives none leaves it, and a store no pass was kept in answers none', () => {
    const root = scratch('wf-recent-');
    assert.equal(Effect.runSync(lastPassCost(root)), undefined);
    for (const cost of [COST, { ...COST, ms: 7 }]) Effect.runSync(recordRecentPass(root, pass(1), { cost }));
    Effect.runSync(recordRecentPass(root, pass(2)));
    assert.deepEqual(Effect.runSync(lastPassCost(root)), { ...COST, ms: 7 });
  });
});
