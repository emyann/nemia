/**
 * A run's setup: what must be ready before a step of it is filed, as a list of duties each with a name, who holds it, a state, a reason and
 * a message. Where a duty stands (`dutyStanding`), whether the duties keep a step from being filed (`setupHolds`) and what the pass does
 * for the workspace a filing needs (`workspaceMove`), each proved by `contracts/run-setup.contract.ts`; the duties Nemia holds itself
 * (`DUTIES`): the worktree, which a run needs, and its dependencies, which it does not; the last failure of a duty for each step, on the
 * record (`Run.setup`), which the pass alone writes (`setup.verb.ts`) since nothing else can say it later; and the list as it is served
 * (`setupOf`), Nemia's own duties and then those of the factory's programs (`duty/`), whose rows the run carries. Every other fact is
 * read off the record and the disk each time, and never written. Pure.
 */
import type { SetupDuty } from 'objects';
import type { DutyStanding, SetupFailure, SetupFound, SetupHolds, WorkspaceMoved } from '../../contracts/run-setup.contract.ts';
import { dutiesHolding, dutiesIn, dutyAt, dutyServed, dutyWords, isOwed, type DutyTold, type RunDuty } from '../duty/index.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { retryDelay } from '../workqueue/workqueue.ts';
import { installsWaited } from '../workspace/index.ts';

/**
 * Where a duty stands, and why: failed while its last failure stands, else done once what it makes is there. Pure.
 * @param facts What is there of what the duty makes, and its last failure.
 */
export const dutyStanding: DutyStanding = (facts) => {
  if (facts.failed !== null) return { state: 'failed', reason: facts.failed };
  if (facts.found === 'ready') return { state: 'done', reason: null };
  return { state: 'pending', reason: facts.found === 'removed' ? 'Removed' : 'NotMade' };
};

/**
 * Whether the duties keep what waits on them from being filed: one that is needed is not done. Pure.
 * @param duties The duties, each with whether it is needed and where it stands.
 */
export const setupHolds: SetupHolds = (duties) => duties.some((duty) => duty.required && duty.state !== 'done');

/**
 * What the pass does for a workspace a filing needs. Pure.
 * @param need Whether the record names the workspace, whether it stands on disk, and whether the wait after its last failure still runs.
 */
export const workspaceMove: WorkspaceMoved = (need) => {
  if (need.recorded && need.stands) return 'use';
  if (need.waiting) return 'wait';
  return need.recorded ? 'remake' : 'cut';
};

/** The duties of a run that cuts worktrees, in the order they are done: who holds each, and whether the run needs it before it files. */
const DUTIES = {
  worktree: { holder: 'nemia', required: true },
  dependencies: { holder: 'nemia', required: false },
} as const satisfies Record<string, Pick<SetupDuty, 'holder' | 'required'>>;

/** One of the duties, by its name. */
export type DutyName = keyof typeof DUTIES;

/** The duties' names, in the order they are done. */
const DUTY_NAMES = Object.keys(DUTIES) as DutyName[];

/** The wait after a first failure, doubled for each failure after it. */
const SETUP_RETRY_MS = 5000;

/**
 * How soon a pass comes again while a step waits for an install: the engine's feed wakes the run whose install it is, and nothing wakes
 * another that waits on the same clone's.
 */
const INSTALL_WAKE_MS = 5000;

/** The longest wait between two attempts at a duty. */
const SETUP_RETRY_MAX_MS = 5 * 60_000;

/** The last failure of `duty` for `step`, or undefined where none stands. */
const failureOf = (run: Run, duty: DutyName, step: string) => run.setup?.[duty]?.[step];

/** `run`'s failures of `duty` put as `failures`: a duty with none is left out, and so is `setup` once no duty has any. */
const putFailures = (run: Run, duty: DutyName, failures: NonNullable<Run['setup']>[DutyName]) => {
  const { [duty]: _before, ...others } = run.setup ?? {};
  const setup = { ...others, ...(failures && Object.keys(failures).length ? { [duty]: failures } : {}) };
  if (Object.keys(setup).length) run.setup = setup;
  else delete run.setup;
};

