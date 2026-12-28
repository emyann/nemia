/**
 * The steps at work by an agent in the runs not finished (`stepsAtWorkOf`), which an agent's page lists,
 * and what an agent's page says it is doing (`activityOf`, proved by `contracts/agent-activity.contract.ts`). Pure.
 */
import type { Activity, ActivityOf, AtWorkRow } from '../../contracts/agent-activity.contract.ts';
import { agentOf, sinceOf, type RunView } from './api/judged.ts';
import { titleOf } from './factory.ts';
import { longestFirst } from './longestFirst.ts';
import { ownRows } from './ownRows.ts';
import { stepState } from './status.ts';

export type { Activity, AtWorkRow };

/**
 * Whether a step of `run` is at work: a session of it or a command of its check runs on this machine, as the board draws its state
 * (`stepState`).
 * @param run The run the step is of.
 * @param step The step.
 */
export const working = (run: Pick<RunView, 'holding'>, step: Parameters<typeof stepState>[0]) => {
  const state = stepState(step, false, run.holding != null);
  return state === 'working' || state === 'checking';
};

/**
 * The steps of `open` at work by an agent, longest first.
 * @param open The runs not finished, each as the board reads it.
 * @param now The instant, in epoch ms.
 */
export const stepsAtWorkOf = (open: readonly RunView[], now: number) =>
  open
    .flatMap((run) =>
      run.steps.flatMap((step) => {
        const agent = agentOf(step);
        const since = sinceOf(step);
        if (agent === null || since === null || !working(run, step)) return [];
        return [
          {
            agent,
            run: run.id,
            title: titleOf(run),
            workflow: run.labels.workflow ?? '',
            step: step.name,
            try: step.current?.try ?? 1,
            round: step.current?.round ?? 1,
            minutes: Math.max(0, Math.floor((now - Date.parse(since)) / 60_000)),
          } satisfies AtWorkRow,
        ];
      }),
    )
    .sort((a, b) => b.minutes - a.minutes || a.run.localeCompare(b.run) || a.step.localeCompare(b.step));

/**
 * What an agent is doing now: nothing, one session, or several, from the steps at work.
 * @param rows The steps at work.
 * @param agent The agent's name; only the steps given to it count.
 */
export const activityOf: ActivityOf = (rows, agent) => {
  const mine = ownRows(rows, agent);
  if (mine.length === 0) return { kind: 'none' };
  const first = mine.at(0);
  if (mine.length === 1 && first !== undefined) return { kind: 'one', row: first };
  return { kind: 'many', rows: longestFirst(mine) };
};
