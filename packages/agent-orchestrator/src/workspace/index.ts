/** The face of `workspace/`: where a step works, what its worktree is given, and the installs a run waits on, by name. */
export {
  GIVEN,
  LINE_NAME,
  cutName,
  depsLines,
  downstreamOf,
  givenPlan,
  handOffDue,
  homeOf,
  inputsGiven,
  inside,
  ranShape,
  workspacePlan,
} from './workspace.ts';
export type { Given, GivenInputs, Provisioned, WorkspacePlan } from './workspace.ts';
export { installsHolding, installsWaited, isInstallTask, judgedTasks, ownInstallTasks } from './install.ts';
