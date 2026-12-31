/**
 * The guards of a verb that removes what a settled task keeps (`forget`, `removeRecords`): every task asked is settled, its journal read,
 * and its harness holds no session of it, all told before anything is touched.
 */
import { Effect } from 'effect';
import { atWorkState, fold, lifecycleOf, nameFor, type Event, type LifecycleState, type Sighting, type State } from '../core/index.ts';
import { Journal, type JournalError } from '../core/engine/index.ts';
import { TaskId } from '../core/model.ts';
import type { RefusalReason } from '../core/refusal-reasons.ts';
import type { SeamOps } from '../a2a/index.ts';
import type { Runner } from '../harness/index.ts';
import type { Harnessed } from './harnessed.ts';

/** Runs an effect with the engine's store and runners provided. */
export type Go = <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Effect.Effect<A, E>;

/** A task every guard let through: its record, folded, and the harness that ran it. */
export type Held = { taskId: string; state: State; events: readonly Event[]; harness: string; runner: SeamOps };

/**
 * The verb the guards refuse for: `refuse`, its refusal, naming the task; `nothing`, that nothing was done; `doing` and `then`, the verb
 * over one task as a noun and as an order; and `loses`, what of the task it would lose while a session may still write to it.
 */
export type Over<E> = {
  refuse: (reason: RefusalReason, message: string, taskId?: string) => Effect.Effect<never, E>;
  nothing: string;
  doing: string;
  then: string;
  loses: string;
};

/** A task between attempts, in words: after the last it ran, or none yet. */
const betweenWords = (state: State) => {
  const last = state.attempts.at(-1);
  return last ? `between attempts, after attempt ${last.n}` : 'not started';
};

/** A task at work, in words. */
const atWorkWords = (state: State) => `at work on attempt ${state.attempts.at(-1)?.n}`;

/**
 * Where a task stands in each state of the lifecycle, in words, for one that has not settled; `undefined` for the settled ones, which
 * a verb over settled tasks may take.
 */
const STANDING: Record<LifecycleState, (state: State) => string | undefined> = {
  submitted: betweenWords,
  starting: atWorkWords,
  working: atWorkWords,
  'input-required': () => 'held open, waiting for an answer',
  stopping: () => 'asked to stop, and not settled yet',
  ending: betweenWords,
  completed: () => undefined,
  failed: () => undefined,
  canceled: () => undefined,
};

/** Whether a session its harness lists is still held: at work, or its process kept (`held`). One listed ended is let go. */
const stillHeld = (seen: Sighting | undefined) => seen !== undefined && (atWorkState(seen.state) || seen.held === true);

/**
 * A refusal, as `over` words it, of `held` when its harness still holds a session of it (`stillHeld`), or could not be read for one: a
 * look told the attempts' names (`observeFor`), else the full listing, a failed read leaving every name unread.
 */
const sessionsHeld = <E>(go: Go, held: Held, over: Over<E>) =>
  Effect.gen(function* () {
    const names = held.state.attempts.map((a) => nameFor(held.taskId, a.n));
    if (!names.length) return;
    const { observeFor, observe } = held.runner;
    const look = observeFor
      ? observeFor(names.map((name) => ({ name, harness: held.state.harness })))
      : observe.pipe(Effect.map((seen) => ({ seen, unread: new Set<string>() })));
    const { seen, unread } = yield* go(look).pipe(
      Effect.catch(() => Effect.succeed({ seen: new Map<string, Sighting>(), unread: new Set(names) })),
    );
    const still = names.find((name) => stillHeld(seen.get(name)));
    const unseen = names.find((name) => unread.has(name));
    if (still)
      return yield* over.refuse(
        'WrongState',
        `task ${held.taskId}'s harness, \`${held.harness}\`, still holds session ${still}; the next pass lets a finished session go; ${over.then} after: ${over.nothing}.`,
        held.taskId,
      );
    if (unseen)
      return yield* over.refuse(
        'WrongState',
        `task ${held.taskId}'s harness, \`${held.harness}\`, could not be read for session ${unseen}, so whether it still holds it cannot be told; ${over.then} once \`ae ls\` reads it: ${over.nothing}.`,
        held.taskId,
      );
  });

/**
 * Each task of `taskIds`, once and in the order asked, settled and let go by its harness. Refuses, as `over` words it: an id the store does
 * not list, a journal that cannot be read, a task not settled, one filed on a harness this engine does not have, and one whose harness
 * still lists a session of it, or could not be read for one.
 * @param go Runs an effect with the engine's store and runners provided.
 * @param runners The engine's harnesses, each by its name.
 * @param harnessOf The harness that answers for a task in a given state.
 * @param over The verb the guards refuse for.
 */
export const settledTasksOf = <E>(go: Go, runners: Record<string, SeamOps>, harnessOf: (state: State) => Harnessed, over: Over<E>) => {
  const { refuse, nothing } = over;
  const heldOf = (taskId: string, listed: ReadonlySet<string>) =>
    Effect.gen(function* () {
      if (!listed.has(taskId))
        return yield* refuse('UnknownTask', `no task ${taskId} in this store; \`ae ls\` lists them: ${nothing}.`, taskId);
      const events = yield* go(Effect.flatMap(Journal, (j) => j.read(TaskId.read(taskId)))).pipe(
        Effect.catch((e: JournalError) =>
          refuse(
            'WrongState',
            `${e.message}: whether it settled cannot be told, and ${over.doing} would lose a record nobody has read: ${nothing}.`,
            taskId,
          ),
        ),
      );
      const state = fold(taskId, events);
      const standing = STANDING[lifecycleOf(state)](state);
      if (standing !== undefined)
        return yield* refuse(
          'WrongState',
          `task ${taskId} is ${standing}: ${over.doing} would lose ${over.loses} while a session may still write to it; stop it with \`ae stop ${taskId}\`, wait for it to settle, then ${over.then}: ${nothing}.`,
          taskId,
        );
      if (state.harness !== undefined && !Object.hasOwn(runners, state.harness))
        return yield* refuse(
          'WrongState',
          `task ${taskId} ran on the \`${state.harness}\` harness, which this engine does not have, so its session files cannot be found; give the engine the \`${state.harness}\` harness again: ${nothing}.`,
          taskId,
        );
      const { name: harness, runner } = harnessOf(state);
      return { taskId, state, events, harness, runner } satisfies Held;
    });
  return Effect.fnUntraced(function* (taskIds: readonly string[]) {
    const listed = new Set<string>(yield* go(Effect.flatMap(Journal, (j) => j.list)));
    const held: Held[] = [];
    for (const taskId of new Set(taskIds)) held.push(yield* heldOf(taskId, listed));
    for (const h of held) yield* sessionsHeld(go, h, over);
    return held;
  });
};
