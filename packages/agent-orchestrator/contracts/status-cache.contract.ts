/**
 * What the serving memory of the runs' observed status does with one change of the keyspace (agent-orchestrator,
 * src/run-status/status-cache.ts, `statusChangeApplied`): the memory the runs lists and their watch answer from, which follows the
 * records of `/registry/runstatus/` in revision order, as a Kubernetes informer follows its watch. A change it already holds, or one older
 * than what it holds of the key, is skipped, so a change read twice (a wake and the backstop reading the same revisions) or late never
 * takes a run back to an older status. A newer write puts the record; a newer delete leaves a tombstone at its revision, so the watch
 * can still say the run was deleted to a reader resuming from before it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the memory does with a change: puts the record, leaves a tombstone, or skips it. */
export type StatusChangeAction = 'put' | 'tombstone' | 'skip';

/** One change of a key under `/registry/runstatus/`, as the keyspace's `since` reads it. */
export type StatusChange = {
  /** The keyspace revision of the change. */
  readonly revision: number;
  /** Whether the change deletes the key. */
  readonly deleted: boolean;
};

const statusChangeAppliedSpec = spec<(held: number | null, change: StatusChange) => StatusChangeAction>({
  requires: ({ input: [held, change] }) =>
    (held === null || (Number.isInteger(held) && held >= 0)) && Number.isInteger(change.revision) && change.revision > 0,
  ensures: {
    heldOrOlderSkipped: {
      description: 'A change at or below the revision the memory holds of the key is skipped, so no run goes back to an older status',
      condition: ({ input: [held, change], output }) => (held !== null && change.revision <= held ? output === 'skip' : true),
    },
    newerWritePut: {
      description: 'A write newer than what the memory holds of the key, or of a key it holds nothing of, is put',
      condition: ({ input: [held, change], output }) =>
        (held === null || change.revision > held) && !change.deleted ? output === 'put' : true,
    },
    newerDeleteTombstoned: {
      description: 'A delete newer than what the memory holds of the key leaves a tombstone at its revision, so a watch can say it',
      condition: ({ input: [held, change], output }) =>
        (held === null || change.revision > held) && change.deleted ? output === 'tombstone' : true,
    },
  },
});

/** `statusChangeApplied`'s type, which `src/run-status/status-cache.ts` takes. */
export type StatusChangeApplied = Implementation<typeof statusChangeAppliedSpec>;
