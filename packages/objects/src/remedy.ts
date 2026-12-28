/**
 * What a thing that blocks answers, whatever it is: a stable reason, a message that says only what went wrong, and the ways out of it, the
 * recommended one first (`Blocker`). A way out is a remedy: a short name with the commands to run in order, or, where no command is the
 * fix, a hint in words with a link where one exists. A command is said as an act: its name in the commands table and its arguments, each a
 * value, a choice from listed values, or an open one the person fills. Whoever writes a remedy writes no more (`Remedy`); as it is served
 * each act carries the line and the tool call worked out from it (`act.ts`), so nobody writes those beside it. Plain Schemas of JSON,
 * naming no factory, program or check. A refusal answers the same ways out (`RefusalRemedy`), each of which may end with the refused call
 * made again (`Again`): what changes in it, since only whoever made the call holds the rest. A setup's own way out is another thing:
 * `ReadinessFix` (`readiness.ts`).
 */
import { Option, Schema } from 'effect';
import { CONDITION_LINK_FORM, ConditionReason } from './condition-form.ts';
import { CHECK_BLOCKS } from './words.ts';

/** An array as the package's types hold one, mutable, so a page built off the object keeps their types. */
const List = <S extends Schema.Top>(item: S) => Schema.mutable(Schema.Array(item));

/** That a list holds something: a remedy with no command, or a choice of nothing, is no way out. */
const HOLDS_ONE = Schema.isMinLength(1);

/** The form of a remedy's name: one line of 1 to 60 characters, no space at either end, so it is drawn whole. */
const NAME_FORM = /^\S(?:.{0,58}\S)?$/;

/** The form of an open argument's word: one line of 1 to 60 characters with no angle bracket, since a line says it between two. */
const OPEN_FORM = /^[^<>\s](?:[^<>\n\r]{0,58}[^<>\s])?$/;

/** What an argument of an act may be: a text, an amount, a switch, or texts where the command takes several. */
const ActValue = Schema.Union([Schema.String, Schema.Finite, Schema.Boolean, List(Schema.String)]);
export type ActValue = typeof ActValue.Type;

/** One of the values an argument is chosen from. */
const ActChoice = Schema.Union([Schema.String, Schema.Finite]);

/** The values an argument is chosen from, one at least. */
const choices = List(ActChoice)
  .annotate({ description: 'The values the person picks one of; of an argument that takes several, each is one of them.' })
  .check(HOLDS_ONE);

/** The word that names an open argument. */
const openWord = Schema.String.annotate({
  description: 'What the person fills in, named in a few words, such as message; a line says it between angle brackets.',
}).check(Schema.isPattern(OPEN_FORM, { message: 'An open argument is named by one line of at most 60 characters, with no < or >.' }));

/** The form of what is written ahead of an argument to give: one line of 1 to 200 characters with no angle bracket. */
const BEFORE_FORM = /^[^<>\n\r]{1,200}$/;

/** What is written ahead of what the person picks or fills in. */
const beforeWord = Schema.String.annotate({
  description:
    'What is written already ahead of what the person picks or fills in, such as region=, so they give the rest alone; absent where nothing is.',
}).check(
  Schema.isPattern(BEFORE_FORM, {
    message: 'What comes before an argument to give is one line of at most 200 characters, with no < or >.',
  }),
);

/** An argument of an act: a value, a choice or an open one, and never two of them. */
export const ActArgument = Schema.Union(
  [
    Schema.Struct({ value: ActValue.annotate({ description: 'The value itself: a text, an amount, true for a switch, or texts.' }) }),
    Schema.Struct({ choice: choices, before: Schema.optionalKey(beforeWord) }),
    Schema.Struct({ open: openWord, before: Schema.optionalKey(beforeWord) }),
  ],
  { mode: 'oneOf' },
).annotate({
  identifier: 'ActArgument',
  description: "An argument of a remedy's command: its value, the values it is chosen from, or the word for what the person fills in.",
});
export type ActArgument = typeof ActArgument.Type;

/** The fields of an act as it is written. */
const ACT = {
  command: Schema.String.annotate({ description: 'The command, by its name in the commands table, such as retry or inbox add.' }),
  args: Schema.Record(Schema.String, ActArgument).annotate({
    description: "Its arguments, by the command's own keys, such as runId and step.",
  }),
};

