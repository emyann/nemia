/**
 * A run's teardown: when an ended run gives back its worktree, its work folder and its transcripts, and why it has not. The judgement and
 * what is served are `teardown.ts`'s; the sweep that looks, removes and writes what it found is `teardown.verb.ts`'s, which the daemon
 * forks from there; how long each is kept, `retention.verb.ts`'s.
 */
export { leftGoing, teardownOf } from './teardown.ts';
export { toGoOf, toGoWords, type ToGo } from './to-go.ts';
