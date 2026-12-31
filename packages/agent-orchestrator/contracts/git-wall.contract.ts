/**
 * Where a git of the host is started (`place/git/wall.ts`): behind a wall that lets it write the repository and its worktrees
 * alone (`gitStarts`), and what is written there (`gitWrites`). `hostGit` asks both of each git before it starts it.
 *
 * Git follows a link where it writes, and a session at work can put one there at any moment, after any look. So what a git may write is
 * held by the system while it runs. All of the disk is read there and the network is open: what the person's configuration names, a key
 * agent and a signing program among them, answers as on the host, but writes nothing of theirs.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A git about to be started. */
export type GitStart = {
  /** Its command, such as `commit`; `worktree` with the word after it, such as `worktree list`. */
  readonly command: string;
  /** Whether it works in a repository no session reaches: one it makes, or one Nemia made in a folder of its own. */
  readonly aside: boolean;
  /** Whether the machine walls its sessions; where it does not, a session that runs writes what it likes itself. */
  readonly wall: 'walls' | 'missing';
};

/** Whether the command reads what files and objects hold, and no more. */
const readsContent = (command: string) =>
  command === 'diff' ||
  command === 'diff-tree' ||
  command === 'grep' ||
  command === 'cat-file' ||
  command === 'hash-object' ||
  command === 'ls-tree' ||
  command === 'ls-files' ||
  command === 'archive';

/**
 * Whether the command writes nothing in git's folders or in a worktree as the host types it, its optional locks off
 * (`GIT_OPTIONAL_LOCKS=0`). One that is not here is taken to write: `merge-tree` is not, since it writes objects. The words are those
 * of `git-links.contract.ts`, and the code keeps one list for both.
 */
const onlyReads = (command: string) =>
  readsContent(command) ||
  command === 'status' ||
  command === 'config' ||
  command === 'remote' ||
  command === 'ls-remote' ||
  command === 'symbolic-ref' ||
  command === 'worktree list' ||
  command === 'rev-parse' ||
  command === 'rev-list' ||
  command === 'for-each-ref' ||
  command === 'merge-base' ||
  command === 'cherry' ||
  command === 'log' ||
  command === 'check-ignore';

const gitStartsSpec = spec<(git: GitStart) => 'walled' | 'bare'>({
  ensures: {
    aWriteIsWalled: {
      description: 'A git that may write a repository a session reaches is walled wherever the machine walls, a fetch and a push included',
      condition: ({ input: [g], output }) => (!onlyReads(g.command) && !g.aside && g.wall === 'walls' ? output === 'walled' : true),
    },
    aReadIsBare: {
      description: 'A git that only reads is started bare: it writes nothing, and a wall costs each start some milliseconds',
      condition: ({ input: [g], output }) => (onlyReads(g.command) ? output === 'bare' : true),
    },
    aRepositoryAsideIsBare: {
      description:
        "A git in a repository no session reaches is started bare: nothing there is a session's, and it is the one that uses the person's sign-in",
      condition: ({ input: [g], output }) => (g.aside ? output === 'bare' : true),
    },
    noWallIsBare: {
      description: 'Where the machine makes no wall, git still runs',
      condition: ({ input: [g], output }) => (g.wall === 'missing' ? output === 'bare' : true),
    },
  },
});

/** The type of where a git is started, which the code takes. */
export type GitStartsOf = Implementation<typeof gitStartsSpec>;

/** The folders a walled git works over, each absolute and as the disk has it, with no slash at its end. */
export type GitFolders = {
  /** The folder the worktrees of the repository share. */
  readonly shared: string;
  /** The top of the worktree or the checkout git is typed in; null in a bare repository. */
  readonly top: string | null;
  /** The folder a worktree is made in or taken out of, for the git that does either; null for any other. */
  readonly trees: string | null;
  /** Where `objects` leads, where the person keeps it elsewhere by a link; null where it is a folder of `shared`. */
  readonly objects: string | null;
  /** A folder of Nemia's own, no session's, for git's passing files. */
  readonly passing: string;
};

/** One path a walled git is given inside a disk it only reads, or kept from inside a folder it writes. */
export type GitWrite = { readonly path: string; readonly mode: 'read' | 'write' };

/** Whether `p` is one of the folders git was given to work over. */
const isGiven = (f: GitFolders, p: string) =>
  p === f.shared ||
  p === f.passing ||
  (f.top !== null && p === f.top) ||
  (f.trees !== null && p === f.trees) ||
  (f.objects !== null && p === f.objects);

/** Whether `p` is what the person's own git runs or is configured by. */
const isObeyed = (f: GitFolders, p: string) => p === f.shared + '/config' || p === f.shared + '/hooks';

/** Whether `out` gives `path` at `mode`. */
const gives = (out: readonly GitWrite[], path: string, mode: GitWrite['mode']) => out.some((w) => w.path === path && w.mode === mode);

const gitWritesSpec = spec<(folders: GitFolders) => readonly GitWrite[]>({
  requires: ({ input: [f] }) =>
    !isObeyed(f, f.passing) &&
    (f.top === null || !isObeyed(f, f.top)) &&
    (f.trees === null || !isObeyed(f, f.trees)) &&
    (f.objects === null || !isObeyed(f, f.objects)),
  /** The order is the code's, and whether a path is named twice at one mode: the runtime lays parents first and each once. */
  open: true,
  ensures: {
    nothingElseIsWritten: {
      description: 'A walled git writes the repository, its worktrees and a folder of its own, and nothing else',
      condition: ({ input: [f], output }) => output.every((w) => w.mode === 'read' || isGiven(f, w.path)),
    },
    everyFolderIsWritten: {
      description: 'It writes each folder it works over, so ordinary git goes on',
      condition: ({ input: [f], output }) =>
        gives(output, f.shared, 'write') &&
        gives(output, f.passing, 'write') &&
        (f.top === null || gives(output, f.top, 'write')) &&
        (f.trees === null || gives(output, f.trees, 'write')) &&
        (f.objects === null || gives(output, f.objects, 'write')),
    },
    whatGitObeysIsRead: {
      description: "The repository's configuration and hooks are only read, so a link left in the repository cannot have git write in them",
      condition: ({ input: [f], output }) => gives(output, f.shared + '/config', 'read') && gives(output, f.shared + '/hooks', 'read'),
    },
    nothingElseIsKept: {
      description: 'Nothing else is kept from it, or a write git needs would fail',
      condition: ({ input: [f], output }) => output.every((w) => w.mode === 'write' || isObeyed(f, w.path)),
    },
  },
});

/** The type of what a walled git writes, which the code takes. */
export type GitWritesOf = Implementation<typeof gitWritesSpec>;
