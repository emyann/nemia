/**
 * What a person's yes at a gate carries and answers (`RunApprove`, `RunApproved`), with what it shares with the other actions of a run: the
 * answers to a step's questions (`Answers`) and a take-back's mark (`TakenBack`). Schemas alone.
 */
import { Schema } from 'effect';
import { Decided } from './decided.ts';
import { Actor } from './token.ts';
import { GATE_FILE_ANSWERS } from './words.ts';

const Strings = Schema.Array(Schema.String);

/** What each key of an answer is matched against, for a caller that reads the schema alone. */
const ANSWER_KEYS =
  "question is the question's title, word for word; chose the labels of the options chosen, never their letters, several only where " +
  'the question takes several (multiple); own your own words, beside a choice or instead of one; none true where none of its ' +
  'options fits, with chose empty and own, if given, saying why.';

/**
 * A person's answers to the questions a step's closeout asks: the question, the options chosen, their own words, and whether none of its
 * options fits (`none`), the way out every question offers, which no agent writes. Its description says
 * what each key is matched against, for a caller that reads the schema alone (the MCP port's tools): the questions as the run's decision
 * lists them (`Decidable`'s `questions`, decide.ts).
 */
export const Answers = Schema.Array(
  Schema.Struct({
    question: Schema.String.annotate({ description: "The question's title, word for word, as the run's decision lists it." }),
    chose: Strings.annotate({
      description: 'The labels of the options chosen, never their letters; several only where the question takes several.',
    }),
    own: Schema.optionalKey(Schema.String.annotate({ description: "The person's own words, beside a choice or instead of one." })),
    none: Schema.optionalKey(
      Schema.Boolean.annotate({ description: "True where none of the question's options fits: chose stays empty, own may say why." }),
    ),
  }),
).annotate({
  description: `One answer to each question the step asks now, as the run's decision lists them under questions (GET /api/runs/:runId/decision): ${ANSWER_KEYS}`,
});

/** The answers an approval holds, as its gate serves them (`StepGate.approval.answers`): `Answers` once given, one a question asked. */
export const GateAnswers = Schema.Array(
  Schema.Struct({
    question: Schema.String.annotate({ description: "The question's title, as the step asked it." }),
    chose: Strings.annotate({ description: 'The labels of the options the person chose; empty where they chose none.' }),
    own: Schema.optionalKey(Schema.String.annotate({ description: "The person's own words; absent where they gave none." })),
    none: Schema.optionalKey(
      Schema.Boolean.annotate({ description: "True where the person said that none of the question's options fits; absent otherwise." }),
    ),
  }),
).annotate({
  identifier: 'GateAnswers',
  description:
    "The person's answers to the questions the step asked at its gate, in the order asked; absent where the approval answered none, and on one given before answers were kept.",
});
export type GateAnswers = typeof GateAnswers.Type;

/** When and by whom a person took an ask back (`--off`): it is set aside under the run's asks' done/, never deleted. */
export const TakenBack = Schema.Struct({
  at: Schema.String.annotate({ description: 'When the ask was taken back.' }),
  actor: Schema.optionalKey(Actor),
});

/** The changes an approval answers by name, each by its applying node and its name in that node's list. */
const ChangesNamed = Schema.Array(
  Schema.Struct({
    node: Schema.String.annotate({ description: 'The applying node whose list holds the item.' }),
    name: Schema.String.annotate({ description: "The item's name in that list." }),
  }),
).annotate({
  description:
    'The changes the person names at the gate, each by its applying node and its name in that list; each one named is listed behind the gate.',
});

/**
 * An approval of a step at its gate, as `nemia approve` makes one: the words with it, the answers to its questions, the caps it sets, the
 * changes it declines, and whose decision it was, as the person says (`decided`). Or,
 * with `off: true` and none of those, the approval of a step that stands approved while nothing it approved has been filed, taken back
 * (`nemia approve <run> <step> --off`).
 */
export const RunApprove = Schema.Struct({
  off: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        'Takes back the approval of a step that stands approved while nothing it approved has been filed (--off), with none of the keys below.',
    }),
  ),
  message: Schema.optionalKey(
    Schema.String.annotate({ description: 'The words given with the approval, which the steps after it are told.' }),
  ),
  answers: Schema.optionalKey(
    Answers.annotate({
      description: `One answer to each question the step asks now, without which its approval is refused, whatever its message says: no option is taken for you, not even the recommended one. The run's decision lists them under questions (GET /api/runs/:runId/decision): ${ANSWER_KEYS}`,
    }),
  ),
  budgets: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        step: Schema.String.annotate({ description: 'The step the cap is set on.' }),
        usd: Schema.Finite.annotate({ description: "The step's cap, in dollars." }),
      }),
    ).annotate({
      description: 'The caps the approval sets on the steps after it, each a step and its dollars.',
    }),
  ),
  declined: Schema.optionalKey(
    ChangesNamed.annotate({
      description: 'The changes the person declines at the gate; every change not named stands as a yes, but one that widens access.',
    }),
  ),
  accepted: Schema.optionalKey(
    ChangesNamed.annotate({
      description:
        'The changes that widen access the person accepts at the gate; one that widens access stands unanswered until accepted or declined.',
    }),
  ),
  files: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        path: Schema.String.annotate({ description: "The file's path, as the gate lists it." }),
        answer: Schema.Literals(GATE_FILE_ANSWERS).annotate({ description: 'Whether the file is accepted or declined.' }),
        content: Schema.optionalKey(
          Schema.NullOr(Schema.String).annotate({
            description: 'The content the answer is for, as the gate listed it; the answer is refused where the file has another now.',
          }),
        ),
        message: Schema.optionalKey(
          Schema.String.annotate({ description: 'What is wrong with a declined file; the message of the whole answer where absent.' }),
        ),
      }),
    ).annotate({
      description:
        'The answers of a gate that lists files, one a file. None is a yes to all it asks about; only declines is a yes to the rest; with one accept, every file asked about is answered. A file it only shows as not accepted (unasked) may be declined and never accepted, until the step after the gate is done. Any decline sends the work back, and nothing is approved.',
    }),
  ),
  decided: Schema.optionalKey(Decided),
}).annotate({ identifier: 'RunApprove' });
export type RunApprove = typeof RunApprove.Type;

