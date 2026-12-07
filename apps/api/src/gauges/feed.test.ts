/**
 * The workflow feed over HTTP: GET /api/feed/stream, what the tick judged of each run and step, as server-sent events.
 *
 * At shipped defaults: a store of the file's own, whose feed is written by the package's own writer (`emitFeed`) on the app's runtime,
 * as the daemon in the api's process writes it, or with no hub, as another process writes it. What the stream sends is held to what the
 * feed says: each line, named by what it is about, its id the cursor just after it. Its readers are counted as the package counts them
 * (`FEED_FOLLOWERS`), so a stream whose reader went and left one behind fails here.
 * The store is the harness's scratch one (`root`, test/harness.ts). A socket is served by the adaptor's server, which, given no
 * `createServer`, is a plain `http.Server`, not one of the HTTP/2 servers its type also allows.
 */
import '../../test/harness.ts';
import { story } from 'test-kit/checkpoints';
import { until, WAITED, type Waiter } from '../../test/waits.ts';
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createAdaptorServer } from '@hono/node-server';
import { type Duration, Effect, Layer, Logger, Metric, Schema, Stream } from 'effect';
import { FeedStreamEvent } from 'objects';
import { app, appOf, liveOf, runtime } from '../app.ts';
import { Beats } from '../layer.ts';
import { StoreRoot } from '../store.ts';
import { feedEvents, OPENED } from './feed.ts';
import {
  BOOKMARK_EVERY,
  emitFeed,
  FEED_FOLLOWERS,
  feedFile,
  type FeedLine,
  freshFeedMemo,
  parseSelectors,
  readFeed,
  type Selectors,
} from 'agent-orchestrator';
import { PERSON_TOKEN, root } from '../../test/harness.ts';

type FeedWords = import('agent-orchestrator').FeedWords;

const STREAM = '/api/feed/stream';

/**
 * A store whose feed is gone, and a writer that has read none of it — the tick's memo, started afresh. Returns one pass, as the tick hands
 * the feed what it judged — the runs it judged, by id, and the ones the last pass judged and this one does not as gone — written on the
 * app's runtime, its lines published to the app's streams; and
 * one written as another process writes it (`elsewhere`), with no hub, whose lines a stream reads from the file alone.
 */
const emptyFeed = () => {
  fs.rmSync(feedFile(root), { force: true });
  const memo = freshFeedMemo();
  let said = new Set<string>();
  const written = (runs: Record<string, FeedWords>) => {
    const gone = new Set([...said].filter((id) => !(id in runs)));
    said = new Set(Object.keys(runs));
    return emitFeed(new Map(Object.entries(runs)), { memo, gone }).pipe(Effect.provide(Logger.layer([])));
  };
  return Object.assign((runs: Record<string, FeedWords>) => runtime.runPromise(written(runs)), {
    elsewhere: (runs: Record<string, FeedWords>) =>
      Effect.runPromise(written(runs).pipe(Effect.provide(StoreRoot.layer(path.dirname(feedFile(root)))))),
  });
};
const planAt = (word: string, note?: string) =>
  ({
    run: { word: 'running' },
    steps: [{ name: 'plan', word, ...(note ? { note } : {}) }],
  }) satisfies FeedWords;
const end = () => readFeed(root, 0).cursor;
/** A run running, at each step named, all at `running`: the words a pass hands the feed for it. */
const steps = (...named: readonly string[]) =>
  ({
    run: { word: 'running' },
    steps: named.map((name) => ({ name, word: 'running' })),
  }) satisfies FeedWords;

type Block = { event?: string; data?: string; id?: string };
/**
 * Server-sent events as a reader gets them: the fields of each block, a comment line read as nothing, as an EventSource reads it, and the
 * `opened` event the stream opens with skipped, as every reader of it skips it (`OPENED`).
 */
const blocks = (text: string) => sent(text).filter((block) => block.event !== OPENED.event) satisfies Block[];

/** Every block of server-sent events, the `opened` event among them. */
const sent = (text: string) =>
  text
    .split('\n\n')
    .map((block) =>
      block
        .split('\n')
        .filter((line) => !line.startsWith(':'))
        .join('\n'),
    )
    .filter((block) => block.trim())
    .map((block) =>
      Object.fromEntries(
        block.split('\n').map((line) => {
          const colon = line.indexOf(': ');
          return [line.slice(0, colon), line.slice(colon + 2)];
        }),
      ),
    ) satisfies Block[];

/**
 * Read a stream until `holds` holds for the blocks it has sent, or it ends: one chunk an ask, so the wait is paced by the stream itself,
 * never by a length of time, and ends at its test's timeout when what it waits for never comes.
 *
 * @param t the test that waits
 * @param reader the stream's reader
 * @param text what the stream has sent so far, kept between reads of the same stream
 * @param holds what the blocks sent must come to
 * @returns the whole blocks sent, once `holds` holds for them; or every block, once the stream ends
 */
function readUntil(t: Waiter, reader: ReadableStreamDefaultReader<Uint8Array>, text: { value: string }, holds: (said: Block[]) => boolean) {
  const decoder = new TextDecoder();
  const complete = () => blocks(text.value.slice(0, text.value.lastIndexOf('\n\n') + 2));
  return until(
    t,
    async () => {
      if (holds(complete())) return complete();
      const { done, value } = await reader.read();
      if (done) return blocks(text.value);
      text.value += decoder.decode(value, { stream: true });
      return holds(complete()) && complete();
    },
    () => `the events waited for, from a stream that had sent ${complete().length}: ${text.value}`,
    { everyMs: 0 },
  ) satisfies Promise<Block[]>;
}

