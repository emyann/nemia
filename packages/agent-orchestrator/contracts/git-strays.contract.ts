/**
 * Whether a ref leads git's write to a branch it may not move (place/git/strays.ts, `gitStrays`): the git place asks it before a git of
 * the host writes through a ref a session may have written, which is where that git would commit, reset or fetch.
 *
 * A session cannot write another run's branch or the base (`git-access.contract.ts`), but it writes refs that may name one: its
 * worktree's `HEAD`, a branch of its run, a remote's. Git follows such a name when it writes, and the host's git is held by no wall, so
 * it would move the branch the session could not. A name is a ref's whole name, as git prints it.
 *
 * Not here: a ref that is a link of the file system, which the place refuses whatever it leads to.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where a ref leads, and for whom git writes through it. */
export type GitLead = {
  /** The whole name of the ref it leads to, such as `refs/heads/main`. */
  readonly target: string;
  /** The folder of the branches of the run whose work is written, `refs/heads/wf/<run>`; null for a write that is no run's, as a fetch. */
  readonly ours: string | null;
};

/** Whether the ref is a branch of the repository. */
const isBranch = (ref: string) => ref.startsWith('refs/heads/');

/** Whether the ref is a branch in the folder `ours`. */
const isIn = (ours: string | null, ref: string) => ours !== null && ref.startsWith(ours + '/');

const gitStraysSpec = spec<(lead: GitLead) => boolean>({
  /** The folder of a run's branches is one of those of every run. */
  requires: ({ input: [l] }) => l.ours === null || l.ours.startsWith('refs/heads/wf/'),
  ensures: {
    anotherBranchStrays: {
      description: "Git writes for a run through no ref that leads to the base or to another run's branch, and for no run to any branch",
      condition: ({ input: [l], output }) => (isBranch(l.target) && !isIn(l.ours, l.target) ? output : true),
    },
    ownBranchStands: {
      description: "A ref that leads to a branch of the run's own is written through",
      condition: ({ input: [l], output }) => (isIn(l.ours, l.target) ? !output : true),
    },
    noBranchStands: {
      description: "A ref that leads to no branch is written through, as a remote's HEAD leads to that remote's branch",
      condition: ({ input: [l], output }) => (isBranch(l.target) ? true : !output),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type GitStraysOf = Implementation<typeof gitStraysSpec>;
