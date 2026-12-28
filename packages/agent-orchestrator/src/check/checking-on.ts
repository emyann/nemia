/**
 * What a step under its checks is on now (`checkingOn`, proved by contracts/checking-on.contract.ts), and the reading of its checks into
 * what that choice takes (`checkingOf`), off the same standings the pass files by (`checksDue`). Pure.
 */
import type { CheckingCheck, CheckingOnOf, CheckStands } from '../../contracts/checking-on.contract.ts';
import type { Run, TaskPhase } from '../record/record.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import { checkStandings, currentCheckTask, stepChecksDue } from './checks-due.ts';

/**
 * What a step's checking is on: `command` while a check's command runs on this machine, `condition` once all that is left of it is a
 * condition another writes, and `start` for anything else, a command of its own having yet to start.
 * @param checks The step's checks, each by what it is on and where it stands.
 */
export const checkingOn: CheckingOnOf = (checks) => {
  if (checks.some((c) => c.on === 'command' && c.stands === 'running')) return 'command';
  if (checks.some((c) => c.on === 'command' && (c.stands === 'due' || c.stands === 'queued'))) return 'start';
  return checks.some((c) => c.on === 'condition' && c.stands !== 'later' && c.stands !== 'settled') ? 'condition' : 'start';
};

/**
 * What the checks of `step` are on, on its current try (`checkingOn`): each check read where the pass reads it, `due` where the pass
 * would file it now, and running only while an attempt of its task is in flight.
 * @param run The run, whose record names the step's checks.
 * @param step The step, whose plan of checks is read.
 * @param phaseOf The phase of a task the engine holds, by its id: `unknown` for one it has no record of.
 * @param inFlight Whether an attempt of a task has begun and not ended, by the task's id.
 */
export const checkingOf = (run: Run, step: StepSpec, phaseOf: (taskId: string) => TaskPhase, inFlight: (taskId: string) => boolean) => {
  const standing = checkStandings(run, step, phaseOf);
  const due = new Set(stepChecksDue(run, step, phaseOf).file);
  const standsOf = (name: string) => {
    const at = standing(name);
    const open: CheckStands = inFlight(currentCheckTask(run, step.name, name)) ? 'running' : 'queued';
    const unfiled: CheckStands = due.has(name) ? 'due' : 'later';
    return at === 'waiting' ? unfiled : at === 'running' ? open : 'settled';
  };
  return checkingOn(
    stepChecks(step).map(
      (c) => ({ on: c.condition === undefined ? 'command' : 'condition', stands: standsOf(c.name) }) satisfies CheckingCheck,
    ),
  );
};
