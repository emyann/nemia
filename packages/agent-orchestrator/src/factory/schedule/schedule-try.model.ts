/** A try of a schedule as its row of `schedule_tries` holds it (`ScheduleTrySchema`). Pure. */
import { Schema } from 'effect';

/** A try as the tick writes it, every key it holds kept. */
export const ScheduleTrySchema = Schema.StructWithRest(
  Schema.Struct({
    due: Schema.String,
    at: Schema.String,
    run: Schema.optionalKey(Schema.String),
    why: Schema.optionalKey(Schema.String),
    refused: Schema.optionalKey(Schema.Boolean),
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);
