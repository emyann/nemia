/**
 * What a run's step is made of beside its codes (`run.ts`): the check and its verdict, the attempts and the release a session ran on,
 * what a try consumed and what sessions cost, the tries on the clock, what the engine filed a try with, the files a step holds, its gate
 * with the budgets it proposes, the words said to it and its cap. Cut from `run.ts`, whose `RunStepStatus` and `RunStatus` hold them.
 */
import { Schema } from 'effect';
import { Actor } from './token.ts';
import { RoleSubject } from './role.ts';
import { ChatSpeaker } from './nemia.ts';
import {
  RUN_STATUSES,
  ACCESS_CHANGES,
  CHANGE_ACTIONS,
  CHANGE_KINDS,
  CHANGE_VERBS,
  PROPOSABLE_KINDS,
  ARTIFACT_KINDS,
  ATTEMPT_ENDS,
  BEFORE_FROM,
  BY_HAND_REASONS,
  CHECK_RESULTS,
  CHECK_UNBLOCKS,
  ENGINE_OUTCOMES,
  GATE_BUDGETS_FROM,
  GATE_FILE_CHANGES,
  OOM_KILLED_BY,
  OUTPUT_STREAMS,
  PEAK_MARKS,
  RUNS_IN_BY,
  SAID_AFTER,
  SKILL_HELD_IN,
  SKILL_LOADED_BY,
  SPAN_AT,
  STEP_ASK_KINDS,
  STEP_ASK_STATES,
  STEP_ASK_TARGETS,
  WRITTEN_CONDITION_STATUSES,
} from './words.ts';

/** An array as the package's types hold one, mutable, so a page built off the object keeps their types. */
const List = <S extends Schema.Top>(item: S) => Schema.mutable(Schema.Array(item));
const Strings = List(Schema.String);
const NullString = Schema.NullOr(Schema.String);
const NullNumber = Schema.NullOr(Schema.Finite);

/** A check's verdict as codes (`CheckVerdict`, check.ts). */
export const CheckVerdict = Schema.Struct({
  result: Schema.Literals(CHECK_RESULTS).annotate({
    description: 'How the check went: passed, failed, unfinished (no verdict on the work), running, or unknown.',
  }),
  exit: NullNumber.annotate({ description: "The check command's exit code; null where it has none." }),
});

/** One task on the clock (`TaskSpan`, timeline.ts). */
const TaskSpanSchema = Schema.Struct({
  taskId: Schema.String.annotate({ description: "The task's id." }),
  at: Schema.Literals(SPAN_AT).annotate({
    description:
      'Where the task stands: unknown to the engine, queued (filed, no attempt yet), starting (a slot taken, not spawned), running, ended, or unspawned (settled before it ever spawned).',
  }),
  filedAt: NullString.annotate({ description: 'When the task was filed, an ISO 8601 time; null where the engine has no filing of it.' }),
  spawnedAt: NullString.annotate({ description: 'When its first attempt was spawned; null before it was.' }),
  endedAt: NullString.annotate({ description: 'When its last attempt ended, once the task settled; null before.' }),
  attempts: Schema.Finite.annotate({ description: 'How many attempts the task made.' }),
  queuedMs: NullNumber.annotate({
    description: 'The milliseconds from its filing to its spawn, the slot wait included; null where it cannot be measured.',
  }),
  ranMs: NullNumber.annotate({ description: 'The milliseconds from its spawn to its end; null where it cannot be measured.' }),
  queued: Schema.String.annotate({ description: 'The time it queued, in words: a duration, or why there is none.' }),
  ran: Schema.String.annotate({ description: 'The time it ran, in words: a duration, or why there is none.' }),
});

const count = (description: string) => Schema.optionalKey(Schema.Finite.annotate({ description }));

/** What a session consumed (`Consumed`, status.ts): each count where it was measured. */
const Consumed = Schema.Struct({
  responses: count('How many responses the model gave; absent where not measured.'),
  toolCalls: count('How many tool calls the session made; absent where not measured.'),
  inputTokens: count('The input tokens the session read; absent where not measured.'),
  outputTokens: count('The output tokens the session wrote; absent where not measured.'),
  costUsd: count("What the session cost in dollars, the harness's own figure; absent where not measured."),
  apiMs: count('The milliseconds spent waiting on the model; absent where not measured.'),
  toolMs: count('The milliseconds spent running tools; absent where not measured.'),
  cacheReadTokens: count('The input tokens read from the cache; absent where not measured.'),
  cacheWriteTokens: count('The input tokens written to the cache; absent where not measured.'),
  uncachedTokens: count('The input tokens neither read from the cache nor written to it; absent where not measured.'),
  peakContextTokens: count('The largest context one response read, in tokens; absent where not measured.'),
  firstContextTokens: count(
    "The context an attempt's first response read, in tokens; absent where several attempts have no one first response.",
  ),
  firstCacheWriteTokens: count(
    "What of an attempt's first response's context was written to the cache, in tokens; absent where not measured.",
  ),
  compactions: count('How many times its sessions compacted their conversation; absent where none was seen.'),
  rebuiltCaches: count(
    "How many of its attempts were resumed and wrote their parent's conversation to the cache again; absent where none did.",
  ),
});

export const PeakMark = Schema.NullOr(Schema.Literals(PEAK_MARKS));

