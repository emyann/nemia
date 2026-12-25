/**
 * A person's try of a step, from the run's side: what may be asked (`retryable`), the tries due now (`retriesDue`), and what `nemia get
 * runs` and `nemia decide` say of them (`tryNote`, `retryLines`, `answerLines`, `deniedOffer`, `overBudgetLine`). Pure; the ask itself,
 * and the record of a try, are `retry-ask.ts`'s, and what `nemia retry` refuses (`retryRefusal`) is `retry-refusal.ts`'s.
 */
import { filesGoneWords } from '../forget/prune/prune.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import {
  DENIED_SHOWN,
  firstSentence,
  oneLine,
  refusedCheck,
  askedOf,
  takesAsks,
  SETTLED,
  tryOf,
  type CloseoutAsked,
  type Run,
  type StepRecord,
  type StepStatus,
  type TaskPhase,
} from '../record/record.ts';
import { REASON_OF, type QualifiedStep } from '../phase/phase.ts';
import { satisfiesAfter, stepMeaningOf } from '../step-meaning/step-meaning.ts';
import type { Closeout } from '../closeout/index.ts';
import { closeoutRefusals } from '../question/index.ts';
import {
  aboveWord,
  capOf,
  hasGate,
  loopOf,
  loopOver,
  overBudget,
  ownStatus,
  raiseOf,
  roundIn,
  roundWord,
  spentWord,
  standing,
  type Raise,
  type RoundAsk,
  type SpendOf,
} from '../status/status.ts';
import { approvalOf, holdOf } from '../wait-point/wait-point.ts';
import { budgetWord, dollars } from '../money/money.ts';
import type { Verdict } from '../check/index.ts';
import { checkFailureAction, checksPhase } from '../check/index.ts';
import { retriesSpent, signoffDue, type EarlierTry, type Retry, type RetryAsk, type RetryMode } from './retry-ask.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import type { Decision, Offer } from '../decide/decide.ts';
import { allowRuleOf, disallowedBy, refusedCallsOf, type DeniedAt, type RefusedCalls } from '../keys/index.ts';
import { heldLater } from '../round/round.ts';
import { answersOr } from '../question/index.ts';
import type { MostSpent, RaiseVerdictOf } from '../../contracts/raise.contract.ts';
import type { CheckUnblock, RaiseBy } from 'objects';
import type { OutOfMemoryKill } from '../../contracts/out-of-memory.contract.ts';
import { blockedRecheck, blockedRecheckRead, type TipOf } from './blocked-recheck.ts';
import { waitFiled } from '../wait-node/index.ts';
import { rejudgedConditions } from '../condition/condition.ts';
import { mergeMoves } from '../merge/merge.ts';

/**
 * What the kernel's OOM killer did to each step's current check, and whose memory ran out (`outOfMemory`, read by `checkKills` in
 * src/views/views.verb.ts): undefined where it killed nothing of it. A machine's kill is no verdict on the work, so `retries:` runs the
 * check again rather than continue the session (`retriesDue`).
 */
export type CheckKillOf = (step: string) => OutOfMemoryKill | undefined;

/**
 * What the writer of a step's failed condition said unblocks it (`--unblock`), by the conditions its checks wait on that were written
 * False for the try it is on: the first that said one, or undefined where none did. Pure.
 * @param step The step, whose checks name the conditions they wait on.
 * @param record The step's record, which holds what was written for the try it is on.
 */
export const writtenUnblock = (step: Pick<StepSpec, 'check' | 'checks'>, record: StepRecord | undefined) =>
  stepChecks(step)
    .flatMap((c) => (c.condition === undefined ? [] : [record?.conditions?.[c.condition]]))
    .find((w) => w?.status === 'False' && w.unblock !== undefined)?.unblock;

/** Whether the machine, not the check's own limit, ran out of memory and killed a process of a step's current check. */
const machineKilled = (checkKillOf: CheckKillOf, step: string) => checkKillOf(step)?.by === 'machine';

/**
 * What a person may ask for a step, and the status that says why. Pure.
 *
 * Only a try that is over and let nothing that waits on it run: its check did not pass, it ended without its
 * closeout, it signed off blocked, or its session failed or was stopped. `recheck` only where a check did not
 * pass, since nothing else has a check to run again — and on a step that signed off blocked after one, with nothing committed since
 * (`blockedRecheck`, off where its branch is now, `tipOf`). And on a step with a `check:` whose session was ended at its budget
 * (`budget exhausted`) once it settled, its check never run: the work may be done, and the check
 * reads the world with no session. A step that
 * signed off blocked only once its session has settled: a session can outlive its closeout, and a try resuming
 * one still running would be two agents in one conversation.
 *
 * And one try that is not over: a step whose session its harness blocked — the engine's `needs-human`, as
 * `harnessBlocked` says it — and that signed nothing: it stands as `AwaitingAnswer` via `session`. It reads `running`, and nothing in it
 * moves without a person. `continue` and `fresh` may be asked for it, and the tick stops the session before it
 * files the try (`stopFirst`), so no two agents share the conversation. Not `recheck`: nothing of it was
 * checked. Left out, `harnessBlocked` says no session is blocked, and such a step is running, with nothing to try.
 *
 * A step `over budget` from a try is tried the ways its own status takes, and one `budget exhausted` as a session that failed — each with
 * `raise`: a session filed for it has to carry a `--budget` above what it has spent, since spending past the cap on anyone's word but a
 * person's raising it is what a cap forbids. A recheck costs nothing, and needs none. So `raise` is on a settled step over its budget, or
 * ended at it, that may be tried: those two statuses, and a `failed (check)` whose check did not finish past its budget, which is offered
 * the recheck first. A step over budget whose loop's round waits (`held`) has no try: going round is `nemia retry --round`'s. Any other
 * step with a cap that may be tried takes a `--budget` too, above its floor (`raiseOf`), which `carries` and `retryRefusal` read: `raise`
 * marks only the steps a session of which must carry one.
 *
 * And a gated step that signed off, while nothing after it is filed: `awaiting approval`, or approved and not yet handed on — which a step
 * nothing waits on never is: approved, it has handed on, since there is nothing left to file. A try of it is
 * a send-back from its gate (`sendsBack`) — `continue` or `fresh`, with what to change, which `retryRefusal` holds it to — and the try
 * after it is on a try its approval does not name, so an approval given before the send-back is spent by it.
 *
 * A condition (`routes:`) is tried only while none of its followers has been filed or sent its card: once one has, the route is
 * settled for the run, and a new answer would leave a branch that ran beside one a new route takes. A node never filed — skipped on a
 * route not taken among them — has no try to take.
 *
 * Its arguments are `triedOn`'s. `harnessBlocked`: whether the harness marked a task's session blocked while its attempt runs, the
 * engine's `needs-human` (`harnessBlocked` in views.verb.ts). `spendOf`: what each task's sessions cost (`taskSpend`); left out, no step
 * is over budget, and none carries `raise`. `verdictOf`: what each step's current check exited with (`stepStatus`); a check that refused
 * holds a step over its budget, one that did not finish does not.
 *
 * @param args The step, the run, each task's phase, each step's closeout, whether a task was asked for one, the run's steps,
 *   `harnessBlocked`, `spendOf`, `verdictOf` and where each branch of the run is now, in `triedOn`'s order.
 */
