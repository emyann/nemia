/**
 * What a pass may skip: the settled tasks whose journals nothing has written to since a pass last folded them.
 *
 * A settled task decides nothing, on any observation and at any clock (`settledQuiet`, `decide`'s first question), and its
 * fold is a pure function of an append-only journal. So a pass that has folded one needs to fold it again only once
 * something is appended — and every append reaches the store's feed (`JournalOps.feed`). The memo keeps a cursor into
 * that feed and, for each settled task, the little a pass still does with it: let the harness go of its finished sessions
 * (`releaseFinished`), which reads the observation and so is asked on every pass.
 *
 * A cache of a pure function, never a source of truth: it lives as long as the engine that made it (`Engine.layer`). What it
 * keeps is not written down, but the store keeps a mark of each settled task a pass skipped (`SettledMark`), and a fresh engine
 * starts from the marks the store vouches for: its first pass skips those tasks without opening their journals, and folds every
 * other. A pass without a memo — the Effect door's, with layers of its own — folds every task.
 */
import { Context, Layer, Schema } from 'effect';
import { isDeepStrictEqual } from 'node:util';
import { settledQuiet, type Attempt, type State } from '../domain.ts';
import type { Cursor } from './journal.ts';
import type { SettledMark } from './settled-mark.ts';

/**
 * What of a settled task a pass still reads: what `releaseFinished` reads, and the harness its sessions are looked for on and
 * when a long-lived one's attempts began (`expectedOf`), and nothing else — a brief is not kept.
 */
export type Releasable = Pick<State, 'taskId' | 'settled' | 'config' | 'harness' | 'restartPolicy'> & {
  attempts: Array<Pick<Attempt, 'n' | 'startedAt' | 'ended' | 'nativeId' | 'usage' | 'exitCode'>>;
};

/**
 * What a memo keeps of a settled task (`Releasable`), taken off its fold.
 * @param state The settled task's fold.
 */
export const releasableOf = (state: State) => ({
  taskId: state.taskId,
  settled: state.settled,
  config: state.config,
  harness: state.harness,
  ...(state.restartPolicy ? { restartPolicy: state.restartPolicy } : {}),
  attempts: state.attempts.map(({ n, startedAt, ended, nativeId, usage, exitCode }) => ({
    n,
    startedAt,
    ended,
    nativeId,
    usage,
    exitCode,
  })),
});

/** What a memo keeps of a task its last pass left at work: what `expectedOf` needs, and its last attempt alone. */
export type InFlight = Pick<State, 'taskId' | 'harness' | 'restartPolicy'> & { attempts: Array<Pick<Attempt, 'n' | 'startedAt'>> };

/**
 * One engine's memo. `cursor` is where the last pass read the feed to, unset until the first pass; `settled` is each
 * settled task folded since, by id. `listed` is those of them a finished session of which could still move on the last pass
 * that looked — its release refused, its harness listing it at work, or its harness unread: a pass tells its runner to look
 * for them again (`expectedOf`), so a refused release is asked again, and a task whose sessions are let go of ended, or seen
 * gone, is dropped. `inFlight` is each task the last pass left unsettled with its last attempt open (`InFlight`), the sessions the look
 * reads. `verify` is the proof's switch: each skipped task is folded again all the same, and a difference fails the pass
 * (`TickMemoDiverged`) — on in the engine's tick tests, off in an engine. `unfolded` is each settled task the store's marks
 * vouched for and this engine has not folded, skipped as a kept one is, and `marked` the tasks the store holds a mark of.
 */
export type TickMemoState = {
  cursor: Cursor | undefined;
  settled: Map<string, Releasable>;
  listed: Set<string>;
  inFlight: Map<string, InFlight>;
  unfolded: Map<string, SettledMark>;
  marked: Set<string>;
  readonly verify: boolean;
};

/** The memo a pass skips by, when it has one. None by default: a pass without one folds every task. */
export const TickMemo = Context.Reference<TickMemoState | undefined>('engine/TickMemo', { defaultValue: () => undefined });

/**
 * One memo, made once here: an engine builds this layer once, so every pass it runs shares the one memo.
 * @param options Whether each skipped task is folded again to prove the skip (`verify`); off where absent.
 */