/** What a step's try consumed, in `nemia decide`'s words, its peak against its `context:` (`StepUsed`, usage.ts). */
export const StepUsed = Schema.Struct({
  usage: Schema.NullOr(Consumed).annotate({
    description:
      'Each count its sessions consumed where it was measured: responses, tool calls, tokens, cost and time; null where none was.',
  }),
  used: Schema.String.annotate({ description: "What was used, in nemia decide's words." }),
  cost: Schema.String.annotate({ description: "What it cost, in nemia decide's words." }),
  costUsd: NullNumber.annotate({ description: 'What it cost in dollars; null where it was not measured.' }),
  apiMs: NullNumber.annotate({ description: "The milliseconds spent waiting on the model's api; null where not measured." }),
  toolMs: NullNumber.annotate({ description: 'The milliseconds spent in tool calls; null where not measured.' }),
  read: NullString.annotate({ description: 'What its sessions read into their context, in words; null where not measured.' }),
  peak: PeakMark.annotate({
    description:
      "Where its largest context stands against the step's cap: cap or large; null where it stands below both or was not measured.",
  }),
  rebuilt: Schema.Finite.annotate({ description: 'How many times a context was rebuilt.' }),
}).annotate({
  identifier: 'StepUsed',
  description: "What a step's tries consumed, in nemia decide's words: tokens, cost, time, and its peak context.",
});
export type StepUsed = typeof StepUsed.Type;

/** What sessions cost together, each once (`Spent`, judged.verb.ts). */
export const Spent = Schema.Struct({
  usd: Schema.Finite.annotate({ description: 'The dollars the measured sessions cost, each counted once.' }),
  measured: Schema.Finite.annotate({ description: 'How many sessions were measured.' }),
  unmeasured: Schema.Finite.annotate({ description: 'How many sessions were not measured, so their cost is not in usd.' }),
  live: Schema.optionalKey(
    Schema.Struct({
      usd: Schema.Finite.annotate({
        description: 'What the sessions at work have spent so far, in dollars: not in usd, which is measured.',
      }),
      at: Schema.String.annotate({ description: 'When their harness last said so, an ISO 8601 time.' }),
    }).annotate({
      description: 'What the sessions still at work have spent so far, as their harness last said it; absent where none said a figure.',
    }),
  ),
  said: Schema.String.annotate({
    description: "The cost in the package's words: with a live figure, the measured and live together, so far.",
  }),
}).annotate({ identifier: 'Spent' });
export type Spent = typeof Spent.Type;

/** A skill a try's session loaded (`LoadedRow`, skills/loaded.ts), as the run's page and decision list it: the skill, how, and where. */
export const LoadedSkill = Schema.Struct({
  skill: Schema.String.annotate({ description: "The skill's bare name." }),
  by: Schema.Literals(SKILL_LOADED_BY).annotate({
    description: 'How the session loaded it: by the Skill tool, or by reading its SKILL.md by path.',
  }),
  origin: Schema.NullOr(Schema.Literals(SKILL_HELD_IN)).annotate({
    description:
      "Where the skill the session read is held, in the words of the factory's skills page; null where no place of the run holds it.",
  }),
  file: NullString.annotate({ description: 'The SKILL.md the session read, where it read it by path; null for a load by the Skill tool.' }),
}).annotate({ identifier: 'LoadedSkill' });
export type LoadedSkill = typeof LoadedSkill.Type;

/** One try of a step on the clock (`TimelineTry`, timeline.ts), with what its session used in `nemia decide`'s words (null for none). */
export const TimelineTry = Schema.Struct({
  try: Schema.Finite.annotate({ description: "The try's number, from 1." }),
  round: Schema.Finite.annotate({ description: "The round of the step's loop it was filed in, from 1." }),
  session: Schema.NullOr(TaskSpanSchema).annotate({
    description: "Its session's task on the clock; null on a try a recheck reached, which ran no session of its own.",
  }),
  sessionOf: NullNumber.annotate({
    description: 'The number of the try whose session this try is, on a try that shares one; null on a try that owns its session.',
  }),
  said: NullString.annotate({
    description:
      "The sentence of a try that ran no session of its own, in the package's words: that it answered try N's session, how long the step waited for the answer where it asked one and how long the turn ran, or that a recheck reached it; null on a try that owns its session.",
  }),
  check: Schema.NullOr(TaskSpanSchema).annotate({
    description: "Its check's task on the clock; null for a try whose check was never filed.",
  }),
  used: Schema.NullOr(StepUsed).annotate({ description: "What its session used, in nemia decide's words; null for none." }),
  skills: Schema.NullOr(List(LoadedSkill)).annotate({
    description:
      'The skills its session loaded, one row each; empty where it loaded none, and null where its session did not say or it ran none of its own.',
  }),
  turn: Schema.optionalKey(
    Schema.Struct({
      asked: Schema.Boolean.annotate({
        description:
          "Whether the turn before signed off blocked, so that this one is a person's answer to it; false for work sent back from a gate.",
      }),
      heldFrom: NullString.annotate({ description: "When the turn before it ended; null where the task's attempts do not say." }),
      spawnedAt: NullString.annotate({
        description: "When this turn's first attempt was spawned; null where the task's attempts do not say.",
      }),
      endedAt: NullString.annotate({ description: "When this turn's last attempt ended; null where the task's attempts do not say." }),
    }).annotate({
      description: "The turn of an earlier try's session this try ran, where it answered it; absent on a try that owns its session.",
    }),
  ),
});

/**
 * The time of several tasks together (`TimelineTotal`, timeline.ts): a round of a loop, or the whole run's, and what the sessions it counts
 * cost (null until a cost was measured or a session at work said what it has spent).
 */
