/** What a workflow's steps table says of a step, from its keys and the routes that lead to it (`contracts/step-tags.contract.ts`). */
import type { StepTagKeys, StepTagsOf } from '../../contracts/step-tags.contract';
import type { WorkflowStepSpec } from './api/library.ts';

/** Whether a list key is set: given, and naming at least one. */
const listed = (list: readonly string[] | null): list is readonly string[] => list !== null && list.length > 0;

/**
 * The tags of a step, each said once and in reading order: gate, routes, only, loop, waits and each.
 * @param keys The keys of the step the table reads, and the routes that lead to it.
 */
export const stepTags: StepTagsOf = (keys: StepTagKeys) => [
  ...(keys.gate === true ? [{ kind: 'gate' as const }] : []),
  ...(listed(keys.routes) ? [{ kind: 'routes' as const, routes: keys.routes }] : []),
  ...(listed(keys.onlyOn) ? [{ kind: 'only' as const, routes: keys.onlyOn }] : []),
  ...(keys.loop !== null ? [{ kind: 'loop' as const, to: keys.loop, rounds: keys.rounds }] : []),
  ...(listed(keys.waitsFor) ? [{ kind: 'waits' as const, on: keys.waitsFor }] : []),
  ...(keys.forEach !== null ? [{ kind: 'each' as const, of: keys.forEach }] : []),
];

/**
 * The steps of a workflow that wait for a person's approval, as the mark draws a gate after each: those whose file sets `gate`,
 * a role named or not.
 * @param steps The workflow's steps, each with its keys.
 */
export const gatesOf = (steps: ReadonlyArray<{ name: string; spec: Pick<WorkflowStepSpec, 'gate'> }>) =>
  steps.filter((step) => step.spec.gate !== null).map((step) => ({ step: step.name }));
