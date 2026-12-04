/**
 * The phase of a job the server files on the runtime as a command task — a fix (src/needs/fix.verb.ts) or an upgrade
 * (src/release/upgrade-job.verb.ts) — off what the engine holds of its task (agent-orchestrator, src/needs/job.ts, `jobPhaseOf`): the
 * one reader of both, so every read of a fix or an upgrade, its follow, its standing and whether one is at work agree.
 *
 * A job's record is written before its task is filed, so a record always names a task; a task the engine holds no filing of (`filedAt`
 * absent: never filed, the start having died between the two, or forgotten since) is no job at all, never `pending` forever, and each
 * reader says so: a read by id is refused, a follow ends, a start is not held back by it, and the last one shown is none.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FixPhase } from 'objects';

/**
 * What the reader reads of a job's task, as the engine's view of it says (`TaskView['state']`): when it was filed (absent where the
 * engine holds no filing), how it settled (null while it has not), and the attempts that began.
 */
export type JobTask = {
  readonly filedAt?: string;
  readonly settled: 'succeeded' | 'failed' | 'stopped' | null;
  readonly attempts: readonly unknown[];
};

/** Whether the engine holds a filing of `task`. */
const filed = (task: JobTask) => task.filedAt !== undefined;

const jobPhaseSpec = spec<(task: JobTask) => FixPhase | undefined>({
  ensures: {
    aTaskNeverFiledIsNoJob: {
      description: 'A task the engine holds no filing of is no job: never pending, whatever else its view says',
      condition: ({ input: [task], output }) => filed(task) || output === undefined,
    },
    aFiledTaskIsAJob: {
      description: 'A task the engine holds a filing of is a job, in one of the four phases',
      condition: ({ input: [task], output }) => !filed(task) || output !== undefined,
    },
    succeededExactlyOnSuccess: {
      description: 'A job succeeded exactly where its filed task settled succeeded',
      condition: ({ input: [task], output }) => (output === 'succeeded') === (filed(task) && task.settled === 'succeeded'),
    },
    failedOnAnyOtherEnd: {
      description: 'A job failed exactly where its filed task settled any other way: failed, or stopped',
      condition: ({ input: [task], output }) =>
        (output === 'failed') === (filed(task) && task.settled !== null && task.settled !== 'succeeded'),
    },
    runningOnceAnAttemptBegan: {
      description: 'A job runs exactly where its filed task has not settled and an attempt of it began',
      condition: ({ input: [task], output }) =>
        (output === 'running') === (filed(task) && task.settled === null && task.attempts.length > 0),
    },
    pendingUntilAnAttemptBegins: {
      description: 'A job is pending exactly where its filed task has not settled and no attempt of it began yet',
      condition: ({ input: [task], output }) =>
        (output === 'pending') === (filed(task) && task.settled === null && task.attempts.length === 0),
    },
  },
});

/** `jobPhaseOf`'s type, which src/needs/job.ts takes. */
export type JobPhaseOf = Implementation<typeof jobPhaseSpec>;
