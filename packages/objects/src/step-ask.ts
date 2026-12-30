/**
 * What a step asks of the person around its gate, beside the approval (`run.ts`, `decide.ts`): each wait on other work and each thing
 * only a person can do, and how many of them are open, as counts and in words.
 */
import { Schema } from 'effect';
import { Actor } from './token.ts';
import { RUN_STATUSES, STEP_ASK_KINDS, STEP_ASK_STATES, STEP_ASK_TARGETS } from './words.ts';

const NullString = Schema.NullOr(Schema.String);
const Strings = Schema.mutable(Schema.Array(Schema.String));

/** Where what a wait is on stands (`StepAsk`'s `on`): a run, or a card by the run its work stands at. */
const StepAskOn = Schema.Struct({
  kind: Schema.Literals(STEP_ASK_TARGETS).annotate({ description: 'Whether it waits on a run or on a card.' }),
  name: Schema.String.annotate({ description: "The run's id, or the card's name." }),
  run: NullString.annotate({
    description: "The run waited on, or the one the card's work stands at; null where no run was started from it.",
  }),
  title: NullString.annotate({
    description: "The first line of the run's brief or of the card, for a person to read; null where unknown.",
  }),
  status: Schema.NullOr(Schema.Literals(RUN_STATUSES)).annotate({
    description: 'The run in one word, as nemia get runs says it; null where there is none to say.',
  }),
  step: NullString.annotate({ description: 'The step of that run at work now; null where none is, and where the read is a list.' }),
  costUsd: Schema.NullOr(Schema.Finite).annotate({
    description: 'What that run has cost so far, in dollars; null where none was measured, and where the read is a list.',
  }),
  needsYou: Schema.Boolean.annotate({
    description: 'Whether it waits on a person: the run asks one, or never succeeds without one.',
  }),
  never: Schema.Boolean.annotate({
    description: 'Whether its work cannot succeed without a person: it failed, was cancelled, or is no longer in the store.',
  }),
  message: Schema.String.annotate({ description: 'Where it stands, in words, with why it is never met on its own where it is not.' }),
});

/**
 * One thing a step asks of the person around its gate (`stepAsksServed`, served.verb.ts): a wait on other work, or a thing only a person
 * can do outside Nemia. It never blocks the approval.
 */
export const StepAsk = Schema.Struct({
  name: Schema.String.annotate({ description: "The ask's name, unique among the step's asks." }),
  field: Schema.String.annotate({ description: "The field of the step's closeout that asks it." }),
  kind: Schema.Literals(STEP_ASK_KINDS).annotate({
    description: 'What is asked: wait, on a run or a card to succeed; or do, a thing only a person can do outside Nemia.',
  }),
  words: Schema.String.annotate({ description: 'What is asked, in one line.' }),
  why: Schema.String.annotate({ description: 'Why the step asks it, in its own words.' }),
  state: Schema.Literals(STEP_ASK_STATES).annotate({ description: 'Whether it is still open or met.' }),
  metAt: NullString.annotate({
    description:
      'When it was met, an ISO 8601 time: the tick, the release, or the end of the run that succeeded; null while it is open, and where that run was pruned.',
  }),
  metBy: Schema.NullOr(Actor).annotate({
    description: 'Who met it: who ticked the thing to do, or released the run waited on; null while it is open, and where nobody is named.',
  }),
  on: Schema.NullOr(StepAskOn).annotate({ description: 'What a wait is on and where it stands; null for a thing to do.' }),
  before: Strings.annotate({
    description:
      "The steps the gate's approval holds first while a wait is open, by name; empty where it would hold none, and for a thing to do.",
  }),
  holds: Schema.Boolean.annotate({ description: "Whether the step's approval holds the run until it is met, and it is not met yet." }),
  command: NullString.annotate({ description: 'The command that meets it by hand; null once it is met, and where none does.' }),
}).annotate({
  identifier: 'StepAsk',
  description: 'One thing a step asks of the person around its gate: a wait on a run or a card, or a thing to do outside Nemia.',
});
export type StepAsk = typeof StepAsk.Type;

/** What a step at its gate asks besides a yes, as counts (`RunStatus.asking`), which `askingWords` says. */
export const StepAsking = Schema.Struct({
  step: Schema.String.annotate({ description: 'The step at its gate.' }),
  waits: Schema.Finite.annotate({ description: 'How many waits it asks are still open.' }),
  toDo: Schema.Finite.annotate({ description: 'How many things to do it asks are still open.' }),
  toFile: Schema.Finite.annotate({ description: 'How many changes its approval carries out, those not declined.' }),
});
export type StepAsking = typeof StepAsking.Type;

/**
 * What a gate's waiting line says besides the approval, only the counts that are not zero: `1 wait, 1 to do, 2 to file`; empty for none.
 * Shared by the package's list and the board, so both say it alike.
 * @param asking The counts of the step at its gate.
 */
export const askingWords = (asking: Omit<StepAsking, 'step'>) =>
  [
    asking.waits ? `${asking.waits} wait${asking.waits === 1 ? '' : 's'}` : '',
    asking.toDo ? `${asking.toDo} to do` : '',
    asking.toFile ? `${asking.toFile} to file` : '',
  ]
    .filter(Boolean)
    .join(', ');
