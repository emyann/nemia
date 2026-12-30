/** A run as the landing's programs read it, and what its land step's conditions say as the api serves them. Pure. */
import type { Run } from '@nemia/sdk';
import type { GatedRun } from './accepted.ts';

/** A condition as the api serves it for a step's try. */
export type Standing = {
  readonly name: string;
  readonly try: number;
  readonly status?: string | null;
  readonly reason?: string | null;
  readonly message?: string | null;
};

/** A check of a step's current try, with the condition it waits on where it waits on one. */
export type ServedCheck = { name: string; verdict: { result: string } | null; condition?: Standing };

/** A step of a served run, as far as the programs read one. */
export type ServedStep = GatedRun['status']['steps'][number] & {
  name: string;
  status: string;
  workspace: string | null;
  branch: string | null;
  current: { try: number } | null;
  check: ServedCheck | null;
  checks?: ServedCheck[];
};

/** A served run, as far as the programs read one. */
export type ServedRun = {
  metadata: { name: string; labels?: Record<string, string> };
  spec: GatedRun['spec'] & { repo: string | null; branch: string | null; brief: string };
  status: { startedAt: string | null; steps: ServedStep[] };
};

/**
 * The run a hook is handed, with the rest of what the api serves of it, which the SDK's own type leaves out.
 * @param run The run.
 */
export const servedOf = (run: Run) => run as unknown as ServedRun;

/** The code of a condition `Unknown` whose work was sent back to the implementer: it is left alone until the try is moved behind. */
export const SENT_BACK = 'SentBack';

/** The checks of a step's current try. */
const checksOf = (step: ServedStep) => step.checks ?? (step.check ? [step.check] : []);

/**
 * The check of the step that waits on a condition; undefined where none does.
 * @param step The step.
 * @param name The condition.
 */
export const waitOn = (step: ServedStep, name: string) => checksOf(step).find((c) => c.condition?.name === name);

/**
 * Whether what is served of a condition is decided for the try, True or False.
 * @param was What is served.
 */
export const decidedIn = (was: { readonly status?: string | null } | undefined) => was?.status === 'True' || was?.status === 'False';

/** The first step of the run on a result branch, `wf/<id>/…`, and in a folder where `placed`. */
const workOf = (r: ServedRun, placed: boolean) =>
  r.status.steps.find((s) => (!placed || s.workspace !== null) && s.branch?.startsWith(`wf/${r.metadata.name}/`));

/**
 * The run's result branch: the one of its first step on a branch of its own; undefined where none is.
 * @param r The run.
 */
export const branchOf = (r: ServedRun) => workOf(r, false)?.branch ?? undefined;

/**
 * The folder the run's repository is read in: the workspace of its first step on a result branch, else the repository's own checkout.
 * @param r The run.
 */
export const folderOf = (r: ServedRun) => workOf(r, true)?.workspace ?? r.spec.repo ?? undefined;

/**
 * The run's land step: the one that waits on `landed`.
 * @param r The run.
 */
export const landStepOf = (r: ServedRun) => r.status.steps.find((s) => waitOn(s, 'landed') !== undefined)?.name ?? 'land';

/**
 * The codes a `landed` written Unknown frees the slot with: the work is on its way back, a person is asked for files, or a run that gave
 * the slot up so waits to take it again. No other run waits behind any of them.
 */
const FREES_SLOT: readonly string[] = [SENT_BACK, 'AwaitingFiles', 'Behind'];

/**
 * Whether what is said of `landed` leaves the slot to another run: it is decided, or it waits on what is not the landing's.
 * @param said What is served of `landed`, or about to be written.
 */
export const freesSlot = (said: { readonly status?: string | null; readonly reason?: string | null } | undefined) =>
  decidedIn(said) || (said?.status === 'Unknown' && FREES_SLOT.includes(said.reason ?? ''));

/** Whether the step's turn was given with the slot, not beside it. */
const takesSlot = (step: ServedStep) => {
  const turn = waitOn(step, 'turn')?.condition;
  return turn?.status === 'True' && turn.reason !== 'Parallel';
};

/**
 * The step of the run that stands on its landing: checking a try whose `landed` is not decided; undefined where none does.
 * @param r The run.
 */
export const landingOf = (r: ServedRun) =>
  r.status.steps.find((s) => s.status === 'checking' && waitOn(s, 'landed') !== undefined && !decidedIn(waitOn(s, 'landed')?.condition));

/**
 * Whether the api serves the run as holding the landing's slot: `turn` True for its try, with the slot, and `landed` not freeing it.
 * @param r The run.
 */
export const holds = (r: ServedRun) => {
  const step = landingOf(r);
  return step !== undefined && takesSlot(step) && !freesSlot(waitOn(step, 'landed')?.condition);
};

/**
 * Where a run stands among those that land, as text to sort by: the one started first ahead, one not started last, then by name.
 * @param r The run.
 */
export const ageOf = (r: ServedRun) => `${r.status.startedAt ?? '~'} ${r.metadata.name}`;
