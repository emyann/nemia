/**
 * A runs list, and the watch of the runs, make no read of the store: with the runs' statuses recorded and the status cache filled, a plain
 * list, a page, a list by label, a list asked by state, the replay of the runs from a revision and the head they hold to read none of
 * the keyspace's records, keys or revisions. A planted read — the status of the runs read from the keyspace on the list's path — shows
 * the count sees one.
 *
 * On a store of its own, the cache the one a serving process gives (`statusCacheLayer`), its statuses written through the controller's
 * writer, the keyspace's reads counted by a watching spy on its client.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer, ManagedRuntime } from 'effect';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../src/config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { kindHead, kindReplay } from '../src/list-watch/kind-watch.store.ts';
import { runList } from '../src/run-list/run-list.verb.ts';
import { recordIn, runStatusesHeld, runStatusesWritten } from '../src/run-status/run-status.store.ts';
import type { StatusDoc } from '../src/run-status/run-status.ts';
import { statusCacheLayer, statusHead } from '../src/run-status/status-cache.store.ts';
import { steeredClock } from './steered.ts';

const home = scratch('nemia-list-reads-');
const runtime = ManagedRuntime.make(Layer.mergeAll(StoreRoot.layer(home), statusCacheLayer('1 hour'), steeredClock().layer));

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

/** The methods of the keyspace's client that read the store; its `head` is read by a counted stand-in of its own. */
const READS = ['get', 'list', 'revisions', 'touched', 'since', 'before'] as const;

test('a runs list and the watch of the runs read nothing of the store', async () => {
  await runtime.runPromise(
    runStatusesWritten(
      new Map([
        ['aaaa', doc('aaaa', 'finished', 'default')],
        ['bbbb', doc('bbbb', 'inFlight', 'acme')],
        ['cccc', doc('cccc', 'waiting', 'default')],
      ]),
    ),
  );
  const first = await runtime.runPromise(runList({}));
  assert.deepEqual(
    first.items.map((item) => item.metadata.name),
    ['aaaa', 'bbbb', 'cccc'],
    'the cache fills with what the controller recorded',
  );
  const head = await runtime.runPromise(statusHead());
  const keyspace = await runtime.runPromise(keyspaceAt(keyspaceFile(home)));
  const spies = READS.map((name) => vi.spyOn(keyspace, name));
  const realHead = keyspace.head;
  let headsRead = 0;
  Object.assign(keyspace, { head: Effect.suspend(() => (headsRead++, realHead)) });
  const reads = () => headsRead + spies.reduce((sum, spy) => sum + spy.mock.calls.length, 0);

  const plain = await runtime.runPromise(runList({}));
  const paged = await runtime.runPromise(runList({ limit: 1 }));
  const labelled = await runtime.runPromise(runList({ labelSelector: ['factory=acme'] }));
  const unfinished = await runtime.runPromise(runList({ fieldSelector: 'status.state!=finished' }));
  const finished = await runtime.runPromise(runList({ fieldSelector: 'status.state=finished' }));
  const replay = await runtime.runPromise(kindReplay('Run', head));
  const held = await runtime.runPromise(kindHead('Run'));

  assert.equal(reads(), 0, 'no list, replay or head touched the store');
  assert.equal(plain.items.length, 3);
  assert.equal(paged.items.length, 1);
  assert.deepEqual(
    labelled.items.map((item) => item.metadata.name),
    ['bbbb'],
  );
  assert.deepEqual(
    unfinished.items.map((item) => item.metadata.name),
    ['bbbb', 'cccc'],
  );
  assert.deepEqual(
    finished.items.map((item) => item.metadata.name),
    ['aaaa'],
  );
  assert.ok('changes' in replay && replay.changes.length === 0);
  assert.equal(held, head);
  assert.equal(plain.metadata.resourceVersion, String(head), 'a list stands at the revision the cache has read to');

  await runtime.runPromise(runStatusesHeld());
  assert.ok(reads() > 0, 'a planted read of the statuses is counted');
  Object.assign(keyspace, { head: realHead });
  for (const spy of spies) spy.mockRestore();
});
