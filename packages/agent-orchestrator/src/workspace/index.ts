/** The face of `workspace/`: where a step works, what its worktree is given, and the installs a run waits on, by name. */
export {
  GIVEN,
  LINE_NAME,
  cutName,
  depsLines,
  downstreamOf,
  givenPlan,
  handOffDue,
  inputsGiven,
  inside,
  ranShape,
  workspacePlan,
} from './workspace.ts';
export type { Given, GivenInputs, Provisioned, WorkspacePlan } from './workspace.ts';
export { installsWaited, isInstallTask, ownInstallTasks } from './install.ts';