export const TimelineTotal = Schema.Struct({
  loop: NullString.annotate({ description: "The looping step whose loop this is a round of; null for the run's total." }),
  round: NullNumber.annotate({ description: "The round of that loop; null for the run's total." }),
  tasks: Schema.Finite.annotate({ description: 'How many sessions and checks it counts.' }),
  inFlight: Schema.Finite.annotate({ description: 'How many of them have not ended.' }),
  queuedMs: Schema.Finite.annotate({ description: 'The milliseconds its tasks queued, summed over those whose queue time is known.' }),
  ranMs: Schema.Finite.annotate({
    description: 'The milliseconds its tasks ran, summed over those that ended; more than the wall time for a fan-out.',
  }),
  wallMs: NullNumber.annotate({
    description: 'The milliseconds from the first filing to the last end; null while a task is in flight or a filing is not known.',
  }),
  queued: Schema.String.annotate({ description: 'The queue time in words, saying what it leaves out.' }),
  ran: Schema.String.annotate({ description: 'The run time in words, saying what it leaves out.' }),
  wall: Schema.String.annotate({ description: 'The wall time in words, saying what it leaves out.' }),
  cost: Schema.NullOr(Spent).annotate({
    description: 'What the sessions it counts cost; null until a cost was measured or a session at work said what it has spent.',
  }),
});

/**
 * A stream as a person reads it — a check's, a step's session output: its last lines, and whether there were more (`StepLog`,
 * checks.verb.ts).
 */
export const StepLog = Schema.Struct({
  lines: Strings.annotate({ description: 'Its last lines.' }),
  truncated: Schema.Boolean.annotate({ description: 'Whether there were more lines than these.' }),
});
export type StepLog = typeof StepLog.Type;

/**
 * The form of a condition's reason, one statement of it: CamelCase from a capital, letters and digits, 1 to 1024 characters. It has no
 * `u` flag on purpose: Effect writes a pattern into the document only for one that has it, and a client importing the document back
 * refuses a pattern.
 */
export const CONDITION_REASON_FORM = /^[A-Z][A-Za-z0-9]{0,1023}$/;

/**
 * A condition's reason: a short CamelCase code, the writer's own, as a Kubernetes condition's is. Nemia checks its form and never its
 * vocabulary. A brand, and no closed union, since the words are the writer's: the closed-state rule asks that no door say a kind as a
 * string, and a brand leaves the document as plain as a string.
 */
export const ConditionReason = Schema.String.annotate({
  description: "A short CamelCase code the condition's writer gives beside its message, such as Queued; its words are the writer's own.",
}).pipe(
  Schema.check(
    Schema.isPattern(CONDITION_REASON_FORM, {
      message: 'A reason is a CamelCase code that starts with a capital, letters and digits only, up to 1024 characters: --reason Queued.',
    }),
  ),
  Schema.brand('ConditionReason'),
);
export type ConditionReason = typeof ConditionReason.Type;

/** Whether a value is a `ConditionReason`: a string of its form. @param value What is asked. */
export const isConditionReason = Schema.is(ConditionReason);

/** The form of a condition's subject, one statement of it: one line of 1 to 64 characters, no space at either end, so it is drawn whole. */
export const CONDITION_SUBJECT_FORM = /^\S(?:.{0,62}\S)?$/;

/** The form of a condition's link, one statement of it: a web address, http or https, of at most 2048 characters and no white space. */
export const CONDITION_LINK_FORM = /^(?=.{1,2048}$)https?:\/\/\S+$/;

/** Whether a text is a condition's subject (`CONDITION_SUBJECT_FORM`). @param text What is asked. */
export const isConditionSubject = (text: string) => CONDITION_SUBJECT_FORM.test(text);

/** Whether a text is a condition's link (`CONDITION_LINK_FORM`), so none that runs is one. @param text What is asked. */
export const isConditionLink = (text: string) => CONDITION_LINK_FORM.test(text);

/** The command that writes a condition by hand, offered where nothing else will write it (`conditionByHand`, condition.ts). */
export const ConditionByHand = Schema.Struct({
  reason: Schema.Literals(BY_HAND_REASONS).annotate({
    description:
      'Why it is offered: Absent (no program of the factory writes the condition), Down (its program is down), Pending (its program has not started) or Overdue (it has stood Unknown for an hour or longer).',
  }),
  program: NullString.annotate({ description: 'The program that writes the condition; null where none does, or where it was not read.' }),
  message: Schema.String.annotate({ description: 'What is wrong and what mends it, in words.' }),
  command: Schema.String.annotate({ description: 'The command that writes the condition True by hand.' }),
}).annotate({
  identifier: 'ConditionByHand',
  description:
    'The command that writes the condition by hand, and why it is offered; present only while the condition is not decided and its program does not run, or its hour is past.',
});
export type ConditionByHand = typeof ConditionByHand.Type;

/**
 * Why a condition is offered to be written by hand, in a few words: `<program> is down`. Shared by the command line and the board, so both
 * say it alike.
 */
export const byHandWords = ({ reason, program }: Pick<ConditionByHand, 'reason' | 'program'>) =>
  ({
    Absent: 'no program writes it',
    Down: `${program ?? 'its program'} is down`,
    Pending: `${program ?? 'its program'} is not started`,
    Overdue: 'waiting over an hour',
  })[reason];

/**
 * The condition a check of a step waits on, as it stands for the try the step is on: its name, the try, what was written for that try
 * (`status`, null while nothing was), the writer's words and when. Where it stands is its `reason`, as a Kubernetes condition's is. What it
 * is about, `subject` and `link`, departs from Kubernetes, whose condition has neither: the shape is GitHub's check run (`name`,
 * `details_url`), so a client draws both without reading them out of the message.
 */
