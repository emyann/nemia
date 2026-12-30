/**
 * How SQLite answers the reads of the `runs` and `audit_events` tables that run on every pass or request: by the primary key or an
 * index, never by a scan of the table, which would hold the daemon's event loop for as long as the store is large. Each read is made
 * through its own door on the real migrations, the statements it gave seen by a watching spy on the keyspace, and SQLite asked for the
 * plan of each.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer, ManagedRuntime } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { EngineService, engineOf } from '../src/runtime-client.ts';
import { auditRecords } from '../src/audit/audit.store.ts';
import { keyspaceAt, keyspaceFile, type Keyspace } from '../src/keyspace/keyspace.store.ts';
import { runList } from '../src/run-list/run-list.verb.ts';
import { recordIn, runStatusesWritten } from '../src/run-status/run-status.store.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { plantRun } from '../testing.ts';
import { configGiven } from './config-given.ts';

const home = scratch('nemia-read-plans-');
const runtime = ManagedRuntime.make(Layer.mergeAll(configGiven(home), EngineService.layer(engineOf(testEngine().layer))));

/**
 * What SQLite says it does for each statement over `table` that `read` gives `keyspace`, a plan a statement, its subqueries' own steps
 * left out.
 */
const plansOf = async (keyspace: Keyspace, table: string, read: () => Promise<unknown>) => {
  const all = vi.spyOn(keyspace.rows, 'all');
  await read();
  const asked = all.mock.calls.filter(([text]) => text.includes(`FROM ${table}`));
  all.mockRestore();
  assert.ok(asked.length > 0, `the read asks ${table}`);
  const plans: string[] = [];
  for (const [text, params] of asked) {
    const rows = await runtime.runPromise(
      keyspace.rows.all<{ readonly parent: number; readonly detail: string }>(`EXPLAIN QUERY PLAN ${text}`, params),
    );
    plans.push(rows.flatMap((row) => (row.parent === 0 ? [row.detail] : [])).join('; '));
  }
  return plans;
};

const NAMES = ['aaaa', 'bbbb', 'cccc'];

/** The observed status of each run planted. */
const observed = () =>
  new Map(
    NAMES.map((name) => {
      const doc = recordIn(
        JSON.stringify({
          metadata: { name, namespace: 'default', creationTimestamp: '2026-10-14T09:30:00.000Z', labels: { workflow: 'w' } },
          spec: { steps: [] },
          status: { phase: 'running', state: 'waiting' },
        }),
      );
      assert.ok(doc !== null);
      return [name, doc] as const;
    }),
  );

/** The store's keyspace, its runs planted and their statuses written. */
const stored = async () => {
  for (const name of NAMES) plantRun(home, name, JSON.stringify({ id: name }));
  await runtime.runPromise(runStatusesWritten(observed()));
  return runtime.runPromise(keyspaceAt(keyspaceFile(home)));
};

const runs = Effect.map(RunDoor, (door) => door.runs);

describe('a read of the runs searches by a key', () => {
  test.each([
    ['the fingerprints of the runs a pass observed', () => runtime.runPromise(runStatusesWritten(observed()))],
    ['the rows of a page of runs', () => runtime.runPromise(Effect.flatMap(runs, (door) => door.page({ limit: 2 }, () => undefined)))],
    ["every run's stamp", () => runtime.runPromise(Effect.flatMap(runs, (door) => door.stamps()))],
    ["every run's name", () => runtime.runPromise(Effect.flatMap(runs, (door) => door.ids()))],
    ['the list of every run, a page with more after it', () => runtime.runPromise(runList({ limit: 1 }))],
    ['its next page', async () => runtime.runPromise(runList({ limit: 1, continue: (await firstPage()).metadata.continue }))],
    ['the list by label', () => runtime.runPromise(runList({ labelSelector: ['workflow=w'] }))],
  ] as const)('%s, with no sort', async (_said, read) => {
    for (const plan of await plansOf(await stored(), 'runs', read)) {
      assert.doesNotMatch(plan, /SCAN runs\b/);
      assert.doesNotMatch(plan, /TEMP B-TREE FOR ORDER BY/);
    }
  });

  test.each(['status.state!=finished', 'status.state=finished', 'status.outcome=succeeded'])(
    'the list asked by %s, its counts by state read in the order of the state index',
    async (fieldSelector) => {
      const plans = await plansOf(await stored(), 'runs', () => runtime.runPromise(runList({ fieldSelector })));
      const [counts, ...paged] = plans;
      assert.equal(counts, 'SCAN runs USING INDEX runs_state_index');
      assert.ok(paged.length > 0, 'the page is asked');
      for (const plan of paged) assert.doesNotMatch(plan, /SCAN runs\b/);
    },
  );

  test("a factory's list keeps to its own index", async () => {
    const plans = await plansOf(await stored(), 'runs', () => runtime.runPromise(runList({ namespace: 'default', limit: 1 })));
    assert.match(plans[0] ?? '', /SEARCH runs USING INDEX runs_namespace_index/);
  });
});

/** The first page of the list of every run. */
const firstPage = () => runtime.runPromise(runList({ limit: 1 }));

test.each([
  ['a day', '2026-12-02', null],
  ['a user', null, 'bob'],
  ['a day and a user', '2026-12-02', 'bob'],
] as const)('a read of the audit given %s searches by an index', async (_said, day, user) => {
  const keyspace = await Effect.runPromise(keyspaceAt(':memory:'));
  const door = auditRecords(Effect.succeed(keyspace));
  const plans = await plansOf(keyspace, 'audit_events', () => Effect.runPromise(door.events.since(day, user)));
  for (const plan of plans) assert.doesNotMatch(plan, /SCAN audit_events\b/);
});