/** A stream opened on the api, and a reader of it. */
const open = async (query = '', headers: Record<string, string> = {}, over: { request: typeof app.request } = app) => {
  const res = await over.request(`${STREAM}${query}`, { headers });
  assert.equal(res.status, 200, await (res.status === 200 ? '' : res.text()));
  return { res, reader: res.body!.getReader(), text: { value: '' } };
};

/**
 * The feed's live readers in this process, as the package counts them (`FEED_FOLLOWERS`). A reader gone is counted until its stream's scope
 * has closed, and a stream read through `app.request` may take a turn of the event loop: a count is waited for, at a pace (`until`),
 * never read once after a close.
 */
const followers = () => Effect.runSync(Metric.value(FEED_FOLLOWERS)).value;

describe(
  'A board follows the feed: a transition arrives as it is written, the stream opens with an event of its own, resumes after Last-Event-ID or from its end, and carries the daemon line, a denial and a line another process wrote',
  WAITED,
  () => {
    const s = story(test);
    s.test(
      "a transition the tick writes to the feed arrives on the stream as it is written: named by what it is about, the line as data, the feed's end as its id",
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-1': planAt('running') });
        const from = end();
        const { res, reader, text } = await open(`?after=${from}`);
        try {
          assert.match(res.headers.get('content-type') ?? '', /^text\/event-stream/);

          const [gate] = await pass({ 'r-1': planAt('awaiting approval', 'approve it: nemia approve r-1 plan') });
          let said = await readUntil(t, reader, text, (s) => s.length >= 1);
          assert.deepEqual(
            said,
            [{ event: 'step', data: JSON.stringify(gate), id: String(end()) }],
            'the gate, and nothing that was there before the cursor',
          );

          const [done] = await pass({
            'r-1': {
              run: { word: 'done' },
              steps: [{ name: 'plan', word: 'awaiting approval', note: 'approve it: nemia approve r-1 plan' }],
            },
          });
          said = await readUntil(t, reader, text, (s) => s.length >= 2);
          assert.deepEqual(said[1], { event: 'run', data: JSON.stringify(done), id: String(end()) });

          const [removed] = await pass({});
          said = await readUntil(t, reader, text, (s) => s.length >= 3);
          assert.deepEqual(said[2], { event: 'removed', data: JSON.stringify(removed), id: String(end()) });
          assert.equal(JSON.parse(said[2].data).word, 'removed');
        } finally {
          await reader.cancel();
        }
      },
    );
    s.test(
      'a stream says it is open before its first line, as an `opened` event every reader skips: a feed with no line yet still answers, through a proxy that sends a head with its first bytes',
      async (t) => {
        const pass = emptyFeed();
        const { reader, text } = await open();
        try {
          const [first] = await pass({ 'r-1': planAt('running') });
          const said = await readUntil(t, reader, text, (s) => s.length >= 1);
          assert.deepEqual(sent(text.value)[0], { event: 'opened', data: '' }, `the stream's first event, before any line: ${text.value}`);
          assert.equal(said[0].data, JSON.stringify(first), 'then the first line, the opening skipped');
        } finally {
          await reader.cancel();
        }
      },
    );
    s.test(
      'a stream opened with no cursor reads the feed from the start; one reconnected with Last-Event-ID resumes after that event, over any `after` in its address',
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-1': planAt('running') });
        assert.equal(readFeed(root, 0).lines.length, 2);
        await pass({ 'r-1': planAt('succeeded') });
        const lines = readFeed(root, 0).lines;
        assert.equal(lines.length, 3);

        const first = await open();
        const all = await readUntil(t, first.reader, first.text, (s) => s.length >= 3);
        await first.reader.cancel();
        assert.deepEqual(
          all.map((b) => [b.event, b.data]),
          lines.map((l) => ['step' in l && l.step ? 'step' : 'run', JSON.stringify(l)]),
        );
        assert.equal(all[2].id, String(end()));
        for (const [i, b] of all.entries())
          assert.deepEqual(
            readFeed(root, Number(b.id)).lines,
            lines.slice(i + 1),
            `event ${i}: its id is where a read takes up after that line, and no other`,
          );

        const again = await open('?after=0', { 'Last-Event-ID': all[0].id });
        const resumed = await readUntil(t, again.reader, again.text, (s) => s.length >= 2);
        await pass({ 'r-1': planAt('failed') });
        const more = await readUntil(t, again.reader, again.text, (s) => s.length >= 3);
        await again.reader.cancel();
        assert.deepEqual(
          resumed.map((b) => b.id),
          all.slice(1).map((b) => b.id),
          'the header wins over the address: the second and third, not the first',
        );
        assert.equal(JSON.parse(more[2].data).word, 'failed', 'and then what is written next');

        const fromSecond = await open(`?after=${all[1].id}`);
        const third = await readUntil(t, fromSecond.reader, fromSecond.text, (s) => s.length >= 2);
        await fromSecond.reader.cancel();
        assert.deepEqual(
          third.map((b) => b.id),
          [all[2].id, more[2].id],
          'from the second event on',
        );

        const empty = await open('?after=');
        const whole = await readUntil(t, empty.reader, empty.text, (s) => s.length >= 4);
        await empty.reader.cancel();
        assert.equal(whole[0].id, all[0].id, 'an empty `after` is none: from the start');
      },
    );
    s.test('`from=end` starts the stream at the feed as it stands: none of the lines it holds, and the next one written', async (t) => {
      const pass = emptyFeed();
      await pass({ 'r-1': planAt('running') });
      const { reader, text } = await open('?from=end');
      try {
        const [gate] = await pass({ 'r-1': planAt('awaiting approval', 'approve it: nemia approve r-1 plan') });
        const said = await readUntil(t, reader, text, (s) => s.length >= 1);
        assert.deepEqual(
          said,
          [{ event: 'step', data: JSON.stringify(gate), id: String(end()) }],
          'the line written after it opened, and nothing of the feed it opened on',
        );
      } finally {
        await reader.cancel();
      }
    });
    s.test('a cursor wins over `from=end`: a Last-Event-ID resumes where its reader was, and the lines after it are sent', async (t) => {
      const pass = emptyFeed();
      await pass({ 'r-1': planAt('running') });
      const size = end();
      const { reader, text } = await open('?from=end', { 'Last-Event-ID': '0' });
      try {
        const said = await readUntil(t, reader, text, (s) => s.at(-1)?.id === String(size));
        assert.ok(said.length >= 1, 'the feed from the cursor, not from its end: an EventSource reconnecting misses nothing');
        assert.equal(said.at(-1)!.id, String(size), 'read to the end of the feed it opened on');
      } finally {
        await reader.cancel();
      }
    });
    s.test('a daemon’s line, as up writes it once it holds the store, is sent as a daemon event, its data the line whole', async (t) => {
      const pass = emptyFeed();
      await pass({ 'r-1': planAt('running') });
      const v0 = { at: '2026-10-07T12:00:00.000Z', daemon: 4242, word: 'daemon started', note: 'first daemon on this store' };
      fs.appendFileSync(feedFile(root), `${JSON.stringify(v0)}\n`);
      const lines = readFeed(root, 0).lines;
      const daemon = lines.at(-1)!;
      assert.deepEqual(
        {
          ...v0,
          apiVersion: 'nemia/v1',
          involved: { kind: 'Daemon', name: '4242' },
          labels: {},
          reason: 'DaemonStarted',
          type: 'Normal',
          source: 'daemon',
          message: 'daemon started · first daemon on this store',
        },
        daemon,
        'the package reads a line written before the feed was signed back as a signed one',
      );
      const opened = await open();
      const all = await readUntil(t, opened.reader, opened.text, (s) => s.length >= 3);
      await opened.reader.cancel();
      assert.deepEqual(
        all.map((b) => b.event),
        ['run', 'step', 'daemon'],
      );
      assert.equal(all[2].data, JSON.stringify(daemon));
    });
    s.test(
      "the store's pause put and lifted, as the tick writes them, are each sent as a store event, its data the line whole",
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-1': planAt('running') });
        const memo = freshFeedMemo();
        const at = '2026-10-23T06:00:00.000Z';
        for (const pause of [{ at }, null])
          await runtime.runPromise(emitFeed(new Map([['r-1', planAt('running')]]), { memo, pause }).pipe(Effect.provide(Logger.layer([]))));
        const lines = readFeed(root, 0).lines;
        const opened = await open();
        const all = await readUntil(t, opened.reader, opened.text, (s) => s.length >= 4);
        await opened.reader.cancel();
        assert.deepEqual(
          all.map((b) => b.event),
          ['run', 'step', 'store', 'store'],
          'a line of no run and no step is the store’s, never a run event',
        );
        assert.deepEqual(
          all.slice(2).map((b) => JSON.parse(b.data).reason),
          ['StorePaused', 'StoreResumed'],
        );
        assert.equal(all[3].data, JSON.stringify(lines.at(-1)));
      },
    );
    s.test(
      "a factory's conflicts pending and settled, as the tick writes them, are each sent as a factory event, its data the line whole",
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-1': planAt('running') });
        const memo = freshFeedMemo();
        for (const pending of [true, false])
          await runtime.runPromise(
            emitFeed(new Map([['r-1', planAt('running')]]), { memo, conflicts: [{ factory: 'acme', pending }] }).pipe(
              Effect.provide(Logger.layer([])),
            ),
          );
        const lines = readFeed(root, 0).lines;
        const opened = await open();
        const all = await readUntil(t, opened.reader, opened.text, (s) => s.length >= 4);
        await opened.reader.cancel();
        assert.deepEqual(
          all.map((b) => b.event),
          ['run', 'step', 'factory', 'factory'],
          "a factory's line is never a daemon's or the store's",
        );
        assert.deepEqual(
          all.slice(2).map((b) => JSON.parse(b.data).reason),
          ['ConflictsPending', 'ConflictsSettled'],
        );
        assert.equal(all[3].data, JSON.stringify(lines.at(-1)));
      },
    );
    s.test(
      'a tool denial comes out as a step event, its data the line whole: the api names an event by what the line is about, not by its reason',
      async (t) => {
        const pass = emptyFeed();
        await pass({
          'r-1': { ...planAt('running'), denials: [{ step: 'plan', try: 2, call: 'Bash(git push)' }] },
        });
        const opened = await open();
        const all = await readUntil(t, opened.reader, opened.text, (s) => s.length >= 3);
        await opened.reader.cancel();
        assert.deepEqual(
          all.map((b) => b.event),
          ['run', 'step', 'step'],
          'the run, its step, and the denial of that step — each an event of what it is about',
        );
        const shot = JSON.parse(all[2].data);
        assert.deepEqual(
          { reason: shot.reason, type: shot.type, source: shot.source, call: shot.call, try: shot.try, step: shot.step },
          { reason: 'ToolDenied', type: 'Warning', source: 'runtime', call: 'Bash(git push)', try: 2, step: 'plan' },
          'and the body a reader gets is the whole line, the fields a selector will match among them',
        );
      },
    );
    s.test(
      "a line another process writes — a `nemia tick`, beside an api run with `--no-tick` — arrives on the stream's next beat, read from the file",
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-1': planAt('running') });
        const { reader, text } = await open(`?after=${end()}`);
        try {
          const [line] = await pass.elsewhere({ 'r-1': planAt('succeeded') });
          const said = await readUntil(t, reader, text, (s) => s.length >= 1);
          assert.deepEqual(said, [{ event: 'step', data: JSON.stringify(line), id: String(end()) }]);
        } finally {
          await reader.cancel();
        }
      },
    );
  },
);

