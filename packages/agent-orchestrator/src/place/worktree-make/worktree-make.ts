/**
 * What a place that keeps workspaces on branches does when it is asked for one (`make`), read off what stands at the path and what the
 * branch is (`contracts/worktree-make.contract.ts`): the git place and the test place both ask it, so they answer alike. Pure.
 */
import type { WorktreeMake } from '../../../contracts/worktree-make.contract.ts';

export type { BranchFound, WorktreeFound } from '../../../contracts/worktree-make.contract.ts';

/**
 * What the place does for the workspace asked: takes up the one there, makes one on a new branch, on the branch as it stands or on the
 * branch moved to where the cut starts, or refuses. It never answers a move that drops a commit. Pure.
 * @param ask What stands at the path, what the branch is, and whether the workspace is made again rather than cut for the first time.
 */
export const worktreeMake: WorktreeMake = (ask) => {
  const { at, branch, again } = ask;
  if (at === 'ours') return { kind: 'take-up' };
  if (at === 'other') return { kind: 'refused', as: 'elsewhere' };
  if (again) return branch === 'none' ? { kind: 'refused', as: 'branch-gone' } : { kind: 'on-branch' };
  if (branch === 'own') return { kind: 'refused', as: 'branch-taken' };
  return { kind: branch === 'none' ? 'new-branch' : 'move-branch' };
};