export function retryable(...args: Parameters<typeof triedOn>) {
  const [step, run, , , , steps = []] = args;
  const tried = triedOn(...args);
  if (!routeSettled(step, run, steps)) return tried;
  const { sendsBack: _, raise: __, ...rest } = tried;
  return { ...rest, modes: [] };
}

/** Whether a condition's route is settled for the run: one of the nodes after it has been filed, or sent its card. */
const routeSettled = (step: StepSpec, run: Run, steps: readonly StepSpec[]) =>
  step.routes !== undefined &&
  steps.some((s) => s.after.includes(step.name) && (waitFiled(s, run.steps[s.name]) || Boolean(run.steps[s.name]?.sent)));

/** Whether a step's task has ended for a try's raise: settled, or lost, which the engine has no record of and so never settles. */
const endedOf = (settled: boolean, tried: StepStatus) => settled || stepMeaningOf(tried).taskLost;

/** `retryable` but for a condition's settled route: the ways a try of the step may be taken, off its own word. */
function triedOn(
  step: StepSpec,
  run: Run,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  askedCloseout: (taskId: string) => CloseoutAsked = () => false,
  steps: readonly StepSpec[] = [],
  harnessBlocked: (taskId: string) => boolean = () => false,
  spendOf: SpendOf = () => undefined,
  verdictOf: (step: string) => Verdict | undefined = () => undefined,
  tipOf?: TipOf,
) {
  const { status, own } = standing(step, run, phaseOf, closeoutOf, askedCloseout, steps, spendOf, verdictOf);
  const taskId = run.steps[step.name]?.taskId;
  const settled = taskId ? SETTLED.has(phaseOf(taskId)) : false;
  const harnessAsks = stepMeaningOf(status).atWork === 'session' && Boolean(taskId && harnessBlocked(taskId)) && !closeoutOf(step.name);
  const tried = stepMeaningOf(status).budget === 'over' ? own : status;
  const followers = steps.filter((s) => s.after.includes(step.name));
  const noneFiled = followers.length > 0 && !followers.some((s) => waitFiled(s, run.steps[s.name]));
  const sendsBack =
    settled &&
    (stepMeaningOf(status).atGate || (hasGate(step, run) && satisfiesAfter(status) && Boolean(approvalOf(run, step.name)) && noneFiled));
  const rechecks = blockedRechecks(run.steps[step.name], tried, phaseOf, tipOf);
  const modes = modesOf(step, run, tried, settled, harnessAsks || sendsBack, rechecks);
  const raise =
    endedOf(settled, tried) && modes.length && (stepMeaningOf(status).budget === 'cut' || overBudget(step, run, spendOf))
      ? raiseOf(step, run, spendOf)
      : undefined;
  return {
    status,
    ...codesOf(status, harnessAsks),
    modes,
    ...(sendsBack ? { sendsBack: true as const } : {}),
    ...(raise ? { raise } : {}),
  } satisfies { status: StepStatus; modes: RetryMode[]; sendsBack?: true; raise?: Raise } & QualifiedStep;
}

/**
 * The ways a try of a step standing `tried` on its own work may be taken (`retryable`): `recheck` beside a session where a check did not
 * pass, or never ran on a session cut off at its budget, and on a blocked step whose failed
 * check may run again (`rechecks`, `blockedRecheck`); a session alone from any other end, or where its harness asks or its gate sends it
 * back (`other`).
 */
const modesOf = (step: StepSpec, run: Run, tried: StepStatus, settled: boolean, other: boolean, rechecks: boolean) => {
  const meaning = stepMeaningOf(tried);
  if (step.waitsFor !== undefined) return (meaning.tried === 'check' ? ['recheck'] : []) satisfies RetryMode[];
  if (rechecks) return ['continue', 'fresh', 'recheck'] satisfies RetryMode[];
  if (meaning.budget === 'cut')
    return (settled && step.check ? ['continue', 'fresh', 'recheck'] : ['continue', 'fresh']) satisfies RetryMode[];
  if (meaning.tried === 'check') return ['continue', 'fresh', 'recheck'] satisfies RetryMode[];
  if (meaning.tried === 'fresh') return ['fresh'] satisfies RetryMode[];
  const ended = meaning.tried === 'session';
  return (ended || (meaning.tried === 'question' && settled) || other ? ['continue', 'fresh'] : []) satisfies RetryMode[];
};

/** Whether a step standing `tried` is blocked and its failed check may run again (`blockedRecheck`). */
const blockedRechecks = (
  record: StepRecord | undefined,
  tried: StepStatus,
  phaseOf: (taskId: string) => TaskPhase,
  tipOf: TipOf | undefined,
) => stepMeaningOf(tried).asks && blockedRecheck(blockedRecheckRead(record, true, phaseOf, tipOf)).recheck;

/**
 * A step's raise of its cap, judged from what its gatherer read (`stepRaise`): a try's, where its try carries one and may be taken, else a
 * round's, for a looping step over its budget or out of rounds whose loop has a step over its cap — above the most any of them has cost,
 * as `roundAsk` refuses less. None on a run called off. Pure; its laws are `contracts/raise.contract.ts`'s.
 * @param i What the step's gatherer read (`stepRaise`).
 * @public
 */
export const raiseVerdict: RaiseVerdictOf = (i) => {
  if (i.called) return null;
  if (i.tryRaise !== null && i.modes.length > 0) return { by: 'retry', above: i.tryRaise.above, modes: i.modes, own: i.own };
  if (!i.loop || !(stepMeaningOf(i.status).budget === 'over' || stepMeaningOf(i.status).outOfRounds) || i.over.length === 0) return null;
  return { by: 'round', above: mostSpent(i.over), modes: [], own: null };
};

/**
 * The most any step of a loop over its cap has cost (`loopOver`), or 0 where none is: `Math.max(0, ...over)`, which the verifier reads.
 * @param over What each step of the loop over its cap has cost, in dollars.
 * @public
 */
export const mostSpent: MostSpent = (over) => {
  let most = 0;
  for (const spent of over) if (spent > most) most = spent;
  return most;
};

/**
 * What a step's raise is read from beside the run, its workflow and what its tries cost: each task's phase, each step's closeout, whether a
 * task was asked for one, and each step's check verdict, as `retryable` reads them. The run page reads them off its views (`phaseOfView`,
 * `closeoutReader`, `closeoutAsked`, `exitVerdicts`), `nemia decide` off the same views through its own reads.
 */
export type RaiseReads = {
  phaseOf: (taskId: string) => TaskPhase;
  closeoutOf: (step: string) => Closeout | undefined;
  askedCloseout: (taskId: string) => CloseoutAsked;
  verdictOf: (step: string) => Verdict | undefined;
};

/**
 * A raise of a step's cap the package takes, and how it is asked for: `retry` — `nemia retry --budget`, the board's `POST …/retry` — for a
 * step over its budget or ended at it that a try takes on (`retryable`'s `raise`); `round` — `nemia retry --round --budget`, `POST …/round`
 * — for a looping step whose round waits on a step of its loop over its budget (`loopOver`). `above` is what the budget has to be more
 * than, as the package refuses one that is not — what the tries have cost, or the cap a session was ended at — and `said` that, in dollars
 * (`dollars`).
 *
 * For a try, `modes` are the ways the package takes it (`retryable`) — `recheck` among them where a check did not pass, which costs nothing
 * and needs no raise — and `own` how the step ended on its own work, its budget aside (`ownStatus`): `blocked` for a step that signed off
 * blocked, whose try is answered with its raise (`nemia retry --budget <amount> --message "<answer>"`, as `nemia decide` offers it),
 * `unsigned`, `failed (check)`, `failed`, `stopped`, `denied` or `budget exhausted`. Over its budget, a step's word is `over budget`, so
 * the word alone does not say which. For a round, no modes, and `own` null: a round is asked for as it is, with a budget.
 */