/**
 * `query` and `headers` asked of the stream, refused with `status` before it opens: an answer, not a stream, whose words name each of
 * `facts`. A stream opened for it is let go, so the refusal is what the row waits on.
 */
async function refusedBefore(query: string, headers: Record<string, string>, status: number, facts: string[]) {
  const res = await app.request(`${STREAM}${query}`, { headers });
  const where = `${query} ${JSON.stringify(headers)}`;
  if (res.status !== status) await res.body?.cancel();
  assert.equal(res.status, status, where);
  assert.match(res.headers.get('content-type') ?? '', /^application\/json/, `${where}: an answer, not a stream`);
  const { error } = (await res.json()) as { error: string };
  for (const fact of facts) assert.ok(error.includes(fact), `${where}: names ${fact}: ${error}`);
}

describe(
  'REFUSED: GET /api/feed/stream before it opens — a cursor the feed never gave, a `from` that is not `end`, a selector the grammar refuses',
  WAITED,
  () => {
    let pass!: ReturnType<typeof emptyFeed>;
    beforeAll(async () => {
      pass = emptyFeed();
      await pass({ 'r-1': planAt('running') });
      size = end();
    });
    let size!: number;
    const whatToPass = ['Last-Event-ID', 'pass none to read the feed from the start'];
    const cursors = (size: number) =>
      [
        [
          'inside a line, by address',
          `?after=${size - 2}`,
          {},
          [`\`${size - 2}\` is not a cursor this feed gave`, 'falls inside a line of the feed'],
        ],
        [
          'inside a line, by Last-Event-ID',
          '',
          { 'Last-Event-ID': String(size - 2) },
          [`\`${size - 2}\``, 'falls inside a line of the feed, not after one'],
        ],
        [
          'past the end',
          `?after=${size + 10}`,
          {},
          [`\`${size + 10}\` is not a cursor this feed gave`, 'past the end of the feed', `(${size} bytes`],
        ],
        ['not a number', '?after=abc', {}, ['`abc` is not a cursor this feed gave', 'a whole number of bytes']],
        ['below zero', '?after=-1', {}, ['`-1` is not a cursor this feed gave', 'a whole number of bytes']],
        ['a Last-Event-ID no stream sent', '', { 'Last-Event-ID': 'page-2' }, ['`page-2`', 'not a cursor this feed gave']],
      ] satisfies [string, string, Record<string, string>, string[]][];
    cursors(0).forEach(([name], i) =>
      test(`a cursor the feed never gave is a 400 naming it and what to pass: ${name}`, () => {
        const [, query, headers, facts] = cursors(size)[i];
        return refusedBefore(query, headers, 400, [...facts, ...whatToPass]);
      }),
    );
    test('a cursor the feed gave is taken', async () => {
      const taken = await open(`?after=${size}`);
      await taken.reader.cancel();
    });
    for (const raw of ['start', '0', 'END', ''])
      test(`a \`from\` that is not \`end\` is a 400 saying \`end\` is the one value it takes: "${raw}"`, () =>
        refusedBefore(`?from=${raw}`, {}, 400, [
          `\`${raw}\` is not a start`,
          '`from=end`',
          '`after`',
          'pass none to read the feed from the start',
        ]));
    test('`from=end` is taken', async () => {
      const taken = await open('?from=end');
      await taken.reader.cancel();
    });
    test('no reader is left behind to count a selector refused against', async (t) => {
      await until(
        t,
        () => followers() === 0,
        () => `${followers()} readers left behind by the tests before this one`,
        { everyMs: 20 },
      );
    });
    const howAsked = ['. A selector reaches this stream as `selector`', 'pass none to follow every line'];
    const selectors: [string, string[]][] = [
      ['?selector=message%3Dhi', ['message', '-l <key>=<value>']],
      ['?selector=run%3D%3Da', ['compares with ==']],
      ['?selector=run%20in%20a', ['names a list', '(values)']],
      ['?selector=', ['is no selector']],
      ['?selector=run%3Dr-1&selector=No%2Fpe%3Dx', ['"No/pe"', '-l <key>=<value>']],
    ];
    for (const [query, facts] of selectors)
      test(`a selector the grammar refuses is a 422 naming it and how this stream is asked for one: ${query}`, () =>
        refusedBefore(query, {}, 422, [...facts, ...howAsked]));
    test('no reader was started for a selector the grammar refuses: it is answered before the stream opens', () => {
      assert.equal(followers(), 0);
    });
  },
);

