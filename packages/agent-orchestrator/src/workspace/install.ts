/**
 * The install of a folder's dependencies as a task of the engine: what a pass does about it (`installMove`, proved by
 * `contracts/install-move.contract.ts`), the ids its tasks are filed under, and what a run's record says of them (`Run.installs`). An
 * install runs the scripts its packages and its `package.json` name, which are a branch's, so it runs where a check runs, behind the wall,
 * and never as a process of the daemon. Pure: `install.verb.ts` files and reads.
 */
import { createHash } from 'node:crypto';
import type { InstallMoved } from '../../contracts/install-move.contract.ts';
import { runTasks, type Run } from '../record/record.ts';

/**
 * What a pass does about the install of a folder's dependencies: an end is told before anything else, an install at work is waited for, and
 * a new one is filed only where one is due. Pure.
 * @param seen Whether an install is due, and where the last one filed for the folder stands.
 */
export const installMove: InstallMoved = (seen) => {
  if (seen.task === 'atWork') return 'wait';
  if (seen.task === 'succeeded') return 'installed';
  if (seen.task === 'failed') return 'notInstalled';
  return seen.due ? 'file' : 'goOn';
};

/**
 * A folder's name in an id or beside others' in the store: the start of its path's digest.
 * @param folder The folder, absolute.
 */
export const folderHash = (folder: string) => createHash('sha256').update(folder).digest('hex').slice(0, 12);

/**
 * The id of a run's `n`-th install of a folder, derived so that a pass that dies between filing it and writing the run down finds it again.
 * The dot keeps it apart from every step's: a step's name has none.
 * @param run The run that files it.
 * @param folder The folder installed, absolute.
 * @param n Which of the run's installs of that folder, from 1.
 */
export const installTaskId = (run: Pick<Run, 'id'>, folder: string, n: number) => `${run.id}-install.${folderHash(folder)}.${n}`;

/**
 * Whether a task's id is an install's, whichever run filed it.
 * @param taskId The task's id.
 */
export const isInstallTask = (taskId: string) => /-install\.[0-9a-f]{12}\.\d+$/.test(taskId);

/**
 * The installs a run waits on whose end no pass has told yet.
 * @param run The run.
 */
export const installsWaited = (run: Pick<Run, 'installs'>) => Object.values(run.installs ?? {}).filter((install) => !install.told);

/**
 * The tasks of the installs a run waits on that keep a step from being filed, that step alone where one is named: none for a run that was
 * cancelled or whose worktrees were removed, nothing more of which is filed.
 * @param run The run.
 * @param step The step kept waiting; every one where not given.
 */
export const installsHolding = (run: Pick<Run, 'installs' | 'cancelledAt' | 'pruned'>, step?: string) =>
  run.cancelledAt || run.pruned
    ? []
    : installsWaited(run).flatMap(({ task, steps = [] }) => ((step === undefined ? steps.length > 0 : steps.includes(step)) ? [task] : []));

/**
 * Every task a run's judgement reads: those its steps filed (`runTasks`), and the installs that keep one from being filed.
 * @param run The run.
 */
export const judgedTasks = (run: Pick<Run, 'steps' | 'installs' | 'cancelledAt' | 'pruned'>) => [...runTasks(run), ...installsHolding(run)];

/**
 * Every install task the run filed itself, never one of another run's it waited on.
 * @param run The run.
 */
export const ownInstallTasks = (run: Pick<Run, 'id' | 'installs'>) =>
  Object.entries(run.installs ?? {}).flatMap(([folder, install]) =>
    Array.from({ length: install.filed }, (_, i) => installTaskId(run, folder, i + 1)),
  );
