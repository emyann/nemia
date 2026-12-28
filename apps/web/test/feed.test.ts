/**
 * The workflow feed followed (`followFeed`): the queries each event reads again, and how the stream is kept — with streams this file
 * dispatches events on, frames it flushes when it says, and timers it runs by hand.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { QueryClient, QueryObserver, type QueryKey } from '@tanstack/react-query';
import type { FeedStatus } from '../src/lib/feedStatus.ts';
import { END_GRACE_MS, type Frames, type StreamLike } from '../src/lib/follow.ts';
import { feedSinkOf } from '../src/lib/useFeed.ts';
import {
  FALLBACK_MS,
  type FeedStart,
  type FeedSink,
  filterOf,
  FLUSH_MS,
  feedNow,
  followFeed,
  keysOf,
  pace,
  polled,
  REOPEN_MS,
  subscribeFeed,
} from '../src/lib/feed.ts';

/** An EventSource as far as `followFeed` uses it: its state, its events, and `close`. */
class Stream implements StreamLike {
  readyState = 0;
  readonly #target = new EventTarget();
  /**
   * Typed as an EventSource types it: a listener takes a `MessageEvent`, though `open` and `error` reach it as plain events, there as here.
   */
  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    this.#target.addEventListener(type, listener as EventListener);
  }
  dispatchEvent(event: Event) {
    this.#target.dispatchEvent(event);
  }
  readonly start: FeedStart;
  constructor(start: FeedStart) {
    this.start = start;
  }
  close() {
    this.readyState = 2;
  }
  opens() {
    this.readyState = 1;
    this.dispatchEvent(new Event('open'));
  }
  send(type: string, data: object, id = '') {
    this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data), lastEventId: id }));
  }
  /** The connection dropped, or the api ended the response: the EventSource fires `error` as it reconnects by itself. */
  drops() {
    this.readyState = 0;
    this.dispatchEvent(new Event('error'));
  }
  /** Refused — a 400, or a proxy's 5xx: the EventSource fires `error` and closes for good. */
  refused() {
    this.readyState = 2;
    this.dispatchEvent(new Event('error'));
  }
}

/** The feed followed, with every stream opened, the invalidations made, the statuses said, and frames and timers run on demand. */
function followed(sinkOf?: FeedSink) {
  const streams: Stream[] = [];
  const invalidated: QueryKey[][] = [];
  const statuses: FeedStatus[] = [];
  const rereads = { count: 0 };
  let pending: Array<() => void> = [];
  const frames: Frames = { request: (flush) => pending.push(flush), cancel: (frame) => (pending[frame - 1] = () => {}) };
  let clock = 0;
  const timers = new Map<number, { at: number; f: () => void }>();
  let next = 0;
  const follow = followFeed(
    (start) => {
      const stream = new Stream(start);
      streams.push(stream);
      return stream;
    },
    sinkOf ?? { invalidate: (keys) => invalidated.push(keys), reread: () => void (rereads.count += 1) },
    frames,
    {
      set: (f, ms) => {
        timers.set(++next, { at: clock + ms, f });
        return next as unknown as ReturnType<typeof setTimeout>;
      },
      clear: (t) => void timers.delete(t as unknown as number),
    },
  );
  statuses.push(feedNow());
  const unwatch = subscribeFeed(() => statuses.push(feedNow()));
  const stop = () => {
    unwatch();
    follow();
  };
  return {
    streams,
    stream: () => streams[streams.length - 1],
    invalidated,
    statuses,
    rereads,
    stop,
    /** The frame comes: what arrived in it is invalidated, once. */
    frame: () => {
      const due = pending;
      pending = [];
      for (const flush of due) flush();
    },
    /** `ms` pass: each timer due by then runs. */
    pass: (ms: number) => {
      clock += ms;
      // oxlint-disable-next-line unicorn/no-useless-spread -- a snapshot: a timer that runs may set another, which waits for the next pass
      for (const [id, t] of [...timers]) {
        if (t.at > clock) continue;
        timers.delete(id);
        t.f();
      }
    },
    timersSet: () => timers.size,
  };
}