export const StepCondition = Schema.Struct({
  name: Schema.String.annotate({ description: "The condition's name, as the check's condition: says it." }),
  try: Schema.Finite.annotate({ description: 'The try of the step the condition speaks of, from 1: the one the step is on.' }),
  status: Schema.NullOr(Schema.Literals(WRITTEN_CONDITION_STATUSES)).annotate({
    description: 'What was written for this try: True, False or Unknown; null while nothing was.',
  }),
  message: NullString.annotate({ description: "The writer's words with it; null while nothing was written." }),
  writtenAt: NullString.annotate({ description: 'When it was last written; null while nothing was.' }),
  lastTransitionTime: NullString.annotate({ description: 'When its status last changed; null while nothing was written.' }),
  reason: Schema.NullOr(ConditionReason).annotate({
    description:
      "The writer's own CamelCase code for where the condition stands, beside its message; null where it gave none, or wrote none.",
  }),
  subject: NullString.annotate({
    description: 'What the condition is about, in one short line, such as #12; null where its writer gave none, or wrote none.',
  }),
  link: NullString.annotate({
    description: 'The web address that opens the subject, http or https; null where its writer gave none, or wrote none.',
  }),
  unblock: Schema.NullOr(Schema.Literals(CHECK_UNBLOCKS)).annotate({
    description:
      "What the writer said unblocks a False: recheck (run the check again), retry (try the step again) or person (a person's own fix first); null where it said none, or wrote none.",
  }),
  byHand: Schema.optionalKey(ConditionByHand),
  by: Schema.optionalKey(Actor),
}).annotate({
  identifier: 'StepCondition',
  description:
    'The condition a check waits on, as it stands for the try the step is on; present on a check that waits on a condition, absent on one that runs a command.',
});
export type StepCondition = typeof StepCondition.Type;

/** A step's check: its command, its task, its verdict and, refused, what it said (`StepCheck`, checks.verb.ts). */
export const StepCheck = Schema.Struct({
  name: Schema.String.annotate({
    description: "The check's name: check for a step's check: line, else its name in the step's checks: list.",
  }),
  command: Schema.String.annotate({
    description:
      "The check's command, as the step's check: line or its checks: entry's run: says it; `condition: <name>` for one that waits on a condition.",
  }),
  started: NullString.annotate({ description: 'When its latest attempt started; null while it has not.' }),
  ended: NullString.annotate({ description: 'When its latest attempt ended; null while it has not.' }),
  taskId: NullString.annotate({ description: "The check's task; null while none was filed." }),
  verdict: Schema.NullOr(CheckVerdict).annotate({ description: 'Its verdict, a result and the exit; null while it has none.' }),
  refused: Schema.NullOr(
    Schema.Struct({
      exit: Schema.String.annotate({ description: 'How the refused check exited, in words.' }),
      stdout: Schema.NullOr(StepLog).annotate({ description: 'The last lines of its output; null where they could not be read.' }),
      stderr: StepLog.annotate({ description: 'The last lines of its errors.' }),
      unreadable: NullString.annotate({ description: 'Why its output could not be read; null where it was.' }),
    }),
  ).annotate({
    description:
      'What a refused check said: its exit, the last lines of its output and its errors, and why they could not be read; null where it did not refuse.',
  }),
  unblock: Schema.NullOr(Schema.Literals(CHECK_UNBLOCKS)).annotate({
    description:
      "What unblocks the check where it failed or did not finish: recheck (the machine failed it, run it again), retry (the change failed it, try the step again) or person (no step can mend it, a person's own fix first); null where it has nothing to unblock.",
  }),
  oomKilled: Schema.NullOr(Schema.Literals(OOM_KILLED_BY)).annotate({
    description:
      "Whose memory ran out where the kernel's OOM killer ended a process of the check: the machine's, or the check's own limit; null where it killed none.",
  }),
  condition: Schema.optionalKey(StepCondition),
}).annotate({ identifier: 'StepCheck' });
export type StepCheck = typeof StepCheck.Type;

/**
 * A page of what one try's check printed on one stream (`CheckOutput`, agent-orchestrator's check-output.verb.ts): its lines numbered from
 * 1 in the stream, the stream's count of them, those `match` found where it was asked, the line to read on from where any is left, and
 * the line to read back from where any is held before the page. A check still running answers what it printed so far, under the same
 * numbers a later read gives.
 */
export const CheckOutput = Schema.Struct({
  try: Schema.Finite.annotate({ description: 'The try whose check printed it, counted from 1.' }),
  taskId: NullString.annotate({ description: "The check's task; null while none was filed, when no line is answered." }),
  stream: Schema.Literals(OUTPUT_STREAMS).annotate({ description: 'The stream read: stdout, or stderr.' }),
  running: Schema.Boolean.annotate({ description: 'Whether the check still runs, so that its stream may still grow.' }),
  partial: Schema.Boolean.annotate({
    description:
      'Whether the runtime kept no whole stdout for the check, so that the lines are the end of its log, both streams together, and not the whole stream.',
  }),
  lines: List(
    Schema.Struct({
      n: Schema.Finite.annotate({ description: "The line's number in the stream, from 1, kept under a match." }),
      text: Schema.String.annotate({ description: 'The line as it was printed, with no line end.' }),
    }),
  ).annotate({ description: 'The lines of the page, in the order they were printed.' }),
  total: Schema.Finite.annotate({ description: 'How many lines the stream holds.' }),
  matched: Schema.optionalKey(
    Schema.Finite.annotate({ description: 'How many lines match found, where match was asked; absent where it was not.' }),
  ),
  next: Schema.optionalKey(
    Schema.Finite.annotate({
      description: 'The line number to read on from, as from, where lines are left after this page; absent where none is.',
    }),
  ),
  before: Schema.optionalKey(
    Schema.Finite.annotate({
      description:
        'The line number to read the lines before this page before, as before, where lines are held before it; absent where none is.',
    }),
  ),
}).annotate({ identifier: 'CheckOutput' });
export type CheckOutput = typeof CheckOutput.Type;

