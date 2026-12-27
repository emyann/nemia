/**
 * What the pass writes of the long-lived sessions' attempts (agent-orchestrator, src/stats/session-attempts.ts), one row of
 * `session_attempts` for each attempt that ran under a memory limit, and which of those rows a stats query keeps. Each decision is pure:
 *
 * - `attemptsDue`: the attempts whose rows the pass writes, off the views the runtime reported: one that started and has no row, and one
 *   that ended while its row does not say so. Level-triggered: an attempt that started or ended while no daemon ran is due on the first
 *   pass that sees it, and a pass over sessions that did not move writes nothing.
 * - `attemptsGone`: the rows still open whose attempt no view shows. A task leaves the runtime's report once it settles, so its last
 *   attempt's end is in no report: the pass views the task of each once, and an attempt that view does not show either was forgotten.
 * - `sessionKept`: whether a query's filters keep a session. A long-lived session is of no run, so it has no step, agent, workflow,
 *   repository or run's label to keep it by; it may be of a factory, as a program is, or of none, as Nemia's own is.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** An attempt of a long-lived session by its row's key (its task, when that was filed, and its number), and whether it has ended. */
export type SessionAttempt = { readonly key: string; readonly ended: boolean };

/** Whether no two entries share a key. */
const distinctKeys = (entries: readonly SessionAttempt[]) => entries.every((e, i) => entries.slice(0, i).every((f) => f.key !== e.key));

const attemptsDueSpec = spec<(held: readonly SessionAttempt[], seen: readonly SessionAttempt[]) => readonly string[]>({
  requires: ({ input: [held, seen] }) => distinctKeys(held) && distinctKeys(seen),
  ensures: {
    unheldIsDue: {
      description: 'An attempt the views show that has no row has one written',
      condition: ({ input: [held, seen], output }) => seen.every((s) => held.some((h) => h.key === s.key) || output.includes(s.key)),
    },
    endUnwrittenIsDue: {
      description: 'An attempt that ended while its row is open has its end written',
      condition: ({ input: [held, seen], output }) =>
        seen.every((s) => !s.ended || !held.some((h) => h.key === s.key && !h.ended) || output.includes(s.key)),
    },
    endedRowIsNotDue: {
      description: 'An attempt whose row says it ended is not written again',
      condition: ({ input: [held], output }) => held.every((h) => !h.ended || !output.includes(h.key)),
    },
    stillAtWorkIsNotDue: {
      description: 'An attempt still at work whose row is there is not written again',
      condition: ({ input: [held, seen], output }) =>
        seen.every((s) => s.ended || !held.some((h) => h.key === s.key) || !output.includes(s.key)),
    },
    onlySeen: {
      description: 'Only an attempt the views show is written',
      condition: ({ input: [, seen], output }) => output.every((k) => seen.some((s) => s.key === k)),
    },
  },
});

/** `attemptsDue`'s type, which `src/stats/session-attempts.ts` takes: asked by each step that ticked the runtime. */
export type AttemptsDue = Implementation<typeof attemptsDueSpec>;

const attemptsGoneSpec = spec<(held: readonly SessionAttempt[], seen: readonly SessionAttempt[]) => readonly string[]>({
  requires: ({ input: [held, seen] }) => distinctKeys(held) && distinctKeys(seen),
  ensures: {
    openUnseenIsGone: {
      description: 'An open row whose attempt no view shows is looked for',
      condition: ({ input: [held, seen], output }) =>
        held.every((h) => h.ended || seen.some((s) => s.key === h.key) || output.includes(h.key)),
    },
    onlyOpenUnseen: {
      description: 'A row that says its attempt ended, or whose attempt a view shows, is not looked for',
      condition: ({ input: [held, seen], output }) =>
        output.every((k) => held.some((h) => h.key === k && !h.ended) && !seen.some((s) => s.key === k)),
    },
  },
});

/** `attemptsGone`'s type, which `src/stats/session-attempts.ts` takes: asked of the views reported, then of those it had read. */
export type AttemptsGone = Implementation<typeof attemptsGoneSpec>;

/** What a query filters by: the factory asked for, null for none, and whether it asks for anything only a run has. */
export type SessionAsked = { readonly factory: string | null; readonly ofRuns: boolean };

const sessionKeptSpec = spec<(factory: string | null, asked: SessionAsked) => boolean>({
  ensures: {
    ofRunsKeepsNone: {
      description: 'A query by a step, an agent, a workflow, a repository or a label keeps no long-lived session',
      condition: ({ input: [, asked], output }) => !asked.ofRuns || !output,
    },
    anotherFactorysIsLeftOut: {
      description: "A session of one factory is left out of another factory's stats",
      condition: ({ input: [factory, asked], output }) =>
        asked.factory === null || factory === null || factory === asked.factory || !output,
    },
    ownOrSharedIsKept: {
      description: 'A session of the factory asked for, or of no factory, is kept, and every session where no factory is asked for',
      condition: ({ input: [factory, asked], output }) =>
        asked.ofRuns || (asked.factory !== null && factory !== null && factory !== asked.factory) || output,
    },
  },
});

/** `sessionKept`'s type, which `src/stats/session-attempts.ts` takes: asked of each session's rows as the stats are read. */
export type SessionKept = Implementation<typeof sessionKeptSpec>;
