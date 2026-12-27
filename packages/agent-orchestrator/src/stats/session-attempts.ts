/**
 * What the pass writes of the long-lived sessions' attempts and what the stats read back (`session_attempts`, the migration
 * `0019_session_attempts`): the sessions Nemia files outside every run, her own, each program's and any other task filed with
 * `restartPolicy: 'Always'`. Which rows are due (`attemptsDue`, `attemptsGone`) and which a query keeps (`sessionKept`), as
 * `contracts/session-attempts.contract.ts` proves; the attempts of a view as rows (`attemptsOfView`); and the rows grouped into sessions
 * with their memory (`sessionsOf`). Pure.
 */
import type { StatsSessionKind } from 'objects';
import type { AttemptsDue, AttemptsGone, SessionAsked, SessionKept } from '../../contracts/session-attempts.contract.ts';
import { tryMemoryOf } from '../out-of-memory/index.ts';
import { memoryOf, type TryMemoryFact } from './memory.ts';

/**
 * The keys of the attempts whose rows the pass writes, as the contract proves.
 * @param held The rows the table holds, by key.
 * @param seen The attempts the runtime's views show, by key.
 */
export const attemptsDue: AttemptsDue = (held, seen) => {
  const open = new Set(held.filter((h) => !h.ended).map((h) => h.key));
  const rows = new Set(held.map((h) => h.key));
  return seen.filter((s) => !rows.has(s.key) || (s.ended && open.has(s.key))).map((s) => s.key);
};

/**
 * The keys of the open rows whose attempt no view shows, as the contract proves.
 * @param held The rows the table holds, by key.
 * @param seen The attempts the views show, by key.
 */
export const attemptsGone: AttemptsGone = (held, seen) => {
  const shown = new Set(seen.map((s) => s.key));
  return held.filter((h) => !h.ended && !shown.has(h.key)).map((h) => h.key);
};

/**
 * Whether a query's filters keep a session, as the contract proves.
 * @param factory The factory the session works in, null for one of none.
 * @param asked What the query filters by.
 */
export const sessionKept: SessionKept = (factory, asked) =>
  !asked.ofRuns && (asked.factory === null || factory === null || factory === asked.factory);

/** Who a long-lived session is: an agent or a program by its token's name and factory, or a task with no token, by its id. */
export type SessionIdentity = { readonly kind: StatsSessionKind; readonly name: string; readonly factory: string | null };

/** The attempt a row is of: its task, when that task was filed, and its number in it. A task filed again under its id is another. */
type AttemptAt = { readonly task: string; readonly filedAt: string; readonly attempt: number };

/** An attempt that ran under a memory limit, as a view shows it: its row's key, whether and on which UTC day it ended, and its memory. */
export type SeenAttempt = AttemptAt &
  TryMemoryFact & {
    readonly key: string;
    readonly ended: boolean;
    readonly day: string | null;
  };

/** The row of an attempt that ended, as the stats read it: who the session is, the UTC day the attempt ended and its memory. */
export type SessionAttemptRow = SessionIdentity & TryMemoryFact & { readonly day: string };

/**
 * The key of an attempt's row.
 * @param at The attempt.
 */
export const attemptKey = (at: AttemptAt) => `${at.task}\t${at.filedAt}\t${at.attempt}`;

/** What of a task's view its rows are read off: the runtime's `TaskView`, by the fields read here, since a pure file names no runtime. */
type SessionView = {
  readonly id: string;
  readonly state: {
    readonly filedAt?: string;
    readonly restartPolicy?: string;
    readonly settled: string | null;
    readonly attempts: ReadonlyArray<
      Parameters<typeof tryMemoryOf>[0][number] & {
        readonly n: number;
        readonly startedAt: string;
        readonly ended: string | null;
        readonly endedAt: string | null;
      }
    >;
  };
};

/**
 * The attempts of a view the rows are of: none for a job, which a workflow's step or check files, nor for an attempt that ran under no
 * memory limit, of which nothing is measured. An attempt of a settled task has ended, whether or not its journal holds its end.
 * @param view The task as the runtime shows it.
 */
export const attemptsOfView = (view: SessionView) => {
  const { id, state } = view;
  const { filedAt } = state;
  if (state.restartPolicy !== 'Always' || filedAt === undefined) return [];
  return state.attempts
    .filter((a) => a.resources?.limits?.memory !== undefined)
    .map((a) => {
      const at = { task: id, filedAt, attempt: a.n };
      const ended = a.ended !== null || state.settled !== null;
      const { peak, inUsePeakBytes, askedBytes } = tryMemoryOf([a]);
      return {
        ...at,
        key: attemptKey(at),
        ended,
        day: ended ? new Date(a.endedAt ?? a.startedAt).toISOString().slice(0, 10) : null,
        askedBytes,
        peakBytes: peak === null ? null : peak.peakBytes,
        inUsePeakBytes,
      } satisfies SeenAttempt;
    });
};

/** A long-lived session's memory over the attempts kept: who it is, and their figures as a step's tries are summarised (`memoryOf`). */
export type StatsSession = SessionIdentity & { memory: ReturnType<typeof memoryOf> };

/** The order of two texts. */
const inOrder = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);

/**
 * The sessions of the attempts a query keeps (`sessionKept`), by kind, then name, then factory: a session is every filing of one kind and
 * name in one factory, since Nemia and a program changed are filed again as a new task.
 * @param rows The attempts that ended, the oldest first, so that what the latest asked is the session's.
 * @param asked What the query filters by.
 */
export const sessionsOf = (rows: readonly SessionAttemptRow[], asked: SessionAsked) => {
  const sessions = new Map<string, { of: SessionIdentity; memories: TryMemoryFact[] }>();
  for (const row of rows) {
    if (!sessionKept(row.factory, asked)) continue;
    const { kind, name, factory } = row;
    const key = JSON.stringify([kind, factory, name]);
    const session = sessions.get(key) ?? { of: { kind, name, factory }, memories: [] };
    session.memories.push(row);
    sessions.set(key, session);
  }
  return [...sessions.values()]
    .map(({ of, memories }) => ({ ...of, memory: memoryOf(memories) }) satisfies StatsSession)
    .sort((a, b) => inOrder(a.kind, b.kind) || inOrder(a.name, b.name) || inOrder(a.factory ?? '', b.factory ?? ''));
};
