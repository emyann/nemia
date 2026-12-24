/**
 * What a walled session may do to one entry of the folders git keeps a repository in (place/git/access.ts, `gitAccess`):
 * the git place's `beside` asks it of each entry it names to the filing, so that a session commits, fetches and merges, and writes nothing
 * that a git run outside the wall would run or take its configuration from.
 *
 * Git keeps a repository in one folder all its worktrees share, and each worktree's own part in a folder of its own inside it
 * (`worktrees/<id>`). An entry is named by its path from the folder it is in, as git names it. The names read-only are those git obeys;
 * every other is written.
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

const gitAccessSpec = spec<(entry: GitEntry) => GitAccess>({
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
    ordinaryWorkIsWritten: {
      description: 'Everything else is written, so a session commits, fetches, merges, rebases and deletes a branch as git does it',
      condition: ({ input: [e], output }) =>
        configures(e) || leadsElsewhere(e) || applies(e) || holdsOthers(e) ? true : output === 'write',
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type GitAccessOf = Implementation<typeof gitAccessSpec>;
