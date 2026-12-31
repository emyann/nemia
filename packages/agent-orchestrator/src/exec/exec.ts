/**
 * A command run in a run's folder behind the wall, decided: which folders a run reaches (`execReaches`) and why one is not run
 * (`execRefusal`), both proved by `contracts/exec-refusal.contract.ts`; what its follower does at each read (`execNext`, proved by
 * `contracts/exec-follow.contract.ts`); the ids its tasks are filed under; and what its end is told as. Pure: `exec.verb.ts` reads, files
 * and follows.
 */
import type { ExecEnded } from 'objects';
import type { ExecNextOf } from '../../contracts/exec-follow.contract.ts';
import type { ExecReaches, ExecRefused } from '../../contracts/exec-refusal.contract.ts';
import { attemptVerdict } from '../check/index.ts';
import type { AttemptReason } from '../timeline/index.ts';

/** Whether `p` lies inside the folder `folder`. */
const inside = (folder: string, p: string) => p.startsWith(folder + '/');

/**
 * Whether two folders share a tree: one is the other, or lies inside it, so that what writes one may write the other. Pure.
 * @param a A folder, by its real path.
 * @param b The other, by its real path.
 */
export const sameTree = (a: string, b: string) => a === b || inside(a, b) || inside(b, a);

/**
 * Whether a folder is one of the run's: in its repository, and in no other run's worktree. Pure.
 * @param at The folder, the repository it is in as the run's place answers it, and where the store keeps the worktrees.
 */
export const execReaches: ExecReaches = (at) => at.root === at.repo && (!inside(at.worktrees, at.dir) || inside(at.own, at.dir));

/**
 * Why a command is not run, or null where it is: who asks first, and for one a program asks that names a Secret, whether its own
 * definition names the key, then the folder, then a key
 * it names with no value, then what is at work there, then the store. Pure.
 * @param asked Who asks, whether the command names a Secret, one the asker's own definition names or another, and what is known of the
 * folder and the store.
 */
export const execRefusal: ExecRefused = (asked) => {
  if (asked.asker !== 'person' && !(asked.asker === 'program' && asked.ownFactory && asked.names !== 'others')) return 'NotAllowed';
  if (!asked.reached) return 'OutsideRun';
  if (asked.awaited) return 'SecretAwaited';
  if (asked.busy) return 'Busy';
  return asked.paused ? 'Paused' : null;
};

/**
 * The id of the run's `n`-th command, whichever folder it ran in: the dot keeps it apart from every step's.
 * @param run The run's id.
 * @param n Which of the run's commands, from 1.
 */
export const execTaskId = (run: string, n: number) => `${run}-exec.${n}`;

/**
 * Whether a task's id is that of a command asked in a run's folder.
 * @param taskId The task's id.
 */
export const isExecTask = (taskId: string) => /-exec\.\d+$/.test(taskId);

/**
 * What the follower of a command does once it read its task: follows it, gives up on it, or tells its caller how it is over. Pure.
 * @param seen The task as this read finds it, and what its follower did already.
 */
export const execNext: ExecNextOf = (seen) => {
  if (seen.settled) return seen.givenUp && !seen.started ? 'notAdmitted' : 'ended';
  const outOfTime = seen.startWithinMs !== null && seen.waitedMs >= seen.startWithinMs;
  return outOfTime && !seen.started && !seen.givenUp ? 'giveUp' : 'follow';
};

/** What an end other than an exit is told as, by why the attempt ended. */
const ENDS = {
  deadline: 'DeadlineExceeded',
  operator: 'Stopped',
  harness: 'Killed',
  lost: 'Lost',
  unstartable: 'NotStarted',
} as const satisfies Record<AttemptReason, ExecEnded['reason']>;

/**
 * How a command ended: the code it exited with, or why it has none. A stop before its first attempt has none to read. Pure.
 * @param attempt The task's last attempt, undefined where it had none.
 */
export const execEnd = (attempt: { readonly exitCode?: number | null; readonly reason?: AttemptReason | null } | undefined) => {
  const verdict = attemptVerdict(attempt);
  if (verdict !== 'unfinished') return { reason: 'Exited', exitCode: verdict } satisfies ExecEnded;
  const reason = attempt === undefined ? 'operator' : (attempt.reason ?? null);
  return { reason: reason === null ? 'Lost' : ENDS[reason], exitCode: null } satisfies ExecEnded;
};
