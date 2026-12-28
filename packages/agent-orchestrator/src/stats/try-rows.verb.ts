/**
 * The pass's write of a run's rows (`tries`, `checks`, `run_facts`): `rowsDue` reads what the rows of the run
 * hold, asks `settleDue` which tries the views now give a fact the rows lack (a session ended, a check's verdict, a gate's wait), and
 * only then reads the run's facts (`factsRead`, over `everyTryOf`'s views) and builds the rows the pass hands the Run door's settle, in
 * the transaction of the record write it already makes. A quiet pass reads no journal. Once the run is over its `run_facts` row is
 * written beside them on the first pass that reads it, whether or not every task settled, and again with each later write of its tries or
 * where it holds another clock than the run now has.
 * Level-triggered: what is due is read from the rows and the views on every pass, so a restart writes nothing twice and misses nothing.
 * `statsRecorded` writes every run's rows from its journals at once, for a test that plants finished runs and a session's measure.
 */
import { Cause, Effect, Result } from 'effect';
import type { Run, SpentRows } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { clockAtEndOf, type RunClock } from '../timeline/index.ts';
import { RunId } from '../record/record.model.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { runStatusesHeld } from '../run-status/run-status.store.ts';
import { EngineService, unreadableJournal, type Engine, type TaskView } from '../runtime-client.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { everyTryOf, viewedOnce } from '../views/views.verb.ts';
import { rowsHeldOf } from './rows.store.ts';
import { keysOf } from './stats.ts';
import { factsRead, sayOnStderr } from './stats.verb.ts';
import { checkRowsOf, filedOf, runFactsDue, runFactsRowOf, sameClock, settleDue, tryKey, tryRowOf } from './try-rows.ts';

/** What the pass hands of a run: its tasks' views, the steps it is judged by, whether the run is over, and whether a gate wait was timed on this pass. */
export type RowsRead = {
  readonly views: ReadonlyMap<string, TaskView>;
  readonly steps: readonly StepSpec[];
  readonly over: boolean;
  readonly gatesTimedNow: boolean;
};

/** The rows of `facts` the run's tries and checks give, those of the tries in `due` only unless every try is asked for. */
const rowsOf = (
  run: Run,
  facts: NonNullable<Effect.Success<ReturnType<typeof factsRead>>>,
  due: ReadonlySet<string> | null,
  runDue: boolean,
  clock: RunClock | null,
) => {
  const tries = facts.facts.tries.filter((t) => due === null || due.has(tryKey(t.step, t.try)));
  return {
    tries: tries.map(tryRowOf),
    checks: tries.flatMap(checkRowsOf),
    ...(runDue ? { runFacts: runFactsRowOf(keysOf(run), facts.facts.frozen, facts.facts.runs[0] ?? null, facts.unreadable, clock) } : {}),
  } satisfies SpentRows;
};

/** The clock of a run that is over (`clockAtEndOf`), off every try's views; null where a journal of it does not read. */
const clockRead = (e: Engine, run: Run, read: RowsRead) =>
  everyTryOf(e, run, read.views).pipe(
    Effect.map((views): RunClock | null => clockAtEndOf(run, views, read.steps)),
    Effect.catchCause((cause) => (unreadableJournal(Cause.squash(cause)) === undefined ? Effect.failCause(cause) : Effect.succeed(null))),
  );

/**
 * The rows the pass writes of `run` beside its record: undefined where the rows hold every fact the views give.
 * @param e The engine, each task viewed once.
 * @param run The run, as the pass marked it.
 * @param read What the pass read of it (`RowsRead`).
 */
export const rowsDue = Effect.fnUntraced(function* (e: Engine, run: Run, read: RowsRead) {
  const held = yield* rowsHeldOf(run.id);
  const named = filedOf(run);
  const settledTask = (task: string | null) => task !== null && Boolean(read.views.get(task)?.state.settled);
  const tries = named
    .filter((n) => n.key.split('/').length === 2)
    .map((n) => {
      const [step = '', at = ''] = n.key.split('/');
      const checks = named
        .filter((c) => c.key.startsWith(`${n.key}/`))
        .map((c) => ({ settled: settledTask(c.task), written: held.checks.get(c.key)?.verdict ?? false }));
      const shared = named.some(
        (o) =>
          o.key !== n.key &&
          o.key.split('/').length === 2 &&
          o.key.startsWith(`${step}/`) &&
          o.task === n.task &&
          Number(o.key.split('/')[1]) < Number(at),
      );
      const row = held.tries.get(n.key);
      return {
        key: n.key,
        ended: n.task !== null && (settledTask(n.task) || shared) && checks.every((c) => c.settled),
        written: row?.ended ?? false,
        checks,
        gateTimedNow: read.gatesTimedNow && row?.ended === true && !row.gateKnown,
      };
    });
  const due = new Set(settleDue(tries));
  const known: Engine = {
    ...e,
    view: (task) => {
      const seen = read.views.get(task);
      return seen ? Effect.succeed(seen) : e.view(task);
    },
  };
  const clock = read.over ? yield* clockRead(known, run, read) : null;
  const clockHeld = held.facts && (clock === null || sameClock(held.clock, clock));
  const runDue = runFactsDue({ over: read.over, held: held.facts, clockHeld, triesDue: due.size });
  if (due.size === 0 && !runDue) return undefined;
  const facts = yield* Effect.exit(factsRead(known, run, sayOnStderr, read.over));
  if (facts._tag === 'Failure' || facts.value === null) return undefined;
  const rows = rowsOf(run, facts.value, runDue ? null : due, runDue, clock);
  return rows.tries.length === 0 && rows.checks.length === 0 && !('runFacts' in rows) ? undefined : rows;
});

/**
 * Every run of the store written its rows from its journals at once, each run's tries and checks, and its `run_facts` row where its facts
 * are final: what a test that plants finished runs and a session's measure call, in place of the pass. A run whose `run_facts` row stands
 * is left as it is, its journals unread. Answers the runs it wrote.
 */
export const statsRecorded = Effect.fn('statsRecorded')(function* () {
  const door = (yield* RunDoor).runs;
  const e = viewedOnce(yield* EngineService);
  const statuses = yield* runStatusesHeld();
  const written: string[] = [];
  for (const id of [...(yield* door.stamps()).keys()].sort()) {
    const run = yield* Effect.result(door.read(RunId.read(id)));
    if (Result.isFailure(run)) {
      if (run.failure instanceof Invalid) sayOnStderr(`left out: ${run.failure.message}`);
      else if (!(run.failure instanceof NotFound)) return yield* Effect.fail(run.failure);
      continue;
    }
    if ((yield* rowsHeldOf(id)).facts) continue;
    const over = statuses.get(id)?.record.status.state === 'finished';
    const facts = yield* factsRead(e, run.success, sayOnStderr, over);
    if (facts === null) continue;
    const rows = rowsOf(run.success, facts, null, over || facts.keeps, facts.clock);
    yield* door.settle(run.success, { write: false, asks: [], rounds: [], rows });
    written.push(id);
  }
  return written;
});
