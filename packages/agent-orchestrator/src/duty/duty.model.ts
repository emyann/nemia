/** A duty of a run as its row keeps it (`run_duties`): the Schema its reads decode through, and the types the pure code takes. */
import { Actor, ConditionReason, DUTY_PHASES, WRITTEN_CONDITION_STATUSES } from 'objects';
import { Schema } from 'effect';
import type { DutyMark } from '../../contracts/run-duty.contract.ts';

/** The marks of a duty's machine, as the row holds one. */
export const DUTY_MARKS = ['idle', 'asked', 'failed', 'done'] as const satisfies readonly DutyMark[];

/** The last answer to a duty: its status and words, when, and who gave it. */
const DutyAnswer = Schema.Struct({
  status: Schema.Literals(WRITTEN_CONDITION_STATUSES),
  message: Schema.String,
  reason: Schema.optionalKey(ConditionReason),
  at: Schema.String,
  /** The program that answered, null where a person did. */
  by: Schema.NullOr(Schema.String),
  actor: Schema.optionalKey(Actor),
});
export type DutyAnswer = typeof DutyAnswer.Encoded;

/** One duty of a run: what it froze of the program's declaration at its start, who holds it now, and where it is. */
export const RunDuty = Schema.Struct({
  /** The condition that answers it, which is its name. */
  name: Schema.String,
  phase: Schema.Literals(DUTY_PHASES),
  /** Whether what waits on it waits; a teardown's always is. */
  required: Schema.Boolean,
  /** The program that declares it, the last one that did where none does any more. */
  program: Schema.String,
  /** Whether a program of the factory declared it when it was last looked at. */
  held: Schema.Boolean,
  mark: Schema.Literals(DUTY_MARKS),
  /** How many times it was asked. */
  tries: Schema.Finite,
  /** When it was last asked, in epoch milliseconds; null while it is not. */
  askedAt: Schema.NullOr(Schema.Finite),
  answer: Schema.NullOr(DutyAnswer),
});
export type RunDuty = typeof RunDuty.Encoded;