export type StepRaise = { by: RaiseBy; above: number; said: string; modes: RetryMode[]; own: StepStatus | null };

/**
 * The steps of a looping step's loop over their cap (`loopOver`), which hold its round; none for a step that does not loop. Pure.
 * @param steps The run's steps.
 * @param step The step, its loop read.
 * @param run The run's record.
 * @param spendOf What each task's sessions cost (`taskSpend`).
 */
const roundOver = (steps: readonly StepSpec[], step: StepSpec, run: Run, spendOf: SpendOf) =>
  step.loop ? loopOver(steps, step, run, spendOf) : [];

/**
 * The raise of a step's cap the package takes, gathered once for the run page and `nemia decide`: `retryable`, `ownStatus` and
 * `roundOver` read, and `raiseVerdict` judges — none on a run cancelled, pruned or held, where a raise is refused (`heldRefusal`). Pure.
 *
 * @param step The step.
 * @param run The run's record.
 * @param steps The run's steps.
 * @param reads Each task's phase, each step's closeout and check verdict, and whether a task was asked for a closeout.
 * @param spendOf What each task's sessions cost (`taskSpend`).
 * @param tried What `retryable` says of the step, read with `reads`: given where a caller has read it already.
 */
function raiseGrounds(
  step: StepSpec,
  run: Run,
  steps: readonly StepSpec[],
  reads: RaiseReads,
  spendOf: SpendOf,
  tried: ReturnType<typeof retryable> = retryable(
    step,
    run,
    reads.phaseOf,
    reads.closeoutOf,
    reads.askedCloseout,
    steps,
    () => false,
    spendOf,
    reads.verdictOf,
  ),
) {
  const round = roundOver(steps, step, run, spendOf);
  const own = tried.raise ? ownStatus(step, run, reads.phaseOf, reads.closeoutOf, reads.askedCloseout, steps, spendOf) : null;
  const verdict = raiseVerdict({
    called: !takesAsks(askedOf(run)),
    tryRaise: tried.raise ?? null,
    modes: tried.modes,
    status: tried.status,
    own,
    loop: Boolean(step.loop),
    over: round.map((o) => o.spent.usd),
  });
  if (!verdict) return { raise: null, retry: undefined, round };
  const { by, above, modes } = verdict;
  return {
    raise: { by, above, said: dollars(above), modes, own: verdict.own },
    retry: by === 'retry' ? tried.raise : undefined,
    round,
  };
}

/**
 * A step's raise of its cap (`StepRaise`), or null: the one the run page's `raise` shows and `nemia decide`'s offers word (`raiseGrounds`).
 * Pure.
 * @param step The step.
 * @param run The run's record.
 * @param steps The run's steps.
 * @param reads Each task's phase, each step's closeout and check verdict, and whether a task was asked for a closeout.
 * @param spendOf What each task's sessions cost (`taskSpend`).
 */
export const stepRaise = (step: StepSpec, run: Run, steps: readonly StepSpec[], reads: RaiseReads, spendOf: SpendOf) =>
  raiseGrounds(step, run, steps, reads, spendOf).raise;

/** A standing's codes: a session its harness asks the person through is `AwaitingAnswer` via `session`, else its status's reason. */
const codesOf = (status: StepStatus, harnessAsks: boolean) =>
  (harnessAsks ? { reason: 'AwaitingAnswer', via: 'session' } : REASON_OF[status]) satisfies QualifiedStep;

/**
 * Whether a person's ask carries what a try of its step needs, and nothing it cannot take. A recheck files no session, and carries. An ask
 * with no `--budget` carries unless the step is past its budget (`raise`). An ask with one carries only on a step with a cap, and only
 * above its floor (`raiseOf`): what its tries have cost, and the cap in force.
 *
 * @param a The ask, its mode and its `--budget` read.
 * @param raise The raise a session of the step must carry: set on a step over its budget, or ended at it (`retryable`).
 * @param floor What any `--budget` on the step must pass (`raiseOf`): undefined for a step with no `budget:`.
 */
export const carries = (a: Pick<RetryAsk, 'mode' | 'budget'>, raise: Raise | undefined, floor: Raise | undefined) =>
  a.mode === 'recheck' || (a.budget === undefined ? !raise : floor !== undefined && a.budget > floor.above);

/** What a due try takes from its ask's `--budget`: the cap it raises to, on a session, and `pastCap` where the step was past its budget. */
const raisedBy = (ask: RetryAsk, raise: Raise | undefined) =>
  ask.budget === undefined || ask.mode === 'recheck' ? {} : { budget: ask.budget, ...(raise ? { pastCap: true as const } : {}) };

/**
 * Whether a person's ask says what a send-back from a gate needs (`sendsBack`): words. One with none — written while the step's harness
 * blocked its session, which takes a wordless try, or by hand — tells a session it was sent back and gives it nothing to change, so no tick
 * files it for a step at its gate, as `nemia retry` refuses to write one.
 * @param a The ask, its message read.
 * @param sendsBack Set where a try of the step sends the work back from a gate.
 */
export const heard = (a: Pick<RetryAsk, 'message'>, sendsBack: true | undefined) => !sendsBack || a.message !== undefined;

/** The task a pause's ask is written for, as the step's record names it now: its check's for a recheck, else its session's. */
const currentOf = (run: Run, a: RetryAsk) => (a.mode === 'recheck' ? run.steps[a.step]?.check?.taskId : run.steps[a.step]?.taskId);

/**
 * Whether an ask may be due on its task's standing: any ask of a person's own, and the ask `nemia pause --now` wrote (`interrupted`) only
 * while the task it stopped is still the step's current one and the engine reads it settled `stopped`. So such an ask never stops a session
 * first, and never tries a step that ended on its own before its stop was taken.
 */
const pauseAskDue = (run: Run, a: RetryAsk, phaseOf: (taskId: string) => TaskPhase) =>
  a.interrupted === undefined || (currentOf(run, a) === a.interrupted && phaseOf(a.interrupted) === 'stopped');

/**
 * Whether the ask `nemia pause --now` wrote for a task (`interrupted`) is void: never to be filed, and set aside by the tick, paused or not
 * (the Run door's `runs.settle`). Void once the step's current task is another — a later try replaced it — or once that task settled other
 * than `stopped` — it succeeded or failed on its own, its check exited with a number — or settled `stopped` on a step over its budget,
 * which the ask, written with no `--budget`, does not carry (`carries`). Not void while the task has not settled: its stop may still be
 * taken. An ask of a person's own is never void here. Pure.
 *
 * @param step The step the ask names.
 * @param run The run's record.
 * @param a The ask.
 * @param phaseOf The phase of a task by its id.
 * @param spendOf What each task's sessions cost (`taskSpend`): what holds a step over its budget.
 */
export function pauseAskVoid(
  step: StepSpec,
  run: Run,
  a: RetryAsk,
  phaseOf: (taskId: string) => TaskPhase,
  spendOf: SpendOf = () => undefined,
) {
  if (a.interrupted === undefined) return false;
  if (currentOf(run, a) !== a.interrupted) return true;
  const phase = phaseOf(a.interrupted);
  if (!SETTLED.has(phase)) return false;
  const floor = raiseOf(step, run, spendOf);
  return phase !== 'stopped' || !carries(a, overBudget(step, run, spendOf) ? floor : undefined, floor);
}

