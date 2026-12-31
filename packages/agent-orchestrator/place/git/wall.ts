/**
 * Where a git of the host starts, and what it may write (`contracts/git-wall.contract.ts`). A look at the folders git writes
 * (`links.ts`) says what is there before git starts, and a session at work can put a link there just after. So a git that may write a
 * repository a session reaches starts behind a wall the machine holds while it runs: all of the disk is read, the network is open, and
 * only the repository, its worktree and a folder of Nemia's own are written. A git that only reads starts bare.
 *
 * The wall itself is the machine's (`Machine`), which whoever makes the place hands it: a place imports nothing that makes one.
 */
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import type { GitFolders, GitStartsOf, GitWrite, GitWritesOf } from '../../contracts/git-wall.contract.ts';

/** Whether the machine makes a wall, and the program that does. */
export type Walls = { readonly kind: 'walls'; readonly program: string } | { readonly kind: 'missing' };

/** What the machine gives the gits of the place. */
export type Machine = {
  /** Whether it makes a wall, waited for the first time. */
  readonly wall: Effect.Effect<Walls>;
  /** The same for an ask that holds the thread. */
  readonly wallHeld: () => Walls;
  /** The command to start so that `command`, typed in `cwd`, writes only `paths`, by the wall `program` makes. */
  readonly writesOnly: (
    program: string,
    paths: readonly GitWrite[],
    cwd: string,
    command: readonly string[],
  ) => { readonly cmd: string; readonly args: readonly string[] };
  /** The folder of Nemia's own, no session's, for git's passing files and the repositories aside, in the environment git runs in. */
  readonly folder: (env: NodeJS.ProcessEnv) => string;
};

/** A machine that makes no wall: what a place is given where nobody says. */
export const NO_WALL: Machine = {
  wall: Effect.succeed({ kind: 'missing' }),
  wallHeld: () => ({ kind: 'missing' }),
  writesOnly: (_program, _paths, _cwd, [cmd = '', ...args]) => ({ cmd, args }),
  folder: () => path.join(os.tmpdir(), 'nemia-git'),
};

/**
 * The commands that write nothing in git's folders as the host types them, its optional locks off (`GIT_OPTIONAL_LOCKS=0`): any other is
 * taken to write, `merge-tree` among them, since it writes objects.
 */
export const READING: readonly string[] = [
  'status',
  'diff',
  'diff-tree',
  'config',
  'remote',
  'ls-remote',
  'symbolic-ref',
  'worktree list',
  'rev-parse',
  'rev-list',
  'for-each-ref',
  'merge-base',
  'cherry',
  'log',
  'grep',
  'cat-file',
  'hash-object',
  'ls-tree',
  'ls-files',
  'check-ignore',
  'archive',
];

/**
 * Whether a git starts behind the machine's wall.
 * @param git Its command, whether its repository is one no session reaches, and whether the machine makes a wall.
 */
export const gitStarts: GitStartsOf = (git) => (git.aside || git.wall === 'missing' || READING.includes(git.command) ? 'bare' : 'walled');

/** `folder` as a path that is written; none where there is none. */
const written = (folder: string | null) => (folder === null ? [] : [{ path: folder, mode: 'write' } satisfies GitWrite]);

/**
 * What a walled git writes, and what is kept from it inside: the repository's configuration and hooks, which a git of the person's obeys.
 * @param folders The folders it works over.
 */
export const gitWrites: GitWritesOf = (folders: GitFolders) => [
  { path: folders.shared, mode: 'write' },
  { path: folders.passing, mode: 'write' },
  ...written(folders.top),
  ...written(folders.trees),
  ...written(folders.objects),
  { path: folders.shared + '/config', mode: 'read' },
  { path: folders.shared + '/hooks', mode: 'read' },
];