/** The reader's beat the tests below give their app (`Beats.feed`): a few of them are waited for, never the package's second. */
const BEAT_MS = 50;
/**
 * How long a read is kept failing in the test below before the feed is made readable again: 500 ms, ten of `BEAT_MS` and many more than
 * the two beats the test's claim needs, so a slow machine still sees the failing read repeated.
 */
const FAILING_FOR_MS = 500;
/** An app whose feed reader beats every `BEAT_MS` (`Beats.feed`), disposed after the test that built it. */
const beatenApp = (t: { onTestFinished: (fn: () => Promise<void> | void) => void }) => {
  const own = appOf(Layer.merge(liveOf(), Layer.succeed(Beats)({ ...Beats.defaultValue(), feed: `${BEAT_MS} millis` })));
  t.onTestFinished(() => own.runtime.dispose());
  return own.app;
};

test('a feed truncated under the stream ends it: `unreadable`, not tried again, and the response closes', WAITED, async (t) => {
  const pass = emptyFeed();
  await pass({ 'r-1': planAt('running') });
  await pass({ 'r-1': planAt('succeeded') });
  const { reader, text } = await open(`?after=${end()}`, {}, beatenApp(t));
  await pass({ 'r-1': planAt('failed') });
  await readUntil(t, reader, text, (s) => s.length >= 1);

  const first = fs.readFileSync(feedFile(root), 'utf8').split('\n')[0];
  fs.writeFileSync(feedFile(root), `${first}\n`);
  const said = await readUntil(t, reader, text, () => false);
  const last = said.at(-1)!;
  assert.equal(
    last.event,
    'unreadable',
    "the read resolves only once the api closes the stream: one that went on trying would reach its test's timeout",
  );
  const { error, retrying } = JSON.parse(last.data);
  assert.equal(retrying, false);
  assert.match(error, /is past the end of the feed/);
  assert.equal(said.filter((b) => b.event === 'unreadable').length, 1, 'said once');
  await until(
    t,
    () => followers() === 0,
    () => `the reader outlived the feed that ended its stream: ${followers()} left`,
    { everyMs: 20 },
  );
});