/**
 * The asks among `asks` that `nemia pause --now` wrote and that are void on this pass (`pauseAskVoid`), each of a step of `steps`. Pure.
 * @param steps The run's steps.
 * @param run The run's record.
 * @param asks The asks of the run, waiting.
 * @param phaseOf The phase of a task by its id.
 * @param spendOf What each task's sessions cost (`taskSpend`): left out, no step is over budget.
 */
export const pauseAsksVoid = (
  steps: readonly StepSpec[],
  run: Run,
  asks: readonly RetryAsk[],
  phaseOf: (taskId: string) => TaskPhase,
  spendOf: SpendOf = () => undefined,
) =>
  asks.filter((a) => {
    const step = steps.find((s) => s.name === a.step);
    return step !== undefined && pauseAskVoid(step, run, a, phaseOf, spendOf);
  });

/** What a person's try of a step still at work stops first: its session, or a task that runs on past one. Nothing where it has ended. */
const stopped = (unsettled: boolean, via: ReturnType<typeof retryable>['via']) =>
  unsettled ? { stopFirst: true as const, ...(via === 'session' ? {} : { runsOn: true as const }) } : {};

/**
 * The tries due now. Pure, and blind to cancellation on purpose: `assess` answers for a cancelled run, and
 * `advance` looks for a try a pass filed and never wrote down whatever became of the run after.
 *
 * A person's ask for a step's next try, when the step may be tried again that way. For a step whose task has not settled, with
 * `stopFirst`, since its session is still there to stop — `--continue` or `--fresh`, the ways `nemia retry` takes for a session its harness
 * blocked (`retryable`), whether or not the harness still says so. An ask can only be written for such a step while its harness blocks
 * the session, and the session can work again before a tick stops it, told something by a peer with no `nemia up` running. Left for its
 * task to settle, such an ask would be neither due nor spent, and the step's next failure would file it at once, ahead of `retries:`. So
 * the engine's record of the task decides, as it does everywhere here, not what the harness said when the ask was written; `runsOn`
 * marks a session the harness no longer calls blocked. Otherwise a check the machine's OOM killer ended a process of, under its own limit
 * (`checkKillOf`), while `retries:` has tries left and `--recheck` is a way to try the step: the check run again, and nothing else
 * (`mode: 'recheck'`, recorded `retried`), whatever it exited with and whatever its `checkFailurePolicy:` says of the code, since a kill
 * of the machine's is no verdict on the work. Otherwise a check that REFUSED (`refusedCheck`), while `retries:` has tries left:
 * the step re-filed, its session continued. Past them, or for a check that did not finish, nothing is due — the step waits on the person.
 * Nor for a refusal whose exit code the step's `checkFailurePolicy:` says is a person's (`FailStep`, `personsRefusal`): no try is spent
 * on it, and the step waits on the person, offered `--recheck` (`retryOffers`).
 *
 * And a session that ended `unsigned` — quiet, or `done` by its harness, without the closing statement it was asked for — that said
 * nothing at all — a session that said anything reads `failed`, not `unsigned` (`ownStatus`) — its session continued once (`signoff`),
 * told it ended without calling `StructuredOutput`, that its work stands and it should change nothing and sign off, finishing first if
 * it had not, and signing off anyway saying what stops it if it cannot (`retrySection`). Once a round (`signoffsSpent`), never in a
 * loop: a sign-off ask that ends unsigned again leaves the step `unsigned`, on a person. Keyed on what the engine wrote (`closeoutAsked`:
 * `closedOut: false`, or an old journal's `former: 'unsigned'`), not on the step's word `unsigned`, which also covers a closeout short
 * of a declared field — a statement given, which a reminder to give one would not mend — a `done` whose end says nothing of a
 * statement, and a `failed` end with `closedOut: false` and no `former`, a session that broke. Nor is a step
 * over its budget continued: its status is `over budget`, and the run spends nothing more on it on its own word.
 *
 * And a step `unsigned` because its closeout named a file the run did not have (`lackedOf`) is continued the same way, under the same one
 * ask a round (`signoffDue`): its session continued, told each file, why, and to write it or take the name off. One that names a file
 * the run does not have again stays `unsigned`, on a person; so is one whose envelope or questions the run refused (`closeoutRefusals`).
 *
 * A step whose check's condition was written again after its verdict (`rejudgedConditions`) has its checks judged again, once, with no
 * `retries:` spent: the new try's checks wait on the condition afresh, so the next pass finds nothing rewritten. An ask of a person for
 * that try, or a merge that moves the step behind, goes first.
 *
 * An ask names one try, by number, so it is honoured once: an ask for a try the record already holds is
 * spent (`spentAsks`) and files nothing, whichever pass reads it.
 *
 * A step over its budget, or ended at it, is never tried on the run's word — it is not `failed (check)`, so `retries:` files nothing — and
 * a person's ask for a session of it is due only with a `--budget` above what it has spent (`Raise`), the try marked `pastCap`. An ask with
 * a `--budget` on any step is due only where the step has a cap and the amount is above its floor (`carries`). The try carries it, and the
 * record keeps it.
 *
 * A step at its gate, or approved and not handed on (`sendsBack`), is tried only on an ask with words (`heard`): a wordless one, asked
 * while its harness blocked the session that then signed off, would send it back with nothing to change, before anyone read what it handed
 * on.
 *
 * @param steps The run's steps.
 * @param run The run's record.
 * @param phaseOf The phase of a task by its id.
 * @param closeoutOf The closeout of a step by its name: left out, none has one.
 * @param askedCloseout What the engine says of the closeout a task was asked for: left out, none was asked.
 * @param verdictOf What each step's current check exited with (`stepStatus`): left out, none has one.
 * @param asks The asks of the run, waiting: left out, none.
 * @param harnessBlocked Whether a task's session is blocked by its harness (`retryable`): what makes a person's try of such a step due,
 *   to stop it first.
 * @param spendOf What each task's sessions cost (`taskSpend`): what holds a step over its budget.
 * @param checkKillOf What the kernel's OOM killer did to each step's current check (`checkKills`): a machine's kill is rechecked.
 * @param tipOf Where each branch of the run is now (`AssessRead.tipOf`): a person's recheck of a blocked step is due only where its branch
 *   is still at the commit its failed check was filed on (`blockedRecheck`). `retries:` never rechecks a blocked step on its own.
 * @param roundAsks The rounds and merges asked of the run, waiting: a step a merge moves behind is not checked again for its condition,
 *   since its next try is the merge's. Left out, none.
 */
