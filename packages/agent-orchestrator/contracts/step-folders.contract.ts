/**
 * Which frozen folders a step of a run in flight reads once the run has taken its factory's files again (agent-orchestrator,
 * src/revisions/revisions.ts, `foldersKept`): asked of each step by `renderAgain` (src/revisions/pin.verb.ts), on `nemia refresh` and
 * where the factory follows revisions (`followPass`).
 *
 * A step's definition names files by path in two folders the run froze: its workflow's (`WF_WORKFLOW_FILES`) and the carried one beside
 * it (`WF_CARRIED_FILES`). A run takes the folder's copy of some steps and keeps others as it froze them (`takenOnFollow`,
 * `followedSteps`): a step the workflow no longer has, since the add-on that brought it was detached or upgraded, and a step whose task
 * it holds. The run's own two digests move to what the files hold now, so a step kept keeps the two its definition was read from as its
 * own; without them its line names a script that is no longer there.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * The digests of the two folders a definition names files in: the workflow's, and the carried one beside it. Undefined where the run
 * froze none.
 */
export type FrozenFolders = { readonly workflow: string | undefined; readonly carried: string | undefined };

/** The same two folders. */
const same = (a: FrozenFolders, b: FrozenFolders) => a.workflow === b.workflow && a.carried === b.carried;

/** What a step reads: its own folders where it holds any, whole, else the run's. */
const readBy = (own: FrozenFolders | undefined, run: FrozenFolders) => (own === undefined ? run : own);

const foldersKeptSpec = spec<
  (taken: boolean, own: FrozenFolders | undefined, was: FrozenFolders, now: FrozenFolders) => FrozenFolders | undefined
>({
  ensures: {
    aTakenStepReadsTheRuns: {
      description: "A step that took the workflow's copy holds no folders of its own: it reads the ones the run took with that copy",
      condition: ({ input: [taken], output }) => !taken || output === undefined,
    },
    aKeptStepReadsWhatItRead: {
      description:
        'A step kept as the run froze it reads the folders it read before, however many times the run has moved since: its line and the scripts it runs are one revision',
      condition: ({ input: [taken, own, was, now], output }) => taken || same(readBy(output, now), readBy(own, was)),
    },
    onlyWhatDiffersIsHeld: {
      description: "A step holds folders of its own only where they are not the run's",
      condition: ({ input: [, , , now], output }) => output === undefined || !same(output, now),
    },
  },
});

/** `foldersKept`'s type, which the code takes: it then imports nothing of tsverify. */
export type FoldersKept = Implementation<typeof foldersKeptSpec>;
