/**
 * `nemia wait` over a store of the file's own: the follow (`waitFeed`) that ends on the first chunk of the feed holding a line its
 * selectors take, or at its bound, and answers the cursor it read to, so the next wait loses no line; and the entry (`WAIT`) that checks
 * what it is handed and prints the answer. The bound's own laws are `contracts/wait-bound.contract.ts`'s.
 *
 * Every line here is of a run no other test names, so each test reads only its own lines. The live waits run on a runtime with a hub
 * (`feedHubLayer`) and no logger, as the api's do; the bound is steered (`steeredClock`), at its shipped four minutes.
 */
import { beforeAll, describe, test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { Cause, Effect, Exit, Fiber, Layer, Logger, ManagedRuntime, Metric } from 'effect';
import { scratch } from 'test-kit/scratch';
import { until, WAITED } from 'agent-runtime/testing';
import { StoreRoot } from '../config/root.store.ts';
import { emitFeed, FEED_FOLLOWERS, feedHubLayer } from '../feed/feed.verb.ts';
import type { FeedLine } from '../feed/feed.ts';
import { Invalid } from '../refusal/refusal.ts';
import { parseSelectors } from '../watch/selector.ts';
import { steeredClock } from '../../test/steered.ts';
import { waitForBound } from './await.ts';
import { answerOf, readChunk, waitFeed, type WaitAnswer } from './await.verb.ts';
import { feedCursorText } from '../feed/index.ts';
import { WAIT } from './commands.verb.ts';
import { feedEnd } from '../../test/feed-sync.ts';

const ROOT = scratch('wf-await-');

/**
 * What a pass judged: `run` at `word`, and each of `also` at its word, each labelled with its id alone, as a run with no labels of a
 * person's is. A run a pass leaves out is said `removed`, so a pass names every run of its test that still stands.
 */
const judged = (run: string, word: string, also: Readonly<Record<string, string>> = {}) =>
  new Map([[run, word] as const, ...Object.entries(also)].map(([id, said]) => [id, { run: { word: said }, steps: [] }]));

/** A runtime with a hub and no logger over the file's store, the process a waiter and the writer share: let go once `t` ends. */
function hubbed(t: TestContext) {
  const rt = ManagedRuntime.make(Layer.mergeAll(feedHubLayer(), Logger.layer([]), StoreRoot.layer(ROOT)));
  t.onTestFinished(() => rt.dispose());
  return rt;
}

/** The live readers counted now (`FEED_FOLLOWERS`): a wait is counted once it holds its cursor. */
const followers = () => Effect.runSync(Metric.value(FEED_FOLLOWERS)).value;

/** The words of the lines a wait answered. */
const words = (lines: readonly { line: { word: string } }[]) => lines.map((l) => l.line.word);

test(
  'a line written after the wait opens, which its selector takes, ends the wait and is answered with the cursor after it',
  WAITED,
  async (t) => {
    const rt = hubbed(t);
    const was = followers();
    const waiting = rt.runPromise(waitFeed({ selectors: parseSelectors(['run=after-1']), ms: 60_000, beat: '1 hour' }));
    await until(t, () => followers() === was + 1, 'the wait holds its cursor', { everyMs: 5 });
    await rt.runPromise(emitFeed(judged('after-1', 'started')));
    const got = await waiting;
    assert.equal(got.ended, 'matched');
    assert.deepEqual(words(got.lines), ['started']);
    assert.equal(got.cursor, feedEnd(ROOT), 'the cursor is the feed end after the line');
    assert.equal(got.lines[0]?.id, got.cursor, "the line's row is the cursor");
  },
);

test('a selector filters: a line it does not take is read past, and the wait ends on the one it takes', WAITED, async (t) => {
  const rt = hubbed(t);
  const was = followers();
  const waiting = rt.runPromise(waitFeed({ selectors: parseSelectors(['run=filter-b']), ms: 60_000, beat: '1 hour' }));
  await until(t, () => followers() === was + 1, 'the wait holds its cursor', { everyMs: 5 });
  await rt.runPromise(emitFeed(judged('filter-a', 'started')));
  const past = feedEnd(ROOT);
  await rt.runPromise(emitFeed(judged('filter-b', 'landed', { 'filter-a': 'started' })));
  const got = await waiting;
  assert.equal(got.ended, 'matched');
  assert.deepEqual(words(got.lines), ['landed'], 'the line of filter-a is left out');
  assert.equal(got.lines[0]?.id, past + 1, 'the line taken is the row after the one read past');
});

test(
  'REFUSED at shipped defaults: no line ends a wait at its four minutes, a millisecond early nothing, with the cursor it read to',
  WAITED,
  async (t) => {
    const rt = hubbed(t);
    const clock = steeredClock();
    const at = feedEnd(ROOT);
    const bound = waitForBound(undefined);
    assert.ok('ms' in bound, 'no --for is a bound');
    const fiber = rt.runFork(
      waitFeed({ selectors: parseSelectors(['run=never']), ms: bound.ms, beat: '1 hour' }).pipe(Effect.provide(clock.layer)),
    );
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(fiber)));
    await until(t, () => clock.asked.includes(240_000), 'the bound asked', { bell: clock.bell });
    await rt.runPromise(emitFeed(judged('bound-other', 'started')));
    await clock.adjust(239_999);
    assert.equal(fiber.pollUnsafe(), undefined, 'a millisecond early, still waiting');
    await clock.adjust(1);
    const got = await rt.runPromise(Fiber.join(fiber));
    assert.equal(got.ended, 'bound');
    assert.deepEqual(got.lines, []);
    assert.ok(got.cursor >= at, 'the cursor is never behind where the wait began');
  },
);

