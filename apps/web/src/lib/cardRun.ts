import type { Run } from 'objects';
import { isAtWork } from 'objects';
import { joinAt, joinSaid } from './joinSays.ts';

/**
 * Where a card's run is, in a few words: the step it waits on a person at, else the step at work, else how far the join it waits at is;
 * a join that asks the person itself says its count and the parts that need them. Null for a run at none of these.
 * @param status The run's status, as the api serves it.
 */
export const runPlace = (status: Pick<Run['status'], 'waitingOnYou' | 'steps' | 'joining'>) => {
  const [waiting] = status.waitingOnYou;
  const join = joinAt(status);
  if (waiting !== undefined && waiting !== status.joining?.step) return `waits on you at ${waiting}`;
  const working = waiting === undefined ? status.steps.find((step) => isAtWork(step.phase))?.name : undefined;
  if (working !== undefined) return `at ${working}`;
  if (join !== undefined) return joinSaid(join);
  return waiting === undefined ? null : `waits on you at ${waiting}`;
};