export function retriesDue(
  steps: readonly StepSpec[],
  run: Run,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  askedCloseout: (taskId: string) => CloseoutAsked = () => false,
  verdictOf: (step: string) => Verdict | undefined = () => undefined,
  asks: readonly RetryAsk[] = [],
  harnessBlocked: (taskId: string) => boolean = () => false,
  spendOf: SpendOf = () => undefined,
  checkKillOf: CheckKillOf = () => undefined,
  tipOf: TipOf = () => undefined,
  roundAsks: readonly RoundAsk[] = [],
) {
  const due: Retry[] = [];
  const open = asks.filter((a) => pauseAskDue(run, a, phaseOf));
  for (const step of steps) {
    const record = run.steps[step.name];
    const { status, modes, via, sendsBack, raise } = retryable(
      step,
      run,
      phaseOf,
      closeoutOf,
      askedCloseout,
      steps,
      harnessBlocked,
      spendOf,
      verdictOf,
      tipOf,
    );
    if (!record || !waitFiled(step, record)) continue;
    const phase = record.taskId ? phaseOf(record.taskId) : 'unknown';
    const unsettled = phase === 'pending' || phase === 'running';
    const ways = unsettled ? STOPPED_FIRST : modes;
    const again = mergeMoves(steps, run, step, roundAsks) ? [] : rejudgedConditions(run, step, phaseOf);
    if (!ways.length && !again.length) continue;
    const next = tryOf(run, step.name) + 1;
    const ask = open.find(
      (a) =>
        a.step === step.name &&
        a.try === next &&
        ways.includes(a.mode) &&
        carries(a, raise, raiseOf(step, run, spendOf)) &&
        heard(a, sendsBack),
    );
    if (ask) {
      due.push({ step: step.name, try: next, ...askedHow(ask), ...raisedBy(ask, raise), by: askedBy(ask), ...stopped(unsettled, via) });
    } else if (again.length) {
      due.push({ step: step.name, try: next, mode: 'recheck', by: 'condition', again });
    } else {
      const own = ownRetry({ step, record, status, modes, steps }, { phaseOf, verdictOf, checkKillOf, askedCloseout, closeoutOf });
      if (own) due.push({ step: step.name, try: next, ...own });
    }
  }
  return due;
}

/**
 * The try a step's own `retries:` or its missing sign-off files with no person asking, where one is due: a recheck of a check the machine
 * killed, a continued session after a check refused it, a fresh run of a command node that exited non-zero, and a sign-off asked of a
 * session that gave none.
 * @param at The step, its record, its status and the ways it may be tried, and the run's steps.
 * @param reads What the pass read: each task's phase, each step's verdict and check kill, what was asked, and each step's closeout.
 */
function ownRetry(
  at: { step: StepSpec; record: StepRecord; status: StepStatus; modes: readonly RetryMode[]; steps: readonly StepSpec[] },
  reads: {
    phaseOf: (taskId: string) => TaskPhase;
    verdictOf: (step: string) => Verdict | undefined;
    checkKillOf: CheckKillOf;
    askedCloseout: (taskId: string) => CloseoutAsked;
    closeoutOf: (step: string) => Closeout | undefined;
  },
) {
  const { step, record, status, modes, steps } = at;
  const verdict = reads.verdictOf(step.name);
  const left = retriesSpent(record) < (step.retries ?? 0);
  const written = writtenUnblock(step, record);
  const ownRefusal = personsRefusal(step, verdict) === undefined && written !== 'person';
  const meaning = stepMeaningOf(status);
  if (
    meaning.checkFailed &&
    record.check &&
    modes.includes('recheck') &&
    (machineKilled(reads.checkKillOf, step.name) || written === 'recheck') &&
    left
  )
    return { mode: 'recheck', by: 'retries' } satisfies Pick<Retry, 'mode' | 'by'>;
  if (meaning.checkFailed && record.check && refusedCheck(checksPhase(record.check, reads.phaseOf), verdict) && ownRefusal && left)
    return { mode: 'continue', by: 'retries' } satisfies Pick<Retry, 'mode' | 'by'>;
  if (meaning.sessionFailed && step.run !== undefined && typeof verdict === 'number' && ownRefusal && left)
    return { mode: 'fresh', by: 'retries' } satisfies Pick<Retry, 'mode' | 'by'>;
  if (
    meaning.closeoutRefused &&
    record.taskId &&
    signoffDue(record, reads.askedCloseout(record.taskId), refusedOf(step, reads.closeoutOf(step.name), steps))
  )
    return { mode: 'continue', by: 'signoff' } satisfies Pick<Retry, 'mode' | 'by'>;
  return undefined;
}

/** Whether the run refuses a closeout's envelope or its questions (`closeoutRefusals`): a closeout not given is not. */
const refusedOf = (step: StepSpec, said: Closeout | undefined, steps: readonly StepSpec[]) =>
  Boolean(said && closeoutRefusals(step, said, steps).length);

/** How a person's ask has its try taken: its way, and the model, the words and the one check to run again it names. */
const askedHow = (ask: RetryAsk) => ({
  mode: ask.mode,
  ...(ask.model ? { model: ask.model } : {}),
  ...(ask.message !== undefined ? { message: ask.message } : {}),
  ...(ask.check !== undefined ? { check: ask.check } : {}),
  ...(ask.files !== undefined ? { files: ask.files } : {}),
});

/** Who asked for a try by its ask: `nemia pause --now`, where the ask names the task it stopped, else a person. */
const askedBy = (ask: RetryAsk) => (ask.interrupted === undefined ? 'ask' : 'pause');

/**
 * The ways a person's try of a step whose task has not settled may be asked for: those `retryable` takes for a session its harness blocked.
 */
const STOPPED_FIRST: readonly RetryMode[] = ['continue', 'fresh'];

/**
 * How a step's record reached the try it is on, for `nemia get runs` and `nemia decide`: `try 2, by retries: 2` — and for a step of a
 * loop past its first round, the round, before any try within it: `round 2 of 3`, `round 2 of 3, try 3, by retries: 1`. Empty on a first
 * try. A try a person asked for with a message says so, last: `try 2, continued on your word, answered` — `answered` is the caller's
 * reading of the ask files (`answerOf`), since the record keeps no message. A cap a person raised is said beside the try it was raised
 * for: `budget $5`.
 * @param step The step.
 * @param record The step's record, or undefined where the run has none of it.
 * @param steps The run's steps, its loop read from them: none where absent.
 * @param answered Whether a person's ask with a message answered the try, false where absent.
 */
export function tryNote(step: StepSpec, record: StepRecord | undefined, steps: readonly StepSpec[] = [], answered = false) {
  const tries = record?.tries ?? [];
  const last = tries.at(-1);
  if (!last) return '';
  const looping = loopOf(steps, step.name);
  const round = roundIn(record);
  const inRound = looping && round > 1 ? roundWord(round, capOf(looping)) : '';
  const raised = last.budget !== undefined ? `budget ${budgetWord(last.budget)}` : '';
  if (last.cause === 'round') return [inRound, raised].filter(Boolean).join(', ');
  const how = howOf(step, last);
  return [inRound, `try ${tries.length + 1}, ${how}`, raised, answered ? 'answered' : ''].filter(Boolean).join(', ');
}

/**
 * How a try was asked for, as `tryNote` says it: by `retries:`, the run's sign-off ask, the pause, a condition written again, or a
 * person's word — its mode, or a merge of the base, with what it was sent back for where the asker said it.
 */
function howOf(step: StepSpec, last: EarlierTry) {
  if (last.cause === 'retries') return `by retries: ${step.retries ?? 0}`;
  if (last.retried) return `rechecked by retries: ${step.retries ?? 0}, the machine having run out of memory`;
  if (last.cause === 'signoff') return 'asked to sign off by the run';
  if (last.paused) return `${last.cause === 'recheck' ? 'rechecked' : 'continued'} after nemia pause --now`;
  if (last.cause === 'recheck') return 'rechecked on your word';
  if (last.cause === 'condition') return 'checked again, its condition was written again';
  if (last.cause === 'fresh') return `fresh${last.model ? ` on ${last.model}` : ''}, on your word`;
  if (last.sentBack?.message !== undefined) return `sent back: ${firstSentence(last.sentBack.message)}`;
  if (last.cause === 'merge') return 'merged the base (nemia refresh --base), the round unchanged';
  return 'continued on your word';
}

