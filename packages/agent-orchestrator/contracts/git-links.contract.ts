/**
 * Whether a link in the folders git keeps a repository in stops a git of the host (place/git/links.ts, `gitLinkStops`): `hostGit` asks it
 * of each link it finds before it starts a git that writes, and starts none where one stops it.
 *
 * Git follows a link where it writes: the index, a log, the message of a commit, the lock of its collector, a folder of refs or of
 * objects. A session writes those files behind the wall and can leave a link in place of one, and the host's git is held by no wall, so
 * it would write whatever file the link names. Git makes no link in these folders, so one there is a session's or a person's.
 *
 * An entry is named by its folder and its path from there, as in `git-access.contract.ts`. In a checkout, whose own folder is the shared
 * one, every entry is the shared folder's.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { GitEntry } from './git-access.contract.ts';

/** The git about to be started. */
export type GitWriting = {
  /** Its command, such as `commit`; `worktree` with the word after it, such as `worktree list`. */
  readonly command: string;
  /** The folder of the branches of the run it writes for, `refs/heads/wf/<run>`; null where it writes for none. */
  readonly ours: string | null;
};

/** Whether the command reads what commits, trees and files hold. */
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
 * Whether the command writes nothing in git's folders as the host types it, its optional locks off (`GIT_OPTIONAL_LOCKS=0`). A command
 * that is not here is taken to write: `merge-tree` is not, since it writes objects.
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

/** Whether the command moves what the repository last read of its remotes. */
const movesRemotes = (command: string) => command === 'fetch' || command === 'push';

/**
 * Whether no session can put a link at the entry, since the wall mounts it by name: a link there is the person's, as one who keeps their
 * hooks or their objects elsewhere has. `packed-refs` is not among them: git replaces that file, and on Linux its mount goes with it.
 */
const isHeld = (e: GitEntry) =>
  e.name === 'config' ||
  e.name === 'config.worktree' ||
  (e.folder === 'own' && (e.name === 'commondir' || e.name === 'gitdir')) ||
  (e.folder === 'shared' &&
    (e.name === 'hooks' ||
      e.name === 'info' ||
      e.name === 'modules' ||
      e.name === 'remotes' ||
      e.name === 'branches' ||
      e.name === 'worktrees' ||
      e.name === 'objects' ||
      e.name === 'objects/info'));

/** Whether the entry is a folder of a run's branches or of their logs, or in one. */
const isOfARun = (e: GitEntry) =>
  e.folder === 'shared' && (e.name.startsWith('refs/heads/wf/') || e.name.startsWith('logs/refs/heads/wf/'));

/** Whether the entry is the folder `ours` or that of its logs, or in one of the two. */
const isOf = (ours: string | null, e: GitEntry) =>
  ours !== null &&
  e.folder === 'shared' &&
  (e.name === ours || e.name.startsWith(ours + '/') || e.name === 'logs/' + ours || e.name.startsWith('logs/' + ours + '/'));

/** Whether the entry is of what the repository last read of its remotes, or of its logs. */
const isOfRemotes = (e: GitEntry) =>
  e.folder === 'shared' &&
  (e.name === 'refs/remotes' ||
    e.name.startsWith('refs/remotes/') ||
    e.name === 'logs/refs/remotes' ||
    e.name.startsWith('logs/refs/remotes/'));

const gitLinkStopsSpec = spec<(writing: GitWriting, link: GitEntry) => boolean>({
  /** The folder of a run's branches is one of those of every run, and never that folder itself. */
  requires: ({ input: [w] }) => w.ours === null || (w.ours.startsWith('refs/heads/wf/') && w.ours.length > 'refs/heads/wf/'.length),
  ensures: {
    readingGoesOn: {
      description: 'A git that only reads is stopped by no link, so a run and its pages are still read',
      condition: ({ input: [w], output }) => (onlyReads(w.command) ? !output : true),
    },
    ownRunIsHeld: {
      description: "A git that writes for a run is stopped by a link among that run's branches or their logs",
      condition: ({ input: [w, link], output }) => (!onlyReads(w.command) && isOf(w.ours, link) ? output : true),
    },
    anotherRunGoesOn: {
      description: "A link among another run's branches or their logs stops no git but that run's",
      condition: ({ input: [w, link], output }) => (isOfARun(link) && !isOf(w.ours, link) ? !output : true),
    },
    remotesStopTheirMoves: {
      description: "A link among a remote's branches or their logs stops the git that moves them, a fetch or a push, and no other",
      condition: ({ input: [w, link], output }) => (isOfRemotes(link) ? output === movesRemotes(w.command) : true),
    },
    personsLinkStands: {
      description: "A link at an entry the wall mounts by name is the person's, and stops nothing",
      condition: ({ input: [, link], output }) => (isHeld(link) ? !output : true),
    },
    anyOtherLinkStops: {
      description: 'A link anywhere else stops every git that writes, whatever the link leads to and whatever the file is for',
      condition: ({ input: [w, link], output }) =>
        onlyReads(w.command) || isHeld(link) || isOfARun(link) || isOfRemotes(link) ? true : output,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type GitLinkStopsOf = Implementation<typeof gitLinkStopsSpec>;
