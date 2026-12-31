/**
 * Where a file of a run's step opens in the viewer's sheet (`runFileOpens`, src/lib/runFiles.ts), the step's files listed beside it: a
 * picture in the look's files frame, which alone compares a before and an after; any other file in the board's one reader (`FileView`),
 * as a file of a card or of a workflow opens there; and one with nothing to open, said why. It is chosen from what the api says of the
 * file and its name, before a byte of it is read. The languages a source is highlighted in are `languageOf`'s
 * (`file-form.contract.ts`); which pictures are a pair is the api's answer, never judged here.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ArtifactKind } from 'objects';

/**
 * How a file opens: in the frame, as a picture or its pair; in the reader, as markdown, as source, or as a download said by its name and
 * size; or not at all, since Nemia removed it (`removed`), its bytes went missing (`lost`) or the api does not serve it (`unserved`).
 */
export type RunFileOpens = 'frame' | 'markdown' | 'source' | 'download' | 'removed' | 'lost' | 'unserved';

/** A step's file as how it opens is chosen for it. */
export type RunFileFacts =
  | {
      readonly stands: 'served';
      readonly kind: ArtifactKind;
      /** Its name's extension, lower case and without its dot, '' for none. */
      readonly extension: string;
      /** Its size, in bytes. */
      readonly size: number;
    }
  | { readonly stands: 'removed' }
  | { readonly stands: 'lost' }
  | { readonly stands: 'unserved' };

/** The most bytes of a text the board reads to show it, 1 MiB, as for a card's file (`READ_MOST`, ui/facts/fileForms). */
const READ_MOST = 1024 * 1024;

/** Whether the file is a text the api serves, small enough to be read. */
const isRead = (file: RunFileFacts) => file.stands === 'served' && file.kind === 'text' && file.size <= READ_MOST;

/** Whether the file is named as markdown. */
const markdownNamed = (file: RunFileFacts) => file.stands === 'served' && (file.extension === 'md' || file.extension === 'markdown');

const runFileOpensSpec = spec<(file: RunFileFacts) => RunFileOpens>({
  requires: ({ input: [file] }) => file.stands !== 'served' || file.size >= 0,
  ensures: {
    aPictureInTheFrame: {
      description: 'A file opens in the frame exactly when the api serves it as a picture, whatever its size',
      condition: ({ input: [file], output }) => (output === 'frame') === (file.stands === 'served' && file.kind === 'image'),
    },
    markdownIsRead: {
      description: 'A text small enough to read opens as markdown exactly when it is named .md or .markdown',
      condition: ({ input: [file], output }) => (output === 'markdown') === (isRead(file) && markdownNamed(file)),
    },
    otherTextIsSource: {
      description: 'Any other text small enough to read, JSON and a log among them, opens as its source',
      condition: ({ input: [file], output }) => (output === 'source') === (isRead(file) && !markdownNamed(file)),
    },
    theRestIsDownloaded: {
      description: 'Any other file the api serves, a text too large to read among them, is said by its name and size, with its download',
      condition: ({ input: [file], output }) =>
        (output === 'download') === (file.stands === 'served' && file.kind !== 'image' && !isRead(file)),
    },
    aRemovedFileSaysSo: {
      description: 'A file is said to be removed exactly where Nemia removed it, never only unserved',
      condition: ({ input: [file], output }) => (output === 'removed') === (file.stands === 'removed'),
    },
    aLostFileSaysSo: {
      description: 'A file is said to be lost exactly where its bytes went missing, never removed nor only unserved',
      condition: ({ input: [file], output }) => (output === 'lost') === (file.stands === 'lost'),
    },
  },
});

/** `runFileOpens`'s type, which src/lib/runFiles.ts takes. */
export type RunFileOpensOf = Implementation<typeof runFileOpensSpec>;
