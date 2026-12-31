/** What an ended run gives back, as the run serves it: where its teardown stands and the shape of one duty of it. */
import { Schema } from 'effect';
import { DutyAsked } from './run-duty.ts';
import { DUTY_REASONS, DUTY_STATES, TEARDOWN_REASONS, TEARDOWN_STATES } from './words.ts';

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
  reason: Schema.NullOr(Schema.Literals(DUTY_REASONS)).annotate({
    description:
      'Why it is not done: NotAsked, the teardown is not owed yet; Asked, it is owed and not answered; Failed, doing it failed; HolderGone, no program of the factory declares it any more. Null once done.',
  }),
  message: Schema.NullOr(Schema.String).annotate({
    description: 'What a person reads of it, and what to do; null where there is nothing to say.',
  }),
  dueAt: Schema.optionalKey(
    Schema.NullOr(Schema.String).annotate({
      description:
        "When it goes, an ISO 8601 time, while its days run; null where it has no date, by its days or by what keeps it. On Nemia's own alone.",
    }),
  ),
  asked: Schema.optionalKey(
    DutyAsked.annotate({
      description:
        "When a program's duty was asked, which asking it is, what its last answer said and whether it is late; absent on Nemia's own and on one not asked.",
    }),
  ),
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
      'Why it is not done: NotDue, its delay runs; NotSettled, something of the run is still to settle; Held, a person holds the run; KeepWorktrees, the server keeps every worktree; Locked, a person locked it; InUse, a process works in it; Unread, it could not be read; Unsaved, it holds work no branch has; RemoveFailed, removing it failed; DutyAsked, its worktree is ready to go and waits for a duty that was asked; DutyOwed, nothing is left on disk and a duty is still not done. Null once done.',
  }),
  at: Schema.NullOr(Schema.String).annotate({
    description: 'Since when it stands so, an ISO 8601 time; null until the daemon has looked at the ended run.',
  }),
  dueAt: Schema.NullOr(Schema.String).annotate({
    description:
      'When the run is due to give back what it holds, an ISO 8601 time, while its delay runs (NotDue); null otherwise, and until the daemon has looked at the ended run.',
  }),
  message: Schema.NullOr(Schema.String).annotate({
    description: 'What a person reads of it, and what to do; null where there is nothing to say.',
  }),
  duties: Schema.Array(TeardownDuty).annotate({
    description: 'What the run gives back, each as it stands; empty for a run that made no worktree and owes no program anything.',
  }),
});
export type RunTeardown = typeof RunTeardown.Type;