/**
 * What an approval answers: the step, the try approved, when, the words, and the approval's file; and, as `nemia approve` prints it,
 * whether it ended a loop out of rounds (`loop`), what the next tick files because of it (`next`), and each cap it set (`caps`), above
 * the step's own budget in the workflow or not. Of an approval taken back (`off`), the approval as it was given, its file where it was
 * set aside in the run's `done/`, and when and by whom it was taken back (`takenBack`). Of answers that declined a file, nothing approved:
 * the step and try the work was sent back to (`sentBack`).
 */
export const RunApproved = Schema.Struct({
  step: Schema.String.annotate({ description: 'The step approved.' }),
  try: Schema.Finite.annotate({ description: 'The try approved.' }),
  at: Schema.String.annotate({ description: 'When it was approved.' }),
  message: Schema.NullOr(Schema.String).annotate({ description: 'The words given with it; null for none.' }),
  file: Schema.String.annotate({
    description:
      "The approval's name in its run, runs/<id>/asks/<name>; of one taken back, its name among the run's spent asks, runs/<id>/asks/done/<name>.",
  }),
  actor: Schema.optionalKey(Actor),
  decided: Schema.optionalKey(Decided),
  sentBack: Schema.optionalKey(
    Schema.Struct({
      step: Schema.String.annotate({ description: 'The step that works again.' }),
      try: Schema.Finite.annotate({ description: 'The try of it the next tick files.' }),
    }).annotate({ description: 'Where a declined file sent the work back to; absent where the step was approved.' }),
  ),
  loop: Schema.optionalKey(Schema.Boolean.annotate({ description: 'Whether it ended a loop out of rounds.' })),
  next: Schema.optionalKey(
    Schema.Literals(['step', 'waiting', 'nothing']).annotate({
      description: 'What the next tick files because of it: a step, nothing yet while it waits, or nothing.',
    }),
  ),
  notAccepted: Schema.optionalKey(
    Schema.Finite.annotate({
      description: 'How many files the gate showed and did not ask about, which go on as not accepted; absent where there is none.',
    }),
  ),
  caps: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        step: Schema.String.annotate({ description: 'The step the cap was set on.' }),
        usd: Schema.Finite.annotate({ description: "The step's cap, in dollars." }),
        above: Schema.Boolean.annotate({ description: "Whether the cap is above the step's own budget in the workflow." }),
        workflow: Schema.NullOr(Schema.Finite).annotate({
          description: "The step's own budget in the workflow, in dollars; null where it has none.",
        }),
      }),
    ).annotate({
      description:
        "Each cap it set: the step, its dollars, and whether that is above the step's own budget in the workflow (null where it has none).",
    }),
  ),
  declined: Schema.optionalKey(
    ChangesNamed.annotate({
      description: 'The changes the person declines at the gate; every change not named stands as a yes, but one that widens access.',
    }),
  ),
  accepted: Schema.optionalKey(
    ChangesNamed.annotate({
      description:
        'The changes that widen access the person accepts at the gate; one that widens access stands unanswered until accepted or declined.',
    }),
  ),
  unanswered: Schema.optionalKey(
    Strings.annotate({
      description:
        'The titles of the questions the step asks that were left without an answer, where its loop was ended or its work sent back; absent where none was, and an approval of a gate never leaves one.',
    }),
  ),
  hold: Schema.optionalKey(
    Schema.Struct({
      runs: Strings.annotate({ description: 'The runs it waits for, each until it succeeds.' }),
      cards: Strings.annotate({ description: 'The cards it waits for, each until its work succeeds.' }),
    }).annotate({
      description:
        'The hold the approval put on the run, until every wait the step asks is met: nemia hold <run> --off lifts it by hand; absent where it put none.',
    }),
  ),
  takenBack: Schema.optionalKey(
    TakenBack.annotate({
      description: "When and by whom the approval, or a loop's acceptance, was taken back (--off); absent for one given.",
    }),
  ),
  stray: Schema.optionalKey(
    Schema.Literal(true).annotate({
      description: "Of a take-back, true where what was set aside at the gate's key read as no approval: a stray record, kept as it was.",
    }),
  ),
}).annotate({ identifier: 'RunApproved' });
export type RunApproved = typeof RunApproved.Type;
