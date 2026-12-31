/**
 * What an ended run printed is kept once: its log, and the order its streams were written there in (`harness/detached/kept-once.ts`). Every
 * read a detached runner gives of it answers as it did: the log, each stream whole, its last bytes and each of its pages; and wherever the
 * step from the three files to the two is killed. When a stream's file may go is proved (`contracts/kept-once.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills } from '@emyann/tsverify/lifecycle';
import { scratch } from 'test-kit/scratch';
import type { OutputPage } from '../src/core/index.ts';
import { commandHarness } from '../src/harness/command/command.ts';
import { detachedOps } from '../src/harness/detached/detached.ts';
import { keepOnce, orderIn, outputFilesAt, piecesOf } from '../src/harness/detached/kept-once.ts';

type Written = readonly (readonly ['stdout' | 'stderr', string])[];

const STREAMS = ['stdout', 'stderr'] as const;

/** What `written` leaves in the log, and in each stream's own file. */
const textsOf = (written: Written) => {
  const of = (stream: string) => written.flatMap(([to, text]) => (to === stream ? [text] : [])).join('');
  return { log: written.map(([, text]) => text).join(''), stdout: of('stdout'), stderr: of('stderr') };
};

/** An ended command's run as its worker left it before output was kept once: its run file, its log and each stream's file. */
const ended = (written: Written) => {
  const root = scratch('ae-once-');
  const dir = path.join(root, 'runs', commandHarness.name);
  fs.mkdirSync(dir, { recursive: true });
  const base = path.join(dir, 'ae_o_1');
  const files = outputFilesAt(base);
  const run = { name: 'ae/o/1', state: 'done', pid: 999999, exitCode: 0, logFile: files.log, heartbeatAt: new Date().toISOString() };
  fs.writeFileSync(`${base}.json`, JSON.stringify(run));
  const texts = textsOf(written);
  for (const end of ['log', ...STREAMS] as const) fs.writeFileSync(files[end], texts[end]);
  return { ops: detachedOps(commandHarness, root), files, texts };
};

type Ops = ReturnType<typeof detachedOps>;

/**
 * Everything a runner reads of the run: its log, and of each stream the whole, its last bytes from 1 to 9, and each page from its start.
 */
const readOf = (ops: Ops) => {
  const pagesOf = (stream: 'stdout' | 'stderr') => {
    const pages: unknown[] = [];
    for (let from: number | undefined = 0; from !== undefined;) {
      const page: OutputPage | undefined = Effect.runSync(ops.outputPage!('ae/o/1', stream, { from, lines: 2, bytes: 16 }));
      pages.push(page);
      from = page && page.to > from && page.to < page.size ? page.to : undefined;
    }
    return pages;
  };
  const read = (stream: 'stdout' | 'stderr') => ({
    whole: Effect.runSync(ops.output!('ae/o/1', stream)),
    last: Array.from({ length: 9 }, (_, i) => Effect.runSync(ops.output!('ae/o/1', stream, i + 1))),
    pages: pagesOf(stream),
    end: Effect.runSync(ops.outputPage!('ae/o/1', stream, { lines: 2, bytes: 16 })),
  });
  return { log: Effect.runSync(ops.logs('ae/o/1')), stdout: read('stdout'), stderr: read('stderr') };
};

const RUNS: readonly [string, Written][] = [
  ['to stdout alone', [['stdout', 'one\ntwo\nthree\nfour\nfive\n']]],
  ['to stderr alone', [['stderr', 'one\ntwo\nthree\nfour\nfive\n']]],
  [
    'to both in turn, a character cut between two turns',
    [
      ['stdout', 'out one\n'],
      ['stderr', 'err: é\n'],
      ['stdout', 'out two é\nout'],
      ['stderr', 'err again\n'],
      ['stdout', ' three\n'],
    ],
  ],
  [
    'the same lines to both',
    [
      ['stderr', 'same\n'],
      ['stdout', 'same\nsame\n'],
      ['stderr', 'same\nlast\n'],
      ['stdout', 'same\n'],
    ],
  ],
  ['nothing', []],
];

