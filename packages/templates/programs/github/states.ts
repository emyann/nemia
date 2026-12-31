/**
 * The states each condition of the program `github` is written with, as its reason: one word for where it stands. The program hands them to
 * the SDK, which declares them, and the api holds every write to them. A write with no word, or with another condition's, does not compile.
 *
 * `Parallel` is the one a `turn` carries where the run takes no slot; `Queued`, `Testing`, `Merging` and `Unmergeable` are those of
 * a pull request in the base's merge queue, which the program reads back to know it queued the pull request on this try. `SentBack` is
 * work asked back to the implementer (`send-back.ts`): the condition stays Unknown, and is left alone until the try is moved behind.
 * `Behind` on `landed` is a run that gave the slot up for its files and waits for it again. `AwaitingFiles` is a gate before the land
 * step that has yet to accept a file at the head that would land: the run holds no slot. `AwaitingRoom` is a command of the factory's (its
 * install, its refresh) that waits for the machine's memory or a place before it starts: written while the program waits on it, the
 * condition Unknown and the slot kept. `NotRun` is one that Nemia did not run to its end, or refused to run (it asks more memory than the
 * machine lets one hold), or a git the program did not start over a link a session may have left: Unknown too, asked again, since it
 * goes on by itself once what stopped it is mended.
 */
import type { Barred } from '../landing/remedies.ts';

export const STATES = {
  pushed: ['Pushed', 'Pushing', 'Waiting', 'Unread', 'Refused', 'Blocked'],
  ci: [
    'Passed',
    'Merged',
    'Skipped',
    'Missing',
    'Several',
    'Expected',
    'Queued',
    'Running',
    'Cancelled',
    'Dispatched',
    'Stuck',
    'Rerunning',
    'Refreshed',
    'RefreshRefused',
    'Conflicting',
    'Failed',
    'SentBack',
    'Rejudged',
    'NotRun',
  ],
  'base-ci': [
    'Passed',
    'Skipped',
    'Unmerged',
    'Several',
    'Missing',
    'Squashed',
    'Expected',
    'Queued',
    'Running',
    'Cancelled',
    'Rerunning',
    'Failed',
  ],
  turn: [
    'Merged',
    'Slot',
    'Parallel',
    'Refreshed',
    'Behind',
    'AwaitingPush',
    'NoPullRequest',
    'NotOwn',
    'SeveralPullRequests',
    'Missing',
    'Squashed',
    'RefreshRefused',
    'PushRejected',
    'SentBack',
    'AwaitingRoom',
    'NotRun',
  ],
  landed: [
    'Merged',
    'Queued',
    'Testing',
    'Merging',
    'Unmergeable',
    'AwaitingPush',
    'AwaitingCi',
    'AwaitingMergeable',
    'Refreshed',
    'CiRed',
    'SentBack',
    'AwaitingFiles',
    'Behind',
    'NoPullRequest',
    'NotOwn',
    'SeveralPullRequests',
    'Missing',
    'Squashed',
    'LeftOut',
    'Ejected',
    'QueueMergeMethod',
    'Conflicting',
    'CiCancelled',
    'RefreshRefused',
    'EnqueueDeclined',
    'MergeDeclined',
    'AwaitingRoom',
    'NotRun',
  ],
} as const;

/** A condition the program answers. */
type Condition = keyof typeof STATES;

/** A state of the condition `C`. */
export type StateOf<C extends Condition> = (typeof STATES)[C][number];

/**
 * What the program writes of the condition `C`: its status, its state, its words, what it is about, and with a False who unblocks it. One
 * for a retry is answered by the step's next session, which reads what to do in its words; any other carries its fixes (`remedies.ts`).
 */
export type Written<C extends Condition> = {
  message: string;
  reason: StateOf<C>;
  subject?: string;
  link?: string;
} & ({ status: 'True' | 'Unknown' } | { status: 'False'; unblock: 'retry'; remedies?: undefined } | Barred);
