/**
 * Which of the tasks Nemia files for itself, of no run, may be forgotten: the rule kept by `jobsLetGo` and `programsLetGo` and proved by
 * `contracts/own-tasks.contract.ts`. Kept: a job started within the week (`JOBS_KEPT`), the three newest of its kind and one a page still
 * reads; a program's task a factory declares or the controller follows. Pure: `sweep.verb.ts` reads what is there and asks the engine,
 * which alone says what has settled.
 */
import type { JobsKept, JobsLetGo, OwnJob, ProgramsLetGo } from '../../../contracts/own-tasks.contract.ts';

export type { OwnJob } from '../../../contracts/own-tasks.contract.ts';

/** How many days a job is kept from its start, which the refusal of a forgotten one says. */
export const JOBS_KEPT_DAYS = 7;

/** What is kept of each kind of job: those of the last `JOBS_KEPT_DAYS`, and the three newest whatever their age. */
export const JOBS_KEPT = { keptForMs: JOBS_KEPT_DAYS * 86_400_000, last: 3 } satisfies JobsKept;

/**
 * The jobs of one kind newest first, as `jobsLetGo` takes them: by their start, then by id, so two started at once still order.
 * @param jobs The jobs of one kind.
 */
export const newestJobs = (jobs: readonly OwnJob[]) => [...jobs].sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));

/**
 * The jobs of one kind that may be forgotten once they have settled.
 * @param jobs The jobs of one kind, newest first (`newestJobs`).
 * @param now The time now, in milliseconds.
 * @param kept How long a job is kept, and how many of the newest.
 */
export const jobsLetGo: JobsLetGo = (jobs, now, kept) =>
  jobs.filter((job, i) => i >= kept.last && !job.read && now - job.at >= kept.keptForMs).map((job) => job.id);

/**
 * The programs' tasks that may be forgotten once they have settled.
 * @param filed The ids of the programs' tasks the engine holds.
 * @param now What names a program's task now, and whether every factory's declarations were read.
 */
export const programsLetGo: ProgramsLetGo = (filed, now) => (now.whole ? filed.filter((id) => !now.named.includes(id)) : []);