test(
  'a read that fails is said once, `retrying`, and cleared by the first read that works, before the lines it found',
  WAITED,
  async (t) => {
    if (process.getuid?.() === 0) return t.skip('a mode of 200 does not keep root from reading');
    assert.ok(BEAT_MS < 1_000, "the reader's beat shorter than the package's own second (`followFeed`), never longer");
    const own = beatenApp(t);
    const pass = emptyFeed();
    const [first] = await pass({ 'r-1': planAt('running') });
    await until(
      t,
      () => followers() === 0,
      () => `${followers()} readers left behind by the tests before this one`,
      { everyMs: 20 },
    );
    const { reader, text } = await open(`?after=${end()}`, {}, own);
    try {
      await until(
        t,
        () => followers() === 1,
        () => `the stream's reader did not start: ${followers()} readers`,
        { everyMs: 20 },
      );
      const line = {
        at: first.at,
        run: 'r-1',
        step: 'plan',
        word: 'succeeded',
        apiVersion: 'nemia/v1',
        involved: { kind: 'Step', name: 'r-1/plan' },
        labels: { run: 'r-1', step: 'plan' },
        reason: 'Succeeded',
        type: 'Normal',
        source: 'tick',
        message: 'succeeded',
      };
      fs.chmodSync(feedFile(root), 0o200);
      try {
        fs.appendFileSync(feedFile(root), `${JSON.stringify(line)}\n`);
        const failed = await readUntil(t, reader, text, (s) => s.length >= 1);
        assert.equal(failed[0].event, 'unreadable');
        const { error, retrying } = JSON.parse(failed[0].data);
        assert.equal(retrying, true, 'a read that failed, not a feed that cannot be read from again');
        assert.match(error, /EACCES/);
        await new Promise((r) => setTimeout(r, FAILING_FOR_MS));
      } finally {
        fs.chmodSync(feedFile(root), 0o644);
      }
      const cleared = await readUntil(t, reader, text, (s) => s.length >= 3);
      assert.deepEqual(
        cleared.map((b) => b.event),
        ['unreadable', 'readable', 'step'],
        "said once over more than two of the reader's beats, each failing again, then cleared by the next read that works, before the line it found; an absence, so a bound of time is all there is, and a slow machine makes it prove less, never fail",
      );
      assert.deepEqual(cleared[2], { event: 'step', data: JSON.stringify(line), id: String(end()) });

      const [next] = await pass({ 'r-1': planAt('failed') });
      const more = await readUntil(t, reader, text, (s) => s.length >= 4);
      assert.deepEqual(more[3], { event: 'step', data: JSON.stringify(next), id: String(end()) });
      assert.equal(more.length, 4, 'and the line that comes next, with nothing more said of the failure');
    } finally {
      await reader.cancel();
    }
  },
);

