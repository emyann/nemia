/**
 * A run's teardown: when an ended run gives back its worktree, and why it has not. The judgement and what is served are `teardown.ts`'s;
 * the sweep that looks, removes and writes what it found is `teardown.verb.ts`'s, which the daemon forks from there.
 */
export { teardownOf } from './teardown.ts';
