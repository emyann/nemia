/**
 * Whether a files folder of a run is listed now (agent-orchestrator, src/store-files/products.ts, `listingDue`; no code yet): decided from
 * what the store's rows say of the step and what its last listing was taken at, never from an event, so a restart, a pass cut short and a
 * run of before this table are all answered the same way. A folder is listed as it stands once its step signs off, again once its checks
 * ended, and again where Nemia removed the run's files.
 *
 * The folder a prune moves what was beside the worktrees into is asked the same way: its `try` is how many moves it holds, and it is always
 * signed off.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where the step whose folder it is stands. */
export type ListingFacts = {
  /** The try it is on, from 1; 0 for a node that files none. */
  readonly try: number;
  /** The task of that try; null for a node that files none. */
  readonly task: string | null;
  /** The run collected what the try's closeout names, or the run is over: the folder can be listed. */
  readonly signed: boolean;
  /** The try's session and each of its checks ended. */
  readonly ended: boolean;
  /** Nemia removed the run's files (`nemia prune --artifacts`). */
  readonly removed: boolean;
};

/** What the folder's last listing was taken at; null for a folder never listed. */
export type Listed = Pick<ListingFacts, 'try' | 'task' | 'ended' | 'removed'> | null;

/** Whether the folder is no longer written by its step's session. */
const settled = (f: ListingFacts) => f.signed || f.ended || f.removed;

const listingDueSpec = spec<(facts: ListingFacts, listed: Listed) => boolean>({
  ensures: {
    aStepAtWorkIsNotListed: {
      description: 'A folder whose step is at work, its files not removed, is not listed',
      condition: ({ input: [f], output }) => settled(f) || !output,
    },
    neverListedIsDue: {
      description: 'A folder never listed is due once its step signed off, ended, or had its files removed: an old run as a new one',
      condition: ({ input: [f, listed], output }) => listed !== null || !settled(f) || output,
    },
    anotherTryIsDue: {
      description: 'A folder listed at another try or another task is due once this one signed off or ended',
      condition: ({ input: [f, listed], output }) =>
        listed === null || !settled(f) || (listed.try === f.try && listed.task === f.task) || output,
    },
    theChecksEndIsDue: {
      description: 'A folder listed before its checks ended is due once they did',
      condition: ({ input: [f, listed], output }) => listed === null || listed.ended || !f.ended || output,
    },
    theRemovalIsDue: {
      description: 'A folder listed before the files were removed is due once they were',
      condition: ({ input: [f, listed], output }) => listed === null || listed.removed || !f.removed || output,
    },
    onceListedItRests: {
      description: 'A folder listed at the same try and task, with nothing ended or removed since, is not listed again',
      condition: ({ input: [f, listed], output }) =>
        listed === null ||
        listed.try !== f.try ||
        listed.task !== f.task ||
        (f.ended && !listed.ended) ||
        (f.removed && !listed.removed) ||
        !output,
    },
  },
});
export type ListingDue = Implementation<typeof listingDueSpec>;