const line = (run: string, step?: string) => ({ at: '2026-09-22T21:00:00.000Z', run, ...(step ? { step } : {}), word: 'running' });

describe('keysOf, polled and filterOf: what each event reads again, and what is polled', () => {
  test("each event names the queries it can change, and no other: a step its run, the list and the inbox, whose started cards show their run's phase, a run the cap too, a removal its record and the cap", () => {
    assert.deepEqual(keysOf('step', 'r-1'), [['runs'], ['runs-open'], ['runs-finished'], ['runs', 'r-1'], ['inbox'], ['daemon']]);
    assert.deepEqual(keysOf('run', 'r-1'), [
      ['runs'],
      ['runs-open'],
      ['runs-finished'],
      ['runs', 'r-1'],
      ['runs', 'r-1', 'steps'],
      ['ceilings'],
      ['inbox'],
      ['daemon'],
    ]);
    assert.deepEqual(keysOf('removed', 'r-1'), [
      ['runs'],
      ['runs-open'],
      ['runs-finished'],
      ['runs', 'r-1'],
      ['runs', 'r-1', 'steps'],
      ['ceilings'],
      ['inbox'],
      ['daemon'],
    ]);
    for (const event of ['step', 'run', 'removed'] as const) {
      assert.ok(
        keysOf(event, 'r-1').every((key) => key[2] !== 'decision' && key[2] !== 'path' && key[2] !== 'lines'),
        `${event} names no decision, path or lines: each is keyed by the run's state, or never moves`,
      );
    }
  });
  test("a daemon's line names no run and reads the daemon's standing alone: nothing of a run's record, the cap or the inbox", () => {
    assert.deepEqual(keysOf('daemon'), [['daemon']]);
  });
  test("a factory's line, its conflicts pending or settled, reads the factories and the daemon's standing, and no key of a run", () => {
    assert.deepEqual(keysOf('factory'), [['factories'], ['daemon']]);
    const f = followed();
    f.stream().opens();
    f.stream().send('factory', { at: '2026-11-11T06:00:00.000Z', factory: 'acme', word: 'conflicts pending' }, '10');
    f.frame();
    assert.deepEqual(f.invalidated, [[['factories'], ['daemon']]], 'read on the line, the board following its event');
    f.stop();
  });
  test("a proposal's line reads each factory's proposals, those that wait and each one read whole, and no key of a run", async () => {
    const client = new QueryClient();
    const keys = [['proposals', 'acme'], ['proposals', 'acme', 'waiting'], ['proposal', 'acme', 'set-1'], ['factories']];
    for (const key of keys) client.setQueryData(key, 1);
    const f = followed(feedSinkOf(client));
    f.stream().opens();
    f.stream().send('proposal', { at: '2026-12-28T06:00:00.000Z', proposal: 'set-1', word: 'awaiting approval' }, '11');
    f.frame();
    f.stop();
    assert.deepEqual(
      keys.filter((key) => client.getQueryState(key)?.isInvalidated),
      keys.slice(0, 3),
    );
  });
  test("the store's line, its pause put or lifted, reads the pause again on the line itself, and no key of a run", () => {
    assert.deepEqual(keysOf('store'), [['pause'], ['pause', 'now'], ['daemon']]);
    const f = followed();
    f.stream().opens();
    f.stream().send(
      'store',
      { at: '2026-10-23T06:00:00.000Z', store: 'store', word: 'store paused', note: 'since 2026-10-23T06:00:00.000Z' },
      '10',
    );
    f.frame();
    assert.deepEqual(f.invalidated, [[['pause'], ['pause', 'now'], ['daemon']]], 'read on the line, not on the pause poll');
    f.stop();
  });
  test('the polled queries are the runs, a run, the cap, and whether a daemon ticks — never a decision, the inbox, or anything else', () => {
    for (const key of [['runs'], ['runs', 'r-1'], ['ceilings'], ['daemon']]) {
      assert.equal(polled(key), true, JSON.stringify(key));
    }
    for (const key of [
      ['runs', 'r-1', 'decision', 'stamp'],
      ['runs', 'r-1', 'steps', 'a', 'tries', 'stamp'],
      ['runs', 'r-1', 'lines'],
      ['inbox'],
      ['inbox', 'card'],
      ['quota'],
      ['workflows'],
      ['ceilings', 'x'],
      ['daemon', 'x'],
    ]) {
      assert.equal(polled(key), false, JSON.stringify(key));
    }
  });
  test('the light answer is polled, for every factory and for one, and no key under a factory is', () => {
    assert.equal(polled(['runs-open']), true);
    assert.equal(polled(['runs-open', 'harbour']), true);
    assert.equal(polled(['runs-open', 'harbour', 'x']), false);
  });
  test('every page of the finished runs is polled and read again on an event, under the one key that stands for them', async () => {
    assert.equal(polled(['runs-finished']), true);
    assert.equal(polled(['runs-finished', null, 2]), true);
    assert.equal(polled(['runs-finished', 'harbour', 1]), true);
    assert.deepEqual(filterOf(['runs-finished']), { queryKey: ['runs-finished'], exact: false });
    const client = new QueryClient();
    const pages: QueryKey[] = [
      ['runs-finished', null, 1],
      ['runs-finished', 'harbour', 3],
    ];
    for (const key of pages) client.setQueryData(key, {});
    for (const event of ['step', 'run', 'removed'] as const) {
      for (const key of pages) client.setQueryData(key, {});
      await Promise.all(keysOf(event, 'a').map((key) => client.invalidateQueries(filterOf(key))));
      assert.deepEqual(
        pages.filter((key) => client.getQueryState(key)?.isInvalidated),
        pages,
        `a ${event} event reads each page again`,
      );
    }
    client.clear();
  });
  test("REFUSED: an event reads a factory's light answer again with every factory's, and still no decision", async () => {
    const seeded: QueryKey[] = [['runs'], ['runs', 'a'], ['runs', 'a', 'decision', 's'], ['runs-open'], ['runs-open', 'harbour']];
    const marked = async (filter: (key: QueryKey) => { queryKey: QueryKey; exact: boolean }) => {
      const client = new QueryClient();
      for (const key of seeded) client.setQueryData(key, {});
      await Promise.all(keysOf('step', 'a').map((key) => client.invalidateQueries(filter(key))));
      const keys = seeded.filter((key) => client.getQueryState(key)?.isInvalidated);
      client.clear();
      return keys;
    };
    assert.deepEqual(await marked(filterOf), [['runs'], ['runs', 'a'], ['runs-open'], ['runs-open', 'harbour']]);
    assert.deepEqual(
      await marked((queryKey) => ({ queryKey, exact: true })),
      [['runs'], ['runs', 'a'], ['runs-open']],
      "invalidated exactly, a factory's answer is left as it was",
    );
    assert.deepEqual(filterOf(['runs']), { queryKey: ['runs'], exact: true });
    assert.deepEqual(filterOf(['runs', 'a']), { queryKey: ['runs', 'a'], exact: true });
    assert.deepEqual(filterOf(['runs', 'a', 'lines']), { queryKey: ['runs', 'a', 'lines'], exact: true });
    assert.deepEqual(filterOf(['runs', 'a', 'steps']), { queryKey: ['runs', 'a', 'steps'], exact: false });
    assert.deepEqual(filterOf(['runs-open']), { queryKey: ['runs-open'], exact: false });
  });
  test("REFUSED: every read of the inbox — every card, the cards in play, a selector's, a card's page — is read again on a step's, a run's and a removal's event: a started card shows its run's phase", async () => {
    const inbox: QueryKey[] = [
      ['inbox'],
      ['inbox', { all: true }],
      ['inbox', { all: true }, { selector: 'team=core' }],
      ['inbox', { selector: 'team=core' }],
      ['inbox', 'cache-the-views-k2q9'],
    ];
    const marked = async (event: 'step' | 'run' | 'removed', filter = filterOf) => {
      const client = new QueryClient();
      for (const key of inbox) client.setQueryData(key, {});
      await Promise.all(keysOf(event, 'a').map((key) => client.invalidateQueries(filter(key))));
      const keys = inbox.filter((key) => client.getQueryState(key)?.isInvalidated);
      client.clear();
      return keys;
    };
    for (const event of ['step', 'run', 'removed'] as const) assert.deepEqual(await marked(event), inbox, `a ${event} event`);
    assert.deepEqual(
      await marked('run', (queryKey) => ({ queryKey, exact: true })),
      [['inbox']],
      'invalidated exactly, the Inbox page, a label page and a card page are left as they were',
    );
  });
  test("a step's tries and told are read again by a run's event and a removal, by prefix, and never by a step's: it moves their stamp", async () => {
    const subs: QueryKey[] = [
      ['runs', 'a', 'steps', 'plan', 'tries', 's'],
      ['runs', 'a', 'steps', 'plan', 'told', 's'],
    ];
    const seeded: QueryKey[] = [...subs, ['runs', 'a', 'lines'], ['runs', 'b', 'steps', 'plan', 'tries', 's']];
    const marked = async (event: 'step' | 'run' | 'removed') => {
      const client = new QueryClient();
      for (const key of seeded) client.setQueryData(key, {});
      await Promise.all(keysOf(event, 'a').map((key) => client.invalidateQueries(filterOf(key))));
      const keys = seeded.filter((key) => client.getQueryState(key)?.isInvalidated);
      client.clear();
      return keys;
    };
    assert.deepEqual(await marked('step'), [], "a step's event reads the object, whose stamp says which step moved");
    assert.deepEqual(await marked('run'), subs, "a run's event: an artifact pruned moves no stamp");
    assert.deepEqual(await marked('removed'), subs);
  });
});

