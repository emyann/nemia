/** A person's ask of a step between its acceptance and the pass that picks it up, as the step serves it (`RunStepStatus.pendingAsk`). */
import { Schema } from 'effect';
import { PENDING_ASK_ACTS } from './words.ts';

/** A person's ask of a step the api has accepted and the run has not picked up yet. */
export const PendingAsk = Schema.Struct({
  act: Schema.Literals(PENDING_ASK_ACTS).annotate({
    description:
      "What was asked: approve, a gate's approval; accept, a loop's work taken as it is; retry, another try; round, another round; merge, a merge of the base.",
  }),
  at: Schema.NullOr(Schema.String).annotate({ description: 'When it was asked; null where its record does not say.' }),
}).annotate({
  identifier: 'PendingAsk',
  description:
    "A person's ask the api has accepted and the run has not picked up yet: the step still reads as it did before the ask, so offer it no act until this goes; absent where none waits.",
});
export type PendingAsk = typeof PendingAsk.Type;