describe('a run that ended reads the same once its output is kept once: its log, each stream whole, its last bytes and every page', () => {
  for (const [what, written] of RUNS)
    test(`a command that wrote ${what}`, async () => {
      const { ops, files, texts } = ended(written);
      const before = readOf(ops);
      assert.deepEqual([before.stdout.whole, before.stderr.whole], [texts.stdout, texts.stderr]);
      const report = await Effect.runPromise(ops.compact!({ dry: false }));
      assert.deepEqual(
        [report.left, fs.existsSync(files.order), ...STREAMS.map((stream) => fs.existsSync(files[stream]))],
        [[], true, false, false],
        'its log and its order alone',
      );
      assert.deepEqual(readOf(ops), before);
      assert.equal(fs.readFileSync(files.log, 'utf8'), texts.log);
    });
});

test('an order that does not fit its log is refused, never read as other bytes', () => {
  const { ops, files } = ended([['stdout', 'one\n']]);
  keepOnce(files, { writer: 'Ended', inParts: false });
  fs.appendFileSync(files.log, 'more\n');
  assert.equal(Effect.runSync(ops.output!('ae/o/1', 'stdout')), undefined);
});

test('wherever the step is killed, each stream reads the same at once, and the next pass finishes it', async () => {
  await exploreKills(() => {
    const { ops, files } = ended(RUNS[2]?.[1] ?? []);
    const before = JSON.stringify(readOf(ops));
    const step = () => void keepOnce(files, { writer: 'Ended', inParts: false });
    let atKill = '';
    return {
      program: step,
      recovery: () => {
        atKill = JSON.stringify(readOf(ops));
        step();
      },
      invariant: () => {
        if (atKill !== before) return 'a stream read otherwise right after the kill';
        if (JSON.stringify(readOf(ops)) !== before) return 'a stream read otherwise once the next pass had run';
        return STREAMS.some((stream) => fs.existsSync(files[stream])) ? "a stream's own file is still there" : null;
      },
      close: () => {},
    };
  });
});

/** A generator of numbers from 0 up to `n`, the same for the same `seed`. */
const numbers = (seed: number) => {
  let state = seed;
  return (n: number) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0;
    return (state >>> 8) % n;
  };
};

describe('the order of two streams worked out from the log that holds both', () => {
  test('whatever the mix, each stream read back by the order is the stream, characters of several bytes cut anywhere among them', () => {
    const words = ['a', 'a\n', 'ab\n', 'é', '日本\n', 'b'];
    for (let seed = 1; seed <= 500; seed++) {
      const next = numbers(seed);
      const text = () => Buffer.from(Array.from({ length: next(40) }, () => words[next(words.length)]).join(''));
      const own = { stdout: text(), stderr: text() };
      const chunks: Buffer[] = [];
      const at = { stdout: 0, stderr: 0 };
      while (at.stdout < own.stdout.length || at.stderr < own.stderr.length) {
        const stream = STREAMS[next(2)] ?? 'stdout';
        const chunk = own[stream].subarray(at[stream], at[stream] + 1 + next(7));
        chunks.push(chunk);
        at[stream] += chunk.length;
      }
      const log = Buffer.concat(chunks);
      const turns = orderIn(log, own.stdout, own.stderr);
      assert.ok(turns, `seed ${seed}`);
      for (const stream of STREAMS) {
        const pieces = piecesOf(turns, stream);
        assert.ok(
          Buffer.concat(pieces.map(({ from, length }) => log.subarray(from, from + length))).equals(own[stream]),
          `${stream} of seed ${seed}`,
        );
      }
    }
  });
  test('a log that holds a line of neither stream has no order', () => {
    const [stdout, stderr] = [Buffer.from('out\n'), Buffer.from('err\n')];
    assert.equal(orderIn(Buffer.from('out\nerr\nelse\n'), stdout, stderr), undefined);
    assert.equal(orderIn(Buffer.from('out\nerx\n'), stdout, stderr), undefined, 'though as long as the two');
  });
});
