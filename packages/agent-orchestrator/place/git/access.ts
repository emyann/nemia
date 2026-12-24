/**
 * What a walled session may do to an entry of the folders git keeps a repository in: the names git obeys are read, every other is written
 * (`contracts/git-access.contract.ts`). `beside` names each of `NAMED` to the filing.
 */
import type { GitAccessOf, GitEntry } from '../../contracts/git-access.contract.ts';

/** The entries git obeys in either folder: its configuration, and what says where the repository or a worktree is. */
const ANYWHERE: readonly string[] = ['config', 'config.worktree', 'commondir', 'gitdir'];

/**
 * The entries git obeys in the folder every worktree shares: what it runs and applies, the addresses of
 * remotes its configuration gives none, and other repositories' folders. */
const SHARED: readonly string[] = ['hooks', 'info', 'modules', 'worktrees', 'objects/info', 'remotes', 'branches'];

/**
 * Whether a session writes `entry` of git's folders or only reads it.
 * @param entry The entry, by the folder it is in and its path from there.
 */
export const gitAccess: GitAccessOf = (entry) =>
  ANYWHERE.includes(entry.name) || (entry.folder === 'shared' && SHARED.includes(entry.name)) ? 'read' : 'write';

/**
 * The entries of git's folders `beside` names one by one, beside the folders themselves. `objects` is one, though it is written: named
 * alone, it cannot be moved from around `objects/info`. The shared folder's `commondir` and `gitdir` are not: no repository has them
 * there, and an entry that is not there cannot be mounted (`host.ts` refuses a `commondir` that appeared).
 */
export const NAMED: readonly GitEntry[] = [
  ...['objects', 'objects/info', 'config', 'config.worktree', 'hooks', 'info', 'modules', 'remotes', 'branches', 'worktrees'].map(
    (name) => ({ folder: 'shared', name }) as const,
  ),
  ...['commondir', 'gitdir', 'config', 'config.worktree'].map((name) => ({ folder: 'own', name }) as const),
];
