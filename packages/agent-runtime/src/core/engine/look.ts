/**
 * The look at the live sessions: which tasks' sessions the last pass left at work have ended, read off the harnesses alone. It reads
 * no feed, lists no journal and writes nothing: a task it names is one the next pass has an end to take. The memo's `inFlight` is what
 * it looks for (written by `tick`), so its cost is bounded by the sessions at work, never by the store's history.
 */
import { Effect } from 'effect';
import { nameFor, type State } from '../domain.ts';
import { TaskId } from '../model.ts';
import { Runner, type ExpectedSession, type Observation, type RunnerOps } from '../../harness/seam.ts';
import type { SessionState } from '../session.ts';
import type { SessionEnded } from '../../../contracts/wake.contract.ts';
import { TickMemo, type InFlight, type TickMemoState } from './memo.ts';

/** The names a look that listed everything left unread: none. */
export const ALL_READ: ReadonlySet<string> = new Set();

/** The tasks whose sessions the look found ended, and what a part of the harnesses' look could not read. */
export type LookReport = { ended: TaskId[]; unobserved: string[] };

/**
 * `isLive` of `core/session.ts`, written out as the contract states it: tsverify reads no `Set.has`, so the proved function cannot call
 * that one. A state added to `RUNNING` or `NEEDS_HUMAN` is added here and in the contract.
 */
const isLive = (state: SessionState) =>
  state === 'submitted' || state === 'working' || state === 'input-required' || state === 'auth-required';

/**
 * Whether a session the look read has ended: one the harness lists in a final state, or one it no longer lists, unless the look could
 * not read it.
 * @param state The session's state as its harness lists it, or undefined where it lists none.
 * @param unread Whether the look could not read the session's harness this time.
 */
export const sessionEnded: SessionEnded = (state, unread) => !unread && (state === undefined || !isLive(state));

/**
 * The sessions a pass expects its harnesses to list: every attempt of every task it is handed, on the harness the task was filed on.
 * A long-lived task's attempt is expected with when the journal says it began (`since`), which its runner counts its spend from.
 * @param states The tasks, each with its harness, restart policy and attempts.
 */
export const expectedOf = (
  states: Iterable<Pick<State, 'taskId' | 'harness' | 'restartPolicy'> & { attempts: ReadonlyArray<{ n: number; startedAt: string }> }>,
) => {
  const expected: ExpectedSession[] = [];
  for (const state of states) {
    for (const a of state.attempts) {
      const since = state.restartPolicy === 'Always' ? { since: Date.parse(a.startedAt) } : {};
      expected.push({ name: nameFor(state.taskId, a.n), harness: state.harness, ...since });
    }
  }
  return expected satisfies ExpectedSession[];
};

/**
 * The pass's one look at the harnesses: told what to look for (`observeFor`), or listing everything when the runner cannot be told,
 * which reads every name; and what each failed part of the look said (`Observation.why`), as the pass reports it.
 * @param runner The harnesses' runner.
 * @param expected The sessions to look for.
 */
export const lookAt = (runner: RunnerOps, expected: readonly ExpectedSession[]) =>
  (runner.observeFor
    ? runner.observeFor(expected)
    : runner.observe.pipe(Effect.map((seen) => ({ seen, unread: ALL_READ }) satisfies Observation as Observation))
  ).pipe(Effect.map((o) => ({ ...o, unobserved: [...(o.why ?? [])] })));

/**
 * What the pass keeps of a task it left at work: what `expectedOf` needs, its last attempt alone.
 * @param state The task's fold after the pass.
 */
const inFlightOf = (state: State) => {
  const last = state.attempts.at(-1);
  return {
    taskId: state.taskId,
    harness: state.harness,
    ...(state.restartPolicy ? { restartPolicy: state.restartPolicy } : {}),
    attempts: last ? [{ n: last.n, startedAt: last.startedAt }] : [],
  } satisfies InFlight;
};

/**
 * Keeps in the memo the task a pass left at work, or lets go of it once it settled or its last attempt ended. Nothing without a memo.
 * @param memo The engine's memo, or undefined for a pass without one.
 * @param id The task's id.
 * @param after The task's fold after the pass.
 */
export const keepInFlight = (memo: TickMemoState | undefined, id: string, after: State) => {
  if (!memo) return;
  if (after.settled || after.attempts.length === 0 || after.attempts.at(-1)?.ended !== null) memo.inFlight.delete(id);
  else memo.inFlight.set(id, inFlightOf(after));
};

/**
 * Lets go of each task in flight the store no longer lists, or that settled.
 * @param memo The engine's memo.
 * @param listed The ids the store lists.
 */
export const dropInFlight = (memo: TickMemoState, listed: ReadonlySet<string>) => {
  for (const id of memo.inFlight.keys()) if (!listed.has(id) || memo.settled.has(id)) memo.inFlight.delete(id);
};

/**
 * Looks at the sessions the last pass left at work, once, and names each task whose session has ended (`sessionEnded`). An engine that
 * has made no pass has none in flight and names none.
 */
export const look = Effect.fn('look')(function* () {
  const memo = yield* TickMemo;
  const runner = yield* Runner;
  const flying = [...(memo?.inFlight.values() ?? [])];
  if (flying.length === 0) return { ended: [], unobserved: [] } satisfies LookReport;
  const { seen, unread, unobserved } = yield* lookAt(runner, expectedOf(flying));
  const ended = flying.filter((f) =>
    f.attempts.some((a) => {
      const name = nameFor(f.taskId, a.n);
      return sessionEnded(seen.get(name)?.state, unread.has(name));
    }),
  );
  return { ended: ended.map((f) => TaskId.read(f.taskId)), unobserved } satisfies LookReport;
});
