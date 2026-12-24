/** What an ended run gives back, as the run serves it: where its teardown stands and the shape of one duty of it. */
import { Schema } from 'effect';
import { DUTY_STATES, TEARDOWN_DUTY_REASONS, TEARDOWN_REASONS, TEARDOWN_STATES } from './words.ts';

/**
 * One thing an ended run gives back: its name, who sees to it, whether the teardown needs it, and where it stands. It names nothing of
 * what is given back or who does it, so any holder's duty is said the same way, as a setup's is (`SetupDuty`).
 */
export const TeardownDuty = Schema.Struct({
  name: Schema.String.annotate({ description: 'What the run gives back, by its name.' }),
  holder: Schema.String.annotate({ description: 'Who sees to it, by name.' }),
  required: Schema.Boolean.annotate({ description: 'Whether the teardown is done only once this is.' }),
  state: Schema.Literals(DUTY_STATES).annotate({
    description: 'Where it stands: pending, still to be done; done; or failed, and tried again by itself.',
  }),
  reason: Schema.NullOr(Schema.Literals(TEARDOWN_DUTY_REASONS)).annotate({
    description:
      'Why it is not done: NotAsked, the teardown is not owed yet; Asked, it is owed and not answered; Failed, doing it failed. Null once done.',
  }),
  message: Schema.NullOr(Schema.String).annotate({
    description: 'What a person reads of a failure, and what to do; null where none stands.',
  }),
});
export type TeardownDuty = typeof TeardownDuty.Type;

/** Where an ended run's teardown stands, beside the run's result, which it never changes. */
export const RunTeardown = Schema.Struct({
  state: Schema.Literals(TEARDOWN_STATES).annotate({
    description:
      'Where it stands: waiting, not due yet; kept, until a person or a process ends what keeps it; owed, due and not done; or done, nothing left to give back.',
  }),
  reason: Schema.NullOr(Schema.Literals(TEARDOWN_REASONS)).annotate({
    description:
      'Why it is not done: NotDue, its delay runs; NotSettled, something of the run is still to settle; Held, a person holds the run; KeepWorktrees, the server keeps every worktree; Locked, a person locked it; InUse, a process works in it; Unread, it could not be read; Unsaved, it holds work no branch has; RemoveFailed, removing it failed. Null once done.',
  }),
  at: Schema.NullOr(Schema.String).annotate({
    description: 'Since when it stands so, an ISO 8601 time; null until the daemon has looked at the ended run.',
  }),
  message: Schema.NullOr(Schema.String).annotate({
    description: 'What a person reads of it, and what to do; null where there is nothing to say.',
  }),
  duties: Schema.Array(TeardownDuty).annotate({
    description: 'What the run gives back, each as it stands; empty for a run that made no worktree.',
  }),
});
export type RunTeardown = typeof RunTeardown.Type;
