/**
 * Whether one file a gate asks about may be read at a commit (agent-orchestrator, src/gate-files/gate-files.ts), for a person to see it
 * before and after: only a file the gate lists, and only at the two commits its list was read at, the base the branch left and the
 * branch. A client names the commit it was served, so an address is of one content, and one from before the branch moved is refused
 * rather than answered with another. What the commit then holds at the path is `baseFileVerdict`'s (`base-file.contract.ts`). Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { GateFilesRead } from './gate-files.contract.ts';

/**
 * What is said of the read asked: `asked`, the place is asked for it; `unread`, the gate has no files read, or asks about none;
 * `unlisted`, no file it lists; or `moved`, a commit that is neither of the two.
 */
export type GateFileAsked = 'asked' | 'unread' | 'unlisted' | 'moved';

/** Whether the gate lists a file at `path`. */
const lists = (read: Pick<GateFilesRead, 'owed'>, path: string) => read.owed.some((f) => f.path === path);

const gateFileAskedSpec = spec<
  (read: Pick<GateFilesRead, 'base' | 'head' | 'owed'> | null, path: string, at: string) => GateFileAsked
>({
  ensures: {
    unreadIsTheGates: {
      description: 'Nothing is said of the file exactly where the gate has no files read',
      condition: ({ input: [read], output }) => (output === 'unread') === (read === null),
    },
    onlyAListedFileIsRead: {
      description: 'A path the gate does not list is refused as such, whatever the commit',
      condition: ({ input: [read, path], output }) => read === null || (output === 'unlisted') === !lists(read, path),
    },
    onlyAtTheGatesTwoCommits: {
      description: 'A listed file is read exactly at the base or the branch as the gate read them',
      condition: ({ input: [read, path, at], output }) =>
        (output === 'asked') === (read !== null && lists(read, path) && (at === read.base || at === read.head)),
    },
  },
});

/** The function's type, which the code takes. */
export type GateFileAskedOf = Implementation<typeof gateFileAskedSpec>;