export const tickMemoLayer = (options: { verify?: boolean } = {}) =>
  Layer.succeed(TickMemo)({
    cursor: undefined,
    settled: new Map(),
    listed: new Set(),
    inFlight: new Map(),
    unfolded: new Map(),
    marked: new Set(),
    verify: options.verify === true,
  });

/**
 * Start from the store's marks: each is a settled task this engine skips, unfolded, until something names it.
 * @param memo The engine's memo.
 * @param marks What the store vouches for.
 */
export const seedMarks = (memo: TickMemoState, marks: readonly SettledMark[]) => {
  for (const mark of marks) {
    memo.unfolded.set(mark.taskId, mark);
    memo.marked.add(mark.taskId);
  }
};

/**
 * Let go of what `memo` holds of the tasks `ids`: each is folded again, and marked again once it is skipped.
 * @param memo The engine's memo.
 * @param ids The tasks a feed named, or every one the memo keeps where the feed's cursor expired.
 */
export const forgetMarks = (memo: TickMemoState, ids: Iterable<string>) => {
  for (const id of ids) {
    memo.unfolded.delete(id);
    memo.marked.delete(id);
  }
};

/**
 * Drop the unfolded tasks and marks of tasks the store no longer lists.
 * @param memo The engine's memo.
 * @param listed The ids the store lists.
 */
export const dropUnlistedMarks = (memo: TickMemoState, listed: ReadonlySet<string>) => {
  forgetMarks(
    memo,
    [...memo.marked].filter((id) => !listed.has(id)),
  );
};

/**
 * The marks to ask the store for: each task a pass skipped as settled that no finished session of could still move (`listed`) and
 * that the store holds no mark of. A task is marked a pass after it settles, once the feed's naming of its last write has passed.
 * @param memo The engine's memo.
 * @param skipped The tasks the pass skipped through `memo.settled`.
 */
export const toMark = (memo: TickMemoState, skipped: readonly string[]) =>
  skipped.flatMap((id) => {
    const kept = memo.settled.get(id);
    return kept && !memo.listed.has(id) && !memo.marked.has(id)
      ? [{ taskId: id, attempts: kept.attempts.length } satisfies SettledMark]
      : [];
  });

/**
 * The task `id` as `memo` keeps it settled, with the memo that keeps it; none for a task it does not keep, or without a memo.
 * @param memo The engine's memo, or undefined for a pass without one.
 * @param id The task's id.
 */
export const keptIn = (memo: TickMemoState | undefined, id: string) => {
  const kept = memo?.settled.get(id);
  return memo && kept ? { memo, kept } : undefined;
};

/**
 * The settled tasks `memo` keeps looking for, each whose finished session could still move (`listed`); none without a memo.
 * @param memo The engine's memo, or undefined for a pass without one.
 */
export const keptLooked = (memo: TickMemoState | undefined) =>
  (memo ? [...memo.listed].flatMap((id) => memo.settled.get(id) ?? []) : []) satisfies Releasable[];

/**
 * Why a task a pass skipped would have been read otherwise, or `undefined`: the proof `verify` asks of every skip.
 * @param kept What the memo kept of the task.
 * @param fresh The task's fold, read again from its journal.
 * @param decided What `decide` answers of the fresh fold.
 */
export const divergence = (kept: Releasable, fresh: State, decided: { do: string }) =>
  !settledQuiet(fresh)
    ? `the memo kept it settled (${kept.settled}), and its journal says it is not`
    : decided.do !== 'nothing'
      ? `the memo kept it as deciding nothing, and it decides \`${decided.do}\``
      : !isDeepStrictEqual(releasableOf(fresh), kept)
        ? 'its journal has changed since the memo folded it, and the feed did not say so'
        : undefined;

/** A pass whose memo skipped a task its journal says it should not have: the feed missed an append. Only in `verify`. */
export class TickMemoDiverged extends Schema.TaggedError<TickMemoDiverged>()('TickMemoDiverged', {
  taskId: Schema.String,
  message: Schema.String,
}) {}