/** What a new session of a step over its budget needs, beside an offer that files one: a `--budget` above what its tries have cost. */
const sessionNeeds = (raise: Raise | undefined) =>
  raise
    ? `  (a new session needs --budget above ${aboveWord(raise)}: its tries have cost ${spentWord(raise.spent)} of ${budgetWord(raise.cap)})`
    : '';

/**
 * The words of the offer to raise a step's cap past what it spent (`retryOffers`): its bare command, from `command`, what comes before it
 * in the sentence, from the step's state (`word`) and what after, ending on `more`.
 */
const raiseWords = (command: string, word: string, raise: Raise, more: string) =>
  [
    `${command} --budget <amount>`,
    `${word}, ${spentWord(raise.spent)} of ${budgetWord(raise.cap)}. Raise its cap above ${aboveWord(raise)} and continue its session`,
    `  (--fresh, or --model <m>, for a new session${more})`,
  ] satisfies [string, string, string];

/** What `--recheck` does, said beside a raise where it is offered (`retryOffers`): runs a check never run, or one that did not finish. */
const recheckWords = (status: StepStatus, modes: readonly RetryMode[]) =>
  !modes.includes('recheck')
    ? ''
    : stepMeaningOf(status).budget === 'cut'
      ? '; --recheck runs its check, never run, on the work as it stands, and needs no --budget'
      : '; --recheck runs its check again, and needs no --budget';

/**
 * What `nemia decide` offers for each step a person may try again: the command, and what it does. Pure.
 *
 * A check that did not finish is said so, with `--recheck` first: the run spent no retry on it, and the work
 * may pass as it stands. For anything else, `nemia retry` continues the step's session, told what happened.
 *
 * Each offer is its sentence and, beside it, the bare command it ends on (`Offer`), which the board offers (`choicesOf`): the sentence is
 * written around the command, `<step>: …:  nemia retry <run> <step>  (--fresh…`, so the two cannot say different things. The answer to a
 * blocked step is `answerLines`', beside its question.
 *
 * None on a run whose files are gone (`filesGoneRefusal`), nor on a held one (`heldRefusal`), whose decision is `running` and says so. A
 * step at its gate is offered its approval and its send-back (`gateLines`), never a try with nothing to change. A check that did not finish
 * is offered `--recheck` first, past a budget or not, and so is a check whose refusal its step's `checkFailurePolicy:` names a person's
 * (`personsRefusal`), its session continued beside it; a step over budget, the raise, with why it stopped beside the cap, since a person
 * pays for a broken session differently; and a remote agent's try, a new Task, never its session continued, with no `--model`
 * (`remoteRetryRefusal`).
 *
 * @param steps The run's steps.
 * @param run The run's record.
 * @param d The run's decision: offers are made only while it is awaiting a person.
 * @param phaseOf The phase of a task by its id.
 * @param closeoutOf The closeout of a step by its name: left out, none has one.
 * @param askedCloseout What the engine says of the closeout a task was asked for: left out, none was asked.
 * @param spendOf What each task's sessions cost (`taskSpend`): a step over its budget, or ended at it, is offered its try with `--budget`.
 * @param verdictOf What each step's current check exited with (`stepStatus`): a check that refused past a budget is offered `--budget`,
 *   one that did not finish the recheck.
 * @param checkKillOf What the kernel's OOM killer did to each step's current check (`checkKills`): a check the machine killed is offered
 *   `--recheck` first, since it is no verdict on the work.
 * @param tipOf Where each branch of the run is now (`blockedRecheck`): left out, unread.
 */
export function retryOffers(
  steps: readonly StepSpec[],
  run: Run,
  d: Decision,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  askedCloseout: (taskId: string) => CloseoutAsked = () => false,
  spendOf: SpendOf = () => undefined,
  verdictOf: (step: string) => Verdict | undefined = () => undefined,
  checkKillOf: CheckKillOf = () => undefined,
  tipOf: TipOf = () => undefined,
) {
  if (d.kind !== 'awaiting' || !takesAsks(askedOf(run))) return [];
  const lines: Offer[] = [];
  for (const step of steps) {
    const offer = (bare: string, before: string, after = '') =>
      lines.push({ step: step.name, command: bare, said: `${step.name}: ${before}:  ${bare}${after}` });
    const tried = retryable(step, run, phaseOf, closeoutOf, askedCloseout, steps, () => false, spendOf, verdictOf, tipOf);
    const { status, modes, sendsBack } = tried;
    const reads = { phaseOf, closeoutOf, askedCloseout, verdictOf };
    const { raise: judged, retry: raise } = raiseGrounds(step, run, steps, reads, spendOf, tried);
    const command = `nemia retry ${run.id} ${step.name}`;
    if (!modes.length || sendsBack) continue;
    const spent = step.retries ? `; retries: ${step.retries}, ${retriesSpent(run.steps[step.name])} spent` : '';
    const record = run.steps[step.name];
    const machine = machineOffered(step.name, status, modes, checkKillOf);
    const written = stepMeaningOf(status).checkFailed && modes.includes('recheck') ? writtenUnblock(step, record) : undefined;
    const recheck = recheckFirst(
      command,
      d.unfinishedCheck.includes(step.name),
      raise,
      spent,
      machine,
      blockedOffered(status, modes),
      () => personsOffered(step, status, modes, verdictOf),
      written,
    );
    if (recheck) {
      offer(...recheck);
    } else if (raise) {
      const recheck = recheckWords(status, modes);
      const own = judged?.own;
      const word =
        stepMeaningOf(status).budget === 'over' ? `over budget (${own && stepMeaningOf(own).checkFailed ? 'check refused' : own})` : status;
      offer(...raiseWords(command, word, raise, `${spent}${recheck}`));
    } else if (stepMeaningOf(status).deniedACall) {
      const before = deniedWhy(deniedOn(record, spendOf), step, { cwd: record?.workspace, runId: run.id });
      offer(`${command} --fresh`, before, `  (or continue its session: ${command})`);
    } else {
      offer(...plainOffer(step, command, { status, modes, spent }, verdictOf(step.name), record?.taskId));
    }
  }
  return lines;
}

/**
 * The offer of a try that is no recheck, raise or denial (`retryOffers`), as its command, the words before it and those after it: a command
 * node's line run again (`commandOffered`), a remote agent's new Task, or a session continued. Pure.
 * @param step The step offered.
 * @param command Its bare `nemia retry` line.
 * @param at How it stands, the ways it may be tried, and its retries spent, said as words.
 * @param exit What its current task or check exited with, or undefined where it gave no exit.
 * @param taskId Its current task, or null or undefined where none is filed.
 */
const plainOffer = (
  step: StepSpec,
  command: string,
  at: { status: StepStatus; modes: readonly RetryMode[]; spent: string },
  exit: Verdict | undefined,
  taskId: string | null | undefined,
) => {
  const { status, modes, spent } = at;
  const counted = spent ? `  (${spent.slice(2)})` : '';
  if (step.run !== undefined) return [command, commandOffered(status, exit, taskId), counted] satisfies [string, string, string];
  if (isRemoteHarness(step.harness))
    return [command, `${status}. Send it again, as a new Task told what happened`, counted] satisfies [string, string, string];
  return [
    command,
    `${status}. Continue its session, told what happened`,
    `  (--fresh, or --model <m>, for a new session${spent}${recheckWords(status, modes)})`,
  ] satisfies [string, string, string];
};

