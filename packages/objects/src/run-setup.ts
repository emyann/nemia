/** What must be ready before a run's steps start, as the run serves it: the shape of one duty of its setup. */
import { Schema } from 'effect';
import { SETUP_REASONS, SETUP_STATES } from './words.ts';

/**
 * One thing that must be ready before a run starts a step: its name, who sees to it, whether the run needs it, and where it stands. It
 * names nothing of what is made or who makes it, so any holder's duty is said the same way.
 */
export const SetupDuty = Schema.Struct({
  name: Schema.String.annotate({ description: 'What must be ready, by its name.' }),
  holder: Schema.String.annotate({ description: 'Who sees to it, by name.' }),
  required: Schema.Boolean.annotate({
    description: 'Whether the run starts no step until it is done; one that is not required holds nothing, and is tried again.',
  }),
  state: Schema.Literals(SETUP_STATES).annotate({
    description: 'Where it stands now: pending, still to be done; done; or failed, and tried again by itself.',
  }),
  reason: Schema.NullOr(Schema.Literals(SETUP_REASONS)).annotate({
    description:
      'Why it is not done: NotMade, never made yet; Removed, made once and removed since; SourceGone, what it is made from is gone; MakeFailed, making it failed. Null once done.',
  }),
  message: Schema.NullOr(Schema.String).annotate({ description: 'What a person reads of it, and what to do; null once done.' }),
});
export type SetupDuty = typeof SetupDuty.Type;
