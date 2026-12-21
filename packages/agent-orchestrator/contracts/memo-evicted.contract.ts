/**
 * How many of a bounded memo's entries are let go after one is added (agent-orchestrator, src/frozen/steps.store.ts, `evictedOf`): the
 * memo of frozen steps keeps its entries least recently used first, each weighed by the bytes V8 holds its text in, and lets go of the
 * oldest until what is left fits its cap. The entry just added is the newest and is kept even when it alone is past the cap, since its
 * reader holds it either way.
 *
 * Not proved here: how an entry is weighed (`heldBytes`, a unit test) and that a read moves its entry to the newest (the store's test).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The weight of `weights` from `from` to the end: what the memo holds once the entries before `from` are let go. */
const heldFrom = (weights: readonly number[], from: number) => {
  let sum = 0;
  for (let i = from; i < weights.length; i++) sum += weights[i] ?? 0;
  return sum;
};

/** Whether `n` is a whole number of bytes a double holds exactly, sums of them included. */
const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 40;

const evictedOfSpec = spec<(weights: readonly number[], cap: number) => number>({
  /** The weights are oldest first, the entry just added last; every weight and the cap are whole bytes. */
  requires: ({ input: [weights, cap] }) => whole(cap) && weights.every(whole),
  ensures: {
    aCountOfTheOldest: {
      description: 'What is let go is a count of the oldest entries, never the one just added',
      condition: ({ input: [weights], output }) =>
        Number.isInteger(output) && output >= 0 && (weights.length === 0 ? output === 0 : output <= weights.length - 1),
    },
    whatIsLeftFits: {
      description: 'What is left fits the cap, unless the entry just added is all that is left',
      condition: ({ input: [weights, cap], output }) =>
        weights.length === 0 || output === weights.length - 1 || heldFrom(weights, output) <= cap,
    },
    noMoreThanNeeded: {
      description: 'No entry is let go that the cap did not ask for: keeping one more would be past it',
      condition: ({ input: [weights, cap], output }) => output === 0 || heldFrom(weights, output - 1) > cap,
    },
  },
});

/** The count of the oldest entries a memo lets go of, its entries' weights oldest first and its cap in bytes. */
export type EvictedOf = Implementation<typeof evictedOfSpec>;
