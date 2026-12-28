/**
 * How a step's file is shown (`fileShown`, src/facts/filesShown.ts), in the two places that draw a step's files in the look's frame: the
 * step's panel, which its gate draws too, and the viewer's sheet. Which viewer draws a file is `viewerOf` (`artifact-viewer.contract.ts`),
 * and which picture is the before of which is the api's answer, never judged here. One file is judged at a time: the order they stand in,
 * and which one an address names, are `filesShown`'s and `fileNamed`'s, held by `test/files-shown.test.ts`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Viewer } from './artifact-viewer.contract.ts';

/**
 * How a file is shown: in the frame as a pair, a picture or a text; as a chip under it, that opens it elsewhere; as a line, its path and
 * what is known of it, with nothing to open; or not on its own, since another file's pair shows it.
 */
export type FileShown = 'pair' | 'picture' | 'text' | 'chip' | 'line' | 'in-its-pair';

/** Where a step's files are drawn. */
export type FilesPlace = 'panel' | 'viewer';

/** A file as how it is shown is chosen for it. */
export type ShownFacts = {
  /** Whether the api serves it: not one a prune removed, nor a path alone. */
  readonly served: boolean;
  readonly viewer: Viewer;
  /** Whether the api serves a before it is the after of. */
  readonly hasBefore: boolean;
  /** Whether it is the before of another file the same closeout named. */
  readonly isBefore: boolean;
};

const fileShownSpec = spec<(file: ShownFacts, place: FilesPlace) => FileShown>({
  /** As the api answers: a file it does not serve has no viewer, and a pair is made of pictures it serves, each on one side of one pair. */
  requires: ({ input: [file] }) =>
    (file.served || file.viewer === 'none') &&
    (!(file.hasBefore || file.isBefore) || file.viewer === 'picture') &&
    !(file.hasBefore && file.isBefore),
  ensures: {
    aPairIsOneThing: {
      description: 'A picture with its before is shown as one pair, and its before nowhere else',
      condition: ({ input: [file], output }) => file.hasBefore === (output === 'pair') && file.isBefore === (output === 'in-its-pair'),
    },
    aPictureAlone: {
      description: 'A picture in no pair is shown in the frame, alone',
      condition: ({ input: [file], output }) => !(file.viewer === 'picture' && !file.hasBefore && !file.isBefore) || output === 'picture',
    },
    aTextIsRead: {
      description: 'Markdown, a log and any plain text are read in the frame, in either place',
      condition: ({ input: [file], output }) =>
        !(file.viewer === 'markdown' || file.viewer === 'log' || file.viewer === 'text') || output === 'text',
    },
    jsonIsReadOnceOpened: {
      description: "JSON is a chip in the step's panel, and is read in the frame of the viewer",
      condition: ({ input: [file, place], output }) => file.viewer !== 'json' || output === (place === 'viewer' ? 'text' : 'chip'),
    },
    whatHasNoViewerIsAChip: {
      description: 'A file the api serves that no viewer draws is a chip that opens it',
      condition: ({ input: [file], output }) => !(file.served && file.viewer === 'none') || output === 'chip',
    },
    whatIsNotServedIsALine: {
      description: 'A file the api does not serve is said in a line, with nothing to open, and no file it serves is',
      condition: ({ input: [file], output }) => file.served === (output !== 'line'),
    },
  },
});

/** `fileShown`'s type, which src/facts/filesShown.ts takes. */
export type FileShownOf = Implementation<typeof fileShownSpec>;