describe(
  "the feed's followers: each open stream is counted once, and let go when its reader cancels or its client closes the socket",
  WAITED,
  () => {
    const s = story(test);
    s.test(
      "a stream whose reader goes is no longer counted among the feed's followers: each open stream is one, and a cancelled one is not",
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-1': planAt('running') });
        await until(
          t,
          () => followers() === 0,
          () => `${followers()} readers left behind by the tests before this one, whose streams are gone with their readers`,
          { everyMs: 20 },
        );
        const streams = await Promise.all([open(), open(), open()]);
        for (const s of streams) await readUntil(t, s.reader, s.text, (said) => said.length >= 1);
        assert.equal(followers(), 3, 'one follower a stream, each counted once it sent an event');
        await streams[0].reader.cancel();
        await until(
          t,
          () => followers() === 2,
          () => `${followers()} followers, with one of three readers gone`,
          { everyMs: 20 },
        );
        for (const s of streams.slice(1)) await s.reader.cancel();
        await until(
          t,
          () => followers() === 0,
          () => `${followers()} followers left behind by three streams whose readers went`,
          { everyMs: 20 },
        );
      },
    );
    s.test(
      'a client that closes its socket lets its reader go too — the path `main.ts` serves, where nothing is being written when it goes',
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-1': planAt('running') });
        const server = createAdaptorServer({ fetch: app.fetch }) as Server;
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        try {
          await until(
            t,
            () => followers() === 0,
            () => `${followers()} followers left behind by the tests before this one`,
            { everyMs: 20 },
          );
          const { port } = server.address() as AddressInfo;
          const abort = new AbortController();
          const res = await fetch(`http://127.0.0.1:${port}${STREAM}`, {
            signal: abort.signal,
            headers: { authorization: `Bearer ${PERSON_TOKEN}` },
          });
          assert.equal(res.status, 200);
          await readUntil(t, res.body!.getReader(), { value: '' }, (said) => said.length >= 2);
          assert.equal(followers(), 1);
          abort.abort();
          await until(
            t,
            () => followers() === 0,
            () => `the reader outlived its client's socket: ${followers()} left`,
            { everyMs: 20 },
          );
        } finally {
          server.closeAllConnections();
          await new Promise((resolve) => server.close(resolve));
        }
      },
    );
  },
);

/**
 * Every line of the feed as a stream sends it, in order: the signed line (`readFeed`) as its data, and the cursor just after it as its
 * id, counted off the file's own bytes — so a test names what a selector must keep and what it must drop by the feed itself.
 */
const everySent = () => {
  const raw = fs
    .readFileSync(feedFile(root), 'utf8')
    .split('\n')
    .filter((l) => l.trim());
  let cursor = 0;
  return readFeed(root, 0).lines.map((line, i) => {
    cursor += Buffer.byteLength(raw[i], 'utf8') + 1;
    return { line, sent: { data: JSON.stringify(line), id: String(cursor) } };
  }) satisfies { line: FeedLine; sent: { data: string; id: string } }[];
};

/** What a stream sent, by data and id alone: what a selector keeps, without the event name each line's own test holds. */
const sentOf = (said: Block[]) => said.map((b) => ({ data: b.data!, id: b.id! })) satisfies { data: string; id: string }[];

/** The label a line carries under `key`, or undefined: what a selector reads of it. */
const labelOf = (line: FeedLine, key: string) => (line as { labels?: Record<string, string> }).labels?.[key] satisfies string | undefined;

/**
 * What `feedEvents` sends from `from` under `selectors`, up to and including the first bookmark, at a cadence of the test's own, each
 * encoded by `objects`' `FeedStreamEvent` as the endpoint's `StreamSse` writes it. The wait is the stream's: it ends on the event it
 * counts, never on a length of time.
 */
const untilBookmark = async (from: number, selectors: Selectors, every: Duration.Input) => {
  const sent = await runtime.runPromise(
    Stream.runCollect(Stream.takeUntil(feedEvents(from, selectors, every), (m) => m.event === 'bookmark')),
  );
  const encoded: Block[] = sent.map((m) => Schema.encodeSync(FeedStreamEvent)(m));
  return encoded;
};

