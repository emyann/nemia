/**
 * What a command the run files beside a step is mounted (a check, a command node, a script condition): what its environment names and what
 * its step was given (`checkMountsOf`), by the decision its contract proves (`checkMounts`, `contracts/check-mounts.contract.ts`). Pure.
 */
import type { Beside } from '../../../contracts/beside-mounts.contract.ts';
import type { CheckMount, CheckMounts, MountsOnce } from '../../../contracts/check-mounts.contract.ts';
import { stepMounts } from '../../factory/factory.ts';
import { volumeMounts } from '../../factory/volume/index.ts';
import { besideMounts } from '../../filed/beside/beside.ts';
import { isRemoteHarness } from '../../harness/harness.ts';
import type { Run } from '../../record/record.ts';
import type { StepSpec } from '../../step/step.ts';
import { writesNothing } from '../../workflow/index.ts';
import type { CheckEnv } from '../check.ts';

/**
 * A list of mounts with each path once, the first of its entries kept. Pure.
 * @param mounts The mounts, a path named twice or more among them.
 * @public
 */
export const mountsOnce: MountsOnce = (mounts) => mounts.filter((m, i) => mounts.findIndex((o) => o.path === m.path) === i);

/**
 * The folders and files a check is mounted: its step's artifacts folder, written; what it only reads, read-only whatever its step was
 * given; then each other path its step was given, at the step's own mode, but the workspace, which is its working directory. Pure.
 * @param given The paths the check is told and what its step was given.
 * @public
 */
export const checkMounts: CheckMounts = (given) =>
  mountsOnce([
    { path: given.files, readOnly: false },
    ...given.reads.map((path) => ({ path, readOnly: true })),
    ...given.granted.filter((m) => m.path !== given.workspace && m.path !== given.files && !given.reads.includes(m.path)),
  ]);

/**
 * The mount `m` as a command's task takes it: its path, its mode and where this machine has it alone, for the system that runs the command
 * (`backendOnly`), since a command's harness has no rule about a folder. A volume's switches, frozen with it, are a session's, and the
 * runtime refuses them on a task. Pure.
 * @param m The mount, a volume's switches beside it or not.
 */
export const commandMount = (m: CheckMount) => {
  const mount = { path: m.path, readOnly: m.readOnly, backendOnly: true as const };
  return m.from === undefined ? mount : { ...mount, from: m.from };
};

/**
 * What a command filed beside a step is mounted, for the system that runs it alone (`commandMount`): what `env` names, so what a command is
 * told of is there, and what its step was given beyond the workspace (the run's mounts, the factory's volumes and what the workspace needs
 * besides itself), none of the first two where the step ran on a remote agent.
 * @param run The run: the folders and the factory's volumes it mounts.
 * @param step The step the command is filed beside: its harness, its `writable:` and its fence.
 * @param env What the command is told (`checkEnvOf`), every path absolute and resolved.
 * @param t What the run's place says the workspace needs besides itself, and what else the command only reads.
 */
export const checkMountsOf = (
  run: Pick<Run, 'mounts' | 'volumes'>,
  step: StepSpec,
  env: CheckEnv,
  t: { beside: readonly Beside[]; reads?: readonly string[] },
) => {
  const told = isRemoteHarness(step.harness) ? [] : [...(stepMounts(step, run.mounts) ?? []), ...volumeMounts(step, run.volumes)];
  const beside = besideMounts({ beside: t.beside, mounted: told.map((m) => m.path), writes: !writesNothing(step) });
  const reads = [env.WF_CLOSEOUT, env.WF_WORKFLOW_FILES, env.WF_CARRIED_FILES, ...(t.reads ?? [])].filter((p) => p !== undefined);
  return checkMounts({ workspace: env.WF_WORKSPACE, files: env.WF_ARTIFACTS, reads, granted: [...told, ...beside] }).map(commandMount);
};