test(
  'a cursor older than the feed end answers the first match already there, and the cursor answered resumes with no line lost',
  WAITED,
  async (t) => {
    const rt = hubbed(t);
    const from = feedEnd(ROOT);
    await rt.runPromise(emitFeed(judged('resume-1', 'started')));
    await rt.runPromise(emitFeed(judged('resume-other', 'started', { 'resume-1': 'started' })));
    const first = await rt.runPromise(
      waitFeed({ selectors: parseSelectors(['run in (resume-1,resume-2)']), from, ms: 60_000, beat: '1 hour' }),
    );
    assert.equal(first.ended, 'matched');
    assert.deepEqual(words(first.lines), ['started'], 'the line already there is answered at once');
    assert.equal(first.lines[0]?.id, from + 1, 'it is the first line after the cursor');
    await rt.runPromise(emitFeed(judged('resume-2', 'landed', { 'resume-1': 'started', 'resume-other': 'started' })));
    const second = await rt.runPromise(
      waitFeed({ selectors: parseSelectors(['run in (resume-1,resume-2)']), from: first.cursor, ms: 60_000, beat: '1 hour' }),
    );
    assert.deepEqual(words(second.lines), ['landed'], 'the line written between the waits is answered by the next');
    assert.equal(second.cursor, feedEnd(ROOT));
  },
);

describe('what a wait read holds the lines it took beside its cursor, so a bound that falls once they are taken still answers them', () => {
  let selectors!: import('../runner.ts').Selectors;
  let none!: import('./await.verb.ts').WaitRead;
  let took!: import('./await.verb.ts').WaitRead;
  beforeAll(() => {
    selectors = parseSelectors(['run=chunk-1']);
    none = readChunk({ cursor: 10, lines: [] }, [at('chunk-0', 20)], selectors);
  });
  const line = (run: string) => ({
    kind: 'line' as const,
    line: { at: '2026-11-11T00:00:00.000Z', run, word: 'started' } as FeedLine,
    cursor: 0,
  });
  const at = (run: string, cursor: number) => ({ ...line(run), cursor });
  test('a chunk with no line taken moves the cursor past it, and answers bound there', () => {
    assert.deepEqual(answerOf(none), { ended: 'bound', lines: [], cursor: 20 });
  });
  test('a chunk with a line taken answers matched with it, the cursor after the chunk', () => {
    took = readChunk(none, [at('chunk-0', 30), at('chunk-1', 40), at('chunk-0', 50)], selectors);
    assert.deepEqual(answerOf(took), { ended: 'matched', lines: [{ line: at('chunk-1', 40).line, id: 40 }], cursor: 50 });
  });
  test('once lines are taken, a later chunk is not read: the cursor stays after the chunk they came in', () => {
    assert.equal(readChunk(took, [at('chunk-1', 60)], selectors), took);
  });
});

test('a cursor of the feed of before the table, or past its end, answers expired with the end to wait again from', async () => {
  const end = feedEnd(ROOT);
  for (const from of ['4096', feedCursorText(end + 5)]) {
    const answer = await Effect.runPromise(
      Effect.provideService(WAIT.handler({ from }) as unknown as Effect.Effect<WaitAnswer, unknown, StoreRoot>, StoreRoot, ROOT),
    );
    assert.deepEqual(answer, { ended: 'expired', lines: [], cursor: end }, from);
  }
});

test('a dry run waits for nothing: it answers at once with no lines, and the cursor the wait would start from', () => {
  const end = feedEnd(ROOT);
  for (const args of [{}, { from: feedCursorText(end) }]) {
    const answer = Effect.runSync(
      Effect.provideService(
        WAIT.handler({ ...args, dryRun: 'All' }) as unknown as Effect.Effect<WaitAnswer, unknown, StoreRoot>,
        StoreRoot,
        ROOT,
      ),
    );
    assert.deepEqual(answer, { ended: 'bound', lines: [], cursor: end }, JSON.stringify(args));
  }
});

test('REFUSED: WAIT refuses a bad selector, a --for out of its form, none to wait and longer than a call lives, before reading', () => {
  const bad = [{ selector: ['run=='] }, { for: 'soon' }, { for: '0s' }, { for: '5m' }, { from: 'start' }];
  for (const args of [...bad, ...bad.map((given) => ({ ...given, dryRun: 'All' as const }))]) {
    const exit = Effect.runSyncExit(
      Effect.provideService(WAIT.handler(args) as unknown as Effect.Effect<unknown, unknown, StoreRoot>, StoreRoot, ROOT),
    );
    assert.ok(Exit.isFailure(exit) && Cause.squash(exit.cause) instanceof Invalid, `${JSON.stringify(args)} refused as Invalid`);
  }
  assert.equal(WAIT.check?.({ selector: ['run=x'], for: '30s', from: 'f0' }), null, 'a good wait is taken');
});
