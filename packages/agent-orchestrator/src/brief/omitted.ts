/**
 * What a step is told of the steps it was filed without (`triggerRule:`, `StepRecord.without`): `## Omitted`, each named with how it
 * ended, so its work says what is missing rather than reads it as made. Pure. What an omitted step's check said is under its own heading
 * beside it (`checksHandedRead`), as for any step before.
 */
import type { Closeout } from '../closeout/index.ts';
import { andList, fenced, type Run, type StepStatus } from '../record/record.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import type { StepSpec } from '../step/step.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';
import { headingOf } from './brief-sections.ts';

/**
 * The steps one was filed without, by name; none for one filed on all of them.
 * @param run The run's step records.
 * @param step The step told.
 */
export const withoutOf = (run: Pick<Run, 'steps'>, step: Pick<StepSpec, 'name'>) => run.steps[step.name]?.without ?? [];

/**
 * The steps a step is filed on: those it waits on, less those it was filed without.
 * @param run The run's step records.
 * @param step The step told.
 */
export const filedOnSteps = (run: Pick<Run, 'steps'>, step: Pick<StepSpec, 'name' | 'after'>) => {
  const without = withoutOf(run, step);
  return step.after.filter((name) => !without.includes(name));
};

/** How an omitted step ended, in words: its own word, and where the reader finds more of it, a remote one being sent no check's words. */
const endedLine = (name: string, ended: StepStatus | undefined, remote: boolean) => {
  if (ended === undefined) return `- ${name} stopped.`;
  const { checkFailed, asks } = stepMeaningOf(ended);
  if (checkFailed && remote) return `- ${name}: ${ended}. Its check did not pass; what it said is not sent to you.`;
  if (checkFailed) return `- ${name}: ${ended}. What its check said is under *What ${name}'s check said*.`;
  return asks ? `- ${name}: ${ended}. What it said it needs is below.` : `- ${name}: ${ended}.`;
};

/**
 * `## Omitted`: the steps this one was filed without, how each ended, and what a blocked one said it needs, fenced as data. Nothing for a
 * step filed on all it waits on.
 * @param step The step told.
 * @param run The run's step records.
 * @param closeoutOf How a step signed off, by its name; undefined where it has not.
 * @param endedAs The word an omitted step stopped on, by its name; left out, each is said to have stopped.
 */
export function omittedSection(
  step: StepSpec,
  run: Pick<Run, 'steps'>,
  closeoutOf: (step: string) => Closeout | undefined,
  endedAs?: (step: string) => StepStatus | undefined,
) {
  const without = withoutOf(run, step);
  if (!without.length) return '';
  const needs = without.flatMap((name) => {
    const said = closeoutOf(name)?.needs;
    return said ? ['', `${name} needs:`, '', ...fenced(said, 'text')] : [];
  });
  return [
    '',
    headingOf('Omitted'),
    '',
    `This run goes on without ${andList(without)}: ${without.length > 1 ? 'each' : 'it'} stopped, and you run on what finished. None of ${without.length > 1 ? 'their' : 'its'} work is`,
    'merged into yours, and files left in a folder of an omitted step are unfinished. Do the work with what is here, and say in your',
    'closeout what is missing.',
    '',
    ...without.map((name) => endedLine(name, endedAs?.(name), isRemoteHarness(step.harness))),
    ...needs,
    '',
  ].join('\n');
}

/**
 * `## From <step>` for a step this one consumes and was filed without: what it declares was not made.
 * @param from The omitted step.
 * @param thing What this step consumes of it.
 */
export const notMadeSection = (from: string, thing: string) =>
  ['', headingOf('From <step>', from), '', `${from} was omitted, so \`${thing}\` was not made. Work without it.`, ''].join('\n');