/**
 * What `nemia decide` says of a command node it offers a try of: how it ended, with its exit where it gave one, that a try runs its line
 * again, as a new command (it has no session to continue), and where what it printed is read. Pure.
 * @param status How the node stands.
 * @param exit What its task exited with (`exitVerdicts`), or undefined where it gave no exit.
 * @param taskId Its current task, whose lines `ae logs` prints, or null or undefined where none is filed.
 */
const commandOffered = (status: StepStatus, exit: Verdict | undefined, taskId: string | null | undefined) =>
  [
    `${status}${typeof exit === 'number' ? ` with exit ${exit}` : ''}. Run its command again`,
    ...(taskId ? [`what it printed: ae logs ${taskId}`] : []),
  ].join('; ');

/**
 * The exit code of a step's refused check where its `checkFailurePolicy:` says the refusal is a person's to answer (`FailStep`,
 * `checkFailureAction`), or undefined: no policy, a code the policy counts, a check that did not finish or has no verdict. Pure.
 */
function personsRefusal(step: Pick<StepSpec, 'checkFailurePolicy'>, verdict: Verdict | undefined) {
  if (verdict === undefined || verdict === 'unfinished') return undefined;
  return checkFailureAction(step.checkFailurePolicy, verdict) === 'FailStep' ? verdict : undefined;
}

/** Whether a `failed (check)` step's check the machine killed is offered `--recheck` first, where `--recheck` is a way to try it. Pure. */
const machineOffered = (step: string, status: StepStatus, modes: readonly RetryMode[], checkKillOf: CheckKillOf) =>
  stepMeaningOf(status).checkFailed && modes.includes('recheck') && machineKilled(checkKillOf, step);

/** Whether a blocked step is offered `--recheck` first: its failed check may run again (`retryable`, `blockedRecheck`). */
const blockedOffered = (status: StepStatus, modes: readonly RetryMode[]) => stepMeaningOf(status).asks && modes.includes('recheck');

/** A `failed (check)` step's refusal its policy names a person's, where `--recheck` is a way to try it (`personsRefusal`). Pure. */
const personsOffered = (
  step: Pick<StepSpec, 'name' | 'checkFailurePolicy'>,
  status: StepStatus,
  modes: readonly RetryMode[],
  verdictOf: (step: string) => Verdict | undefined,
) => (stepMeaningOf(status).checkFailed && modes.includes('recheck') ? personsRefusal(step, verdictOf(step.name)) : undefined);

/**
 * What `nemia decide` says of a blocked step whose failed check may run again (`blockedRecheck`): the branch is where that check judged it,
 * so its session changed nothing since.
 */
const BLOCKED_RECHECK =
  'its session signed off blocked after its check failed, and changed nothing since: run the check again, and nothing else, if what failed was not the work';

/**
 * The offer that leads with `--recheck` (`retryOffers`), or undefined: a check the machine's OOM killer ended a process of (`machine`),
 * past a budget or not, its session continued beside it; a blocked step whose failed check may run again (`blocked`, `blockedRecheck`),
 * its session answered beside it; a check that did not finish, past a budget or not; or a refusal
 * its step's policy names a person's (`persons`, read only within the budget), its session continued beside it.
 */
function recheckFirst(
  command: string,
  unfinished: boolean,
  raise: Raise | undefined,
  spent: string,
  machine: boolean,
  blocked: boolean,
  persons: () => number | undefined,
  written?: CheckUnblock,
) {
  if (blocked)
    return [`${command} --recheck`, BLOCKED_RECHECK, `  (or answer its session: ${command} --message "<answer>"${spent})`] satisfies
      | [string, string, string]
      | undefined;
  if (machine)
    return [
      `${command} --recheck`,
      'the machine ran out of memory and killed a process of its check, under its own limit: no verdict on the work. Run the check again, and nothing else, once the machine has room',
      `  (or continue its session, told what happened: ${command}${spent})`,
    ] satisfies [string, string, string] | undefined;
  if (written === 'recheck')
    return [
      `${command} --recheck`,
      'the writer of its condition says the machine failed it, which is no verdict on the work. Run the check again, and nothing else, once the machine is well',
      `  (or continue its session, told what happened: ${command}${spent})`,
    ] satisfies [string, string, string] | undefined;
  if (written === 'person' && !raise)
    return [
      `${command} --recheck`,
      'the writer of its condition says only a person can mend it, so no retry was spent on it. Do what its message says, then run the check again, and nothing else',
      `  (or continue its session, told what happened: ${command}${spent})`,
    ] satisfies [string, string, string] | undefined;
  if (unfinished)
    return [
      `${command} --recheck`,
      'its check did not finish, so no retry was spent on it. Run the check again, and nothing else',
      sessionNeeds(raise),
    ] satisfies [string, string, string] | undefined;
  const exit = raise ? undefined : persons();
  if (exit === undefined) return undefined;
  return [
    `${command} --recheck`,
    `its check exited ${exit}, which its \`checkFailurePolicy:\` names a person's to answer, so no retry was spent on it. Answer what its check said, then run the check again, and nothing else`,
    `  (or continue its session, told what happened: ${command}${spent})`,
  ] satisfies [string, string, string] | undefined;
}

/**
 * What `nemia decide` offers for each step a person may try again, as its lines: each offer's sentence (`retryOffers`). Pure.
 * @param args The arguments `retryOffers` takes, in its order.
 */
export const retryLines = (...args: Parameters<typeof retryOffers>) => retryOffers(...args).map((o) => o.said);

/** What the current task of a step's record was refused (`TaskSpend`): none for a record with no task, or a task refused nothing. */
const deniedOn = (record: StepRecord | undefined, spendOf: SpendOf) => refusedCallsOf(record?.taskId ? spendOf(record.taskId) : undefined);

/**
 * The longest one rule `deniedOffer` prints: a rule clipped with `…` is not one a person can copy into `allowedTools:`, so a path goes
 * whole but for a pathological one.
 */
const RULE_CAP = 240;

/**
 * Why a step that says `denials: fail` waits on you, and the way on that is not a try: the rules the folder's `allowedTools:` needs for a
 * new run (`allowRuleOf`), since this run's is frozen at `nemia start` and nothing widens it — `Bash(pytest)` denied is `Bash(pytest:*)`, a
 * file written, by any tool, `Edit(…)`, and a path in the step's own directory written from it (`at`), since the next run's is another. A
 * call the step's own `disallowedTools:` may have denied (`disallowedBy`) is offered no rule: a deny beats every allow, so the rule would
 * allow nothing, and the offer says which of its rules is at work instead. Each rule one line (`oneLine`), since the harness's words are
 * free text; at most `DENIED_SHOWN`, then how many more, as `deniedWords` names the calls themselves. A call nobody judged is offered no
 * rule either: none would have let it run, and a new try may. Pure.
 * @param refused The calls the harness refused the step's try, the judged apart from those nobody judged.
 * @param step The step's deny rules, none where absent.
 * @param at The step's working folder and the run's id, which a path written from it is read against: none where absent.
 */
