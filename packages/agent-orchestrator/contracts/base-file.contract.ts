/**
 * What a read of one file as it was at a run's base comes to (agent-orchestrator, src/base-file/base-file.ts): the file served, or the one
 * reason it is not, each of which its reader is told in words of its own. A run in folders has no base; a place that was not heard is asked
 * again; a base that can no longer be read, a path with no file there, and a file too large are answers, and asking again changes none.
 *
 * What it is given (`BaseLooked`): how the run's base stood when its place was asked, and, where the place read it, what is at the path and
 * its size; and the most bytes a read serves.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a commit holds at a path, as a place reads it: a `file`; a `directory`; a `link`, which is never followed; `other`, a repository
 * recorded inside this one; or `absent`, a path through a link or a file among them.
 */
export type PathKind = 'file' | 'directory' | 'link' | 'other' | 'absent';

/**
 * A run's base as its place was asked of it: `none`, a run that has no base, whose place is not asked; `unheard`, the place gave no answer
 * in time; `unreadable`, the place refused, or has no such commit now; or `read`, with what is at the path and its size in bytes, 0 for
 * what is no file.
 */
export type BaseLooked =
  | { readonly base: 'none' }
  | { readonly base: 'unheard' }
  | { readonly base: 'unreadable' }
  | { readonly base: 'read'; readonly at: PathKind; readonly size: number };

/**
 * What the read comes to: `served`; `no-base`, the run has none; `unheard`, to be asked again; `base-unreadable`; `absent`, nothing at the
 * path; `not-a-file`, something there that is no file; or `too-large`.
 */
export type BaseFileVerdict = 'served' | 'no-base' | 'unheard' | 'base-unreadable' | 'absent' | 'not-a-file' | 'too-large';

/** Whether the place read the base and has a file at the path. */
const isFile = (looked: BaseLooked) => looked.base === 'read' && looked.at === 'file';

const baseFileVerdictSpec = spec<(looked: BaseLooked, most: number) => BaseFileVerdict>({
  ensures: {
    servesAFileThatFits: {
      description: 'A file is served exactly when the base was read, a file is at the path, and it is no larger than a read serves',
      condition: ({ input: [looked, most], output }) =>
        (output === 'served') === (looked.base === 'read' && looked.at === 'file' && !(looked.size > most)),
    },
    tooLargeOnlyOfAFile: {
      description: 'Too large is said exactly of a file past the most a read serves, never of a directory or a link',
      condition: ({ input: [looked, most], output }) =>
        (output === 'too-large') === (looked.base === 'read' && looked.at === 'file' && looked.size > most),
    },
    noBaseIsTheRuns: {
      description: 'A run is said to have no base exactly when it has none, whatever its place could answer',
      condition: ({ input: [looked], output }) => (output === 'no-base') === (looked.base === 'none'),
    },
    unheardIsNoVerdict: {
      description: 'A place that was not heard is said so, and never as a base or a file that is gone',
      condition: ({ input: [looked], output }) => (output === 'unheard') === (looked.base === 'unheard'),
    },
    unreadableIsTheBases: {
      description: 'A base that can no longer be read is said of the base, never as a file it lacks',
      condition: ({ input: [looked], output }) => (output === 'base-unreadable') === (looked.base === 'unreadable'),
    },
    absentIsReadOffTheBase: {
      description: 'A path is absent exactly when the base was read and holds nothing there',
      condition: ({ input: [looked], output }) => (output === 'absent') === (looked.base === 'read' && looked.at === 'absent'),
    },
    whatIsNoFileIsSaid: {
      description: 'A directory, a link and a repository inside this one are each no file, and are never served or said to be absent',
      condition: ({ input: [looked], output }) =>
        (output === 'not-a-file') === (looked.base === 'read' && !isFile(looked) && looked.at !== 'absent'),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type BaseFileVerdictOf = Implementation<typeof baseFileVerdictSpec>;
