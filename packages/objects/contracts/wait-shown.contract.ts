/**
 * Which of the conditions a step's checks wait on is the one said of the step (objects, src/wait-shown.ts, `waitShownOf`): a step may wait
 * on several, one after the other, and its sentence (`now`, the feed's note, the lines of `nemia get runs`) and each line the board draws
 * say one. One written that needs a hand first (its writer does not run, or its hour is past: it is served with `byHand`), since it is
 * the wait a person can end; else the first written and not decided, which is the wait under way; else the first not written yet. The
 * answer is its place among the conditions handed in, which are in the step's own order.
 *
 * In `objects`, since the orchestrator says it and the board draws it, and the two must name the same one. Nothing here reads a
 * condition's name or its writer's words.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A condition as this choice reads it: what was written for the try, null while nothing was, and whether it needs a hand. */
export type WaitStands = { readonly status: 'True' | 'False' | 'Unknown' | null; readonly byHand: boolean };

/** Whether a condition is still waited on. */
const open = (w: WaitStands) => w.status === null || w.status === 'Unknown';

/** Where an open wait comes: written and needing a hand, then written, then not written yet. */
const rank = (w: WaitStands) => (w.status === 'Unknown' ? (w.byHand ? 0 : 1) : 2);

const waitShownSpec = spec<(waits: readonly WaitStands[]) => number | null>({
  ensures: {
    noneExactlyWhenAllAreDecided: {
      description: 'No wait is shown exactly when every condition is decided, or there is none',
      condition: ({ input: [waits], output }) => (output === null) === waits.every((w) => !open(w)),
    },
    theOneShownIsStillWaitedOn: {
      description: 'The wait shown is one of the conditions, and it is not decided',
      condition: ({ input: [waits], output }) => output === null || waits.some((w, i) => i === output && open(w)),
    },
    noneShownComesAfterAMorePressingOne: {
      description: 'No open wait is more pressing than the one shown: written and needing a hand, then written, then not written yet',
      condition: ({ input: [waits], output }) =>
        output === null || waits.every((w, i) => i !== output || waits.every((other) => !open(other) || rank(w) <= rank(other))),
    },
    theFirstOfItsRank: {
      description: 'Of the waits as pressing as the one shown, it is the first in the order of the step',
      condition: ({ input: [waits], output }) =>
        output === null ||
        waits.every((w, i) => i !== output || waits.every((other, j) => j >= i || !open(other) || rank(other) > rank(w))),
    },
  },
});

/** `waitShownOf`'s type, which `src/wait-shown.ts` takes. */
export type WaitShownOf = Implementation<typeof waitShownSpec>;
