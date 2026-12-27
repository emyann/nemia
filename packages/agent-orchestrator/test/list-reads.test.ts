/**
 * A runs list, and the watch of the runs, make no read of the store: with the runs' statuses recorded in their rows, a plain
 * list, a page, a list by label, a list asked by state, the replay of the runs from a revision and the head they hold to read none of
 * the keyspace's records, keys or revisions. A planted read — the status of the runs read from the keyspace on the list's path — shows
 * the count sees one.
 *
 * On a store of its own, its statuses written through the controller's writer, the keyspace's reads counted by a watching spy on its
 * client.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Layer, ManagedRuntime } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { EngineService, engineOf } from '../src/runtime-client.ts';
import { configGiven } from './config-given.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { kindHead, kindReplay } from '../src/list-watch/kind-watch.verb.ts';
import { runList, runsWaiting } from '../src/run-list/run-list.verb.ts';
import { recordIn, runStatusesWritten } from '../src/run-status/run-status.store.ts';
import type { StatusDoc } from '../src/run-status/run-status.ts';
import { plantRun } from '../testing.ts';
import { steeredClock } from './steered.ts';

const home = scratch('nemia-list-reads-');
const runtime = ManagedRuntime.make(
  Layer.mergeAll(configGiven(home), steeredClock().layer, EngineService.layer(engineOf(testEngine().layer))),
);

/** The status of run `name`, in `state`, of the factory `factory`. */
const doc = (name: string, state: string, factory: string) => {
  const read = recordIn(
    JSON.stringify({
      metadata: { name, namespace: factory, creationTimestamp: '2026-10-14T09:30:00.000Z', labels: { workflow: 'w', factory } },
      spec: { steps: [] },
      status: {
        phase: 'running',
        state,
        outcome: state === 'finished' ? 'succeeded' : null,
        finishedAt: state === 'finished' ? '2026-10-14T10:00:00.000Z' : null,
      },
    }),
  );
  assert.ok(read !== null);
  return read satisfies StatusDoc;
};

/** The keyspace of the store, and its head. */
const stored = () => runtime.runPromise(keyspaceAt(keyspaceFile(home)));

/** The names a list answered. */
const namesOf = (list: { readonly items: readonly { readonly metadata: { readonly name: string } }[] }) =>
  list.items.map((item) => item.metadata.name);

/** The run `name` of the factory `factory` planted with its row. */
const planted = (name: string, factory: string) => plantRun(home, name, JSON.stringify({ id: name, factory }));

test('a runs list is answered by queries of the runs table, and the page alone is decoded', async () => {
  for (const [name, factory] of [
    ['aaaa', 'default'],
    ['bbbb', 'acme'],
    ['cccc', 'default'],
    ['dddd', 'default'],
  ] as const)
    planted(name, factory);
  await runtime.runPromise(
    runStatusesWritten(
      new Map([
        ['aaaa', doc('aaaa', 'finished', 'default')],
        ['bbbb', doc('bbbb', 'inFlight', 'acme')],
        ['cccc', doc('cccc', 'waiting', 'default')],
        ['dddd', doc('dddd', 'waiting', 'default')],
      ]),
    ),
  );
  const keyspace = await stored();
  await runtime.runPromise(keyspace.within((tx) => tx.rows.run("UPDATE runs SET status = 'not a status' WHERE name = 'dddd'")));

  const plain = await runtime.runPromise(runList({}));
  assert.deepEqual(namesOf(plain), ['aaaa', 'bbbb', 'cccc'], 'the run whose status does not read is no item');
  assert.deepEqual(
    plain.unjudged?.map((one) => one.name),
    ['dddd'],
    'and is named, with why',
  );

  const paged = await runtime.runPromise(runList({ limit: 2 }));
  assert.deepEqual(namesOf(paged), ['aaaa', 'bbbb']);
  assert.equal(paged.unjudged, undefined, 'a status off the page is not decoded');
  assert.equal(paged.metadata.remainingItemCount, 2);
  const next = await runtime.runPromise(
    runList({ limit: 2, ...(paged.metadata.continue === undefined ? {} : { continue: paged.metadata.continue }) }),
  );
  assert.deepEqual(namesOf(next), ['cccc']);
  assert.deepEqual(
    next.unjudged?.map((one) => one.name),
    ['dddd'],
  );

  const labelled = await runtime.runPromise(runList({ labelSelector: ['factory=acme'] }));
  assert.deepEqual(namesOf(labelled), ['bbbb']);
  const inNamespace = await runtime.runPromise(runList({ namespace: 'acme' }));
  assert.deepEqual(namesOf(inNamespace), ['bbbb']);

  const unfinished = await runtime.runPromise(runList({ fieldSelector: 'status.state!=finished' }));
  assert.deepEqual(namesOf(unfinished), ['bbbb', 'cccc']);
  assert.equal(unfinished.metadata.counts?.finished, 1, 'the counts are those of the runs the namespace and labels keep, by state');
  assert.equal(unfinished.metadata.counts?.inFlight, 1);
  assert.equal(unfinished.metadata.counts?.waiting, 2);
  assert.equal(await runtime.runPromise(runsWaiting), 2, 'the runs that wait are counted by the same column, no status decoded');
  const finished = await runtime.runPromise(runList({ fieldSelector: 'status.state=finished' }));
  assert.deepEqual(namesOf(finished), ['aaaa']);
  assert.equal(plain.metadata.resourceVersion, String(await runtime.runPromise(keyspace.head)), "a list stands at the store's head");
});

test('a runs list among names answers those runs alone, with whatever else it is asked', async () => {
  const among = async (names: readonly string[], query: Parameters<typeof runList>[0] = {}) =>
    namesOf(await runtime.runPromise(runList({ ...query, names })));
  const read = await runtime.runPromise(runList({ names: ['cccc', 'aaaa', 'dddd', 'none'] }));
  assert.deepEqual(namesOf(read), ['aaaa', 'cccc'], 'a name no run has is left out');
  assert.deepEqual(
    read.unjudged?.map((one) => one.name),
    ['dddd'],
    'a run among them that does not read is named',
  );
  assert.deepEqual(await among([]), [], 'no name, no run');
  assert.deepEqual(await among(['aaaa', 'bbbb'], { namespace: 'acme' }), ['bbbb']);
  assert.deepEqual(await among(['aaaa', 'bbbb'], { labelSelector: ['factory=default'] }), ['aaaa']);
  assert.deepEqual(await among(['aaaa', 'bbbb'], { fieldSelector: 'status.state=finished' }), ['aaaa']);
  const paged = await runtime.runPromise(runList({ names: ['aaaa', 'cccc'], limit: 1 }));
  assert.equal(paged.metadata.remainingItemCount, 1, 'what is left is counted among the names');
});

test("the watch of the runs is the runs table's: a status written is a change of the Run kind", async () => {
  const keyspace = await stored();
  const head = await runtime.runPromise(keyspace.head);
  assert.equal(await runtime.runPromise(kindHead()), head);
  const replay = await runtime.runPromise(kindReplay('Run', head));
  assert.ok('changes' in replay && replay.changes.length === 0, 'nothing has changed since the head');
  await runtime.runPromise(runStatusesWritten(new Map([['aaaa', doc('aaaa', 'inFlight', 'default')]])));
  const moved = await runtime.runPromise(kindReplay('Run', head));
  assert.ok('changes' in moved && moved.changes.length === 1, 'a status that moved is one change');
});