/** The release a session ran on (`SessionRelease`, release.ts): an install's tag, or a checkout's folder. */
export const SessionReleaseSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal('install').annotate({ description: 'An install of the package.' }),
    tag: Schema.String.annotate({ description: 'The release tag the install is of.' }),
  }),
  Schema.Struct({
    kind: Schema.Literal('checkout').annotate({ description: "A checkout of the package's repository." }),
    root: Schema.String.annotate({ description: 'The folder of the checkout.' }),
  }),
]).annotate({
  identifier: 'SessionRelease',
  description: 'The release a session ran on: an install by its tag, or a checkout by its folder.',
});

/** How many attempts a try's task made, and how the latest went (`StepAttempts`, tries.verb.ts). */
export const StepAttempts = Schema.Struct({
  count: Schema.Finite.annotate({ description: "How many attempts the try's task made." }),
  latest: Schema.NullOr(
    Schema.Struct({
      startedAt: Schema.String.annotate({ description: 'When the attempt started, an ISO 8601 time.' }),
      ended: Schema.NullOr(Schema.Literals(ENGINE_OUTCOMES)).annotate({
        description: 'How it ended: succeeded, failed or stopped; null while it runs.',
      }),
      endedAt: NullString.annotate({ description: 'When it ended; null while it runs.' }),
      reason: Schema.NullOr(Schema.Literals(ATTEMPT_ENDS)).annotate({
        description: 'Why it ended, as a code, where the runtime says; null otherwise.',
      }),
      release: Schema.NullOr(SessionReleaseSchema).annotate({ description: 'The release it ran on; null where the runtime did not say.' }),
      harness: Schema.NullOr(
        Schema.Struct({
          name: Schema.String.annotate({ description: 'The name of the harness it ran on.' }),
          version: Schema.String.annotate({ description: 'The version of the harness.' }),
        }),
      ).annotate({ description: 'The harness it ran on; null where it did not say.' }),
      model: NullString.annotate({ description: 'The model its session ran on, as the harness reported it; null where it did not say.' }),
    }),
  ).annotate({
    description:
      'How the latest attempt went: when it started and ended, how and why it ended, the release, the harness and the model it ran on; null before the first.',
  }),
}).annotate({ identifier: 'StepAttempts', description: "How many attempts a try's task made, and how the latest went." });
export type StepAttempts = typeof StepAttempts.Type;

/** What the engine filed a step's current try with (`StepFiled`, told.verb.ts), the fence it was filed with said in this layer's word. */
export const StepFiled = Schema.Struct({
  model: NullString.annotate({ description: "The model the try was filed with; null where it was filed without, the harness's own." }),
  askedModel: NullString.annotate({ description: 'The model a person asked this try for (nemia retry --model); null when nobody asked.' }),
  effort: NullString.annotate({
    description: "How hard the harness was asked to think; null where it was filed without, the harness's own.",
  }),
  contextTokens: NullNumber.annotate({
    description: "The context window the try was filed with, in tokens; null for the model's whole window.",
  }),
  fence: NullString.annotate({ description: "The fence the try was filed with, in this layer's word; null where filed without one." }),
  runsIn: Schema.NullOr(
    Schema.Struct({
      mode: Schema.String.annotate({ description: 'The permission mode the session runs in.' }),
      by: Schema.Literals(RUNS_IN_BY).annotate({
        description:
          "Where that mode came from: filed (the mode filed), default (its harness's, where none was filed) or harness (another than the one filed).",
      }),
    }),
  ).annotate({ description: 'The permission mode the session runs in, as the runtime measured it; null where it measured none.' }),
  remote: Schema.NullOr(
    Schema.Struct({
      name: Schema.String.annotate({ description: 'The name of the remote A2A agent.' }),
      address: NullString.annotate({
        description:
          "The agent's origin and path as the store's a2a-agents.json gives it now; null where the file does not declare it or cannot be read.",
      }),
    }),
  ).annotate({ description: 'The remote A2A agent the try was sent to, for a step on an a2a harness; null for a local harness.' }),
  bridge: Schema.NullOr(
    Schema.Struct({
      url: NullString.annotate({ description: "The session's web link where the bridge is up; null where it is not." }),
      why: NullString.annotate({ description: 'Why the bridge is not up; null where it is.' }),
    }),
  ).annotate({ description: "The web link of a bridged step's session, or why it is not up; null for a step not bridged." }),
  tools: Schema.NullOr(Strings).annotate({
    description: "The only tools its session may have, in the harness's names; null where it was filed without, the harness's own set.",
  }),
  deadlineSeconds: NullNumber.annotate({
    description: 'How many seconds its session may run before it is stopped; null where filed without, which is no limit.',
  }),
  memory: Schema.NullOr(
    Schema.Struct({
      request: NullString.annotate({
        description: "The memory its session asked of the machine, a container's request such as 1Gi; null where it ran under none.",
      }),
      limit: NullString.annotate({
        description: "The most memory its session could use, a container's limit such as 6Gi; null where it ran under none.",
      }),
      askedBytes: NullNumber.annotate({
        description: 'What admission counted its session at, in bytes: its request, else its limit; null where it ran under neither.',
      }),
      peakBytes: NullNumber.annotate({
        description:
          'The most memory its session peaked at, in bytes, over its attempts; null where none was measured, as a peak is kept only under a memory limit.',
      }),
      peakLimitBytes: NullNumber.annotate({
        description: 'The limit in bytes of the attempt that peaked there; null where no peak was measured.',
      }),
      inUsePeakBytes: NullNumber.annotate({
        description:
          'The most memory its session was read to hold in use, in bytes, file cache left out, over its attempts; null where none was measured, as it is kept only under a memory limit.',
      }),
    }),
  ).annotate({
    description:
      "What its session asked of the machine's memory, its limit and the peak it reached; null where it ran under no request or limit and no peak was measured.",
  }),
});

