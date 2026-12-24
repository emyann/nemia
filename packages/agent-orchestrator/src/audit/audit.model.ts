/**
 * The record's entries, what the Audit door keeps (`audit.store.ts`): a write the api took, or an edit of a factory's files made outside
 * Nemia, the Schema of `objects`' `AuditEntry` the api serves.
 */
import { Schema } from 'effect';
import { AuditEntry, type AuditEvent } from 'objects';

/** An entry as the door decodes it from the keyspace. */
export const AuditEntrySchema = Schema.fromJsonString(AuditEntry);

/** One entry: a recorded write or an edit made outside Nemia. */
export type AuditEntryRecord = typeof AuditEntry.Type;

/** One recorded write. */
export type AuditEventRecord = typeof AuditEvent.Type;
