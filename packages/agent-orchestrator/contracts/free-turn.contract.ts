/**
 * The candidates one sweep of the daemon's retention judges (agent-orchestrator, src/forget/prune/prune.ts, `freeTurn`): of the runs the
 * daemon may free (`freeable`, their folder on disk, none held by a process), up to `bound` never judged yet, in order; and when every one
 * has been, one of those whose last judgement no longer stands, the one judged longest ago.
 *
 * A judgement stands while what it read stands: the run's stamp (the revisions of its record, asks and markers, `runs.stamps()`) is the
 * one it was judged at, and less than `again` milliseconds have passed since (the backstop, for what no write of the store says: a
 * person cleaning a worktree, a merge on the base). So a run left — awaiting its merge, a worktree a person must see to, a removal git
 * refused — costs no judgement, no `inventory` and no walk while nothing it read moved, and one a backstop at most. A run whose stamp
 * cannot be read (`null`) never stands, and is judged as today, one a sweep at most.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A run the daemon may free, by id, with its stamp now, or null where the store gives it none. */
export type FreeCandidate = { readonly id: string; readonly stamp: string | null };

/** A run a sweep judged and did not free: its id, the stamp it was judged at, and when, in milliseconds. */
export type FreeLeft = { readonly id: string; readonly stamp: string | null; readonly at: number };

/** The judgement kept of `id`, where one is. */
const keptOf = (left: readonly FreeLeft[], id: string) => left.find((l) => l.id === id);

/** Whether `c` was never judged by this daemon. */
const fresh = (left: readonly FreeLeft[], c: FreeCandidate) => keptOf(left, c.id) === undefined;

/** Whether the judgement kept of `c` still stands at `now`: its stamp read and unmoved, and its backstop not reached. */
const stands = (left: readonly FreeLeft[], c: FreeCandidate, now: number, again: number) => {
  const kept = keptOf(left, c.id);
  return kept !== undefined && c.stamp !== null && kept.stamp === c.stamp && now - kept.at < again;
};

/** Whether `c` was judged and its judgement no longer stands. */
const due = (left: readonly FreeLeft[], c: FreeCandidate, now: number, again: number) =>
  !fresh(left, c) && !stands(left, c, now, again);

/** When `c` was last judged; never asked of a fresh one. */
const atOf = (left: readonly FreeLeft[], c: FreeCandidate) => keptOf(left, c.id)?.at ?? 0;

/** Whether `ids` holds `id`. */
const holds = (ids: readonly string[], id: string) => ids.some((one) => one === id);

/** Whether `n` is a whole number of milliseconds or of runs well inside what a double holds exactly, so a difference of two is exact. */
const whole = (n: number) => Number.isInteger(n) && Math.abs(n) <= 2 ** 50;

const freeTurnSpec = spec<
  (candidates: readonly FreeCandidate[], left: readonly FreeLeft[], bound: number, now: number, again: number) => readonly string[]
>({
  /** Each candidate and each judgement kept names its run once, and every number is a whole one, as the clock and the bound give. */
  requires: ({ input: [candidates, left, bound, now, again] }) =>
    whole(bound) &&
    whole(now) &&
    whole(again) &&
    left.every((l) => whole(l.at)) &&
    candidates.every((a, i) => candidates.every((b, j) => i === j || a.id !== b.id)) &&
    left.every((a, i) => left.every((b, j) => i === j || a.id !== b.id)),
  ensures: {
    takesOnlyCandidatesOnce: {
      description: 'A sweep judges only runs the daemon may free, each once',
      condition: ({ input: [candidates], output }) =>
        output.every((id, i) => candidates.some((c) => c.id === id) && output.every((other, j) => i === j || other !== id)),
    },
    neverPastTheBound: {
      description: 'A sweep judges at most `bound` runs, and none for a bound under one',
      condition: ({ input: [, , bound], output }) => output.length <= Math.max(0, bound),
    },
    freshComeFirstInOrder: {
      description: 'While a run was never judged, the sweep takes those never judged, in order, as many as the bound allows',
      condition: ({ input: [candidates, left, bound], output }) => {
        const fresh0 = candidates.filter((c) => fresh(left, c)).map((c) => c.id);
        if (fresh0.length === 0 || bound < 1) return true;
        const n = Math.min(fresh0.length, Math.floor(bound));
        return output.length === n && output.every((id, i) => id === fresh0[i]);
      },
    },
    aStandingJudgementIsNotTakenAgain: {
      description: 'A run whose stamp has not moved since it was judged, within the backstop, is not judged again',
      condition: ({ input: [candidates, left, , now, again], output }) =>
        candidates.every((c) => !stands(left, c, now, again) || !holds(output, c.id)),
    },
    withNoneFreshOneDueIsTaken: {
      description: 'With every run judged before, the sweep takes exactly one whose judgement no longer stands, the one judged longest ago',
      condition: ({ input: [candidates, left, bound, now, again], output }) => {
        if (bound < 1 || candidates.some((c) => fresh(left, c))) return true;
        const owed = candidates.filter((c) => due(left, c, now, again));
        if (owed.length === 0) return output.length === 0;
        const first = owed.find((c) => owed.every((o) => atOf(left, c) <= atOf(left, o)));
        return output.length === 1 && first !== undefined && output[0] === first.id;
      },
    },
  },
});

/** `freeTurn`'s type, which `src/forget/prune/prune.ts` takes. */
export type FreeTurn = Implementation<typeof freeTurnSpec>;
