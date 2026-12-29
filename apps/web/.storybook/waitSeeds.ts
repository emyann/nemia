/** What a waiting run's modal reads once it opens (`WaitAction`), for the stories that open one under a client they seed. */
import type { Run } from 'objects';
import { agentsQuery } from '../src/lib/api/agents';
import { runLinesQuery, runObjectQuery, runTimelineQuery, stepToldQuery, stepTriesQuery } from '../src/lib/api/run';
import type { StepTry } from '../src/lib/api/tries';
import { stepsStamp, stepStamp } from '../src/lib/lifecyclePath';
import { linesOf, NO_TIME } from './fixtures/runs';
import { scales } from './scales';

/**
 * The run's answers for the modal of its step `step`, each under its query's key.
 * @param run The run.
 * @param step The step the modal opens.
 * @param tries Each step's tries, by step: none where not given.
 */
export const waitSeeds = (run: Run, step: string, tries: Record<string, readonly StepTry[]> = {}) => {
  const opened = [step, ...(run.spec.steps.find((s) => s.name === step)?.after ?? [])];
  return [
    [runObjectQuery(run.metadata.name).queryKey, run],
    [runLinesQuery(run.metadata.name).queryKey, linesOf(run.metadata.name)],
    [runTimelineQuery(run.metadata.name, stepsStamp(run.status.steps)).queryKey, NO_TIME],
    ...run.status.steps
      .filter((s) => opened.includes(s.name))
      .flatMap((s) => [
        [stepTriesQuery(run.metadata.name, s.name, stepStamp(s)).queryKey, tries[s.name] ?? []] as const,
        [stepToldQuery(run.metadata.name, s.name, stepStamp(s)).queryKey, null] as const,
      ]),
    [agentsQuery.queryKey, []],
    ...scales,
  ] satisfies ReadonlyArray<readonly [readonly unknown[], unknown]>;
};