/**
 * A failed attempt at a duty written on the run, over the last one's, counted.
 * @param run The run, whose `setup` is replaced.
 * @param duty The duty that failed.
 * @param step The step it was done for.
 * @param failed Why it failed, what a person reads of it, and the worktree it was done on, absent where none was made yet.
 * @param now The time of the attempt, in milliseconds.
 */
export const setupFailed = (
  run: Run,
  duty: DutyName,
  step: string,
  failed: { readonly reason: SetupFailure; readonly message: string; readonly workspace?: string },
  now: number,
) => {
  const { reason, message, workspace } = failed;
  const count = (failureOf(run, duty, step)?.count ?? 0) + 1;
  const failure = { reason, message, at: new Date(now).toISOString(), count, ...(workspace === undefined ? {} : { workspace }) };
  putFailures(run, duty, { ...run.setup?.[duty], [step]: failure });
};

/**
 * The failure of a duty taken off the run once it is done: the step's own, and that of every other step on the same worktree, since what
 * is good for one of them is good for all. The run is left as it is where none stands.
 * @param run The run, whose `setup` is replaced.
 * @param duty The duty done.
 * @param step The step it was done for.
 * @param workspace The worktree it was done on.
 */
export const setupDone = (run: Run, duty: DutyName, step: string, workspace: string) => {
  const failures = Object.entries(run.setup?.[duty] ?? {});
  const left = failures.filter(([name, failure]) => name !== step && failure.workspace !== workspace);
  if (left.length < failures.length) putFailures(run, duty, Object.fromEntries(left));
};

/**
 * When a step's worktree is next made, in milliseconds since the epoch: at once where nothing failed, else after a wait that doubles with
 * each failure (`retryDelay`). Pure.
 * @param run The run.
 * @param step The step the worktree is for.
 */
export const nextAttempt = (run: Run, step: string) => {
  const failed = failureOf(run, 'worktree', step);
  return failed === undefined ? 0 : (Date.parse(failed.at) || 0) + retryDelay(failed.count - 1, SETUP_RETRY_MS, SETUP_RETRY_MAX_MS);
};

/** The run's setup duties a program was asked for that keep every step from being filed. */
const askedHolding = (run: Pick<Run, 'duties'>) => dutiesHolding(dutiesIn(run, 'setup').filter(isOwed), 0, null);

/**
 * When a pass must come again for the setup of steps it was due to file, or null where nothing of it is left to look at: the earliest next
 * attempt at a worktree that failed, or the longest wait from now where that moment is behind and the pass could not take it (a run the
 * limit holds); the moment a program's duty is late; and, while one keeps a step from being filed, the longest wait, since the program that
 * holds it may be gone by then; and soon, while a step waits for an install. Pure.
 * @param run The run, as the pass leaves it.
 * @param due The steps due on the pass.
 * @param now The time now, in milliseconds.
 * @param lateMs How long after its asking a program's duty is late, in milliseconds.
 * @param installing Whether the pass left something out to wait for an install.
 */
export const setupWake = (run: Run, due: readonly string[], now: number, lateMs: number, installing: boolean) => {
  const at = due
    .filter((step) => failureOf(run, 'worktree', step) !== undefined)
    .map((step) => nextAttempt(run, step))
    .map((next) => (next > now ? next : now + SETUP_RETRY_MAX_MS));
  if (due.length && askedHolding(run).length) at.push(now + SETUP_RETRY_MAX_MS);
  if (installing) at.push(now + INSTALL_WAKE_MS);
  const late = dutyAt(dutiesIn(run, 'setup'), now, [lateMs]);
  if (late !== null) at.push(late);
  return at.length ? Math.min(...at) : null;
};

/** A program's duty that is waited for as it is said before it is late, whatever the time. */
const asked = (run: Pick<Run, 'id'>, duty: RunDuty) => ({
  required: duty.required,
  state: 'pending' as const,
  message: dutyWords(duty, { run: run.id, ended: false, now: duty.askedAt ?? 0, lateMs: Number.POSITIVE_INFINITY }) ?? '',
  duty,
});

