/**
 * The one reader of a job's phase: a fix (`fix.verb.ts`) and an upgrade (`release/upgrade-job.verb.ts`) are command tasks filed on the
 * runtime, and what the engine holds of the task says where each stands. A task the engine holds no filing of is no job.
 */
import type { JobPhaseOf } from '../../contracts/job-phase.contract.ts';

/**
 * The phase of the job whose task is `task`: none where the engine holds no filing of it (never filed, or forgotten); else `succeeded`
 * or `failed` as it settled (`stopped` counts as failed), `running` once an attempt began, else `pending`.
 * @param task What the engine's view of the task says: when it was filed, how it settled and its attempts.
 */
export const jobPhaseOf: JobPhaseOf = (task) => {
  if (task.filedAt === undefined) return undefined;
  if (task.settled !== null) return task.settled === 'succeeded' ? 'succeeded' : 'failed';
  return task.attempts.length > 0 ? 'running' : 'pending';
};
