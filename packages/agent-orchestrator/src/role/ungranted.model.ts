/**
 * The record of a call no role granted: what the Ungranted door keeps (`ungranted.store.ts`), and what the access switch and the
 * UngrantedCall list read.
 */
import { Schema } from 'effect';
import { RESOURCE_VERBS } from 'objects';

/** What a call is, as it is recorded: the subject that made it, where it ran, and the request the api answered. */
export const UngrantedRecordSchema = Schema.Struct({
  subject: Schema.Struct({ holds: Schema.Literals(['agent', 'step', 'program']), name: Schema.String }),
  factory: Schema.NullOr(Schema.String),
  run: Schema.NullOr(Schema.String),
  workflow: Schema.NullOr(Schema.String),
  step: Schema.NullOr(Schema.String),
  request: Schema.Struct({
    verb: Schema.Literals(RESOURCE_VERBS),
    resource: Schema.String,
    subresource: Schema.NullOr(Schema.String),
    name: Schema.NullOr(Schema.String),
    factory: Schema.NullOr(Schema.String),
    command: Schema.NullOr(Schema.String),
  }),
  at: Schema.String,
});

/** One call no role granted, as the door keeps it. */
export type UngrantedRecord = typeof UngrantedRecordSchema.Type;
