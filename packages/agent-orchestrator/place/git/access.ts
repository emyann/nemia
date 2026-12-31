/**
 * What a walled session may do to an entry of the folders git keeps a repository in: the names git obeys are read, and the branches that
 * are not its run's with their logs, every other is written (`contracts/git-access.contract.ts`). `beside` names each
 * of `namedFor` to the filing.
 */
import type { GitAccessOf, GitEntry } from '../../contracts/git-access.contract.ts';

/** The entries git obeys in either folder: its configuration, and what says where the repository or a worktree is. */
const ANYWHERE: readonly string[] = ['config', 'config.worktree', 'commondir', 'gitdir'];

/**
 * The entries git obeys in the folder every worktree shares: what it runs and applies, the addresses of
 * remotes its configuration gives none, and other repositories' folders. */
const SHARED: readonly string[] = ['hooks', 'info', 'modules', 'worktrees', 'objects/info', 'remotes', 'branches'];

/** The folder that holds the branches of every run. */
export const EVERY_RUN = 'refs/heads/wf';

/**
 * The folder of the logs of the branches in the folder `refs`: git appends to each as its branch moves.
 * @param refs A folder of branches, from the shared one, such as `refs/heads`.
 */
export const logsOf = (refs: string) => `logs/${refs}`;

/** The entries that hold branches of more runs than one, or their logs: the file git packs them into, and the folder of every run's. */
const RUNS: readonly string[] = ['packed-refs', EVERY_RUN, 'logs/refs/heads/wf'];

/** The entries that hold the base branch or its log, or say which branch it is. */
const BASE: readonly string[] = ['HEAD', 'refs/heads', 'logs/HEAD', 'logs/refs/heads'];

/**
 * Whether a session writes `entry` of git's folders or only reads it.
 * @param entry The entry, by the folder it is in and its path from there.
 * @param ours The folder of its run's branches, or null for a session in the checkout itself.
 */
export const gitAccess: GitAccessOf = (entry, ours) => {
  if (ANYWHERE.includes(entry.name)) return 'read';
  if (entry.folder !== 'shared') return 'write';
  if (SHARED.includes(entry.name) || RUNS.includes(entry.name)) return 'read';
  return ours !== null && BASE.includes(entry.name) ? 'read' : 'write';
};

/**
 * The entries of git's folders `beside` names one by one, beside the folders themselves. `objects` is one, though it is written: named
 * alone, it cannot be moved from around `objects/info`. The shared folder's `commondir` and `gitdir` are not: no repository has them
 * there, and an entry that is not there cannot be mounted (`host.ts` refuses a `commondir` that appeared). Branches are held by their
 * folder, since a mount of a file is lost once the host's git replaces the file, and one of a folder is not: for a worktree on Linux, the
 * files at the top of the shared folder are therefore given as links in a laid folder, and not by their names here (`layout.ts`).
 * @param ours The folder of the run's branches, or null for a session in the checkout itself.
 */
export const namedFor = (ours: string | null) =>
  [
    ...['objects', 'objects/info', 'config', 'config.worktree', 'hooks', 'info', 'modules', 'remotes', 'branches', 'worktrees'].map(
      (name) => ({ folder: 'shared', name }) as const,
    ),
    ...[
      'packed-refs',
      ...(ours === null ? [EVERY_RUN, logsOf(EVERY_RUN)] : ['HEAD', 'refs/heads', ours, 'logs/HEAD', logsOf('refs/heads'), logsOf(ours)]),
    ].map((name) => ({ folder: 'shared', name }) as const),
    ...['commondir', 'gitdir', 'config', 'config.worktree'].map((name) => ({ folder: 'own', name }) as const),
  ] satisfies readonly GitEntry[];
