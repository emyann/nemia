/**
 * Which pictures one file a branch changed gives a person to look at (agent-orchestrator, src/changed-file/changed-pictures.ts), as a
 * gate's list says a change (`gate-files.contract.ts`): a picture compared with what it was, shown as it is where the branch added it,
 * or as it was where the branch removed it. The place's report follows a rename; a person is shown its two ends, one removed and one
 * added, each where it is a picture. Whether a path is a picture is read before, by its extension, and handed in. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FileChange } from '../src/place/place.ts';
import type { GateFileChange } from './gate-files.contract.ts';

/** A path of the repository, and whether what is there is drawn as a picture. */
export type PathSeen = { readonly path: string; readonly picture: boolean };

/** A file a branch changed: where it is, where it came `from` when renamed or copied (null for any other), and how it changed. */
export type FileSeen = PathSeen & { readonly from: PathSeen | null; readonly change: FileChange };

/** A picture a branch changed: its path, and how a person is told it changed. */
export type PictureChanged = { readonly path: string; readonly change: GateFileChange };

/** Whether `output` is the one picture at `path`, changed so. */
const isAlone = (output: readonly PictureChanged[], path: string, change: GateFileChange) =>
  output.length === 1 && output.every((one) => one.path === path && one.change === change);

/** What is said of a picture that stayed at its path. */
const saidOf = (change: 'added' | 'copied' | 'modified' | 'removed') => (change === 'copied' ? 'added' : change);

const changedPicturesOfSpec = spec<(file: FileSeen) => readonly PictureChanged[]>({
  requires: ({ input: [file] }) => file.change !== 'renamed' || file.from !== null,
  ensures: {
    aPictureAtItsPathIsSaidAsItChanged: {
      description: 'A picture modified, added or removed at its path is listed once, so said, and a copy is one added',
      condition: ({ input: [file], output }) =>
        file.change === 'renamed' || file.change === 'changed' || !file.picture || isAlone(output, file.path, saidOf(file.change)),
    },
    aRenameIsItsTwoEnds: {
      description: 'Of a rename, the old path is listed as removed and then the new one as added',
      condition: ({ input: [file], output }) =>
        file.change !== 'renamed' ||
        file.from === null ||
        !file.from.picture ||
        !file.picture ||
        (output.length === 2 &&
          output.at(0)?.path === file.from.path &&
          output.at(0)?.change === 'removed' &&
          output.at(1)?.path === file.path &&
          output.at(1)?.change === 'added'),
    },
    aRenameToOrFromAPictureIsThatEnd: {
      description: 'Of a rename with one end a picture, that end alone is listed',
      condition: ({ input: [file], output }) => {
        if (file.change !== 'renamed' || file.from === null || file.from.picture === file.picture) return true;
        return file.picture ? isAlone(output, file.path, 'added') : isAlone(output, file.from.path, 'removed');
      },
    },
    nothingElseIsListed: {
      description: 'A file that is no picture gives none, whatever it was copied from, and nor does one whose kind changed',
      condition: ({ input: [file], output }) => {
        const seen = file.picture || (file.change === 'renamed' && file.from !== null && file.from.picture);
        return (seen && file.change !== 'changed') || output.length === 0;
      },
    },
  },
});

/** `changedPicturesOf`'s type, which src/changed-file/changed-pictures.ts takes. */
export type ChangedPicturesOf = Implementation<typeof changedPicturesOfSpec>;
