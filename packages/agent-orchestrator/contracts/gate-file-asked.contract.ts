/**
 * Whether one file a branch changed may be read at a commit (agent-orchestrator, src/gate-files/gate-files.ts), for a person to see it
 * before and after: only a file one of the lists names, and only at the two commits that list was read at, the base the branch left and
 * the branch. A gate's lists are the one it asks about now and the one of each answer it was given, so what a person accepted or declined
 * is read once the gate is past; a run's, the pictures each branch of its result changed. A client names the commit it was served, so an
 * address is of one content, and one no list was read at is refused rather than answered with another. What the commit then holds at the
 * path is `baseFileVerdict`'s (`base-file.contract.ts`). Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A list of the files a branch changed, as it was read: the commit of the base, that of the branch, and the path of each file it names. */
export type FilesListed = { readonly base: string; readonly head: string; readonly paths: readonly string[] };

/**
 * What is said of the read asked: `asked`, the place is asked for it; `unread`, there is no list, as for a gate that has none read or asks
 * about no file; `unlisted`, no list names it; or `moved`, a commit no list that names it was read at.
 */
export type GateFileAsked = 'asked' | 'unread' | 'unlisted' | 'moved';

/** Whether a list names the file at `path`. */
const names = (list: FilesListed, path: string) => list.paths.some((p) => p === path);

const gateFileAskedSpec = spec<(lists: readonly FilesListed[], path: string, at: string) => GateFileAsked>({
  ensures: {
    unreadIsTheGates: {
      description: 'Nothing is said of the file exactly where the gate has no list read',
      condition: ({ input: [lists], output }) => (output === 'unread') === (lists.length === 0),
    },
    onlyAListedFileIsRead: {
      description: 'A path no list names is refused as such, whatever the commit',
      condition: ({ input: [lists, path], output }) =>
        (output === 'unlisted') === (lists.length > 0 && !lists.some((list) => names(list, path))),
    },
    onlyAtTheCommitsOfAListThatNamesIt: {
      description: 'A file is read exactly at the base or the branch of a list that names it, never at the commits of another list',
      condition: ({ input: [lists, path, at], output }) =>
        (output === 'asked') === lists.some((list) => names(list, path) && (at === list.base || at === list.head)),
    },
  },
});

/** The function's type, which the code takes. */
export type GateFileAskedOf = Implementation<typeof gateFileAskedSpec>;
