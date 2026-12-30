/**
 * Which pictures a branch of a run changed: those of one file (`changedPicturesOf`, its laws in `contracts/changed-pictures.contract.ts`),
 * those of every file its place reported (`picturesIn`), and where each is read, before and after (`picturesServed`). Pure.
 */
import type { RunChanged } from 'objects';
import type { ChangedPicturesOf, PathSeen } from '../../contracts/changed-pictures.contract.ts';
import type { ChangedFile } from '../place/place.ts';
import { typeOf } from '../resource/index.ts';

/**
 * The pictures one changed file gives.
 * @param file The file, as the place's report has it, each of its paths with whether what is there is a picture.
 */
export const changedPicturesOf: ChangedPicturesOf = (file) => {
  if (file.change === 'changed') return [];
  if (file.change === 'renamed') {
    return [
      ...(file.from?.picture ? [{ path: file.from.path, change: 'removed' as const }] : []),
      ...(file.picture ? [{ path: file.path, change: 'added' as const }] : []),
    ];
  }
  return file.picture ? [{ path: file.path, change: file.change === 'copied' ? 'added' : file.change }] : [];
};

/** A path, and whether what is there is drawn as a picture, by its extension. */
const seenAt = (path: string) => ({ path, picture: typeOf(path).kind === 'image' }) satisfies PathSeen;

/**
 * Every picture of a branch's changed files, in the order the place reported them.
 * @param files The files the branch changed.
 */
export const picturesIn = (files: readonly ChangedFile[]) =>
  files.flatMap(({ path, from, status }) =>
    changedPicturesOf({ ...seenAt(path), from: from === undefined ? null : seenAt(from), change: status }),
  );

/** What a run changed on one branch, as its record read serves it where the branch was read. */
type BranchServed = Extract<RunChanged['branches'][number], { pictures: unknown }>;

/**
 * A branch's pictures as the record read serves them, each with the address it is read at (`runs.changedFile`) as it was at the commit the
 * branch is measured from and as it is on the branch: null for the side it does not have.
 * @param run The run's id.
 * @param branch The branch: its files, its commit and the commit it is measured from.
 */
export const picturesServed = (
  run: string,
  branch: { readonly files: readonly ChangedFile[]; readonly commit: string; readonly from: string },
) => {
  const readAt = (path: string, at: string) =>
    `/api/runs/${encodeURIComponent(run)}/changed/files/${encodeURIComponent(path)}?at=${encodeURIComponent(at)}`;
  return picturesIn(branch.files).map(({ path, change }) => ({
    path,
    change,
    before: change === 'added' ? null : readAt(path, branch.from),
    after: change === 'removed' ? null : readAt(path, branch.commit),
  })) satisfies BranchServed['pictures'];
};
