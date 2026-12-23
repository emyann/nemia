/**
 * A read the feed invalidates while it is out is aborted, not left to run on beside the one that replaces it: each polled query hands its
 * `queryFn`'s `signal` to the request. A call aborted rejects with the signal's reason, no refusal; and a loader whose first read is
 * cancelled before it answers reads it once more.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { InfiniteQueryObserver, QueryClient, QueryObserver, type QueryKey } from '@tanstack/react-query';
import { DaemonRead } from 'objects';
import { call, read } from '../src/lib/api/objects.ts';
import { ReadRefusal, UnreadAnswer } from '../src/lib/api/read.ts';
import { ceilingsQuery } from '../src/lib/api/ceilings.ts';
import { daemonQuery } from '../src/lib/api/daemon.ts';
import { factoriesQuery } from '../src/lib/api/factories.ts';
import { runObjectQuery } from '../src/lib/api/run.ts';
import { finishedPagesQuery, finishedRunsQuery, openRunsQuery, runsSelectedQuery } from '../src/lib/api/runs.ts';
import { ensured } from '../src/lib/ensured.ts';
import { filterOf } from '../src/lib/feed.ts';
import { loadWorkflowsIn } from '../src/lib/placed.ts';
import { apiAnswers } from './network.ts';

/** The api holding each answer until its request is aborted: the signals it saw, and a wait for the n-th request to arrive. */
function holding() {
  const signals: AbortSignal[] = [];
  const arrivals: { promise: Promise<void>; resolve: () => void }[] = [];
  const arrival = (n: number) => {
    while (arrivals.length <= n) {
      let resolve = () => {};
      const promise = new Promise<void>((r) => (resolve = r));
      arrivals.push({ promise, resolve });
    }
    return arrivals[n].promise;
  };
  apiAnswers(
    (_url, sent) =>
      new Promise<Response>((_resolve, reject) => {
        signals.push(sent.signal);
        void arrival(signals.length - 1);
        arrivals[signals.length - 1].resolve();
        sent.signal.addEventListener('abort', () => reject(new TypeError('aborted')));
      }),
  );
  return { signals, arrival };
}

const polled = [
  ['runs, every one', runsSelectedQuery('')],
  ['runs, by a label', runsSelectedQuery('area=board')],
  ['open runs', openRunsQuery()],
  ["one factory's open runs", openRunsQuery('f')],
  ['finished runs', finishedRunsQuery(undefined, [])],
  ["one factory's finished runs, from a token", finishedRunsQuery('f', ['tok'])],
  ["a run's object", runObjectQuery('r-1')],
  ['the cap', ceilingsQuery],
  ['the daemon', daemonQuery],
] as const;

for (const [name, options] of polled) {
  test(`a read of ${name} that the feed invalidates while it is out is aborted, and its data stands`, async (t) => {
    const { signals, arrival } = holding();
    const client = new QueryClient();
    const key: QueryKey = options.queryKey;
    client.setQueryData(key, 'stale', { updatedAt: 0 });
    const observer = new QueryObserver(client, { ...options, refetchInterval: false, staleTime: 0, retry: false } as never);
    t.onTestFinished(observer.subscribe(() => {}));
    await arrival(0);
    void client.invalidateQueries(filterOf(key));
    await arrival(1);
    assert.equal(signals[0].aborted, true, 'the first read was aborted');
    assert.equal(signals[1].aborted, false, 'the second runs on');
    const state = client.getQueryState(key);
    assert.equal(state?.error, null);
    assert.notEqual(state?.status, 'error');
  });
}

test("a read of the finished runs' pages that the feed invalidates while it is out is aborted", async (t) => {
  const { signals, arrival } = holding();
  const client = new QueryClient();
  const options = finishedPagesQuery();
  client.setQueryData(options.queryKey, { pages: [{ asOf: '', total: 0, runs: [], continue: null }], pageParams: [null] });
  const observer = new InfiniteQueryObserver(client, { ...options, staleTime: 0, retry: false } as never);
  t.onTestFinished(observer.subscribe(() => {}));
  await arrival(0);
  void client.invalidateQueries(filterOf(options.queryKey));
  await arrival(1);
  assert.equal(signals[0].aborted, true);
  assert.equal(client.getQueryState(options.queryKey)?.error, null);
});

test('a page that waits on the factories reads them again where the page before it, leaving, had their read aborted', async (t) => {
  const { signals, arrival } = holding();
  const client = new QueryClient();
  const leave = new QueryObserver(client, factoriesQuery).subscribe(() => {});
  t.onTestFinished(() => client.clear());
  await arrival(1);
  void loadWorkflowsIn(client, { factory: 'f' }).catch(() => undefined);
  leave();
  await arrival(3);
  assert.deepEqual(
    signals.map((signal) => signal.aborted),
    [true, true, false, false],
    'the factories and their commands, aborted and read again',
  );
});

test("a call aborted rejects with the signal's reason, as no refusal and no unread answer", async () => {
  const { arrival } = holding();
  const controller = new AbortController();
  const answer = call((c) => c.server.daemon({ query: { include: 'daemon' } }), read(DaemonRead), controller.signal);
  await arrival(0);
  controller.abort();
  await assert.rejects(answer, (error) => {
    assert.equal(error, controller.signal.reason);
    assert.equal(error instanceof ReadRefusal || error instanceof UnreadAnswer, false);
    return true;
  });
});

test('a loader whose first read was cancelled, its last observer having left while it was out, reads it once more', async () => {
  const client = new QueryClient();
  let reads = 0;
  const options = {
    queryKey: ['cancelled'],
    queryFn: ({ signal }: { signal: AbortSignal }) => {
      reads += 1;
      if (reads > 1) return Promise.resolve('read');
      return new Promise<string>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    },
  };
  const observer = new QueryObserver(client, options);
  const leave = observer.subscribe(() => {});
  const loading = ensured(() => client.ensureQueryData(options));
  leave();
  assert.equal(await loading, 'read');
  assert.equal(reads, 2);
});
