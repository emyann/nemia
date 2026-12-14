/**
 * Whether a caller may write a step's condition (agent-orchestrator, src/condition/condition.ts, `conditionWriteRefusal`): judged by
 * the condition's verb before anything is written, the run and the step already found (a run or a step not there is `NotFound`, the
 * door's, before this). Its refusals, first that holds:
 *
 * - `OwnStep`: the caller is a session of the very step it writes for, its own try's session or one of its checks (a token minted for
 *   that run and that step), whatever the condition: a step never vouches for its own work. A person, a token the person minted, and a
 *   session of any other step or of no run (a template's program) are not refused by it.
 * - `Unwritten`: the caller is a factory's program whose `writes:` does not name the condition, at every access mode: a program writes
 *   the conditions it says it writes, and no other.
 * - `Undeclared`: the step waits on no condition of that name (no check of its `checks:` names it in `condition:`).
 * - `OtherTry`: the write speaks of a try that is not the one the step is on: a writer reads the step's try again and writes for it.
 *
 * Each is a cause code of the Status the api answers (`objects`' `CONDITION_WRITE_REFUSALS`, in `details.causes[0].reason`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Why a condition's write is refused. */
export type ConditionWriteRefusal = 'OwnStep' | 'Unwritten' | 'Undeclared' | 'OtherTry';

/**
 * Who writes: the run and step its session's token was minted for, each null for a caller that is no step's session, and, for a factory's
 * program, the conditions its `writes:` names (none where the program is no longer declared); null for a caller that is no program.
 */
export type ConditionWriter = {
  readonly run: string | null;
  readonly step: string | null;
  readonly writes: readonly string[] | null;
};

/** What is written for: the run, the step, the condition's name, and the try it speaks of. */
export type ConditionTarget = { readonly run: string; readonly step: string; readonly condition: string; readonly try: number };

/** The step as its run's record and its workflow say it: the conditions its checks wait on, and the try it is on, from 1. */
export type ConditionStep = { readonly waitsOn: readonly string[]; readonly currentTry: number };

/** Whether the writer is a session of the target's own step. */
const ownStep = (writer: ConditionWriter, target: ConditionTarget) => writer.run === target.run && writer.step === target.step;

/** Whether the step waits on the target's condition. */
const declared = (step: ConditionStep, target: ConditionTarget) => step.waitsOn.some((name) => name === target.condition);

/** Whether the writer is a program whose `writes:` does not name the target's condition. */
const unnamed = (writer: ConditionWriter, target: ConditionTarget) =>
  writer.writes !== null && !writer.writes.some((name) => name === target.condition);

const conditionWriteRefusalSpec = spec<
  (writer: ConditionWriter, target: ConditionTarget, step: ConditionStep) => ConditionWriteRefusal | null
>({
  ensures: {
    ownStepIsRefused: {
      description: "A session of the step itself is refused writing any of that step's conditions",
      condition: ({ input: [writer, target], output }) => !ownStep(writer, target) || output === 'OwnStep',
    },
    aProgramWritesOnlyWhatItNames: {
      description: 'A program is refused a condition its `writes:` does not name, whatever the step waits on',
      condition: ({ input: [writer, target], output }) => ownStep(writer, target) || !unnamed(writer, target) || output === 'Unwritten',
    },
    undeclaredIsRefused: {
      description: 'Another writer is refused a condition the step does not wait on',
      condition: ({ input: [writer, target, step], output }) =>
        ownStep(writer, target) || unnamed(writer, target) || declared(step, target) || output === 'Undeclared',
    },
    otherTryIsRefused: {
      description: 'Another writer is refused a declared condition written for a try the step is not on',
      condition: ({ input: [writer, target, step], output }) =>
        ownStep(writer, target) ||
        unnamed(writer, target) ||
        !declared(step, target) ||
        target.try === step.currentTry ||
        output === 'OtherTry',
    },
    writtenExactlyWhenNothingRefuses: {
      description:
        "A write by anyone but the step's own session, of a condition the step waits on and the writer, a program, names, for the try it is on, is taken",
      condition: ({ input: [writer, target, step], output }) =>
        (output === null) ===
        (!ownStep(writer, target) && !unnamed(writer, target) && declared(step, target) && target.try === step.currentTry),
    },
  },
});

/** `conditionWriteRefusal`'s type, which `src/condition/condition.ts` takes. */
export type ConditionWriteRefusalOf = Implementation<typeof conditionWriteRefusalSpec>;
