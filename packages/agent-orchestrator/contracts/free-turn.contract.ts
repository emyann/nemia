/**
 * The candidates one sweep of the daemon's retention judges (agent-orchestrator, src/forget/prune/prune.ts, `freeTurn`): of the runs the
 * daemon may free (`freeable`, their folder on disk, none held by a process), up to `bound` never judged yet, in order; and when every one
 * has been, one of those whose last judgement no longer stands, the one judged longest ago.
 *
 * A judgement stands while what it read stands: the run's stamp (the revisions of its record, asks and markers, `runs.stamps()`) is the
 * one it was judged at, and less than `again` milliseconds have passed since (the backstop, for what no write of the store says: a
 * person cleaning a worktree, a merge on the base). So a run left — awaiting its merge, a worktree a person must see to, a removal git
 * refused — costs no judgement, no `inventory` and no walk while nothing it read moved, and one a backstop at most. A run whose stamp
 * cannot be read (`null`) never stands, and is judged as today, one a sweep at most. Each candidate carries the judgement kept of it,
 * joined by the caller, so the choice reads one list.
 *
 * Not proved here: that a sweep with a judgement due takes one (the backstop's liveness). The solver runs out of work on the existence of
 * the oldest of several, in every form tried (`every`, `some`, `find`, an at-least-one bound), and CI refuses a bounded law; the unit row
 * of `test/free.test.ts` holds it (past the backstop, the one judged longest ago is taken, and a stamp that moved or cannot be read).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a sweep kept of a run it judged and did not free: the stamp it was judged at, and when, in milliseconds. */
export type FreeJudged = { readonly stamp: string | null; readonly at: number };

/**
 * A run the daemon may free, by id, with its stamp now (null where the store gives none) and the judgement kept of it, null if never
 * judged.
 */
export type FreeCandidate = { readonly id: string; readonly stamp: string | null; readonly judged: FreeJudged | null };

/** Whether the judgement kept of `c` still stands at `now`: its stamp read and unmoved, and its backstop not reached. */
const stands = (c: FreeCandidate, now: number, again: number) =>
  c.judged !== null && c.stamp !== null && c.judged.stamp === c.stamp && now - c.judged.at < again;

/** Whether `c` was judged and its judgement no longer stands. */
const due = (c: FreeCandidate, now: number, again: number) => c.judged !== null && !stands(c, now, again);

/** When `c` was last judged; never asked of a fresh one. */
const atOf = (c: FreeCandidate) => c.judged?.at ?? 0;

/** Whether `ids` holds `id`. */
const holds = (ids: readonly string[], id: string) => ids.some((one) => one === id);

/** Whether `n` is a whole number of milliseconds or of runs well inside what a double holds exactly, so a difference of two is exact. */
const whole = (n: number) => Number.isInteger(n) && Math.abs(n) <= 2 ** 50;

const freeTurnSpec = spec<(candidates: readonly FreeCandidate[], bound: number, now: number, again: number) => readonly string[]>({
  /** Each candidate names its run once, and every number is a whole one, as the clock and the bound give. */
  requires: ({ input: [candidates, bound, now, again] }) =>
    whole(bound) &&
    whole(now) &&
    whole(again) &&
    candidates.every((c) => c.judged === null || whole(c.judged.at)) &&
    candidates.every((a, i) => candidates.every((b, j) => i === j || a.id !== b.id)),
  ensures: {
    takesOnlyCandidatesOnce: {
      description: 'A sweep judges only runs the daemon may free, each once',
      condition: ({ input: [candidates], output }) =>
        output.every((id, i) => candidates.some((c) => c.id === id) && output.every((other, j) => i === j || other !== id)),
    },
    neverPastTheBound: {
      description: 'A sweep judges at most `bound` runs, and none for a bound under one',
      condition: ({ input: [, bound], output }) => output.length <= Math.max(0, bound),
    },
    freshAreTakenOnly: {
      description: 'While a run was never judged, the sweep takes only runs never judged',
      condition: ({ input: [candidates], output }) =>
        !candidates.some((c) => c.judged === null) || output.every((id) => candidates.some((c) => c.id === id && c.judged === null)),
    },
    freshAreTaken: {
      description: 'While a run was never judged, and the bound is one or more, the sweep takes at least one',
      condition: ({ input: [candidates, bound], output }) => bound < 1 || !candidates.some((c) => c.judged === null) || output.length >= 1,
    },
    freshAreTakenToTheBound: {
      description: 'A run never judged is left for the next sweep only when the bound is reached',
      condition: ({ input: [candidates, bound], output }) =>
        bound < 1 || candidates.every((c) => c.judged !== null || output.some((id) => id === c.id) || output.length >= bound),
    },
    freshFirstComesFirst: {
      description: 'While a run was never judged, the first of them is taken first',
      condition: ({ input: [candidates, bound], output }) =>
        bound < 1 || !candidates.some((c) => c.judged === null) || output.at(0) === candidates.find((c) => c.judged === null)?.id,
    },
    aStandingJudgementIsNotTakenAgain: {
      description: 'A run whose stamp has not moved since it was judged, within the backstop, is not judged again',
      condition: ({ input: [candidates, , now, again], output }) => candidates.every((c) => !stands(c, now, again) || !holds(output, c.id)),
    },
    withNoneFreshNoneDueNoneIsTaken: {
      description: 'With every run judged before and every judgement standing, the sweep takes none',
      condition: ({ input: [candidates, bound, now, again], output }) =>
        bound < 1 || candidates.some((c) => c.judged === null) || candidates.some((c) => due(c, now, again)) || output.length === 0,
    },
    withNoneFreshNoMoreThanOneIsTaken: {
      description: 'With every run judged before, the sweep takes no more than one',
      condition: ({ input: [candidates], output }) => candidates.some((c) => c.judged === null) || output.length <= 1,
    },
    theOneTakenIsDue: {
      description: 'With every run judged before, the run taken is one whose judgement no longer stands',
      condition: ({ input: [candidates, bound, now, again], output }) =>
        bound < 1 ||
        candidates.some((c) => c.judged === null) ||
        output.every((id) => candidates.some((c) => c.id === id && due(c, now, again))),
    },
    theOneDueIsTheOldest: {
      description: 'The run taken for its judgement that no longer stands is the one judged longest ago',
      condition: ({ input: [candidates, bound, now, again], output }) =>
        bound < 1 ||
        candidates.some((c) => c.judged === null) ||
        candidates.every((c) => c.id !== output[0] || candidates.every((o) => !due(o, now, again) || atOf(c) <= atOf(o))),
    },
  },
});

/** `freeTurn`'s type, which `src/forget/prune/prune.ts` takes. */
export type FreeTurn = Implementation<typeof freeTurnSpec>;
