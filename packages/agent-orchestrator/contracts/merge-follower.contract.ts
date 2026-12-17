/**
 * What a merge of the base into a loop's work does to one step that waits on the loop's looping step, directly or through another
 * (agent-orchestrator, src/merge/merge.ts, `followerHold`): a merge files the loop's work again, so every step past the loop that was filed
 * on the work before the merge runs again after it, on a new try moved behind with `cause: 'merge'`, and a step still at work holds the
 * merge off until it ends. `mergeAsk` refuses while one holds, `mergeDue` files nothing while one holds, and `roundFiled` moves behind each
 * one this says is moved.
 *
 * A wait node (`waitsFor:`) runs no session and no command: it waits on conditions a program or a person writes, so it is never at work
 * and never holds a merge off; once filed it is moved behind like any other, and its conditions are laid again for its new try. A
 * merge asked by whoever its role allows, a person or a program, reads the same.
 *
 * The words of a refusal, and which step past the loop is named in it, are the code's, never these laws'.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One step past a loop, as a merge of the base reads it. */
export type FollowerRead = {
  /** The step is a wait node (`waitsFor:`): it files no task and waits on conditions alone. */
  readonly waitNode: boolean;
  /** Anything of the step is filed for the try it is on: its task, or for a wait node its checks laid (`waitFiled`). */
  readonly filed: boolean;
  /** The step's filed task is still at work: a session or a command whose task has not ended. */
  readonly working: boolean;
};

/**
 * What a merge does to the step: `untouched`, nothing of it is filed, and it is filed once what it waits on is verified again;
 * `moved`, its try is moved behind with `cause: 'merge'` and it is filed again on a new try after the merge; `holds`, it is at work, and
 * no merge is asked or filed until it ends.
 */
export type FollowerAct = 'untouched' | 'moved' | 'holds';

/** The step is at work in a way a merge must wait for: a filed task that has not ended, which a wait node never has. */
const atWork = (r: FollowerRead) => r.filed && r.working && !r.waitNode;

const followerHoldSpec = spec<(read: FollowerRead) => FollowerAct>({
  ensures: {
    leavesAStepNothingIsFiledOf: {
      description:
        'A step past the loop that nothing is filed of for its try is left as it is: it is filed after the merge, once what it waits on is verified again',
      condition: ({ input: [r], output }) => (output === 'untouched') === !r.filed,
    },
    holdsTheMergeOffExactlyWhileAFiledTaskIsAtWork: {
      description:
        'A merge is held off exactly while a step past the loop has a filed task still at work: a session or a command is never moved behind under it',
      condition: ({ input: [r], output }) => (output === 'holds') === atWork(r),
    },
    movesBehindEveryFiledStepNotAtWorkAWaitNodeAmongThem: {
      description:
        'Every step past the loop that is filed and not at work, a wait node waiting on its conditions among them, is moved behind and runs again after the merge: nothing that read the work before the merge passes on that reading',
      condition: ({ input: [r], output }) => (output === 'moved') === (r.filed && !atWork(r)),
    },
  },
});
export type FollowerHold = Implementation<typeof followerHoldSpec>;
