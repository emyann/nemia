/**
 * Whether a step has a session to open, and how far it is (`sessionStandOf`, proved by `contracts/session-stand.contract.ts`): what the
 * session's page draws in its talk's place, and whether the step's page leads there. Pure.
 */
import type { SessionStandOf } from '../../contracts/session-stand.contract.ts';
import { runsNoSession, type RunDetail, type StepView } from './runView.ts';
import { sessionToRead } from './transcript.ts';

/** How far a step's session is: see `SessionStandOf`, its contract. */
export type { SessionStand } from '../../contracts/session-stand.contract.ts';

/**
 * How far the session of a step is: `none` where no session ever runs it, then `unfiled`, `unstarted`, or `started`.
 * @param read The step as its session is judged.
 * @public tsverify proves it through this export.
 */
export const sessionStandOf: SessionStandOf = (read) => {
  const judged = read.kind === 'condition' && (read.agent || read.filed);
  if (read.checksAlone || (read.kind !== 'step' && !judged)) return 'none';
  if (!read.filed) return 'unfiled';
  return read.started ? 'started' : 'unstarted';
};

/**
 * How far the session of `step` is, off its run: its node's kind in the run's graph (a step's, where the graph does not name it), the
 * agent it is given, its task, and whether an attempt of that task started.
 * @param run The run, for its graph.
 * @param step The step.
 */
export const sessionStandIn = (
  run: Pick<RunDetail, 'graph'>,
  step: Pick<StepView, 'name' | 'taskId' | 'check' | 'spec' | 'attempts' | 'tries'>,
) =>
  sessionStandOf({
    kind: run.graph.nodes.find((node) => node.name === step.name)?.kind ?? 'step',
    agent: step.spec?.agent != null,
    checksAlone: runsNoSession(step),
    filed: step.taskId !== null,
    started: sessionToRead(step) !== null,
  });
