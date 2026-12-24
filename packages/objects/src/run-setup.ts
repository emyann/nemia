/** What must be ready before a run's steps start, as the run serves it: the shape of one duty of its setup. */
import { Schema } from 'effect';
import { DutyAsked } from './run-duty.ts';
import { DUTY_STATES, SETUP_REASONS } from './words.ts';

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
  state: Schema.Literals(DUTY_STATES).annotate({
    description: 'Where it stands now: pending, still to be done; done; or failed, and tried again by itself.',
  }),
  reason: Schema.NullOr(Schema.Literals(SETUP_REASONS)).annotate({
    description:
      "Why it is not done: NotMade, never made yet; Removed, made once and removed since; SourceGone, what it is made from is gone; MakeFailed, making it failed; and of a program's duty: NotAsked, nothing of the run was due yet; Asked, it is not answered; Failed, it was answered so; HolderGone, no program of the factory declares it any more. Null once done.",
  }),
  message: Schema.NullOr(Schema.String).annotate({ description: 'What a person reads of it, and what to do; null once done.' }),
  asked: Schema.optionalKey(
    DutyAsked.annotate({
      description:
        "When a program's duty was asked, which asking it is, what its last answer said and whether it is late; absent on Nemia's own and on one not asked.",
    }),
  ),
});
export type SetupDuty = typeof SetupDuty.Type;