/** A file's path from the step's folder that holds it, never the server's: what a client keys, matches and addresses a file by. */
export const relativePath = Schema.optionalKey(
  Schema.String.annotate({
    description:
      "The path the file has, or would have, under its step's folder (its artifacts folder, or a folder run's own folder); absent only for a file outside the step's folders.",
  }),
);

/**
 * What a step's session at work holds of the machine, read off its own cgroup as the request was answered (`runInUse`,
 * object/in-use.verb.ts): never recorded, so a watch's event carries none.
 */
export const StepInUse = Schema.Struct({
  memoryBytes: NullNumber.annotate({
    description: 'The memory the session and everything it started hold now, in bytes, file cache left out; null where it was not told.',
  }),
  cpuSeconds: NullNumber.annotate({
    description:
      'The CPU time the session and everything it started have used so far, in seconds over all cores: the rate is the difference of two reads over the difference of their at; null where it was not told.',
  }),
  at: Schema.String.annotate({ description: 'When it was read, ISO.' }),
}).annotate({
  description:
    'What the session of its current try holds of the machine now, memory and CPU, read as the request is answered and never recorded: a watch carries none. Absent where no session is at work, or where it runs without isolation, in no cgroup of its own: nothing is estimated. Its highest once it has ended is filed.memory.',
});

/** The before of a file a closeout named: where it is read and where the api serves it, or the path its step wrote alone. */
const FileBefore = Schema.Union([
  Schema.Struct({
    path: Schema.String.annotate({
      description:
        "The before's path: from the step's folder for a file the closeout named, from the repository's root for one at the base.",
    }),
    from: Schema.Literals(BEFORE_FROM).annotate({
      description: "Where the before is read: another file the same closeout named, or the repository at the run's base.",
    }),
    url: Schema.String.annotate({ description: 'Where the api serves the before.' }),
  }),
  Schema.Struct({
    path: Schema.String.annotate({
      description: 'The path the step wrote, alone: it could not be read, or is no pair, or this read does not look for it.',
    }),
  }),
]);

/** What a closeout says of a file it named beside its path, and the pair it is in: carried by an entry of its `artifacts` alone. */
export const saidOfFile = {
  says: Schema.optionalKey(
    Schema.String.annotate({ description: 'The one sentence its step said of the file; absent where it said none.' }),
  ),
  before: Schema.optionalKey(
    FileBefore.annotate({
      description:
        "The picture this one is the after of: what its step said, else the same path at the run's base where the two differ, else x-before beside x-after. Looked for by a read of one step that asks its files, and by a decision; any other read gives the path the step wrote alone. Absent where it has none.",
    }),
  ),
  beforeOf: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "The path, from the step's folder, of the file the closeout named that this one is the before of: a reader that counts a pair as one skips an entry that has it. Absent for any other.",
    }),
  ),
};

/** A file a closeout named, or a step's folder holds (`StepArtifact`, files.store.ts): served, pruned, or only its path. */
export const StepArtifact = Schema.Union([
  Schema.Struct({
    path: Schema.String.annotate({ description: 'The path of the file.' }),
    relativePath,
    name: Schema.String.annotate({
      description:
        "The file's path under its step's folder, its parts split at `/`: its name for a file at the folder's top, `e2e/bar.png` for one in a folder beneath it.",
    }),
    url: Schema.String.annotate({
      description: "Where the api serves the file: its step's file route, its path under the folder encoded whole as the last segment.",
    }),
    kind: Schema.Literals(ARTIFACT_KINDS).annotate({
      description: 'What the board does with it: shows it as an image, as text, or links it.',
    }),
    size: Schema.Finite.annotate({ description: "The file's size in bytes." }),
    ...saidOfFile,
  }),
  Schema.Struct({
    path: Schema.String.annotate({ description: 'The path of the file.' }),
    relativePath,
    pruned: Schema.String.annotate({ description: 'What a prune of the run said of it, in words.' }),
    prunedAt: Schema.String.annotate({ description: 'When it was pruned, an ISO 8601 time.' }),
    ...saidOfFile,
  }),
  Schema.Struct({
    path: Schema.String.annotate({ description: 'The path of the file, where nothing more is known of it.' }),
    relativePath,
    ...saidOfFile,
  }),
]);

/**
 * The budgets a gated step proposes for the steps after it, or the caps its approval set (`GateBudgets`, tries.verb.ts): per step, the
 * amount and its words, why the step proposed it (null where it did not say, or the person gave it), the step's own `budget:` (null
 * where it has none), whether the amount is above it, what recent runs measured of the step and what it has cost this one; then what the
 * run has spent, what the steps not here may still spend, and the run's line in a person's words, what it has spent and the most it may
 * cost under these caps; and, where that most passes the cost line the run froze from its factory, the line and its sentence.
 */
