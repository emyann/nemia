/**
 * The states `ci-watch.ts` and `pushed.ts` write each condition with, as its reason: one word for where it stands. They are the ones
 * `programs/ci-watch/program.yaml` declares (`states:`), which the api holds every write of the program to; a test holds the two equal.
 * The scripts take the types alone, so a write with no word, or with another condition's, does not compile.
 */
import type { Barred } from './remedies.ts';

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
} as const;

/** A condition the watcher writes. */
export type Condition = keyof typeof STATES;

/** A state of the condition `C`. */
export type StateOf<C extends Condition> = (typeof STATES)[C][number];

/**
 * What the watcher writes of the condition `C`: its status, its state, its words, what it is about, and with a False who unblocks it. One
 * for a retry is answered by the step's next session, which reads what to do in its words; any other carries its fixes (`remedies.ts`).
 */
export type Written<C extends Condition> = {
  message: string;
  reason: StateOf<C>;
  subject?: string;
  link?: string;
} & ({ status: 'True' | 'Unknown' } | { status: 'False'; unblock: 'retry'; remedies?: undefined } | Barred);