describe('followFeed: how the stream is kept, opened again, and stopped', () => {
  test('the polls slow while the stream is open, and come back to their pace while it is not', () => {
    const f = followed();
    assert.equal(pace(5_000), 5_000, 'connecting: polled at its own pace');
    f.stream().opens();
    assert.equal(pace(5_000), FALLBACK_MS, 'open: the fallback');
    assert.ok(FALLBACK_MS > 5_000);

    f.stream().drops();
    assert.equal(pace(5_000), 5_000, 'dropped, and resumed by the EventSource: its own pace until it is back');
    f.stream().opens();
    assert.equal(pace(5_000), FALLBACK_MS);
    assert.equal(f.streams.length, 1, 'the EventSource resumed it: none opened here');

    f.stream().send('unreadable', { error: 'EIO', retrying: true });
    assert.equal(pace(5_000), 5_000, 'the api cannot read the feed for now: polled');
    f.stream().send('readable', {});
    assert.equal(pace(5_000), FALLBACK_MS, 'it reads again');
    assert.deepEqual(f.statuses, ['connecting', 'open', 'down', 'open', 'down', 'open']);
    assert.equal(f.rereads.count, 4, 'the first open reads nothing again; each move after it does');

    f.stop();
    assert.equal(pace(5_000), 5_000, 'stopped: nothing follows');
  });
  test('a feed cut under the cursor is closed on the `error` fired as the api ends the response — not on the event — and opened again from the end', () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('step', line('r-1', 'plan'), '10');
    const cut = f.stream();
    cut.send('unreadable', { error: 'cursor 10 is past the end of the feed', retrying: false });
    assert.equal(cut.readyState, 1, 'not closed on the event: the response is still on its way');
    assert.equal(f.statuses.at(-1), 'down');
    cut.drops();
    assert.equal(cut.readyState, 2, 'closed once the api has ended the response, before the EventSource reconnects');
    assert.equal(f.streams.length, 2, 'and opened again');
    assert.equal(f.stream().start, 'end', 'from the feed’s end: the cursor is what the api cannot read from');
    f.stream().opens();
    assert.equal(f.statuses.at(-1), 'open');
    assert.equal(f.rereads.count, 2, 'a cut feed reread once on down and once on open');
    assert.equal(f.timersSet(), 0, 'no grace left running');
    f.stop();
  });
  test("a person's ask of a run reads that run and the lists again before any line of it, and moves no cursor", () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('step', line('r-1', 'plan'), '10');
    f.stream().send('asked', { run: 'r-2' }, '');
    f.frame();
    const keys = f.invalidated.flat().map((key) => JSON.stringify(key));
    assert.ok(keys.includes('["runs","r-2"]') && keys.includes('["runs-open"]'));
    f.stream().refused();
    f.pass(REOPEN_MS);
    assert.deepEqual(f.streams.at(-1)?.start, { after: '10' });
    f.stop();
  });
  test('a cut feed whose response never ends is closed after the grace, and opened again from the end', () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('step', line('r-1', 'plan'), '10');
    const cut = f.stream();
    cut.send('unreadable', { error: 'the feed was replaced', retrying: false });
    f.pass(END_GRACE_MS - 1);
    assert.equal(cut.readyState, 1, 'given its grace');
    f.pass(1);
    assert.equal(cut.readyState, 2);
    assert.deepEqual(
      f.streams.map((s) => s.start),
      ['end', 'end'],
    );
    f.stop();
  });
  test('a stream the api refused is opened again after a while from the last event read, and from the end if that is refused before it opens', () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('run', line('r-1'), '10');
    f.stream().send('step', line('r-1', 'plan'), '42');
    f.stream().refused();
    assert.equal(f.statuses.at(-1), 'down');
    assert.equal(pace(5_000), 5_000);
    f.pass(REOPEN_MS - 1);
    assert.equal(f.streams.length, 1, 'not at once');
    f.pass(1);
    assert.deepEqual(
      f.streams.map((s) => s.start),
      ['end', { after: '42' }],
      'from the last event read',
    );

    f.stream().refused();
    f.pass(REOPEN_MS);
    assert.deepEqual(
      f.streams.map((s) => s.start),
      ['end', { after: '42' }, 'end'],
      "refused again before it opened, the cursor may be what is refused (a 400 reads as a proxy's 5xx does): the next goes from the end",
    );
    f.stream().refused();
    f.pass(REOPEN_MS);
    assert.deepEqual(
      f.streams.map((s) => s.start),
      ['end', { after: '42' }, 'end', 'end'],
      'one from the end refused too, while the api is not there yet, is tried again from the end',
    );
    f.stream().opens();
    assert.equal(f.statuses.at(-1), 'open');
    f.stop();
  });
  test('a dropped connection is left to the EventSource, which resumes it with the last id: nothing is opened here', () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('step', line('r-1', 'plan'), '10');
    f.stream().drops();
    f.pass(REOPEN_MS * 3);
    assert.equal(f.streams.length, 1);
    assert.equal(f.stream().readyState, 0, 'still the EventSource’s to reconnect');
    f.stop();
  });
  test('stopping closes the stream, and cancels what was pending: the frame, the grace and the reopening', () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('step', line('r-1', 'plan'), '10');
    f.stop();
    assert.equal(f.stream().readyState, 2);
    f.frame();
    assert.deepEqual(f.invalidated, [], 'the frame asked for before the stop invalidates nothing');

    const refused = followed();
    refused.stream().opens();
    refused.stream().refused();
    refused.stop();
    refused.pass(REOPEN_MS);
    assert.equal(refused.streams.length, 1, 'no reopening after a stop');

    const cut = followed();
    cut.stream().opens();
    cut.stream().send('unreadable', { error: 'cut', retrying: false });
    cut.stop();
    assert.equal(cut.timersSet(), 0, 'the grace is cancelled');
    cut.pass(END_GRACE_MS);
    assert.equal(cut.streams.length, 1);
  });
});

