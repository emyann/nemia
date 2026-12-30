/** What a branch of a run changed, where it changed pictures, as the run's record read answers it. */
import type { RunChanged } from 'objects';
import { OWED } from 'ui/stories/asked';
import type { OwedFile } from 'ui/facts/gateOwed';

/** What one branch changed, where it was read. */
type BranchRead = Extract<RunChanged['branches'][number], { pictures: unknown }>;

/** A picture of the gate's stories, as a branch lists it. */
const pictureOf = ({ path, change, before, after }: OwedFile) => ({ path, change, before, after }) satisfies BranchRead['pictures'][number];

/** One picture of each way a branch changes one. */
export const PICTURES = { modified: pictureOf(OWED.runs), added: pictureOf(OWED.added), removed: pictureOf(OWED.removed) };

/** A branch that changed `pictures` and nothing else, one modified picture where none is given. */
export const changedBranch = (...pictures: BranchRead['pictures']) => {
  const files = pictures.length || 1;
  return {
    branch: 'wf/r-1/draw',
    commit: 'c0ffee1c0ffee1c0ffee1c0ffee1c0ffee1c0ffe',
    from: 'ba5eba1ba5eba1ba5eba1ba5eba1ba5eba1ba5eb',
    files,
    added: 0,
    removed: 0,
    binary: files,
    groups: [{ name: 'board', files, added: 0, removed: 0, binary: files }],
    pictures: pictures.length ? pictures : [PICTURES.modified],
  } satisfies BranchRead;
};
