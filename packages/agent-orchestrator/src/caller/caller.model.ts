/** Who calls, as an Effect Schema: what a verb's input is read by. */
import { Schema } from 'effect';

/**
 * Who calls, as a verb's input takes it: a user by its name, or an agent by a session's token, with what the token was minted for and its
 * run, step and workflow.
 */
export const CallerGiven = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('user'), name: Schema.String, token: Schema.optionalKey(Schema.NullOr(Schema.String)) }),
  Schema.Struct({
    kind: Schema.Literal('agent'),
    agent: Schema.String,
    holds: Schema.optionalKey(Schema.Literals(['agent', 'step', 'program'])),
    factory: Schema.NullOr(Schema.String),
    run: Schema.optionalKey(Schema.NullOr(Schema.String)),
    step: Schema.optionalKey(Schema.NullOr(Schema.String)),
    workflow: Schema.optionalKey(Schema.NullOr(Schema.String)),
  }),
]);
