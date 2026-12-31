/**
 * The things of a repository one hook does at a time, however many are at work: a lock by name, each held for as long as what it
 * serializes and no longer.
 *
 * - `repository`: the folder git keeps a repository in, which two gits would write at once: a fetch, a worktree added or removed, a push.
 * - `tree`: a worktree a base is merged into.
 * - `checkout`: the repository's own checkout, which a landing brings up or merges in.
 * - `base`: the base branch, from the moment a landing reads it to its merge.
 *
 * Each is held among the hooks of one factory: two factories on one repository meet as two programs do, in git's own locks, so one that
 * hangs holds up no other. They are taken in that order from the bottom up: whoever holds one of the first three may take `repository`,
 * whoever holds `base` may take `checkout` or `repository`, and `base` is taken holding none, so no two wait on each other.
 */
import { here } from './here.ts';

/** What is waited for, and by whom: the least `order` goes first, then who came first. */
type Waiting = { readonly order: string; readonly go: () => void };

const held = new Map<string, Waiting[]>();

/** Which lock, and of what: a repository's shared folder, or a folder. */
export type Lock = { readonly kind: 'repository' | 'tree' | 'checkout' | 'base'; readonly of: string };

/**
 * Does `work` once nobody else holds the lock.
 * @param lock The lock.
 * @param work What is done holding it.
 * @param order Where the caller stands among those who wait, the least first; those who say nothing go in the order they came.
 */
export const inTurn = async <T>({ kind, of }: Lock, work: () => Promise<T>, order = '') => {
  const key = `${here().factory} ${kind} ${of}`;
  const waiting = held.get(key);
  if (waiting === undefined) held.set(key, []);
  else
    await new Promise<void>((go) => {
      const at = waiting.findIndex((one) => one.order > order);
      waiting.splice(at === -1 ? waiting.length : at, 0, { order, go });
    });
  try {
    return await work();
  } finally {
    const next = held.get(key)?.shift();
    if (next === undefined) held.delete(key);
    else next.go();
  }
};
