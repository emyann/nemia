/**
 * What a place that keeps workspaces on branches does when it is asked for one (agent-orchestrator,
 * src/place/worktree-make/worktree-make.ts, `worktreeMake`): both places Nemia tests with ask it, so they answer
 * alike. It is asked with what stands at the path, what the branch is, and whether the workspace is made again or cut for
 * the first time. It never answers with a move that drops a commit.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What stands at the path: nothing (`none`); the worktree asked for (`ours`); a worktree on another branch (`other`); or what a cut that
 * died half way left, which holds no work (`cut-short`).
 */
export type WorktreeFound = 'none' | 'ours' | 'other' | 'cut-short';

/**
 * The branch asked for: there is none (`none`), its tip is already in what the cut starts from (`contained`), or it has commits of its own
 * (`own`).
 */
export type BranchFound = 'none' | 'contained' | 'own';

/** What is asked: `again` when the workspace was made before and is brought back from its branch. */
export type WorktreeAsk = { readonly at: WorktreeFound; readonly branch: BranchFound; readonly again: boolean };

/**
 * What the place does: takes up the worktree there (`take-up`), makes one on a new branch (`new-branch`), on the branch as it stands
 * (`on-branch`) or on the branch moved to where the cut starts (`move-branch`), or refuses: `elsewhere`, another branch is at the path;
 * `branch-gone`, there is nothing to bring back; `branch-taken`, a first cut found a branch with work on it.
 */
export type WorktreeMove =
  | { readonly kind: 'take-up' | 'new-branch' | 'on-branch' | 'move-branch' }
  | { readonly kind: 'refused'; readonly as: 'elsewhere' | 'branch-gone' | 'branch-taken' };

const refusedAs = (move: WorktreeMove, as: 'elsewhere' | 'branch-gone' | 'branch-taken') => move.kind === 'refused' && move.as === as;

/** Nothing at the path stops a worktree from being made there. */
const free = (ask: WorktreeAsk) => ask.at === 'none' || ask.at === 'cut-short';

const worktreeMakeSpec = spec<(ask: WorktreeAsk) => WorktreeMove>({
  ensures: {
    takenUpExactlyWhenOurs: {
      description: 'The worktree at the path is taken up exactly when it is the one asked for',
      condition: ({ input: [ask], output }) => (output.kind === 'take-up') === (ask.at === 'ours'),
    },
    anotherBranchThereIsRefused: {
      description: 'A worktree on another branch at the path is refused, and nothing else is refused so',
      condition: ({ input: [ask], output }) => refusedAs(output, 'elsewhere') === (ask.at === 'other'),
    },
    broughtBackFromItsBranchAsItStands: {
      description: 'A workspace brought back is made on its branch as it stands, and refused exactly when the branch is gone',
      condition: ({ input: [ask], output }) =>
        !(ask.again && free(ask)) || (ask.branch === 'none' ? refusedAs(output, 'branch-gone') : output.kind === 'on-branch'),
    },
    aFirstCutStartsWhereItWasAsked: {
      description: 'A first cut makes its branch, or moves one that has nothing of its own to where the cut starts',
      condition: ({ input: [ask], output }) =>
        ask.again || !free(ask) || ask.branch === 'own' || output.kind === (ask.branch === 'none' ? 'new-branch' : 'move-branch'),
    },
    aFirstCutLeavesWorkItFinds: {
      description: 'A first cut that finds a branch with commits of its own is refused, and the branch left as it is',
      condition: ({ input: [ask], output }) => ask.again || !free(ask) || ask.branch !== 'own' || refusedAs(output, 'branch-taken'),
    },
  },
});
export type WorktreeMake = Implementation<typeof worktreeMakeSpec>;
