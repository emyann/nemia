/**
 * Which installed releases, and which leftovers of theirs, the daemon's sweep keeps: the rule is `retention.ts`'s, the sweep
 * `retention.verb.ts`'s.
 */
export { newestFirst, releaseStands } from './retention.ts';
