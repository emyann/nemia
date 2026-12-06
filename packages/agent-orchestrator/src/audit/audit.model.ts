/**
 * The record of a write the api took: what the Audit door keeps (`audit.store.ts`), the Schema of `objects`' `AuditEvent` the api
 * serves.
 */
import { Schema } from 'effect';
import { AuditEvent } from 'objects';

/** An entry as the door decodes it from the keyspace. */
export const AuditEventSchema = Schema.fromJsonString(AuditEvent);

/** One recorded write. */
export type AuditEventRecord = typeof AuditEvent.Type;
