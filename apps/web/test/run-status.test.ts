/**
 * The board's readers of a run's status (`RunStatus`): what each gives for a run stopped at a gate alone, one waiting on an answer alone
 * and one in which a step broke, and that no file of `src` compares a status to one of the run's words but those listed here
 * (`READERS`, `unlistedReaders`). `TryRun`, the one place that prints the word, is held by `components-agent.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { decidableRun, decisionStamp } from '../src/lib/decide.ts';
import { inFlight } from '../src/lib/factory.ts';
import { holdable, holdCandidates } from '../src/lib/hold.ts';
import { prunable } from '../src/lib/prune.ts';
import { RUN_STATUSES } from 'objects';
import type { RunStatus } from '../src/lib/api/judged.ts';

const SRC = path.join(import.meta.dirname, '..', 'src');

/** Every word a run's status takes, as the board decodes it. */
const WORDS: readonly RunStatus[] = RUN_STATUSES;

/** The files of `src` that compare a run's status to one of its words, each with what it asks of it. */
const READERS: Readonly<Record<string, string>> = {
  'lib/decide.ts': 'whether there is something to decide: not cancelled, and not running unless a step waits on you',
  'lib/firstCard.ts':
    "where a first card's run stands, for its hint: waiting on you, succeeded once succeeded, ended once failed or cancelled",
  'lib/factory.ts': 'whether the run is in flight: running, or still moving',
  'lib/hold.ts': 'whether a hold is offered, and what a hold may wait on: not succeeded, not cancelled',
  'lib/prune.ts': 'whether a prune is offered: not running',
  'lib/runResult.ts':
    'how the run ended before its final steps gave, for the result box: called off when cancelled, ended once succeeded or failed',
};

/** A status compared to a quoted word of the run's, either way round, across line breaks. */
const COMPARED = new RegExp(
  `\\.status\\s*[!=]==?\\s*['"\`](?:${WORDS.join('|')})['"\`]|['"\`](?:${WORDS.join('|')})['"\`]\\s*[!=]==?\\s*[\\w.?]+\\.status\\b`,
);

/** The files among `sources`, by path from `src`, that compare a status to a run's word and are not in `listed`. */
const unlistedReaders = (sources: ReadonlyMap<string, string>, listed: readonly string[]) =>
  [...sources].filter(([file, text]) => COMPARED.test(text) && !listed.includes(file)).map(([file]) => file) satisfies string[];

// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const sourcesOf = (dir: string, under = ''): Map<string, string> =>
  new Map(
    fs.readdirSync(path.join(dir, under), { withFileTypes: true }).flatMap((entry) => {
      const file = path.posix.join(under, entry.name);
      if (entry.isDirectory()) return [...sourcesOf(dir, file)] satisfies Array<[string, string]>;
      return (/\.tsx?$/.test(entry.name) ? [[file, fs.readFileSync(path.join(dir, file), 'utf8')]] : []) satisfies Array<[string, string]>;
    }),
  );

/** A repository run, nothing of it moving, as the list's row and the answer for one run say it, stopped as `status` says. */
const stopped = (status: RunStatus, waitingOnYou: string[]) => ({
  id: `r-${status}`,
  place: 'git' as const,
  repo: '/code/app',
  cancelledAt: null,
  pruned: null,
  holding: null,
  holdUntil: [],
  waiting: null,
  toDecide: null,
  moving: false,
  onDisk: { worktrees: true, files: true },
  setup: [],
  teardown: null,
  owes: [],
  status,
  waitingOnYou,
  steps: [],
});

const GATE = stopped('awaiting approval', ['land']);
const QUESTION = stopped('waiting', ['implement']);
const BROKE = stopped('failed', ['implement']);

describe("a run's status, read by each reader: a gate, a question and a break are three stopped runs", () => {
  test('the board reads a run at a gate alone, one waiting on an answer alone and one in which a step broke as three runs that stopped: each is offered a hold, a decision and a prune, none is in flight, and each says its own word', () => {
    const other = { ...stopped('running', []), id: 'r-other' };
    for (const run of [GATE, QUESTION, BROKE]) {
      assert.deepEqual(
        {
          holdable: holdable(run),
          holdUntilOffered: holdCandidates(other, [run]).length,
          decidable: decidableRun(run),
          inFlight: inFlight(run),
          prunable: Boolean(prunable(run)),
          stamped: (JSON.parse(decisionStamp(run)) as unknown[])[0],
        },
        { holdable: true, holdUntilOffered: 1, decidable: true, inFlight: false, prunable: true, stamped: run.status },
        run.status,
      );
    }
  });
  test('REFUSED: a hold of a run that succeeded or was called off, whatever word a stopped one says', () => {
    assert.deepEqual(
      WORDS.map((status) => [status, holdable(stopped(status, []))]),
      [
        ['running', true],
        ['succeeded', false],
        ['failed', true],
        ['cancelled', false],
        ['awaiting approval', true],
        ['waiting', true],
      ],
    );
  });
});

describe("the readers of a run's status in src: every file that compares a status to a word is listed, and each listed still does", () => {
  test("every file of src that compares a status to one of the run's words is a listed reader, and every listed reader still does", () => {
    const sources = sourcesOf(SRC);
    assert.deepEqual(unlistedReaders(sources, Object.keys(READERS)), []);
    assert.deepEqual(
      Object.keys(READERS).filter((file) => !COMPARED.test(sources.get(file) ?? '')),
      [],
      'a reader that no longer compares leaves the list',
    );
  });
  test('REFUSED: a file not listed that compares a status to a word of the run, across a line break and either way round', () => {
    const sources = new Map([
      ['lib/hold.ts', "run.status === 'failed'"],
      ['components/New.tsx', "run.status ===\n  'failed'"],
      ['lib/other.ts', "'awaiting approval' !== row.status"],
      ['lib/clean.ts', "step.status === 'verified'; run.status;"],
    ]);
    assert.deepEqual(unlistedReaders(sources, ['lib/hold.ts']), ['components/New.tsx', 'lib/other.ts']);
  });
});
