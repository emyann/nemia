/**
 * What a walled session may do to one entry of the folders git keeps a repository in (place/git/access.ts, `gitAccess`):
 * the git place's `beside` asks it of each entry it names to the filing, so that a session commits, fetches and merges, and writes nothing
 * that a git run outside the wall would run or take its configuration from, and moves no branch but its own run's.
 *
 * Git keeps a repository in one folder all its worktrees share, and each worktree's own part in a folder of its own inside it
 * (`worktrees/<id>`). An entry is named by its path from the folder it is in, as git names it. The names read-only are those git obeys;
 * every other is written.
 *
 * A branch is a file of `refs/heads`, or a line of `packed-refs` once git packed it, and a file wins over its line. A run's branches are
 * those of one folder, `refs/heads/wf/<run>`, which a session in a workspace cut for its run is told as `ours`; a session in the
 * checkout itself is told none (null), and writes the checkout's branches and no run's.
 *
 * Git appends a line to a branch's log each time the branch moves, a file at the branch's own path under `logs`, and follows a link there.
 * So the logs are kept as the branches are: a session could otherwise have the host's git write, for another run, a file it chose.
 *
 * What a name cannot say is not here: an entry that does not exist cannot be mounted. The place makes those git would obey if they
 * appeared, but `commondir` in the shared folder, which no repository has there: the git a host runs is told the shared folder instead.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Which of git's folders an entry is in: the one all worktrees share, or the worktree's own. */
export type GitFolder = 'shared' | 'own';

/** One entry of a git folder: the folder, and the entry's path from it, such as `config` or `objects/info`. */
export type GitEntry = { readonly folder: GitFolder; readonly name: string };

/** Whether a session writes an entry or only reads it. */
export type GitAccess = 'read' | 'write';

/** Whether git reads its configuration from the entry, which may name a command: a file monitor, a filter, an ssh. */
const configures = (e: GitEntry) => e.name === 'config' || e.name === 'config.worktree';

/**
 * Whether the entry says where git finds the repository, another worktree, more objects or a remote, so that git goes and reads there:
 * git takes a remote's address from a file of `remotes` or `branches` where its configuration gives none.
 */
const leadsElsewhere = (e: GitEntry) =>
  e.name === 'commondir' ||
  e.name === 'gitdir' ||
  (e.folder === 'shared' && (e.name === 'objects/info' || e.name === 'remotes' || e.name === 'branches'));

/** Whether the entry holds what git runs or applies in every worktree: the hooks, and the attributes and ignores beside them. */
const applies = (e: GitEntry) => e.folder === 'shared' && (e.name === 'hooks' || e.name === 'info');

/** Whether the entry holds other repositories' folders, each with a configuration of its own: other worktrees, and submodules. */
const holdsOthers = (e: GitEntry) => e.folder === 'shared' && (e.name === 'worktrees' || e.name === 'modules');

/** Whether the entry is the file git packs branches into, whose lines name every run's: git writes it whole to delete one of them. */
const packsBranches = (e: GitEntry) => e.folder === 'shared' && e.name === 'packed-refs';

/** Whether the entry is the folder that holds the branches of every run. */
const holdsRuns = (e: GitEntry) => e.folder === 'shared' && e.name === 'refs/heads/wf';

/** Whether the entry holds every branch, or names the one the checkout is on, which is the base other runs start from. */
const holdsBase = (e: GitEntry) => e.folder === 'shared' && (e.name === 'refs/heads' || e.name === 'HEAD');

/** Whether the entry is the folder that holds the logs of every run's branches. */
const holdsRunLogs = (e: GitEntry) => e.folder === 'shared' && e.name === 'logs/refs/heads/wf';

/** Whether the entry holds the log of every branch, or is the log of the checkout's `HEAD`. */
const holdsBaseLog = (e: GitEntry) => e.folder === 'shared' && (e.name === 'logs/refs/heads' || e.name === 'logs/HEAD');

/** Whether git obeys the entry, whoever the session works for. */
const obeyed = (e: GitEntry) => configures(e) || leadsElsewhere(e) || applies(e) || holdsOthers(e);

const gitAccessSpec = spec<(entry: GitEntry, ours: string | null) => GitAccess>({
  /** The folder of a run's branches is one of those of every run, and never that folder itself. */
  requires: ({ input: [, ours] }) => ours === null || (ours.startsWith('refs/heads/wf/') && ours.length > 'refs/heads/wf/'.length),
  ensures: {
    configurationIsRead: {
      description: "Git's configuration is read-only in either folder, whether the worktree's own is switched on yet or not",
      condition: ({ input: [e], output }) => (configures(e) ? output === 'read' : true),
    },
    whereGitLooksIsRead: {
      description: 'What sends git to another folder is read-only, since that folder would bring a configuration of its own',
      condition: ({ input: [e], output }) => (leadsElsewhere(e) ? output === 'read' : true),
    },
    whatRunsIsRead: {
      description: 'The hooks every worktree shares are read-only, with the attributes that choose a filter',
      condition: ({ input: [e], output }) => (applies(e) ? output === 'read' : true),
    },
    othersAreRead: {
      description: "Another worktree's folder and a submodule's are read-only: a session reaches its own alone",
      condition: ({ input: [e], output }) => (holdsOthers(e) ? output === 'read' : true),
    },
    otherRunsBranchesAreRead: {
      description: "Another run's branch is read-only to every session, where git keeps it as a file and where git packed it",
      condition: ({ input: [e], output }) => (holdsRuns(e) || packsBranches(e) ? output === 'read' : true),
    },
    baseIsRead: {
      description: "A session in a workspace of its run's own only reads the base branch, and which branch is the base",
      condition: ({ input: [e, ours], output }) => (ours !== null && holdsBase(e) ? output === 'read' : true),
    },
    ownBranchesAreWritten: {
      description: "A session writes the folder of its own run's branches, so it commits, and makes and deletes a branch there",
      condition: ({ input: [e, ours], output }) => (e.folder === 'shared' && e.name === ours ? output === 'write' : true),
    },
    otherRunsLogsAreRead: {
      description: "The log of another run's branch is read-only to every session, so no link is put where git appends for that run",
      condition: ({ input: [e], output }) => (holdsRunLogs(e) ? output === 'read' : true),
    },
    baseLogIsRead: {
      description: "A session in a workspace of its run's own only reads the log of the base branch, and of the checkout's HEAD",
      condition: ({ input: [e, ours], output }) => (ours !== null && holdsBaseLog(e) ? output === 'read' : true),
    },
    ownLogsAreWritten: {
      description: "A session writes the logs of its own run's branches, which a commit there appends to",
      condition: ({ input: [e, ours], output }) =>
        ours !== null && e.folder === 'shared' && e.name === 'logs/' + ours ? output === 'write' : true,
    },
    ordinaryWorkIsWritten: {
      description: 'Everything else is written, so a session fetches, stashes, merges and rebases, and one in the checkout commits there',
      condition: ({ input: [e, ours], output }) =>
        obeyed(e) || holdsRuns(e) || holdsRunLogs(e) || packsBranches(e) || (ours !== null && (holdsBase(e) || holdsBaseLog(e)))
          ? true
          : output === 'write',
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type GitAccessOf = Implementation<typeof gitAccessSpec>;