export function deniedOffer(refused: RefusedCalls, step: Pick<StepSpec, 'disallowedTools'> = {}, at: DeniedAt = {}) {
  const lead = (n: number) => `denied — its harness denied its try ${n === 1 ? 'a call' : 'calls'}, and denials: fail passes none on.`;
  const unjudged = [...new Set(refused.unchecked.map((u) => u.call))];
  const notChecked = unjudged.length
    ? ` ${shownList(unjudged)} ${unjudged.length === 1 ? 'was' : 'were'} not checked: the safety check gave no verdict, so no rule helps, and a new try may pass.`
    : '';
  const calls = [...new Set(refused.denied)];
  if (!calls.length) return `${lead(unjudged.length)}${notChecked}`;
  const fenced = calls.flatMap((call) => {
    const rule = disallowedBy(call, step.disallowedTools ?? [], at);
    return rule ? [{ call, rule }] : [];
  });
  const rules = [...new Set(calls.filter((call) => !fenced.some((f) => f.call === call)).map((call) => allowRuleOf(call, at)))];
  const add = rules.length
    ? ` For a new run, add ${shownList(rules)} to the folder's allowedTools:, which allows ${rules.length === 1 ? 'it' : 'them'}.`
    : '';
  const own = fenced.length
    ? ` ${shownList(fenced.map((f) => f.call))} may be its own disallowedTools: at work (${shownList([...new Set(fenced.map((f) => f.rule))])}), which beats any allowedTools:, so no rule is offered for ${fenced.length === 1 ? 'it' : 'them'}.`
    : '';
  return `${lead(calls.length + unjudged.length)}${add}${own} This run's allowedTools: is frozen at nemia start, so a try of it is denied ${unjudged.length ? shownList(calls) : 'the same'} again.${notChecked}`;
}

/** What is said before a denied step's new session (`deniedOffer`): told to do without the calls judged, where there are any. */
const deniedWhy = (...[refused, step, at]: Parameters<typeof deniedOffer>) =>
  `${deniedOffer(refused, step, at)} A new session${refused.denied.length ? ', told to do without it' : ''}`;

/** Rules or calls as `deniedOffer` names them: each one line, the first `DENIED_SHOWN`, then how many more. Pure. */
function shownList(words: readonly string[]) {
  const named = words.slice(0, DENIED_SHOWN).map((word) => oneLine(word, RULE_CAP));
  const more = words.length - named.length;
  return `${named.join(', ')}${more ? ` and ${more} more (nemia logs)` : ''}`;
}

/**
 * `nemia decide`'s OVER BUDGET line, saying for each step why it is held. A step whose own tries cost its budget or more gives the amounts:
 * `implement ($4.25 of $3)`. A looping step held because its round would file such a step again names that step, as `nemia get runs` does:
 * `review (held: its round would file implement again, which has cost $4.25 of its $3 budget)`. Pure. Undefined with no step over budget.
 * How each ended on its own work is on its own line — FAILED, UNSIGNED, FAILED CHECK (`decision`). On a pruned run it waits on nobody,
 * though a raise is taken and brings its worktree back, as `listing` waits on nobody for it; one whose files are gone says so. On a held
 * run it waits on nobody either: the raise is refused while the hold stands (`heldRefusal`), and asked for once it lifts.
 * @param steps The run's steps.
 * @param run The run's record.
 * @param d The run's decision.
 * @param spendOf What each task's sessions cost (`taskSpend`).
 */
export function overBudgetLine(steps: readonly StepSpec[], run: Run, d: Decision, spendOf: SpendOf) {
  if (d.kind !== 'awaiting' || !d.overBudget.length) return undefined;
  const why = d.overBudget.map((name) => {
    const step = steps.find((s) => s.name === name);
    const own = step ? overBudget(step, run, spendOf) : undefined;
    if (own) return `${name} (${spentWord(own.spent)} of ${budgetWord(own.cap)})`;
    const others = step ? roundOver(steps, step, run, spendOf) : [];
    if (!others.length) return name;
    return `${name} (held: its round would file ${others.map((o) => `${o.name} again, which has cost ${spentWord(o.spent)} of its ${budgetWord(o.cap)} budget`).join(', and ')})`;
  });
  const them = d.overBudget.length > 1 ? 'them' : 'it';
  const gone = filesGoneWords(run);
  if (gone) return `OVER BUDGET: ${why.join(', ')}  — ${gone}`;
  const held = holdOf(run);
  if (held) return `OVER BUDGET: ${why.join(', ')}  — ${heldLater(held, 'the raise')}; nothing after ${them} ran`;
  return `OVER BUDGET${run.pruned ? '' : ', waiting on you'}: ${why.join(', ')}  — the run files nothing more for ${them} on its own; nothing after ${them} ran`;
}

/**
 * For each step that signed off blocked and may be tried again, the `nemia retry` that answers its `needs`, as `nemia decide` prints it
 * under the question. Pure. Not among `retryLines`' offers, whose shape the board reads. None for a blocked step whose session has not
 * settled, which a try would run beside, and none on a run that is not waiting on a person. None on a run whose files are gone
 * (`filesGoneRefusal`), whose question stays with nothing to answer it, nor on a held one (`heldRefusal`), whose question is asked again
 * once the hold lifts.
 *
 * A closeout that asks questions is answered with an `--answer` for each (`answersOr`), one that asks none with `--message`.
 *
 * @param steps The run's steps.
 * @param run The run's record.
 * @param d The run's decision: answers are given only while it is awaiting a person.
 * @param phaseOf The phase of a task by its id.
 * @param closeoutOf The closeout of a step by its name: left out, none has one.
 * @param askedCloseout What the engine says of the closeout a task was asked for: left out, none was asked.
 * @param spendOf What each task's sessions cost (`taskSpend`): a blocked step over its budget is answered with `--budget` too.
 * @param needsRefused The refusal of a `nemia retry` a blocked step's `needs` names (`retriesNamed`, judged by `retryRefusal`), said
 *   beside its answer, so a command the store refuses is not left standing as the way on.
 */
export function answerLines(
  steps: readonly StepSpec[],
  run: Run,
  d: Decision,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined = () => undefined,
  askedCloseout: (taskId: string) => CloseoutAsked = () => false,
  spendOf: SpendOf = () => undefined,
  needsRefused: (step: string) => string | undefined = () => undefined,
) {
  if (d.kind !== 'awaiting' || !takesAsks(askedOf(run))) return {};
  const lines: Record<string, string> = {};
  for (const step of steps) {
    const tried = retryable(step, run, phaseOf, closeoutOf, askedCloseout, steps, () => false, spendOf);
    const reads = { phaseOf, closeoutOf, askedCloseout, verdictOf: () => undefined };
    const { retry: raise } = raiseGrounds(step, run, steps, reads, spendOf, tried);
    const answer = answersOr(step, closeoutOf(step.name), '--message "<answer>"');
    const refused = stepMeaningOf(tried.status).asks ? needsRefused(step.name) : undefined;
    const said = refused ? `  (${refused})` : '';
    if (stepMeaningOf(tried.status).asks && tried.modes.length)
      lines[step.name] = `to answer it:  nemia retry ${run.id} ${step.name} ${answer}${said}`;
    else if (raise && closeoutOf(step.name)?.outcome === 'blocked') {
      lines[step.name] =
        `to answer it, its cap raised above ${aboveWord(raise)}:  nemia retry ${run.id} ${step.name} --budget <amount> ${answer}`;
    }
  }
  return lines;
}