describe(
  'A board follows the feed through selectors: only the lines they take, a comma and a second selector, a bare key, and a bookmark that says where it has read to',
  WAITED,
  () => {
    const s = story(test);
    s.test(
      'a selector sends only the lines it takes, each with its own cursor as its id, and the lines between them are not sent',
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-a': planAt('running') });
        await pass({ 'r-a': planAt('running'), 'r-b': planAt('running') });
        await pass({ 'r-a': planAt('succeeded'), 'r-b': planAt('running') });
        const every = everySent();
        const mine = every.filter((l) => labelOf(l.line, 'run') === 'r-a');
        assert.equal(mine.length, 3, "three of run a's lines");
        assert.ok(
          every.some((l, i) => labelOf(l.line, 'run') === 'r-b' && i > 0 && i < every.length - 1),
          "run b's lines are written between run a's, so a stream that sent the feed whole would carry them",
        );

        const { reader, text } = await open('?selector=run%3Dr-a');
        try {
          const said = await readUntil(t, reader, text, (s) => s.length >= 3);
          assert.deepEqual(
            sentOf(said),
            mine.map((l) => l.sent),
            "run a's lines alone, each its own line's cursor as its id, with no line of run b's among them",
          );
          assert.equal(
            said.filter((b) => labelOf(JSON.parse(b.data) as FeedLine, 'run') === 'r-b').length,
            0,
            "a line the selector does not take never crosses the wire: run b's are dropped at the source",
          );
        } finally {
          await reader.cancel();
        }
      },
    );
    s.test('every clause of one selector must hold, and one selector of those given: a comma ands, and `selector` again ors', async (t) => {
      const pass = emptyFeed();
      await pass({ 'r-a': steps('plan') });
      await pass({ 'r-a': steps('plan', 'review') });
      await pass({ 'r-a': steps('plan', 'review'), 'r-b': steps('review') });
      const every = everySent();
      const anded = every.filter((l) => labelOf(l.line, 'run') === 'r-a' && labelOf(l.line, 'step') === 'review');
      const ored = every.filter((l) => labelOf(l.line, 'run') === 'r-a' || labelOf(l.line, 'step') === 'review');
      assert.equal(anded.length, 1, "run a at review alone: run a's other lines and run b's review line are the fixture");
      assert.equal(ored.length, 4, "run a's three lines and run b's review line");

      const and = await open('?selector=run%3Dr-a,step%3Dreview');
      try {
        const said = await readUntil(t, and.reader, and.text, (s) => s.length >= 1);
        assert.deepEqual(
          sentOf(said),
          anded.map((l) => l.sent),
          "the clauses of one selector both hold of the line it takes: run a's own run line, which carries no step, is not sent",
        );
      } finally {
        await and.reader.cancel();
      }

      const or = await open('?selector=run%3Dr-a&selector=step%3Dreview');
      try {
        const said = await readUntil(t, or.reader, or.text, (s) => s.length >= 4);
        assert.deepEqual(
          sentOf(said),
          ored.map((l) => l.sent),
          "one selector of the two holds: run a's lines and run b's review line, and nothing else",
        );
      } finally {
        await or.reader.cancel();
      }
    });
    s.test('a selector the grammar takes opens the stream: a bare key sends the lines that carry it', async (t) => {
      const pass = emptyFeed();
      await pass({ 'r-a': planAt('running') });
      const carried = everySent().filter((l) => labelOf(l.line, 'run') !== undefined);
      assert.ok(carried.length >= 1, 'the feed has lines carrying a run');
      const { reader, text } = await open('?selector=run');
      try {
        const said = await readUntil(t, reader, text, (s) => s.length >= carried.length);
        assert.deepEqual(
          sentOf(said),
          carried.map((l) => l.sent),
        );
      } finally {
        await reader.cancel();
      }
    });
    s.test(
      "a bookmark says where the stream has read to: the feed's own cursor, past a line the selector dropped, as its id, with an empty data field",
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-a': planAt('running') });
        await pass({ 'r-a': planAt('running'), 'r-b': planAt('running') });
        const mine = everySent().filter((l) => labelOf(l.line, 'run') === 'r-a');
        await until(
          t,
          () => followers() === 0,
          () => `${followers()} readers left behind by the tests before this one`,
          { everyMs: 20 },
        );

        const got = await untilBookmark(0, parseSelectors(['run=r-a']), '200 millis');
        const marked = got.at(-1)!;
        assert.equal(marked.event, 'bookmark', 'the stream of a silent feed says where it is, named');
        assert.equal(marked.data, '', 'the field present and empty: an EventSource both keeps the id and dispatches the event');
        assert.match(String(marked.id), /^\d+$/);
        assert.equal(
          marked.id,
          String(end()),
          "the cursor advanced past run b's lines, which the selector dropped: a reader resuming here re-reads none of them",
        );
        assert.notEqual(
          marked.id,
          mine.at(-1)!.sent.id,
          "not the cursor after the last line the selector took, which is short of the feed's end",
        );
        assert.deepEqual(
          got.slice(0, -1).map((m) => ({ data: m.data, id: m.id! })),
          mine.map((l) => l.sent),
          "run a's lines alone before it",
        );
        await until(
          t,
          () => followers() === 0,
          () => `the reader outlived the stream that ended on its bookmark: ${followers()} left`,
          { everyMs: 20 },
        );
      },
    );
    s.test(
      'a stream resumes after a bookmark: its id taken back as Last-Event-ID resends nothing, and the next line arrives',
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-a': planAt('running') });
        await pass({ 'r-a': planAt('running'), 'r-b': planAt('running') });
        const got = await untilBookmark(0, parseSelectors(['run=r-a']), '200 millis');
        const marked = got.at(-1)!;
        assert.equal(marked.event, 'bookmark');

        const again = await open('?selector=run%3Dr-a', { 'Last-Event-ID': marked.id! });
        try {
          const [next] = await pass({ 'r-a': planAt('succeeded'), 'r-b': planAt('running') });
          const said = await readUntil(t, again.reader, again.text, (s) => s.length >= 1);
          assert.deepEqual(
            sentOf(said),
            [{ data: JSON.stringify(next), id: String(end()) }],
            'what was written after the bookmark, and none of the lines before it',
          );
        } finally {
          await again.reader.cancel();
        }

        const fresh = emptyFeed();
        const first = await untilBookmark(0, parseSelectors(['run=r-a']), '200 millis');
        assert.equal(first.at(-1)!.id, '0', 'a bookmark before any line carries the cursor the stream started from');
        const empty = await open('', { 'Last-Event-ID': first.at(-1)!.id! });
        await empty.reader.cancel();
        await fresh({ 'r-a': planAt('running') });
      },
    );
    s.test("the tick's first beat is dropped: no bookmark comes among the lines the feed already holds when the stream opens", async () => {
      const pass = emptyFeed();
      await pass({ 'r-a': planAt('running') });
      const every = everySent();
      assert.equal(every.length, 2, 'two lines are written before the stream is subscribed, and one read hands both on');
      const got = await untilBookmark(0, [], '200 millis');
      assert.deepEqual(
        got.map((m) => [m.event, m.id]),
        [
          ['run', every[0].sent.id],
          ['step', every[1].sent.id],
          ['bookmark', every[1].sent.id],
        ],
        'both lines, then the beat: a first beat not dropped comes at subscription, and lands between the two lines the first read hands on',
      );
    });
  },
);

