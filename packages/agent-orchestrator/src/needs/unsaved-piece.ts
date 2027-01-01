/**
 * The piece `nemia doctor` says of the worktrees kept because their work is unsaved: they take disk and keep nothing up, so no run waits on
 * them.
 */
import type { ReadinessPiece } from 'objects';
import { sizeOf } from '../artifacts/artifacts.ts';

/**
 * How many ended runs keep their worktrees for work no commit or no branch holds, and the disk they took when last looked at.
 * @param kept The count of those runs, and the bytes their worktrees took.
 */
export const unsavedPiece = (kept: { readonly runs: number; readonly bytes: number }) =>
  ({
    name: 'unsaved-worktrees',
    area: 'machine',
    cost: 'server',
    state: 'met',
    message:
      kept.runs === 0
        ? 'no ended run keeps its worktree for unsaved work'
        : `${kept.runs} ended ${kept.runs === 1 ? 'run keeps its worktree' : 'runs keep their worktrees'} for unsaved work, ${sizeOf(kept.bytes)}: read which work in each run's status.teardown (nemia get runs -o json), commit it on its branch or discard it, and the worktree is removed`,
    fixes: [],
  }) satisfies ReadinessPiece;
