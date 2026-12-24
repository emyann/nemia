/**
 * What a run's duty says of its asking, for one a program of the factory holds: the part a setup's duty (`SetupDuty`) and a teardown's
 * (`TeardownDuty`) share.
 */
import { Schema } from 'effect';
import { describedNumber } from './meta.ts';

/** When a duty was asked, which asking it is, what its last answer said, and whether it is late. */
export const DutyAsked = Schema.Struct({
  at: Schema.String.annotate({ description: 'When it was asked, an ISO 8601 time.' }),
  try: describedNumber('Which asking it is, 1 for the first: an answer speaks of one asking, and one for another is refused.'),
  message: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "The words of the last answer to this asking, as they were written: why it failed, where the duty's reason is Failed. Absent until it is answered, and where the answer said nothing.",
    }),
  ),
  late: Schema.Boolean.annotate({
    description:
      'Whether the run owes it still and it was asked long enough ago to say so (WF_DUTY_LATE_MINUTES, an hour by default); a setup duty is owed until the run ends.',
  }),
});
export type DutyAsked = typeof DutyAsked.Type;
