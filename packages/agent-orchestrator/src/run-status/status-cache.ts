/**
 * The pure parts of the serving memory of the runs' observed status (`status-cache.verb.ts`): what it does with one change of the
 * keyspace (`statusChangeApplied`, proved by contracts/status-cache.contract.ts), and what it holds of a record, its row: what a list
 * selects, counts, orders and pages by without decoding the record.
 */
import { createHash } from 'node:crypto';
import type { Run as RunObject, RunOutcome, RunState } from 'objects';
import type { StatusChangeApplied } from '../../contracts/status-cache.contract.ts';
import { comparedText, stateOfDoc, type StatusDoc } from './run-status.ts';

/**
 * What the memory does with one change of a key under `/registry/runstatus/`.
 * @param held The revision the memory holds of the key (a tombstone's included), or null where it holds nothing of it.
 * @param change The change: its revision, and whether it deletes the key.
 */
export const statusChangeApplied: StatusChangeApplied = (held, change) =>
  held !== null && change.revision <= held ? 'skip' : change.deleted ? 'tombstone' : 'put';

/** What the memory holds of one record at one revision: what a list reads off it, never the record. */
export type StatusRow = {
  readonly revision: number;
  /** The revision of the first row of the record's life: a watch that resumes from before it sends the run as added. */
  readonly createRevision: number;
  /** The sha-256 of the record's compared text (`comparedText`): what the writer compares a new status by. */
  readonly fingerprint: string;
  readonly name: string;
  readonly namespace: string;
  /** When the run was made, an ISO 8601 time: where a finished run's status says no finish, the time it is ordered by. */
  readonly creationTimestamp: string;
  /** The run's whole map of labels, as a selector reads it. */
  readonly labels: Readonly<Record<string, string>>;
  readonly state: RunState;
  /** The outcome a finished run's status says, or null. */
  readonly outcome: RunOutcome | null;
  /** When the run's work stopped, as the status says it, or null. */
  readonly finishedAt: string | null;
  /** Whether the record is a run left unjudged, not a status. */
  readonly unjudged: boolean;
  /** The name of the inbox card the run was started from, or null. */
  readonly from: string | null;
  /** The run and node that started the run, or null. */
  readonly startedBy: NonNullable<RunObject['spec']['startedBy']> | null;
  /** The run's judged phase as the record holds it, or null where an old record of a run left unjudged says none. */
  readonly phase: RunObject['status']['phase'] | null;
};

/**
 * The sha-256 of `compared`, the text two records are compared by.
 * @param compared The record's compared text (`comparedText`).
 */
export const fingerprintOf = (compared: string) => createHash('sha256').update(compared).digest('hex');

/**
 * The row of the document `doc` the keyspace holds at `revision`.
 * @param doc The record's document.
 * @param revision The revision the record stands at.
 * @param createRevision The revision of the first row of the record's life.
 */
export const statusRowOf = (doc: StatusDoc, revision: number, createRevision: number) =>
  ({
    revision,
    createRevision,
    fingerprint: fingerprintOf(comparedText(doc)),
    name: doc.metadata.name,
    namespace: doc.metadata.namespace,
    creationTimestamp: doc.metadata.creationTimestamp,
    labels: doc.metadata.labels,
    state: stateOfDoc(doc),
    outcome: 'unjudged' in doc ? null : (doc.status.outcome ?? null),
    finishedAt: 'unjudged' in doc ? null : (doc.status.finishedAt ?? null),
    unjudged: 'unjudged' in doc,
    from: ('unjudged' in doc ? doc.from?.inbox : doc.spec.from?.inbox) ?? null,
    startedBy: ('unjudged' in doc ? doc.startedBy : doc.spec.startedBy) ?? null,
    phase: ('unjudged' in doc ? doc.phase : doc.status.phase) ?? null,
  }) satisfies StatusRow;