describe('feedSinkOf: the first open reads nothing again, and a reopen after a drop does', () => {
  test('the first open reads no active polled query again, each move after a drop does, and a query nobody polls is never read', async () => {
    const client = new QueryClient();
    const calls = { runs: 0, factories: 0 };
    const observe = (queryKey: QueryKey, name: keyof typeof calls) => {
      client.setQueryData(queryKey, 'first');
      return new QueryObserver(client, {
        queryKey,
        queryFn: () => Promise.resolve(String((calls[name] += 1))),
        staleTime: Infinity,
      }).subscribe(() => undefined);
    };
    const unsubscribe = [observe(['runs-open'], 'runs'), observe(['factories'], 'factories')];
    const f = followed(feedSinkOf(client));
    f.stream().opens();
    assert.equal(client.isFetching(), 0, 'the first open starts no read');
    assert.equal(calls.runs, 0, 'the first open reads nothing again');
    f.stream().drops();
    await vi.waitFor(() => assert.equal(calls.runs, 1, 'down reads the polled query'));
    f.stream().opens();
    await vi.waitFor(() => assert.equal(calls.runs, 2, 'a reopen after a drop reads it again'));
    assert.equal(calls.factories, 0, 'a query nobody polls is read by no move');
    f.stop();
    for (const stop of unsubscribe) stop();
    client.clear();
  });
  test('a stream refused before it ever opened reads nothing, and its reopening after REOPEN_MS reads once', async () => {
    const client = new QueryClient();
    let reads = 0;
    client.setQueryData(['runs-open'], 'first');
    const stopObserving = new QueryObserver(client, {
      queryKey: ['runs-open'],
      queryFn: () => Promise.resolve(String((reads += 1))),
      staleTime: Infinity,
    }).subscribe(() => undefined);
    const f = followed(feedSinkOf(client));
    f.stream().refused();
    assert.equal(client.isFetching(), 0);
    assert.equal(reads, 0, 'refused before it ever opened: nothing to read again');
    f.pass(REOPEN_MS);
    f.stream().opens();
    await vi.waitFor(() => assert.equal(reads, 1, 'its reopening after being down reads once'));
    f.stop();
    stopObserving();
    client.clear();
  });
});