const GateBudgets = Schema.Struct({
  from: Schema.Literals(GATE_BUDGETS_FROM).annotate({
    description: 'Whether the budgets are those the step proposed or those the approval set.',
  }),
  steps: List(
    Schema.Struct({
      step: Schema.String.annotate({ description: 'The step the budget is for, by name.' }),
      usd: Schema.Finite.annotate({ description: 'Its budget in dollars.' }),
      said: Schema.String.annotate({ description: 'That amount, in words.' }),
      why: NullString.annotate({ description: 'Why the step proposed it; null where it did not say, or the person gave it.' }),
      workflow: Schema.NullOr(Schema.Finite).annotate({
        description: "The step's own budget: in its workflow, in dollars; null where it has none.",
      }),
      above: Schema.Boolean.annotate({ description: "Whether the amount is above the step's own budget." }),
      measured: Schema.NullOr(
        Schema.Struct({
          runs: Schema.Finite.annotate({ description: 'How many of those runs measured a cost of the step.' }),
          median: Schema.Finite.annotate({ description: 'The median of what the step cost one of them, every try summed, in dollars.' }),
          p90: Schema.Finite.annotate({ description: 'The 90th percentile of the same, in dollars.' }),
        }),
      ).annotate({
        description:
          'What the step cost recent finished runs of the workflow; null where none measured it, in a list, and once the gate is approved.',
      }),
      spent: Schema.Finite.annotate({ description: "What the step's tries have cost this run so far, in dollars." }),
    }),
  ).annotate({ description: 'The budget of each step after the gate.' }),
  said: Schema.String.annotate({
    description: "The run's line in a person's words: what it has spent and the most it may cost under these caps.",
  }),
  spent: Schema.Struct({
    usd: Schema.Finite.annotate({ description: 'What the run has cost so far, in dollars.' }),
    said: Schema.String.annotate({ description: 'That amount, in words, which say where a session was not measured.' }),
  }).annotate({ description: 'What the run has spent so far.' }),
  rest: Schema.Struct({
    usd: Schema.Finite.annotate({ description: 'The most those steps may still spend under their caps in force, in dollars.' }),
    uncapped: List(Schema.String).annotate({ description: 'Those of them with no cap, by name, whose spend nothing bounds.' }),
  }).annotate({ description: 'What the later steps with no budget here may still spend.' }),
  line: Schema.optionalKey(
    Schema.Struct({
      usd: Schema.Finite.annotate({ description: 'The cost line the run froze from its factory, in dollars.' }),
      said: Schema.String.annotate({ description: 'The sentence that says the most it may cost passes that line.' }),
    }).annotate({ description: 'The cost line the run froze from its factory, where the most it may cost passes it; absent otherwise.' }),
  ),
});

/** One row of a field's diff (`FieldLine`, proposal-diff.ts). */
const GateFieldLine = Schema.Struct({
  kind: Schema.Literals(['context', 'added', 'removed', 'hunk']).annotate({
    description: 'What the row is: a line kept for context, added or removed, or a run of kept lines left out.',
  }),
  was: Schema.NullOr(Schema.Finite).annotate({ description: "The line's number as it was; null where it was not there." }),
  now: Schema.NullOr(Schema.Finite).annotate({ description: "The line's number as proposed; null where it is not there." }),
  words: Schema.Array(
    Schema.Struct({
      text: Schema.String.annotate({ description: "A run of the line's text." }),
      changed: Schema.Boolean.annotate({ description: 'Whether the run changed inside its line.' }),
    }),
  ).annotate({ description: "The line's text in runs, those that changed inside it marked." }),
});

/** One field a definition item changes at a gate (`FieldChange`, proposal-diff.ts): its path, its lines, a list of tools as a set. */
const GateFieldChange = Schema.Struct({
  path: Schema.String.annotate({ description: "The field's path in words, as a person reads it." }),
  lines: Schema.Array(GateFieldLine).annotate({ description: "The field's lines diffed, with a few lines of context." }),
  set: Schema.optionalKey(
    Schema.Struct({
      entered: Schema.Array(Schema.String).annotate({ description: 'The tools that entered the list.' }),
      left: Schema.Array(Schema.String).annotate({ description: 'The tools that left the list.' }),
      kept: Schema.Finite.annotate({ description: 'How many tools stayed.' }),
      rows: Schema.Array(GateFieldLine).annotate({ description: 'A row for each tool that entered or left.' }),
    }).annotate({ description: 'A list of tools read as a set: what entered and what left; absent for any other field.' }),
  ),
});

/**
 * The changes an applying node behind a gated step will carry out (`GateChanges`, gate-changes.ts): each item by its node, kind, action
 * and name, a title a person reads, whether the approval declined or accepted it (false before the approval), and of a definition item
 * what it changes and widens.
 */
export const GateChanges = Schema.Array(
  Schema.Struct({
    node: Schema.String.annotate({ description: 'The applying node that carries the item out.' }),
    kind: Schema.Literals(CHANGE_KINDS).annotate({ description: 'What the item acts on.' }),
    action: Schema.Literals(CHANGE_ACTIONS).annotate({ description: 'What the item does to it: create, patch or delete.' }),
    name: Schema.String.annotate({ description: "The item's name in its list." }),
    title: Schema.String.annotate({ description: 'The first line of what the item says, for a person to read.' }),
    declined: Schema.Boolean.annotate({ description: 'Whether the approval declined the item.' }),
    accepted: Schema.Boolean.annotate({
      description: 'Whether the approval accepted the item outright, as an item that widens access needs.',
    }),
    widenedBy: Schema.NullOr(Schema.Array(Schema.String)).annotate({
      description:
        'Of a definition item, the lines saying what it widens in access, empty where it widens none; null for a card, or where the gate no longer awaits.',
    }),
    message: NullString.annotate({ description: 'Why a definition item cannot apply as it stands; null where it can, and for a card.' }),
    objects: Schema.Array(
      Schema.Struct({
        kind: Schema.Literals(PROPOSABLE_KINDS).annotate({ description: 'The kind of the definition the item changes.' }),
        name: Schema.String.annotate({ description: "The definition's name." }),
        verb: Schema.Literals(CHANGE_VERBS).annotate({ description: 'What the item does to it: create, update or delete.' }),
        access: Schema.NullOr(Schema.Literals(ACCESS_CHANGES)).annotate({
          description:
            'What the change does to access; null where the item was not judged: a gate that no longer awaits, or an item that cannot apply.',
        }),
        fields: Schema.NullOr(Schema.Array(GateFieldChange)).annotate({
          description:
            'Each field of the definition the item changes, diffed against the definition as it stands now; null where the item was not judged or the definition cannot be read.',
        }),
      }),
    ).annotate({ description: 'The definitions a definition item changes; empty for a card.' }),
  }),
);

