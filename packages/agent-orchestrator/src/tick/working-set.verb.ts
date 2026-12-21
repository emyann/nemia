/**
 * The run controller's working set: what the daemon holds in memory of the runs not finished — each run's record as last read, the
 * judgement of it that last reconcile made (`Advanced`), the stamp it was read at, the runs reconciled and the runs gone since the feed
 * last said them, where the engine's feed was last read to, and what the place read last of each result branch (`StandingMemo`). A
 * finished run leaves once nothing more is owed of it (`leavesWorkingSet`, `src/tick/working-set.verb.ts`); it comes back only by a write
 * that names it. A cache of what the store holds, never a source of truth: nothing is written for it, and a restarted daemon starts with
 * none and loads every run the store marks open. A verb: in process memory, reading no file.
 */
import { Effect, PubSub } from 'effect';
import type { Run } from '../record/record.ts';
import { cardReadsMemo, type CardReads } from '../inbox/index.ts';
import { freshStandingMemo, type PassStanding, type StandingMemo } from '../standing/standing.verb.ts';
import type { Engine, TaskView } from '../runtime-client.ts';
import type { Advanced } from './advance.verb.ts';
import { freshAtRest, type AtRest } from '../views/views.verb.ts';
import type { LeavesWorkingSet } from '../../contracts/working-set.contract.ts';

/**
 * Whether a run leaves the working set after its reconcile: finished, and owed nothing more (`contracts/working-set.contract.ts`).
 * @param run What the reconcile read of the run.
 */
export const leavesWorkingSet: LeavesWorkingSet = (run) => run.finished && run.statusSettled && run.worktreeSettled && run.feedSaid;

/**
 * Why a run was left unjudged: its journal did not read (`journal`), or its steps do not read, its unfrozen workflow folder or the steps
 * it froze (`folder`).
 */
export type UnjudgedWhy = { why: string; by: 'journal' | 'folder' };

/** What a daemon holds of the runs it works on. */
export type WorkingSet = {
  /** Each open run's record, as last read, by id. */
  readonly runs: Map<string, Run>;
  /** The stamp each run's record was read at, by id: what closes its open flag only while it holds. */
  readonly stamps: Map<string, string>;
  /** What the passes read of runs at rest, kept while each run's stamp holds (`AtRest`). */
  readonly rest: AtRest;
  /** What the last reconcile judged of each open run, by id. */
  readonly advanced: Map<string, Advanced>;
  /** Each run its last reconcile could not judge, with why. */
  readonly unjudged: Map<string, UnjudgedWhy>;
  /** The runs reconciled since the feed last said them, by id: the words the next emit of the feed says. */
  readonly reconciled: Map<string, Advanced>;
  /** The runs reconciled since the daemon's last report, by id: what the next pass reports of the runs. */
  readonly reported: Map<string, Advanced>;
  /** The views the runtime reported on its last tick, which the pause reads the tasks still finishing off. */
  views: readonly TaskView[];
  /** The runs the store no longer has, which the feed has not yet said removed. */
  readonly gone: Set<string>;
  /** Finished runs whose status is written and that wait on the sweeps before they leave. */
  readonly finishing: Set<string>;
  /** The cards whose run finished and left, by card name, each as its run's record read once by id. */
  readonly cardRuns: Map<string, Run>;
  /** The inbox cards' parses kept across passes where the process gives no informer (an informer's own memo is used where there is one). */
  readonly cards: CardReads;
  /** Where the engine's feed was last read to; undefined until it is first read. */
  cursor: number | undefined;
  /** What the place read last of each result branch. */
  readonly standing: StandingMemo;
  /** Where the branches stood as the reconcile of this step read them, which the store step of the same step takes as its own. */
  stood: PassStanding | undefined;
  /** Where the daemon says a run reached finished; none where nothing sweeps. */
  finished: PubSub.PubSub<string> | undefined;
  /** Where a sweep says it settled a run's due, so the store step looks again whether the run leaves; none where nothing sweeps. */
  settled: PubSub.PubSub<string> | undefined;
};

/**
 * A working set that holds nothing, with the hubs the sweeps wake on where the daemon makes them.
 * @param hubs The hub of runs that reached finished, and the one a sweep tells a run was settled on; none where nothing sweeps.
 */
export const freshWorkingSet = (hubs: { finished?: PubSub.PubSub<string>; settled?: PubSub.PubSub<string> } = {}) => {
  const stamps = new Map<string, string>();
  return {
    runs: new Map(),
    stamps,
    rest: freshAtRest(stamps),
    advanced: new Map(),
    unjudged: new Map(),
    reconciled: new Map(),
    reported: new Map(),
    views: [],
    gone: new Set(),
    finishing: new Set(),
    cardRuns: new Map(),
    cards: cardReadsMemo(),
    cursor: undefined,
    standing: freshStandingMemo(),
    stood: undefined,
    finished: hubs.finished,
    settled: hubs.settled,
  } satisfies WorkingSet as WorkingSet;
};

/**
 * A working set whose sweeps are still to come: it has the hub a run reaching finished is said on, which nothing answers here, so a
 * finished run waits on its stats and its worktree and stays in the set, judged at rest, as it does between its ending and the sweeps.
 * What a program that makes its own working set holds (`workingSetOf`), and what a test plays a daemon restarted with.
 */
export const sweptWorkingSet = () => freshWorkingSet({ finished: Effect.runSync(PubSub.sliding<string>(1)) });

/** Each engine's working set: one engine is one daemon's, and one a test builds starts with none. */
const held = new WeakMap<Engine, WorkingSet>();

/**
 * The working set of the engine `e`: made on first use (`sweptWorkingSet`), so a program that ticks over the same engine keeps one, and a
 * finished run it judged is judged again by each pass of it, as the passes of one process always did.
 * @param e The engine the daemon or a test ticks.
 */
export const workingSetOf = (e: Engine) => {
  let set = held.get(e);
  if (!set) held.set(e, (set = sweptWorkingSet()));
  return set;
};

/**
 * The working set `e` answers by, the one given in place of the engine's own.
 * @param e The engine the working set belongs to.
 * @param set The working set the daemon made, with its hubs.
 */
export const workingSetGiven = (e: Engine, set: WorkingSet) => void held.set(e, set);

/**
 * Every open run of the working set, by id, as the readers of a pass list them.
 * @param set The working set.
 */
export const openRuns = (set: WorkingSet) => [...set.runs.values()].sort((a, b) => a.id.localeCompare(b.id));

/**
 * Takes a run out of the working set, with all it holds of it, and says it gone where the store no longer has it.
 * @param set The working set.
 * @param id The run's id.
 * @param gone Whether the store no longer has the run, which the feed then says removed.
 */
export const dropped = (set: WorkingSet, id: string, gone: boolean) => {
  set.runs.delete(id);
  set.stamps.delete(id);
  set.rest.needs.delete(id);
  set.rest.parents.delete(id);
  set.advanced.delete(id);
  set.unjudged.delete(id);
  set.reconciled.delete(id);
  set.finishing.delete(id);
  for (const [card, run] of set.cardRuns) if (run.id === id) set.cardRuns.delete(card);
  if (gone) set.gone.add(id);
};

/**
 * Says that a run reached finished, to the sweeps that wake on it.
 * @param set The working set.
 * @param id The run's id.
 */
export const finishedSaid = (set: WorkingSet, id: string) =>
  Effect.suspend(() => (set.finished === undefined ? Effect.void : Effect.asVoid(PubSub.publish(set.finished, id))));
