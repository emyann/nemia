/** The pictures a branch of a run changed, as the files frame takes them. Pure. */
import type { RunChanged } from 'objects';
import type { Frozen } from 'ui/facts/frozen';
import { owedFiles } from 'ui/facts/gateOwed';

/**
 * A branch's pictures as `filesShown` takes a step's files: a modified one with its before, an added one as it is and a removed one as it
 * was, each marked with the word of how it changed. None for a branch that could not be read.
 * @param change What the branch changed.
 */
export const branchPictures = (change: Frozen<RunChanged['branches'][number]>) =>
  'error' in change ? [] : owedFiles(change.pictures.map((picture) => ({ ...picture, kind: 'image' as const })));
