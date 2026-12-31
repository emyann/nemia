/**
 * The daemon's sweep of the tasks Nemia files for itself, of no run (`ownTasksSweep`, the loop it forks; `ownTasksOnce`, one pass): the
 * server's upgrades, the needs' fixes, the harnesses' check turns and the installs of the local servers' packages, once old; and the
 * task of a program no factory declares any more, or that another id replaced. Which may go is `own.ts`'s rule; that it has settled is the
 * engine's word (`engineForgetting`), whose `forget` removes a task's journal and files together. A job's record is removed after its task,
 * so a pass cut between the two leaves a record the next one removes, never a task nothing names.
 *
 * An id's prefix never says a task is Nemia's own, since a run may be named `upgrade-…` or `program-…`: an upgrade, a fix and a turn are
 * found by their records, an install by its whole id (`installOf`), and a program by its whole id (`isProgramTask`) and its
 * `restartPolicy: 'Always'`, which no step of a run is filed with. A program's task goes only once its session token has, since a token
 * whose task the engine does not hold reads as not filed yet and is kept for good (`token/sweep.verb.ts`).
 *
 * A verb: each pass reads the records, the tasks and the engine afresh, and its only memory is the refusal it said last.
 */
import { Clock, Effect, type Duration } from 'effect';
import { StoreRoot } from '../../config/root.store.ts';
import { listedAt } from '../../factory/door/factories.store.ts';
import { INSTALL_PREFIX, installFiled, installOf } from '../../factory/local-servers/install.store.ts';
import { removeTurnRecord, turnRecords } from '../../harness-turn/harness-turn.store.ts';
import { fixRecords, removeFixRecord } from '../../needs/fix.store.ts';
import { paced } from '../../pace/paced.verb.ts';
import { isProgramTask, PROGRAM_PREFIX } from '../../program/index.ts';
import { declaredPrograms } from '../../program/program.verb.ts';
import { programsRecorded } from '../../program/record.store.ts';
import { removeUpgradeRecord, upgradeRecords } from '../../release/upgrade-job.store.ts';
import { EngineService, tried } from '../../runtime-client.ts';
import { taskIdsFrom } from '../../task-events/task-events.store.ts';
import { TokenDoor } from '../../token/token.store.ts';
import { engineForgetting } from '../forgetting/forgetting.verb.ts';
import { JOBS_KEPT, jobsLetGo, newestJobs, programsLetGo, type OwnJob } from './own.ts';

/** How many tasks are forgotten before the daemon's thread is let go: a store's first pass has hundreds, and at
 * 25 one held it for 290 ms (`tools/store-measure/baselines/own1.txt`). */
const BATCH = 10;

/** The sweep's pace, on the timer alone: only time makes a job old, and a program's end writes no key it could wait for. */
const OWN_TASKS_EVERY = '10 minutes' satisfies Duration.Input;

/** What the sweeps of one daemon remember: the refusal said last, to say it once while its words stand, and never to decide. */
type OwnTasksMemory = { said: string | undefined };

/** What a daemon's sweep remembers when it starts: nothing. */
const freshOwnTasksMemory = () => ({ said: undefined }) satisfies OwnTasksMemory as OwnTasksMemory;

/** A job with what removes its record once its task is forgotten. */
type Recorded = OwnJob & { readonly dropped: () => void };

/** What the record of an upgrade, a fix or a turn says that the sweep reads. */
type JobRecord = { readonly id: string; readonly taskId: string; readonly startedAt: string };

/**
 * The jobs of `records`, each read by a page while no later one has its key (`keyOf`), as the stores' own `last…` and `latest…` read them;
 * one whose start is no date is left out, so it stays.
 */
const recordedJobs = <A extends JobRecord>(records: readonly A[], keyOf: (record: A) => string, remove: (id: string) => void) =>
  records.flatMap((record) => {
    const at = Date.parse(record.startedAt);
    const read = !records.some((other) => keyOf(other) === keyOf(record) && other.startedAt > record.startedAt);
    return at >= 0 ? [{ id: record.taskId, at, read, dropped: () => remove(record.id) } satisfies Recorded] : [];
  });

/** The installs of the local servers' packages, each read while its package's file names it; the file goes with the package, not here. */
const installJobs = Effect.fnUntraced(function* (home: string) {
  const ids = yield* taskIdsFrom(home, INSTALL_PREFIX);
  return ids.flatMap((id) => {
    const install = installOf(id);
    if (install === undefined) return [];
    return [{ id, at: install.at, read: installFiled(home, install.hash)?.task === id, dropped: () => undefined } satisfies Recorded];
  });
});

/** The four kinds of job, each with its jobs as the store holds them now. */
const jobsHeld = Effect.fnUntraced(function* (home: string) {
  const upgrades = yield* tried(() => upgradeRecords(home));
  const fixes = yield* tried(() => fixRecords(home));
  const turns = yield* tried(() => turnRecords(home));
  return {
    upgrades: recordedJobs(
      upgrades,
      () => '',
      (id) => removeUpgradeRecord(home, id),
    ),
    fixes: recordedJobs(
      fixes,
      (fix) => JSON.stringify([fix.need, fix.factory, fix.workflow]),
      (id) => removeFixRecord(home, id),
    ),
    'check turns': recordedJobs(
      turns,
      (turn) => turn.harness,
      (id) => removeTurnRecord(home, id),
    ),
    installs: yield* installJobs(home),
  };
});

