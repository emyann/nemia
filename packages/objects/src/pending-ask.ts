/** A person's ask of a step between its sending and the pass that picks it up, as the step serves it (`RunStepStatus.pendingAsk`). */
import { Schema } from 'effect';

/**
 * What a person's ask of a step asks for: the approval of a gate or of a loop's work as it stands, another try, another round, or a merge
 * of the base.
 */
const PENDING_ASK_ACTS = ['approve', 'retry', 'round', 'merge'] as const;

/** One of `PENDING_ASK_ACTS`. */
export type PendingAskAct = (typeof PENDING_ASK_ACTS)[number];

/** A person's ask of a step the api has taken and the run has not picked up yet. */
export const PendingAsk = Schema.Struct({
  act: Schema.Literals(PENDING_ASK_ACTS).annotate({
    description:
      "What was asked: approve, the approval of a gate or of a loop's work as it stands; retry, another try; round, another round; merge, a merge of the base.",
  }),
  at: Schema.String.annotate({ description: 'When it was asked.' }),
}).annotate({
  identifier: 'PendingAsk',
  description:
    "A person's ask the api has taken and the run has not picked up yet: the step still reads as it did before the ask, so offer it no act until this goes; absent where none waits.",
});
export type PendingAsk = typeof PendingAsk.Type;
