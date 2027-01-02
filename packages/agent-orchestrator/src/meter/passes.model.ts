/** A pass as its row of `passes` holds it (`RecentPassSchema`), read back by the store (`passes.store.ts`). Pure. */
import { Schema } from 'effect';
import { ALL_KINDS, DISK_PARTS } from 'objects';
import { PHASES, type Phase } from './meter.ts';

/** A count as the meter writes one: a number, never below zero. */
const Count = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));

/** A pass as the tick keeps it (`RecentPass`): a key it does not name is kept, as a newer `nemia` may write one. */
export const RecentPassSchema = Schema.StructWithRest(
  Schema.Struct({
    at: Schema.String,
    ms: Count,
    runs: Count,
    tasks: Count,
    queued: Count,
    admitted: Count,
    records: Count,
    reads: Count,
    phases: Schema.Struct(Object.fromEntries(PHASES.map((p) => [p, Count])) as Record<Phase, typeof Count>),
    waitMs: Schema.optionalKey(Count),
    load: Schema.optionalKey(Count),
    quota: Schema.optionalKey(Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Finite))),
    checks: Schema.optionalKey(
      Schema.Array(Schema.Struct({ factory: Schema.String, workflow: Schema.String, step: Schema.String, agent: Schema.String })),
    ),
    disk: Schema.optionalKey(
      Schema.Struct({
        at: Schema.String,
        free: Count,
        size: Count,
        entries: Schema.Array(
          Schema.Struct({
            part: Schema.Literals(DISK_PARTS),
            kind: Schema.optionalKey(Schema.Literals(ALL_KINDS)),
            factory: Schema.optionalKey(Schema.String),
            bytes: Schema.optionalKey(Count),
            unread: Count,
          }),
        ),
        items: Schema.optionalKey(
          Schema.Array(
            Schema.Struct({
              kind: Schema.Literals(ALL_KINDS),
              name: Schema.String,
              bytes: Schema.optionalKey(Count),
              unread: Count,
              stands: Schema.optionalKey(Schema.Literals(['Current', 'Newest', 'Older', 'Unpointed'])),
            }),
          ),
        ),
      }),
    ),
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);
