/**
 * Which of the tasks Nemia files for itself, of no run, the sweep asks the engine to forget (agent-orchestrator,
 * src/forget/own/own.ts): `jobsLetGo` for the jobs that end (the server's upgrades, a need's fixes, a harness's check turns, the installs
 * of the local servers' packages), asked once for each kind, and `programsLetGo` for the tasks of the factories' programs. Neither says
 * whether a task has settled: the sweep asks the engine, which refuses to forget one at work (`engineForgetting`, the runtime's `forget`),
 * so what these answer is only what may go once it has settled. The laws speak of the answer, never of how the store is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A job as the sweep finds it: its task's id, when it was started (`at`, in milliseconds), and whether a page still reads it whatever its
 * age (`read`: the store's last upgrade, the newest fix of a need, a harness's latest check turn, the install a package waits on).
 */
export type OwnJob = { readonly id: string; readonly at: number; readonly read: boolean };

/** How long a job is kept from its start (`keptForMs`), and how many of the newest of its kind are kept whatever their age (`last`). */
export type JobsKept = { readonly keptForMs: number; readonly last: number };

/** Whether a number is a whole one, not below zero. */
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** Whether the job was started less than `keptForMs` before `now`. */
const recent = (job: OwnJob, now: number, kept: JobsKept) => now - job.at < kept.keptForMs;

const jobsLetGoSpec = spec<(jobs: readonly OwnJob[], now: number, kept: JobsKept) => readonly string[]>({
  /**
   * The jobs are of one kind, each once, newest first: the laws read that order only as "the first `last`", and a test holds the sort.
   */
  requires: ({ input: [jobs, now, kept] }) =>
    count(now) &&
    count(kept.keptForMs) &&
    count(kept.last) &&
    jobs.every((job) => count(job.at)) &&
    jobs.every((a, i) => jobs.every((b, j) => j <= i || a.id !== b.id)),
  ensures: {
    neverOneAPageReads: {
      description: 'A job a page still reads is never let go, whatever its age',
      condition: ({ input: [jobs], output }) => output.every((id) => jobs.every((job) => job.id !== id || !job.read)),
    },
    neverARecentOne: {
      description: 'A job started within the time jobs are kept is never let go',
      condition: ({ input: [jobs, now, kept], output }) =>
        output.every((id) => jobs.every((job) => job.id !== id || !recent(job, now, kept))),
    },
    neverTheLastFew: {
      description: 'The newest few jobs of a kind are never let go, so a person can still read what happened last',
      condition: ({ input: [jobs, , kept], output }) => output.every((id) => jobs.every((job, i) => i >= kept.last || job.id !== id)),
    },
    onlyWhatWasFound: {
      description: 'Only a job the sweep found is let go',
      condition: ({ input: [jobs], output }) => output.every((id) => jobs.some((job) => job.id === id)),
    },
    everyOtherGoes: {
      description: 'Every job that is old, read by no page and not among the newest few is let go',
      condition: ({ input: [jobs, now, kept], output }) =>
        jobs.every((job, i) => i < kept.last || job.read || recent(job, now, kept) || output.includes(job.id)),
    },
  },
});

/** `jobsLetGo`'s type, which `src/forget/own/own.ts` takes. */
export type JobsLetGo = Implementation<typeof jobsLetGoSpec>;

/**
 * What names a program's task now: the ids the factories declare and those of the controller's record (`named`), and whether every
 * factory's declarations were read (`whole`): one that was not may declare any of them.
 */
export type ProgramsNamed = { readonly named: readonly string[]; readonly whole: boolean };

const programsLetGoSpec = spec<(filed: readonly string[], now: ProgramsNamed) => readonly string[]>({
  /** The engine holds each task once. */
  requires: ({ input: [filed] }) => filed.every((a, i) => filed.every((b, j) => j <= i || a !== b)),
  ensures: {
    neverOneStillNamed: {
      description: 'The task of a program a factory declares, or that the controller still follows, is never let go',
      condition: ({ input: [, now], output }) => output.every((id) => !now.named.includes(id)),
    },
    nothingWhileOneIsUnread: {
      description: 'While the declarations of one factory do not read, no program task is let go',
      condition: ({ input: [, now], output }) => now.whole || output.length === 0,
    },
    onlyWhatIsFiled: {
      description: 'Only a program task the engine holds is let go',
      condition: ({ input: [filed], output }) => output.every((id) => filed.includes(id)),
    },
    everyOtherGoes: {
      description: 'With every declaration read, each program task nothing names any more is let go',
      condition: ({ input: [filed, now], output }) => !now.whole || filed.every((id) => now.named.includes(id) || output.includes(id)),
    },
  },
});

/** `programsLetGo`'s type, which `src/forget/own/own.ts` takes. */
export type ProgramsLetGo = Implementation<typeof programsLetGoSpec>;