/**
 * Why a step's setup keeps it from being filed: the message of the duty it needs that failed or that a program was asked for and has not
 * done, with that program's duty, or undefined where none does. A duty the run does not need holds nothing, failed or not. Pure.
 * @param run The run.
 * @param step The step.
 */
export const heldBySetup = (run: Run, step: string) => {
  const open: readonly { required: boolean; state: 'failed' | 'pending'; message: string; duty?: RunDuty }[] = [
    ...askedHolding(run).map((duty) => asked(run, duty)),
    ...DUTY_NAMES.flatMap((duty) => {
      const failure = failureOf(run, duty, step);
      return failure ? [{ required: DUTIES[duty].required, state: 'failed' as const, message: failure.message }] : [];
    }),
  ];
  const holding = setupHolds(open) ? open.find((duty) => duty.required) : undefined;
  return holding && { message: holding.message, ...(holding.duty === undefined ? {} : { duty: holding.duty }) };
};

/** How a step its setup holds reads, before why. */
export const SETUP_WAIT = 'waiting on setup';

/** What a person reads of a duty that is not done and did not fail, by why. */
const pendingWords = (run: Run, duty: DutyName, found: SetupFound) => {
  if (run.cancelledAt) return 'it was cancelled, so nothing more of it runs. Start a new run for more work on it: nemia start';
  const [install] = duty === 'dependencies' && !run.pruned ? installsWaited(run) : [];
  if (install) return `its packages are being installed by the task ${install.task}, and its next step waits for them`;
  const it = duty === 'worktree' ? 'its worktree' : 'its dependencies';
  if (found === 'yet') return `${it} ${duty === 'worktree' ? 'is' : 'are'} made when its first step starts`;
  if (run.pruned?.artifacts)
    return `${it} and its files were removed, so nothing more of it can run. Start a new run for more work on it: nemia start`;
  if (duty === 'dependencies') return 'its dependencies are installed again once its worktree is back';
  return 'its worktree was removed. A retry, a round, an approval or a merge makes it again from its branch, without the files git ignores';
};

/** What is there of a run's worktrees: none cut yet, every one it cut, or one of them gone. */
const foundOf = (run: Run, stands: (workspace: string) => boolean) => {
  if (run.pruned) return 'removed' satisfies SetupFound;
  const cut = [...new Set(Object.values(run.steps).flatMap((record) => (record.workspace ? [record.workspace] : [])))];
  if (!cut.length) return 'yet' satisfies SetupFound;
  return (cut.every(stands) ? 'ready' : 'removed') satisfies SetupFound;
};

/**
 * A run's setup as it is served: each duty, its state worked out now, Nemia's own where the run cuts worktrees and then its programs'.
 * Pure.
 * @param run The run.
 * @param stands Whether a workspace is on disk: asked until one is not, and never of a run whose worktrees were removed.
 * @param told What the programs' duties are told against.
 */
export const setupOf = (run: Run, stands: (workspace: string) => boolean, told: DutyTold) => [
  ...ownSetup(run, stands),
  ...dutiesIn(run, 'setup').map((duty) => dutyServed(duty, told)),
];

/** Nemia's own duties of the run's setup: none for a run that cuts no worktree. */
const ownSetup = (run: Run, stands: (workspace: string) => boolean) => {
  if (!isRepositoryRun(run) || !run.isolate) return [];
  const found = foundOf(run, stands);
  const installing = !run.pruned && !run.cancelledAt && installsWaited(run).length > 0;
  return DUTY_NAMES.map((name) => {
    const failure = run.pruned ? undefined : Object.values(run.setup?.[name] ?? {})[0];
    const { state, reason } = dutyStanding({
      found: installing && name === 'dependencies' ? 'yet' : found,
      failed: failure?.reason ?? null,
    });
    const message = state === 'done' ? null : (failure?.message ?? pendingWords(run, name, found));
    return { name, ...DUTIES[name], state, reason, message } satisfies SetupDuty;
  });
};
