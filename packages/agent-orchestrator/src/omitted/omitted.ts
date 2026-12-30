/**
 * Whether the run goes on without a step that stopped, because every step after it runs on what finished (`triggerRule:`): the word
 * `omitted`, laid over the step's own ending on every pass and never written (contracts/omitted.contract.ts). What a step was filed
 * without is written, on its own record (`StepRecord.without`), and settles it: from then on nothing of the omitted step is tried. Pure.
 */
import type { Follower, FollowerFiled, Omitted } from '../../contracts/omitted.contract.ts';
import type { Run, StepStatus } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';

/** A step's word, how it ended on its own work under it, and, for a step omitted, the word it would read were it not. */
export type StoodWord = { readonly status: StepStatus; readonly own: StepStatus; readonly omittedFrom?: StepStatus };

/** Whether a step in this word gives what waits on it nothing to run on, and never will by itself. */
const givesNothing = (status: StepStatus) => {
  const { passable, follows } = stepMeaningOf(status);
  return passable || follows === 'passes' || follows === 'without';
};

/** Whether a step goes on without the one asked about: filed so, or not filed and with a parent that is done or not over. */
const goesOn = (f: Follower) => f.runsOnFinished && (f.filed === 'without' || (f.filed === 'no' && !f.parents.every(givesNothing)));

/**
 * Whether the run goes on without a step.
 * @public tsverify proves it by its name.
 * @param status The step's word on this pass, its due tries and rounds laid over it.
 * @param followers Each step that waits on it.
 */
export const omitted: Omitted = (status, followers) => stepMeaningOf(status).passable && followers.length > 0 && followers.every(goesOn);

/**
 * Whether a step in this word was omitted.
 * @param status The step's word.
 */
export const isOmitted = (status: StepStatus) => stepMeaningOf(status).follows === 'without';

/** Where a step stands to the one named `name`, off its record: not filed, filed without it, or filed on its work. */
const filedAs = (run: Pick<Run, 'steps'>, follower: string, name: string) => {
  const record = run.steps[follower];
  if (!record?.taskId) return 'no' satisfies FollowerFiled;
  return record.without?.includes(name) ? ('without' satisfies FollowerFiled) : ('on' satisfies FollowerFiled);
};

/**
 * The step filed without the one named, which settles that it is omitted; undefined where none was.
 * @param run The run's step records.
 * @param name The step that stopped.
 */
export const filedWithout = (run: Pick<Run, 'steps'>, name: string) =>
  Object.keys(run.steps).find((follower) => filedAs(run, follower, name) === 'without');

/**
 * The steps the run goes on without, by name.
 * @param steps The run's steps.
 * @param run The run's step records, which say what was filed without what.
 * @param words Each step's word on this pass, its due tries and rounds laid over it.
 */
export function omittedSteps(steps: readonly StepSpec[], run: Pick<Run, 'steps'>, words: ReadonlyMap<string, StepStatus>) {
  if (!steps.some((s) => s.triggerRule !== undefined)) return [];
  const wordOf = (name: string) => words.get(name) ?? 'pending';
  return steps
    .filter(({ name }) =>
      omitted(
        wordOf(name),
        steps
          .filter((s) => s.after.includes(name))
          .map((s) => ({ runsOnFinished: s.triggerRule !== undefined, filed: filedAs(run, s.name, name), parents: s.after.map(wordOf) })),
      ),
    )
    .map((s) => s.name);
}

/**
 * Whether a step's record names exactly the steps before it that are omitted: written before the step is filed, since a pass that dies
 * between the filing and its record adopts the task by its id alone, and would read it as filed on their work.
 * @param step The step to file.
 * @param run The run's step records.
 * @param words Each step's word on this pass, `omitted` among them.
 */
export const omissionsWritten = (step: StepSpec, run: Pick<Run, 'steps'>, words: ReadonlyMap<string, StepStatus>) =>
  omittedBefore(step, (name) => words.get(name) ?? 'pending').join('\n') === (run.steps[step.name]?.without ?? []).join('\n');

/**
 * The steps before this one that are omitted, in the order it waits on them.
 * @param step The step.
 * @param wordOf Each step's word on this pass, by its name.
 */
export const omittedBefore = (step: StepSpec, wordOf: (name: string) => StepStatus) =>
  [...new Set(step.after)].filter((name) => isOmitted(wordOf(name)));
