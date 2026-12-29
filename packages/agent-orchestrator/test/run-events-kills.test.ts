/**
 * No event of a run is lost and none is told twice, wherever the pass that tells it is killed. The real functions run, the Run door over a
 * keyspace in memory and what a run shows (`runShown`, `runTelling`), killed before each commit (`exploreKills`): a stand-in transaction
 * writes a marker file as its last act, so a kill there leaves the transaction undone, as a process that dies leaves it. The recovery is
 * the next pass, which reads what is there. Two planted faults show the search finds one: what a pass tells written after what it files,
 * and the lines and what is remembered of them in two transactions.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { scratch } from 'test-kit/scratch';
import { aRun } from './run-walks.ts';
import type { FeedWords } from '../src/feed/index.ts';
import { feedLinesPut } from '../src/feed/feed.store.ts';
import type { Keyspace } from '../src/keyspace/keyspace.store.ts';
import { memoryKeyspace } from '../src/keyspace/keyspace.store.ts';
import { RunId } from '../src/record/record.model.ts';
import type { Run } from '../src/record/record.ts';
import { nextTry } from '../src/retry/retry-ask.ts';
import { runRecords } from '../src/runs/records.store.ts';
import type { StepSpec } from '../src/step/step.ts';
import type { Assessment } from '../src/tick/assess.ts';
import { runShown, runTelling } from '../src/run-events/run-events.ts';

const ROOT = scratch('wf-run-events-kills-');
const AT = '2026-12-28T10:00:00.000Z';
const ID = RunId.read('r-1');
const RUN: Run = { ...aRun(ID), steps: { implement: { taskId: 't-1' } } };
const STEPS = [{ name: 'implement', kind: 'step', after: [], loop: 'implement' }] as unknown as readonly StepSpec[];

/** What a run shows whose step signed off its first try, or is at work on its second. */
const read = (run: Run) => {
  const tried = (run.steps.implement?.tries ?? []).length + 1;
  const feed = {
    word: 'running',
    labels: {},
    steps: [],
    closeouts: tried === 1 ? [{ step: 'implement', try: 1, read: {} }] : [],
  } as unknown as FeedWords;
  const judged = { status: 'running', stepWords: new Map(), due: { retry: [], round: [] } } as unknown as Assessment;
  const of = { steps: STEPS, phaseOf: () => undefined, verdictOf: () => undefined } as unknown as Parameters<typeof runShown>[1];
  return { shown: runShown(run, of, judged, feed), feed, tried };
};

/** How a pass writes what it tells: as the pass does, after it files, or its lines and its memory apart. */
type Way = 'told first' | 'filed first' | 'apart';

/** The world: a run whose step signed off its first try, and the passes that tell it and send the step back. */
const world = (way: Way) => () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'w-'));
  const memory = Effect.runSync(memoryKeyspace());
  let commits = 0;
  const cut: Keyspace = {
    ...memory,
    within: (body) =>
      memory.within((tx) => Effect.tap(body(tx), () => Effect.sync(() => fs.writeFileSync(path.join(dir, `commit-${++commits}`), '')))),
  };
  Effect.runSync(runRecords(dir, Effect.succeed(memory), Effect.succeed(memory)).runs.create(RUN));
  const door = runRecords(dir, Effect.succeed(cut), Effect.succeed(cut));
  const tell = ({ shown, feed }: ReturnType<typeof read>) =>
    way === 'apart'
      ? Effect.gen(function* () {
          const [row] = yield* memory.rows.all<{ doc: string }>('SELECT doc FROM run_events WHERE run = ?', [ID]);
          const due = runTelling(ID, shown, JSON.parse(row?.doc ?? 'null'), feed, AT);
          if (due.lines.length > 0) yield* cut.within((tx) => feedLinesPut(tx, due.lines));
          yield* cut.within((tx) => tx.rows.run('UPDATE run_events SET doc = ? WHERE run = ?', [JSON.stringify(due.told), ID]));
        })
      : door.events.tell(ID, (told) => runTelling(ID, shown, told, feed, AT));
  const pass = Effect.gen(function* () {
    const run = yield* door.runs.read(ID);
    const now = read(run);
    const filed = nextTry(
      run.steps.implement ?? { taskId: null },
      { step: 'implement', try: 2, by: 'ask', mode: 'fresh', sentBack: {} },
      't-2',
    );
    const file = now.tried === 1 ? door.runs.rewrite({ ...run, steps: { implement: filed } }) : Effect.void;
    if (way === 'filed first') yield* file;
    yield* tell(now);
    if (way !== 'filed first') yield* file;
  });
  const passes = () => Effect.runSync(Effect.andThen(pass, pass));
  return {
    program: passes,
    recovery: passes,
    invariant: () => {
      const rows = Effect.runSync(memory.rows.all<{ line: string }>('SELECT line FROM feed ORDER BY id'));
      const told = rows
        .map(({ line }) => JSON.parse(line) as { reason: string; try?: number })
        .map((l) => `${l.reason} ${l.try ?? ''}`.trim());
      const owed = ['RunStarted', 'StepSentBack 2', 'StepSignedOff 1', 'StepStarted 1', 'StepStarted 2'];
      return JSON.stringify([...told].sort()) === JSON.stringify(owed) ? null : `told ${told.join(', ')}`;
    },
    close: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
};

/** The verdict of the search over the passes that write as `way`. */
const verdictOf = (way: Way) =>
  exploreKills(world(way)).then(
    () => 'explored',
    (failed: unknown) => {
      if (failed instanceof NotExplored) return failed.verdict.status;
      throw failed;
    },
  );

test('no event is lost and none told twice, wherever a pass is killed', async () => {
  await exploreKills(world('told first'));
});

test('REFUSED: a pass that files before it tells loses an event to a kill', async () => {
  assert.equal(await verdictOf('filed first'), 'broken');
});

test('REFUSED: lines written apart from what is remembered of them are told twice after a kill', async () => {
  assert.equal(await verdictOf('apart'), 'broken');
});
