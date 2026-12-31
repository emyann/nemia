/**
 * How SQLite answers the reads of the `runs` and `audit_events` tables that run on every pass or request: by the primary key or an
 * index, never by a scan of the table, which would hold the daemon's event loop for as long as the store is large. Each read is made
 * through its own door on the real migrations, the statements it gave seen by a watching spy on the keyspace, and SQLite asked for the
 * plan of each. The reads that have an index of their own (the finished list, the stamps, the runs of a card, the Files a card names)
 * are held to it by its name, with no sort.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Effect, Layer, ManagedRuntime } from 'effect';
import { FILE_ID_PREFIX } from 'objects';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { EngineService, engineOf } from '../src/runtime-client.ts';
import { auditRecords } from '../src/audit/audit.store.ts';
import { keyspaceAt, keyspaceFile, type Keyspace } from '../src/keyspace/keyspace.store.ts';
import { cardRecords } from '../src/cards/cards.store.ts';
import { CardName } from '../src/inbox/inbox.model.ts';
import { runList } from '../src/run-list/run-list.verb.ts';
import { recordIn, runStatusesWritten } from '../src/run-status/run-status.store.ts';
import { RunId } from '../src/record/record.model.ts';
import type { StrayKind } from '../src/store-files/index.ts';
import { productsListed } from '../src/store-files/product-list.verb.ts';
import { runPut } from '../src/runs/rows.store.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { plantRun } from '../testing.ts';
import { configGiven } from './config-given.ts';
import { storeOf } from './products-stage.ts';

const home = scratch('nemia-read-plans-');
const runtime = ManagedRuntime.make(Layer.mergeAll(configGiven(home), EngineService.layer(engineOf(testEngine().layer))));

/**
 * What SQLite says it does for each statement over `table` that `read` gives `keyspace`, a plan a statement, its subqueries' own steps
 * left out unless `nested`.
 */
const plansOf = async (keyspace: Keyspace, table: string, read: () => Promise<unknown>, { nested = false } = {}) => {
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
    plans.push(rows.flatMap((row) => (nested || row.parent === 0 ? [row.detail] : [])).join('; '));
  }
  return plans;
};

const NAMES = ['aaaa', 'bbbb', 'cccc'];

/** The observed status of each run planted, in `state`. */
const observed = (state: 'waiting' | 'finished' = 'waiting') =>
  new Map(
    NAMES.map((name) => {
      const doc = recordIn(
        JSON.stringify({
          metadata: { name, namespace: 'default', creationTimestamp: '2026-10-14T09:30:00.000Z', labels: { workflow: 'w' } },
          spec: { steps: [] },
          status:
            state === 'waiting'
              ? { phase: 'running', state }
              : { phase: 'succeeded', state, outcome: 'succeeded', finishedAt: '2026-10-14T10:00:00.000Z' },
        }),
      );
      assert.ok(doc !== null);
      return [name, doc] as const;
    }),
  );