describe('followFeed: the status held once a page, and told to whoever watches it', () => {
  test('the one copy is connecting before the stream opens and open after, and each move is told to a watcher', () => {
    const f = followed();
    assert.equal(feedNow(), 'connecting');
    let told = 0;
    const unwatch = subscribeFeed(() => (told += 1));
    f.stream().opens();
    assert.equal(feedNow(), 'open');
    assert.equal(told, 1);
    f.stream().drops();
    assert.equal(feedNow(), 'down');
    unwatch();
    f.stream().opens();
    assert.equal(told, 2, 'a watcher that stopped watching is not told');
    f.stop();
  });
  test('a follower stopped rests the status at connecting and tells nobody; the next follower says where it starts all the same', () => {
    const f = followed();
    f.stream().opens();
    f.stop();
    assert.equal(feedNow(), 'connecting');
    assert.deepEqual(f.statuses, ['connecting', 'open']);
    const g = followed();
    assert.deepEqual(g.statuses, ['connecting'], 'begun at rest, it starts at connecting');
    assert.equal(g.rereads.count, 0, 'and reads nothing');
    g.stop();
  });
});

describe("followFeed: what the stream's events read again, a frame or a second at a time", () => {
  test('a run removed has its record read again, exactly: the read that finds none is how a page open on it learns it is gone', () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('removed', line('r-1'), '10');
    f.frame();
    const keys = f.invalidated[0].map((k) => JSON.stringify(k));
    assert.ok(keys.includes(JSON.stringify(['runs', 'r-1'])), `the run's record is read again: ${keys.join(' ')}`);
    assert.deepEqual(
      keysOf('removed', 'r-1').filter((key) => key[0] === 'runs' && key.length > 1),
      [
        ['runs', 'r-1'],
        ['runs', 'r-1', 'steps'],
      ],
      "its record and its steps' reads, and never its decision or another run's",
    );
    f.stop();
  });
  test('every event reads again whether a daemon ticks, exactly: a line on the feed is written by a tick', () => {
    const f = followed();
    f.stream().opens();
    for (const [event, id] of [
      ['step', '10'],
      ['run', '20'],
      ['removed', '30'],
    ] as const) {
      assert.deepEqual(
        keysOf(event, 'r-1').filter((key) => key[0] === 'daemon'),
        [['daemon']],
        `${event} reads ['daemon'], and nothing under it`,
      );
      f.stream().send(event, line('r-1', event === 'step' ? 'plan' : undefined), id);
      f.frame();
      const read = f.invalidated.length;
      assert.ok(
        f.invalidated.at(-1)!.some((k) => JSON.stringify(k) === JSON.stringify(['daemon'])),
        `a ${event} event alone reads the daemon again`,
      );
      f.pass(FLUSH_MS);
      assert.equal(f.invalidated.length, read, 'and nothing more once the gathering second is up with no line in it');
    }
    f.stop();
  });
  test("a daemon's start line is seen on the feed, not on the fallback a minute later", () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('daemon', { at: '2026-09-22T21:00:00.000Z', daemon: 4242, word: 'daemon started' }, '10');
    f.frame();
    assert.deepEqual(f.invalidated, [[['daemon']]], "the daemon's standing is read again on the line itself, and no key of a run is");
    f.stop();
  });
  test("REFUSED: an event whose data does not decode by objects' schema is left out, read neither as a line nor as a failed read", () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('step', { run: 'r-1', step: 'plan' }, '10');
    f.stream().send('unreadable', { error: 'EIO' });
    f.frame();
    f.pass(END_GRACE_MS);
    assert.deepEqual(f.invalidated, [], 'a line with no time and no word moves no query');
    assert.deepEqual(f.statuses, ['connecting', 'open'], 'a failed read that does not say whether it retries is not said down');
    assert.equal(f.streams.length, 1, 'nor is the stream closed and opened again as a cut feed');
    f.stop();
  });
  test('the events that arrive together are read again once a frame, each key once, and each run named has its record read', () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('step', line('r-1', 'plan'), '10');
    f.stream().send('step', line('r-1', 'implement'), '20');
    f.stream().send('run', line('r-1'), '30');
    f.stream().send('step', line('r-2', 'plan'), '40');
    assert.deepEqual(f.invalidated, [] as QueryKey[][], 'nothing before the frame');
    f.frame();
    assert.equal(f.invalidated.length, 1, 'one invalidation for the frame');
    assert.deepEqual(
      new Set(f.invalidated[0].map((k) => JSON.stringify(k))),
      new Set(
        [
          ['runs'],
          ['runs-open'],
          ['runs-finished'],
          ['runs', 'r-1'],
          ['runs', 'r-1', 'steps'],
          ['ceilings'],
          ['inbox'],
          ['daemon'],
          ['runs', 'r-2'],
        ].map((k) => JSON.stringify(k)),
      ),
    );
    assert.equal(f.invalidated[0].length, 9, 'each key once');
    f.frame();
    assert.equal(f.invalidated.length, 1, 'an empty frame invalidates nothing');
    f.stop();
  });
  test('a burst is read once a second: a hundred lines, one a frame, are read once when the second is up, and a line after a quiet second on the next frame', () => {
    const f = followed();
    f.stream().opens();
    f.stream().send('step', line('r-0', 'plan'), '1');
    f.frame();
    assert.equal(f.invalidated.length, 1, 'the first line, after a quiet second, is read on the next frame');

    for (let i = 1; i <= 100; i += 1) {
      f.stream().send('step', line(`r-${i}`, 'plan'), String(i + 1));
      f.frame();
    }
    assert.equal(f.invalidated.length, 1, 'a hundred lines inside the second read nothing more, however many frames came');
    f.pass(FLUSH_MS - 1);
    assert.equal(f.invalidated.length, 1, 'not before the second is up');
    f.pass(1);
    assert.equal(f.invalidated.length, 2, 'gathered and read once, when it is up');
    assert.equal(
      f.invalidated[1].filter((key) => key.length === 2 && key[0] === 'runs').length,
      100,
      'every run the burst named has its record read, in that one read',
    );

    f.pass(FLUSH_MS);
    assert.equal(f.invalidated.length, 2, 'a quiet second reads nothing and sets no timer');
    assert.equal(f.timersSet(), 0);
    f.stream().send('step', line('r-late', 'plan'), '200');
    f.frame();
    assert.equal(f.invalidated.length, 3, 'a line after a quiet second is read on the next frame');
    f.stop();
    assert.equal(f.timersSet(), 0, 'and the gathering second is cancelled by the stop');
  });
  test('an event a replaced stream still dispatches is not read: only the current stream counts', () => {
    const f = followed();
    f.stream().opens();
    const old = f.stream();
    old.send('unreadable', { error: 'cut', retrying: false });
    old.drops();
    f.stream().opens();
    old.send('step', line('r-9', 'plan'), '99');
    f.frame();
    assert.deepEqual(f.invalidated, []);
    f.stop();
  });
});