test('the stream says where it has read to at the one cadence every surface reads, and the api spells no length of its own', () => {
  const source = fs.readFileSync(new URL('./feed.ts', import.meta.url), 'utf8');
  assert.match(
    source,
    /bookmarkEvery:\s*Duration\.Input\s*=\s*BOOKMARK_EVERY/,
    "the shipped cadence is the package's constant, read by every surface that follows the feed",
  );
  assert.equal(
    source.match(/'-?\d+(\.\d+)? (nanos|micros|millis|seconds|minutes|hours|days|weeks)'/g),
    null,
    'and the api spells no cadence of its own, which would be a second cadence to drift',
  );
  assert.equal(typeof BOOKMARK_EVERY, 'string', 'the constant the package owns');
});

describe(
  '`until=end` reads the feed once to its end as the stream opened and closes it, the last event a bookmark at that end; a hint for a former reason comes first',
  WAITED,
  () => {
    const s = story(test);
    s.test(
      'the lines present at open, then a bookmark whose id is the feed size then, and the stream ends: a line written after open is not sent',
      async (t) => {
        const pass = emptyFeed();
        await pass({ 'r-a': planAt('running') });
        await pass({ 'r-a': planAt('succeeded') });
        const every = everySent();
        const size = fs.statSync(feedFile(root)).size;
        const { reader, text } = await open('?until=end');
        await pass({ 'r-a': planAt('failed') });
        assert.ok(fs.statSync(feedFile(root)).size > size, 'a line was written after the stream opened');
        const said = await readUntil(t, reader, text, () => false);
        assert.deepEqual(
          said.map((b) => [b.event, b.id]),
          [...every.map((l) => ['step' in l.line && l.line.step ? 'step' : 'run', l.sent.id]), ['bookmark', String(size)]],
          'every line present at open, the bookmark at the size the feed had then, and nothing written after',
        );
        assert.equal(said.at(-1)!.data, '', 'the bookmark is the empty event it is everywhere else');
      },
    );
    s.test('a selector drops lines but the stream still ends at the size at open, the last line dropped included', async (t) => {
      const pass = emptyFeed();
      await pass({ 'r-a': planAt('running') });
      await pass({ 'r-a': planAt('running'), 'r-b': planAt('running') });
      const size = fs.statSync(feedFile(root)).size;
      const mine = everySent().filter((l) => labelOf(l.line, 'run') === 'r-a');
      const { reader, text } = await open('?until=end&selector=run%3Dr-a');
      const said = await readUntil(t, reader, text, () => false);
      assert.deepEqual(
        sentOf(said),
        [...mine.map((l) => l.sent), { data: '', id: String(size) }],
        "run a's lines, then the bookmark at the end, though run b's lines were the last written",
      );
    });
    s.test('`from=end` with `until=end` sends the bookmark alone; `after` at the end does the same', async (t) => {
      const pass = emptyFeed();
      await pass({ 'r-a': planAt('running') });
      const size = String(fs.statSync(feedFile(root)).size);
      for (const query of ['?from=end&until=end', `?after=${size}&until=end`]) {
        const { reader, text } = await open(query);
        const said = await readUntil(t, reader, text, () => false);
        assert.deepEqual(
          said.map((b) => [b.event, b.id]),
          [['bookmark', size]],
          query,
        );
      }
    });
    s.test('an `until` of any other value is refused before the stream opens, naming `end`', async () => {
      const res = await app.request(`${STREAM}?until=later`);
      assert.equal(res.status, 400);
      assert.match(((await res.json()) as { error: string }).error, /until=end/);
    });
    s.test('a selector naming a former reason is sent its hint first, as a `hint` event, before any line', async (t) => {
      const pass = emptyFeed();
      await pass({ 'r-a': planAt('running') });
      const { reader, text } = await open(`?until=end&selector=${encodeURIComponent('reason=NeedsHuman')}&selector=run%3Dr-a`);
      const said = await readUntil(t, reader, text, () => false);
      assert.equal(said[0].event, 'hint', `the hint first: ${JSON.stringify(said)}`);
      assert.match((JSON.parse(said[0].data) as { message: string }).message, /NeedsHuman.*reason=AwaitingAnswer/);
      assert.equal(said.filter((b) => b.event === 'hint').length, 1, 'one hint, for the one former reason named');
      assert.ok(said.slice(1).every((b) => b.event !== 'hint'));
      assert.equal(said.at(-1)!.event, 'bookmark');
    });
  },
);
