/**
 * What a harness refused a step's current try (`RunStepStatus.denied`): the calls it judged apart from those nobody judged, each of
 * those with why, and the line that says them.
 */
import { Schema } from 'effect';
import { UNCHECKED_REASONS } from './words.ts';

/** A step's refused calls, the judged apart from the others; null where nothing was refused. */
export const RunStepDenied = Schema.NullOr(
  Schema.Struct({
    words: Schema.String.annotate({ description: 'The line that says what was denied, and what was not checked.' }),
    calls: Schema.mutable(Schema.Array(Schema.String)).annotate({
      description:
        'Each call a rule, a mode or a check refused, as a permission rule names it; empty where every refused call was unchecked.',
    }),
    unchecked: Schema.Array(
      Schema.Struct({
        call: Schema.String.annotate({ description: 'The call, as a permission rule names it.' }),
        reason: Schema.Literals(UNCHECKED_REASONS).annotate({
          description:
            'Why nobody judged it: NoCheckInSession (the safety check does not run for the session), NoVerdict (it gave no verdict, as in an outage), NobodyToAsk (it needed a person and none could be asked) or Unknown.',
        }),
      }),
    ).annotate({
      description: 'Each call refused with nobody judging it, which no permission rule would have let run; empty where there is none.',
    }),
  }),
).annotate({
  description:
    'What the harness refused its current try: the calls it judged, those nobody judged, and the line that says them; null where nothing was refused.',
});