/**
 * The programs' tasks nothing names any more. The tasks are listed before what names them, since the controller writes a task's id in its
 * record before it files it.
 */
const programsHeld = Effect.fnUntraced(function* (home: string) {
  const filed = (yield* taskIdsFrom(home, PROGRAM_PREFIX)).filter(isProgramTask);
  const listing = yield* listedAt(home);
  const recorded = programsRecorded(home).map((one) => (typeof one === 'string' ? one : one.id));
  const named = [...declaredPrograms(listing, home).map((d) => d.id), ...recorded];
  return programsLetGo(filed, { named, whole: !listing.some((f) => 'error' in f) });
});

/** Whether the program's task `id` may go now: long-lived, settled, and its session token gone. One that does not read stays. */
const programOver = Effect.fnUntraced(function* (id: string) {
  if ((yield* (yield* TokenDoor).tokens.of(id)) !== null) return false;
  const view = yield* Effect.option((yield* EngineService).view(id));
  return view._tag === 'Some' && view.value.state.restartPolicy === 'Always' && Boolean(view.value.state.settled);
});

/** The tasks `ids` forgotten: those forgotten, those the engine holds no more, and why each other settled one stays. */
const batchForgotten = Effect.fnUntraced(function* (ids: readonly string[]) {
  const answer = yield* engineForgetting(ids, { yes: true });
  const stays = new Set([...answer.waiting, ...answer.refused].map((kept) => kept.taskId));
  return {
    forgotten: answer.tasks.map((task) => task.taskId),
    gone: answer.refusal === undefined ? ids.filter((id) => !stays.has(id)) : [],
    why: [...answer.refused.map((kept) => kept.why), ...(answer.refusal === undefined ? [] : [answer.refusal])],
  };
});

/** `ids` in batches of `BATCH`. */
const batchesOf = (ids: readonly string[]) =>
  Array.from({ length: Math.ceil(ids.length / BATCH) }, (_, i) => ids.slice(i * BATCH, (i + 1) * BATCH));

/** What a pass forgot, said once by kind where it forgot any, and why it could not forget others, once while the words stand. */
const passSaid = Effect.fnUntraced(function* (
  forgotten: Readonly<Record<string, readonly string[]>>,
  why: readonly string[],
  memory: OwnTasksMemory,
) {
  const counts = Object.entries(forgotten).flatMap(([kind, ids]) => (ids.length > 0 ? [`${kind} ${ids.length}`] : []));
  if (counts.length > 0) yield* Effect.logInfo(`forgot Nemia's own finished tasks: ${counts.join(', ')}`);
  const more = why.length > 1 ? ` (and ${why.length - 1} more)` : '';
  const words = why[0] === undefined ? undefined : `Nemia's own finished tasks could not all be forgotten: ${why[0]}${more}`;
  if (words !== undefined && words !== memory.said) yield* Effect.logWarning(words);
  memory.said = words;
});

/**
 * One pass over the four kinds of job and the programs: what `own.ts` lets go forgotten by the engine, `BATCH` tasks at a time with the
 * thread let go after each, and the record of each job whose task the engine holds no more removed. Answers the ids it forgot, by kind.
 * @param memory What this daemon's sweeps remember.
 */
export const ownTasksOnce = Effect.fn('ownTasksOnce')(function* (memory: OwnTasksMemory = freshOwnTasksMemory()) {
  const home = yield* StoreRoot;
  const now = yield* Clock.currentTimeMillis;
  const forgotten: Record<string, string[]> = {};
  const why: string[] = [];
  for (const [kind, jobs] of Object.entries(yield* jobsHeld(home))) {
    const kindForgotten: string[] = [];
    for (const batch of batchesOf(jobsLetGo(newestJobs(jobs), now, JOBS_KEPT))) {
      const answer = yield* batchForgotten(batch);
      for (const job of jobs) if (answer.gone.includes(job.id)) yield* tried(job.dropped);
      kindForgotten.push(...answer.forgotten);
      why.push(...answer.why);
      yield* Effect.yieldNow;
    }
    forgotten[kind] = kindForgotten;
  }
  const programs: string[] = [];
  for (const batch of batchesOf(yield* programsHeld(home))) {
    const answer = yield* batchForgotten(yield* Effect.filter(batch, programOver));
    programs.push(...answer.forgotten);
    why.push(...answer.why);
    yield* Effect.yieldNow;
  }
  forgotten.programs = programs;
  yield* passSaid(forgotten, why, memory);
  return forgotten;
});

/** The sweep for as long as the daemon runs: a pass, then a rest of `OWN_TASKS_EVERY` (`paced`). */
export const ownTasksSweep = () => {
  const memory = freshOwnTasksMemory();
  return paced(() => ownTasksOnce(memory), {
    every: OWN_TASKS_EVERY,
    words: "Nemia's own finished tasks could not be forgotten this sweep",
  });
};