/** One command of a remedy, with its arguments, as it is written and kept. */
export const Act = Schema.Struct(ACT).annotate({
  identifier: 'Act',
  description: 'One command of a remedy with its arguments; its line, its tool call and its request are worked out from it, never written.',
});
export type Act = typeof Act.Type;

/** The name of a remedy, on both its shapes. */
const remedyName = Schema.String.annotate({
  description: 'What it does, in one short line of at most 60 characters, such as Check again.',
}).check(Schema.isPattern(NAME_FORM, { message: 'A remedy is named by one line of 1 to 60 characters, with no space at either end.' }));

/** A remedy in words, for a way out that is no command. */
const HINT = Schema.Struct({
  name: remedyName,
  hint: Schema.String.annotate({ description: 'What to do, in words, where no command is the fix.' }).check(Schema.isMinLength(1)),
  link: Schema.optionalKey(
    Schema.String.annotate({ description: 'The web address where it is done, http or https; absent where there is none.' }).check(
      Schema.isPattern(CONDITION_LINK_FORM, { message: 'A link is a web address, http or https, of at most 2048 characters.' }),
    ),
  ),
});

/** A way out of a blocker as it is written: commands to run in order, or a hint in words, and never both. */
export const Remedy = Schema.Union(
  [
    Schema.Struct({
      name: remedyName,
      acts: List(Act).annotate({ description: 'The commands to run, in order; one at least.' }).check(HOLDS_ONE),
    }),
    HINT,
  ],
  { mode: 'oneOf' },
).annotate({
  identifier: 'Remedy',
  description:
    'A way out of what blocks: a short name with the commands to run in order, or with a hint in words where no command is the fix.',
});
export type Remedy = typeof Remedy.Type;

/**
 * The ways out a writer gives, the recommended one first: one at least where it gives any.
 * @param description What they are where they stand, said before the check, since the document drops one said after it.
 */
export const remediesSaid = (description: string) => List(Remedy).annotate({ description }).check(HOLDS_ONE);

/** The ways out a writer gives, the recommended one first. */
export const Remedies = remediesSaid('The ways out of what blocks, the recommended one first.');

/** The ways out a command line gives as JSON. */
const RemediesText = Schema.fromJsonString(Remedies);

/**
 * The remedies `text` says as JSON, or undefined where it is no JSON or not of their shape.
 * @param text The JSON as typed.
 */
export const remediesTyped = (text: string) => Option.getOrUndefined(Schema.decodeUnknownOption(RemediesText)(text));

/** A key of a tool call the person fills before it is made. */
const ActFill = Schema.Struct({
  key: Schema.String.annotate({ description: 'The key of the arguments to give.' }),
  choice: Schema.optionalKey(
    List(ActChoice).annotate({ description: 'The values it is one of; absent where the person writes it in their own words.' }),
  ),
  open: Schema.optionalKey(
    Schema.String.annotate({ description: 'What to write there, named in a few words; absent where it is a choice.' }),
  ),
  before: Schema.optionalKey(beforeWord),
  item: Schema.Boolean.annotate({ description: 'Whether the key takes a list, what is filled in being one item of it.' }),
});

/** The tool of the MCP port that does an act, with its arguments. */
export const ActCall = Schema.Struct({
  tool: Schema.String.annotate({ description: 'The name of the tool.' }),
  arguments: Schema.Record(Schema.String, ActValue).annotate({
    description: 'The arguments to call it with, by key, those to fill in left out.',
  }),
  fill: List(ActFill).annotate({
    description: 'The keys still to give, each with what it is chosen from or named by; empty where none is.',
  }),
}).annotate({ identifier: 'ActCall', description: 'The MCP tool that does a command, with its arguments.' });
export type ActCall = typeof ActCall.Type;

/** An act as it is served: as it was written, with its line and its tool call. */
export const ServedAct = Schema.Struct({
  ...ACT,
  line: Schema.String.annotate({
    description: 'The command line, quoted for a shell; a choice reads <a|b> and what the person fills in <word>, each quoted.',
  }),
  call: Schema.NullOr(ActCall).annotate({
    description: 'The MCP tool that does it, with its arguments; null where no tool takes what it gives, so it is typed.',
  }),
}).annotate({ identifier: 'ServedAct', description: 'One command of a remedy, with its line and its tool call.' });
export type ServedAct = typeof ServedAct.Type;

