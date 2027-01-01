/** What the run's page says of the files its gates show and nobody accepted. Pure. */
import { standsOf } from './runResult.ts';
import type { RunDetail, StepView } from './runView.ts';
import { stepState } from './status.ts';

/**
 * The steps whose gate shows files nobody accepted and waits for no answer: one that waits draws them itself.
 * @param run The run.
 */
export const unaskedSteps = (run: RunDetail) =>
  run.steps.filter((step) => (step.gate?.files?.unasked?.length ?? 0) > 0 && step.gate?.awaiting !== true);

/** The paths of those files, which the page shows apart from the other pictures of the run.
 * @param run The run.
 */
export const unaskedPaths = (run: RunDetail) =>
  unaskedSteps(run).flatMap((step) => (step.gate?.files?.unasked ?? []).map((file) => file.path));

/**
 * Whether the gate of `step` still takes a no, as far as the page can tell: it was not answered, the run was not called off, and nothing
 * that waits on the step is done. The api has the last word.
 * @param run The run.
 * @param step The gated step.
 */
export const takesNoOf = (run: RunDetail, step: StepView) => {
  const next = (run.graph.edges ?? []).flatMap((edge) => (edge.from === step.name && edge.kind === 'after' ? [edge.to] : []));
  const followers = run.steps.filter((one) => next.includes(one.name));
  const done = (one: StepView) => standsOf(stepState(one, run.cancelledAt !== null, run.holding != null)) === 'done';
  return run.cancelledAt === null && step.gate?.approval == null && followers.length > 0 && !followers.some(done);
};

/**
 * The files of `step` declined once it was too late, each with the words it was declined with.
 * @param step The gated step.
 */
export const lateNoesOf = (step: StepView) =>
  step.tries.flatMap(({ filesAnswered = [] }) =>
    filesAnswered.flatMap(({ refused, items, message }) =>
      refused === undefined
        ? []
        : items.flatMap((item) => (item.answer === 'decline' ? [{ path: item.path, words: item.message ?? message ?? null }] : [])),
    ),
  );