/**
 * The files a gate asks a yes for (`gateFilesServed`, gate-files.ts), read from the run's branch against its base: each still to be
 * accepted, or accepted by the approval that stands. A file accepted before, at the content it has, is not listed, and is in `kept`.
 */
export const GateFiles = Schema.Struct({
  base: NullString.annotate({ description: 'The commit of the base branch the files are compared with; null while they are not read.' }),
  head: NullString.annotate({
    description:
      "The commit of the run's branch the files were read at: what the answers are about, and the one to land; null while they are not read.",
  }),
  items: Schema.Array(
    Schema.Struct({
      path: Schema.String.annotate({ description: "The file's path from the root of the repository." }),
      change: Schema.Literals(GATE_FILE_CHANGES).annotate({ description: 'How the branch changed the file.' }),
      content: NullString.annotate({
        description: "What names the file's content on the branch, the same for the same content; null for a removed file.",
      }),
      kind: Schema.Literals(ARTIFACT_KINDS).annotate({
        description: 'How a client shows the file, by its extension: image, text or other.',
      }),
      before: NullString.annotate({
        description: 'The address the file is read at as it was on the base (steps.gateFile); null for an added file.',
      }),
      after: NullString.annotate({
        description: 'The address the file is read at as it is on the branch (steps.gateFile); null for a removed file.',
      }),
      accepted: Schema.Boolean.annotate({ description: 'Whether the approval that stands accepted the file at this content.' }),
    }),
  ).annotate({ description: 'The files the gate lists; empty where none is still to be accepted.' }),
  kept: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        path: Schema.String.annotate({ description: "The file's path from the root of the repository." }),
        content: NullString.annotate({ description: "What names the file's content as it was accepted; null for a removed file." }),
      }),
    ).annotate({
      description:
        'The files accepted earlier in the run, each at the content it had then, which the gate asks about no more at that content; absent where there is none.',
    }),
  ),
  message: NullString.annotate({ description: 'Why the files are not read yet, the gate holding until they are; null once they are.' }),
});
export type GateFiles = typeof GateFiles.Type;

/**
 * A step's gate, awaiting approval or approved (`StepGate`, tries.verb.ts) — and a looping step's, once a person approved its try out of
 * rounds as it stands (`nemia approve` of a loop), its approval that acceptance.
 */
export const StepGate = Schema.Struct({
  awaiting: Schema.Boolean.annotate({ description: 'Whether the gate waits for an approval now.' }),
  role: Schema.optionalKey(
    Schema.Struct({
      name: Schema.String.annotate({ description: "The role's name, as the run froze it." }),
      holders: Schema.optionalKey(
        Schema.Array(RoleSubject).annotate({
          description:
            'Who may answer the gate now, by the bindings as this read finds them, the owner always among them; absent from an item of a list.',
        }),
      ),
    }).annotate({
      description:
        'The role the gate names, whose holders alone may answer it; absent where it names none, and whoever may approve answers.',
    }),
  ),
  approval: Schema.NullOr(
    Schema.Struct({
      try: Schema.Finite.annotate({ description: 'The number of the try that was approved.' }),
      at: Schema.String.annotate({ description: 'When it was approved, an ISO 8601 time.' }),
      message: NullString.annotate({ description: 'What the person said with the approval; null where nothing.' }),
      actor: Schema.optionalKey(Actor),
    }),
  ).annotate({ description: 'The approval a person gave; null while the gate waits.' }),
  budgets: Schema.optionalKey(
    GateBudgets.annotate({
      description: 'The budgets the gated step proposes for the steps after it, or the caps its approval set; absent where it names none.',
    }),
  ),
  changes: Schema.optionalKey(
    GateChanges.annotate({
      description:
        'The changes the applying nodes behind the gate will carry out, each a yes unless declined; absent where none is listed.',
    }),
  ),
  files: Schema.optionalKey(
    GateFiles.annotate({ description: 'The files the gate asks a yes for, one by one; absent where the gate asks about no file.' }),
  ),
});

/**
 * Words said to a session while it ran (`Said`, say.ts), as the engine journalled them (`text`); where an agent wrote them, which
 * (`from`) and its words without the frame they were said in (`words`). None is the person's.
 */
export const Said = Schema.Struct({
  at: Schema.String.annotate({ description: 'When the words were said, an ISO 8601 time.' }),
  attempt: Schema.Finite.annotate({ description: 'The attempt of the session they were said to.' }),
  text: Schema.String.annotate({ description: 'The words, as the engine journalled them.' }),
  after: Schema.optionalKey(
    Schema.NullOr(
      Schema.Struct({
        kind: Schema.Literals(SAID_AFTER).annotate({ description: 'The kind of that last event.' }),
        id: Schema.String.annotate({ description: 'The id of that event.' }),
      }),
    ).annotate({ description: 'What the session said last before the words went to it: its kind and id; null where none is known.' }),
  ),
  from: Schema.optionalKey(ChatSpeaker.annotate({ description: 'Which agent wrote the words, where an agent did.' })),
  words: Schema.optionalKey(
    Schema.String.annotate({ description: 'The words without the frame they were said in, where an agent wrote them.' }),
  ),
});

/** A step's cap, and what its tries have cost of it. */
export const StepBudget = Schema.Struct({
  usd: Schema.Finite.annotate({ description: "The step's cap in dollars." }),
  said: Schema.String.annotate({ description: 'The cap, in words.' }),
  of: NullString.annotate({ description: 'What its tries have cost of the cap, in words; null where none was measured.' }),
  over: Schema.Boolean.annotate({ description: 'Whether its tries have cost more than the cap.' }),
});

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