/** A way out of a blocker as it is served. */
export const ServedRemedy = Schema.Union(
  [Schema.Struct({ name: remedyName, acts: List(ServedAct).annotate({ description: 'The commands to run, in order.' }) }), HINT],
  { mode: 'oneOf' },
).annotate({
  identifier: 'ServedRemedy',
  description:
    'A way out of what blocks: a short name with the commands to run in order, or with a hint in words where no command is the fix.',
});
export type ServedRemedy = typeof ServedRemedy.Type;

/**
 * Why a step stops on a person for itself, by the reason it stands in (`STEP_REASONS`): a call it was refused, no closeout, a session that
 * failed or was stopped, its budget, or its rounds. A failed check blocks by `CHECK_BLOCKS`,
 * one from before a step's question too; an approval and an answer block nothing.
 */
export const STEP_BLOCKS = ['Denied', 'Unsigned', 'Failed', 'Stopped', 'OverBudget', 'BudgetExhausted', 'AwaitingRound'] as const;

/** One of `STEP_BLOCKS`. */
export type StepBlock = (typeof STEP_BLOCKS)[number];

/**
 * Why a run waits on another that never succeeds without a person, or a join on such a part of its split: it failed, it was called off, or
 * the store has no such run or card.
 */
export const WAIT_BLOCKS = ['RunFailed', 'RunCancelled', 'RunMissing'] as const;

/** One of `WAIT_BLOCKS`. */
export type WaitBlock = (typeof WAIT_BLOCKS)[number];

/** How a refused call is made again, by whoever made it. */
export const Again = Schema.Struct({
  command: Schema.String.annotate({ description: 'The command that was refused, by its name in the commands table.' }),
  args: Schema.Record(Schema.String, ActArgument).annotate({
    description: 'The arguments to change, by the keys of the command; everything else is given as it was. Empty: call it again as it was.',
  }),
  was: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.String).annotate({
      description:
        'For an argument given several times, the item of it that was refused and is replaced, by the same key; a key absent here is set, or added to.',
    }),
  ),
  line: Schema.String.annotate({
    description: 'The command line for whoever does not hold the refused call: what it still needs is between angle brackets, quoted.',
  }),
}).annotate({
  identifier: 'Again',
  description: 'The refused call made again, by whoever made it: the arguments that change, everything else as it was given.',
});
export type Again = typeof Again.Type;

/** A way out of a refusal as it is served: a remedy that may end with the refused call made again. */
export const RefusalRemedy = Schema.Union(
  [
    Schema.Struct({
      name: remedyName,
      acts: List(ServedAct).annotate({ description: 'The commands to run first, in order; empty where the call is only made again.' }),
      again: Schema.optionalKey(Again),
    }),
    HINT,
  ],
  { mode: 'oneOf' },
).annotate({
  identifier: 'RefusalRemedy',
  description:
    'A way out of a refusal: a short name with the commands to run in order, then the refused call made again where that is due; or a hint in words.',
});
export type RefusalRemedy = typeof RefusalRemedy.Type;

/** A way out of a refusal as a verb says it, before it is judged: `refusalRemedies` (`again.ts`) serves it. */
export type RefusalFix =
  | { readonly name: string; readonly acts?: readonly Act[]; readonly again?: Omit<Again, 'line'> }
  | { readonly name: string; readonly hint: string; readonly link?: string };

/** What a thing that blocks answers. */
export const Blocker = Schema.Struct({
  reason: Schema.Union([Schema.Literals([...CHECK_BLOCKS, ...STEP_BLOCKS, ...WAIT_BLOCKS]), ConditionReason]).annotate({
    description:
      "Why it blocks, as a stable code. Of a check, the writer's own where it gave one, else CheckFailed, CheckUnfinished (it did not finish, so it judged nothing), MachineOutOfMemory or CheckOutOfMemory (its own limit). Of a step's own stop, the reason the step stands in, such as Denied or OverBudget. Of a wait on another run, or of a join's stopped part, RunFailed, RunCancelled or RunMissing.",
  }),
  message: Schema.String.annotate({ description: 'What went wrong, in words; never what to do, which the remedies say.' }),
  remedies: List(ServedRemedy).annotate({ description: 'The ways out, the recommended one first; empty where none is known.' }),
  pressable: Schema.Boolean.annotate({
    description:
      'Whether the remedies can be acted on now: a wait can, and a step whose current try waits on a person. False says they are the record of what was offered.',
  }),
}).annotate({
  identifier: 'Blocker',
  description: 'What blocks a step or a run: a stable reason, what went wrong, and the ways out of it; absent where nothing blocks.',
});
export type Blocker = typeof Blocker.Type;
