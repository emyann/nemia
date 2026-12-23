/** The engine's `inUse` verb: what the session of a task at work holds of the machine now, read off its own scope. */
import { Effect } from 'effect';
import { fold, nameFor, type Event, type State } from '../core/index.ts';
import type { JournalError } from '../core/engine/index.ts';
import type { Harnessed } from './harnessed.ts';

/**
 * `inUse` over the engine's journal and runners: the read of the scope of the task's attempt in flight, by the name the engine chose for
 * it. `undefined` for a task with no record, no attempt in flight, a harness with no process on this host, or a session in no scope of
 * its own. Observes nothing and writes nothing.
 * @param read Reads a task's journal, by its id.
 * @param harnessOf The harness that answers for a task in a given state.
 */
export const inUseVerbOf = (
  read: (taskId: string) => Effect.Effect<readonly Event[], JournalError>,
  harnessOf: (state: State) => Harnessed,
) =>
  Effect.fn('Engine.inUse')(function* (taskId: string) {
    const events = yield* read(taskId);
    if (!events.length) return undefined;
    const state = fold(taskId, events);
    const last = state.attempts.at(-1);
    const inUse = harnessOf(state).runner.inUse;
    return last === undefined || last.ended || inUse === undefined ? undefined : yield* inUse(nameFor(taskId, last.n));
  });