/** The store's keyspace, its runs planted and their statuses written, each in `state`. */
const stored = async (state: 'waiting' | 'finished' = 'waiting') => {
  for (const name of NAMES) plantRun(home, name, JSON.stringify({ id: name }));
  await runtime.runPromise(runStatusesWritten(observed(state)));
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

  test('the list asked by status.state!=finished, its counts by state read in the order of an index', async () => {
    const [counts, ...paged] = await plansOf(await stored(), 'runs', () =>
      runtime.runPromise(runList({ fieldSelector: 'status.state!=finished' })),
    );
    assert.equal(counts, 'SCAN runs USING INDEX runs_finished_index');
    assert.ok(paged.length > 0, 'the page is asked');
    for (const plan of paged) assert.doesNotMatch(plan, /SCAN runs\b/);
  });

  test.each([
    ['every finished run', { fieldSelector: 'status.state=finished' }, 'runs_finished_index'],
    ['the finished runs of an outcome', { fieldSelector: 'status.outcome=succeeded' }, 'runs_finished_index'],
    ['the finished runs of a label', { fieldSelector: 'status.state=finished', labelSelector: ['workflow=w'] }, 'runs_finished_index'],
    ["a factory's finished runs", { fieldSelector: 'status.state=finished', namespace: 'default' }, 'runs_namespace_finished_index'],
  ] as const)('%s, counted, paged newest first and counted past the page by one index', async (_said, query, index) => {
    const [counts, page, past, ...rest] = await plansOf(await stored('finished'), 'runs', () =>
      runtime.runPromise(runList({ ...query, limit: 1 })),
    );
    for (const plan of [counts, page, past]) {
      assert.match(plan ?? '', new RegExp(`^(SCAN|SEARCH) runs USING INDEX ${index}\\b`));
      assert.doesNotMatch(plan ?? '', /TEMP B-TREE/);
    }
    for (const plan of [page, past]) assert.match(plan ?? '', /^SEARCH runs/);
    assert.equal(rest.length, 1, "and the page's rows by their names");
  });

  test('a label a run carries is looked up by its key and value', async () => {
    const [page] = await plansOf(await stored(), 'runs', () => runtime.runPromise(runList({ labelSelector: ['workflow=w'] })), {
      nested: true,
    });
    assert.match(page ?? '', /SEARCH l USING INDEX labels_selector_index \(kind=\? AND key=\? AND value=\?\)/);
  });

  test("every run's stamp, off an index alone", async () => {
    const plans = await plansOf(await stored(), 'runs', () => runtime.runPromise(Effect.flatMap(runs, (door) => door.stamps())));
    assert.deepEqual(plans, ['SEARCH runs USING COVERING INDEX runs_stamps_index (namespace=?)']);
  });

  test('the runs a listing of their files may be due of, off its own index, those at work first, with no sort', async () => {
    const plans = await plansOf(await stored(), 'runs', () => runtime.runPromise(Effect.flatMap(RunDoor, (door) => door.products.due())));
    assert.deepEqual(plans, ['SCAN runs USING INDEX runs_products_due_index']);
  });

  test("a run's files folders and the files of each, by their keys", async () => {
    const ks = await stored();
    await runtime.runPromise(Effect.flatMap(RunDoor, (door) => door.products.list(RunId.read('aaaa'), () => Effect.succeed([]))));
    await runtime.runPromise(
      ks.within((tx) =>
        tx.rows.run(
          "INSERT INTO product_folders (run, run_created, step, factory, try, ended, checked, removed) SELECT name, created_revision, 'x', run_namespace, 1, 0, 0, 0 FROM runs WHERE name = 'aaaa'",
          [],
        ),
      ),
    );
    const id = RunId.read('aaaa');
    const reads: readonly [string, (door: Effect.Success<typeof RunDoor>) => Effect.Effect<unknown, unknown>][] = [
      ['product_folders AS f', (door) => door.products.standing(id)],
      ['product_folders AS f', (door) => door.products.keeps(id)],
      ['product_folders AS f', (door) => door.products.page(id, 'x', 'a', 10)],
      ['product_folders AS f', (door) => door.products.named(id, 'x', ['a', 'b/c'])],
    ];
    for (const [table, read] of reads)
      for (const plan of await plansOf(ks, table, () => runtime.runPromise(Effect.flatMap(RunDoor, read)))) {
        assert.doesNotMatch(plan, /TEMP B-TREE/);
        for (const step of plan.split('; '))
          assert.match(step, /^(SEARCH \w+ USING (INDEX|COVERING INDEX|PRIMARY KEY)|SCAN n VIRTUAL TABLE|CORRELATED)/);
      }
  });

  test('whose the strays of a sweep are, by the keys of what would name them, and never a scan of the store', async () => {
    const ks = await stored('finished');
    const asked: Parameters<Keyspace['rows']['all']>[] = [];
    const watched: Keyspace = {
      ...ks,
      within: (body) =>
        ks.within((tx) =>
          body({
            ...tx,
            rows: {
              ...tx.rows,
              all: (text, params) => {
                asked.push([text, params]);
                return tx.rows.all(text, params);
              },
            },
          }),
        ),
    };
    const { door } = storeOf(ks, home, watched);
    await runtime.runPromise(ks.within((tx) => runPut(tx, 'aaaa', 'status', { state: 'finished', open: 0 })));
    await runtime.runPromise(door.products.list(RunId.read('aaaa'), () => Effect.succeed([])));
    asked.length = 0;
    const look = (kind: StrayKind, name: string) => ({ kind, name, size: 1, there: true, checkout: false, unread: false });
    await runtime.runPromise(
      door.products.straysJudged(
        [look('run-folder', 'zz'), look('run-worktrees', 'zz'), look('step-file', 'aaaa/make/a.md'), look('transcript', 'claude/f/one')],
        1,
        0,
      ),
    );
    const plans: string[] = [];
    for (const [text, params] of asked) {
      const rows = await runtime.runPromise(ks.rows.all<{ readonly detail: string }>(`EXPLAIN QUERY PLAN ${text}`, params));
      plans.push(...rows.map((row) => row.detail));
    }
    for (const named of ['run_folders_transcript_index', 'SEARCH p USING PRIMARY KEY', 'SCAN strays'])
      assert.ok(
        plans.some((plan) => plan.includes(named)),
        `${named}: ${plans.join('; ')}`,
      );
    assert.deepEqual(
      plans.filter((plan) => /^SCAN (?!.*VIRTUAL TABLE|strays$|sqlite_sequence$|CONSTANT)/.test(plan)),
      [],
    );
  });

  test("what a run's folders come to and what its steps left, by the run's key; a factory's, by its own index", async () => {
    const ks = await stored();
    const id = RunId.read('aaaa');
    const plansFor = (table: string, read: (door: Effect.Success<typeof RunDoor>) => Effect.Effect<unknown, unknown>) =>
      plansOf(ks, table, () => runtime.runPromise(Effect.flatMap(RunDoor, read)), { nested: true });
    const ofRun = [
      ...(await plansFor('run_folders AS d', (door) => door.products.storage(id))),
      ...(await plansFor('run_folders', (door) => door.products.workLeft(id))),
    ];
    for (const plan of ofRun) assert.match(plan, /^SEARCH \w+ USING INDEX sqlite_autoindex_run_folders_1 \(run=\? AND run_created=\?/);
    const ofFactory = [
      ...(await plansFor('run_folders AS d', (door) => door.products.factoryStorage('default', 5))),
      ...(await plansFor('product_folders AS f', (door) => door.products.factoryStorage('default', 5))),
    ];
    assert.ok(ofFactory.length > 0);
    for (const plan of ofFactory) {
      assert.match(plan, /SEARCH [df] USING INDEX (run|product)_folders_factory_index \(factory=\?\)/);
      assert.doesNotMatch(plan, /SCAN (d|f|p|w|run_folders|product_folders|products)\b/);
    }
    const pages = await plansOf(ks, 'run_folders AS w', () => runtime.runPromise(runList({ limit: 1 })), { nested: true });
    for (const plan of pages)
      assert.match(plan, /SEARCH w USING INDEX sqlite_autoindex_run_folders_1 \(run=\? AND run_created=\? AND kind=\?\)/);
  });

  test('the files of every run as one list, 72,000 of them: a page and what the whole comes to, each by an index', async () => {
    const ks = await stored();
    await runtime.runPromise(
      ks.within((tx) =>
        Effect.gen(function* () {
          yield* tx.rows.run(
            `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2400)
             INSERT INTO product_folders (run, run_created, step, factory, try, ended, checked, removed)
             SELECT 'r-' || (i / 4), 1, 's-' || (i % 4), 'f-' || (i % 3), 1, 1, 0, 0 FROM n`,
            [],
          );
          yield* tx.rows.run(
            `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 30)
             INSERT INTO products (folder, path, size, written_ms, state)
             SELECT f.id, 'p-' || i, i, i, 'kept' FROM product_folders AS f, n WHERE f.run LIKE 'r-%'`,
            [],
          );
        }),
      ),
    );
    const asked = [
      [null, undefined, 'INTEGER PRIMARY KEY', 72_000],
      ['f-1', undefined, 'INDEX product_folders_factory_index', 24_000],
      [null, 'spec.step=s-1', 'INDEX product_folders_step_index', 18_000],
      [null, 'spec.run=r-9', 'INDEX sqlite_autoindex_product_folders_1', 120],
      [null, 'status.state=lost', 'INTEGER PRIMARY KEY', 0],
    ] as const;
    for (const [factory, fieldSelector, index, files] of asked) {
      const ask = { fieldSelector, limit: 5 };
      const first = await runtime.runPromise(productsListed(factory, ask));
      assert.equal(first.metadata.totals.kept.files, files);
      const next = first.metadata.continue;
      for (const query of [ask, ...(next === undefined ? [] : [{ ...ask, continue: next }])])
        for (const plan of await plansOf(ks, 'product_folders AS f', () => runtime.runPromise(productsListed(factory, query)))) {
          const [folders = '', products] = plan
            .replace(fieldSelector === 'spec.run=r-9' ? '; USE TEMP B-TREE FOR ORDER BY' : '', '')
            .split(/; (.*)/);
          assert.match(folders, new RegExp(`^(SCAN f$|SEARCH f USING (COVERING )?${index} )`));
          assert.ok(
            folders !== 'SCAN f' || (index === 'INTEGER PRIMARY KEY' && next === undefined) || query === ask,
            'the first page alone starts at the newest',
          );
          assert.ok(products === undefined || products === 'SEARCH p USING PRIMARY KEY (folder=?)', plan);
        }
    }
  });

  test('the runs of a card', async () => {
    const plans = await plansOf(await stored(), 'runs', () =>
      runtime.runPromise(Effect.flatMap(runs, (door) => door.refs({ where: { card: 'a-card' } }))),
    );
    assert.equal(plans.length, 1);
    assert.match(plans[0] ?? '', /^SEARCH runs USING INDEX runs_card_index \(card=\? AND name>\?\)/);
    assert.doesNotMatch(plans[0] ?? '', /TEMP B-TREE/);
  });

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

test('the Files a card names are looked up by their names, with no sort', async () => {
  const keyspace = await Effect.runPromise(keyspaceAt(':memory:'));
  const door = cardRecords(Effect.succeed(keyspace));
  const prepared = vi.spyOn(DatabaseSync.prototype, 'prepare');
  await Effect.runPromise(door.cards.add(CardName.read('a-card'), `Look at ${FILE_ID_PREFIX}${'a'.repeat(32)}.\n`));
  const asked = prepared.mock.calls.map(([text]) => text).filter((text) => text.includes('FROM files'));
  prepared.mockRestore();
  assert.equal(asked.length, 1, 'the write asks for the Files once');
  const plan = await Effect.runPromise(keyspace.rows.all<{ readonly detail: string }>(`EXPLAIN QUERY PLAN ${asked[0]}`, ['a-file']));
  assert.deepEqual(
    plan.map((row) => row.detail),
    ['SEARCH files USING INDEX files_name_index (name=?)'],
  );
});
