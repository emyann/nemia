/**
 * What is left for a person to do about a run (`decision`), and the cost lines `nemia decide` prints (`costLine`, `runCostLines`). Pure.
 */
import type { StepSpec } from '../step/step.ts';
import { isOmitted } from '../omitted/omitted.ts';
import { refusedCheck, tryOf, type Run, type StepStatus, type TaskPhase } from '../record/record.ts';
import type { Verdict } from '../check/index.ts';
import { budgetOf, roundSpans, runSpend, spendKnown, spentWord, stepSpend, type SpendOf } from '../status/status.ts';
import { budgetWord, dollars } from '../money/money.ts';
import { readWords, type Consumed } from '../usage/usage.ts';
import { assess, type Assessment, type AssessRead } from '../tick/assess.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';
import type { StepMeaning } from '../../contracts/step-meaning.contract.ts';
import { resultBranchesOf } from '../branches/index.ts';
import { runWords } from '../route/routed/index.ts';
import type { RunStatusWord } from 'objects';
import { checksPhase } from '../check/index.ts';
import { triesThatRan } from '../timeline/index.ts';

/**
 * What is left for a person to do about this run.
 *
 * A review and a reply are two opinions; something has to say what lands, and that something is
 * not a step. An agent that graded the exchange would be a third opinion with no more standing
 * than the first two, and the one thing it could not do is the thing the moment is for — commit
 * the repository to an answer. So the run ends by handing the choice over, deliberately, instead
 * of settling `succeeded` and going quiet.
 *
 * `merged` is ASKED, not stored. Whether the work merged is a question git can already answer —
 * is the result branch an ancestor of the base branch — and a stored decision would be a second
 * copy of it, wrong the moment somebody merges by hand. A run still holds no status of its own;
 * cancellation remains the single exception, and it is one because nothing else knows it.
 *
 * Git's yes is not always an answer, though. A result branch is cut at the run's base, which is on the
 * base branch, so a branch nobody committed to is "on the base branch" from the moment it is cut. Read
 * as merged, a run whose last step failed with nothing committed would say `merged`: `nemia decide` would
 * hide the failure. So `merged` says which yes it is (`Merged`). A run waiting on this one reads none of it: it waits for the run to
 * succeed
 * (`waitStanding`), not for its branch to merge.
 */
export type Decision =
  | { kind: 'running'; waiting: string[] }
  | { kind: 'cancelled'; at: string }
  | { kind: 'merged'; branches: string[] }
  | {
      kind: 'awaiting';
      outcome: Extract<RunStatusWord, 'succeeded' | 'failed' | 'waiting'>;
      branches: string[];
      /**
       * Steps whose task failed or was stopped — over their budget or not, as each list below names a step by how it ended on its own work.
       */
      failed: string[];
      /** Steps that signed off blocked: each awaits the person's answer (`AwaitingAnswer` via `closeout`). */
      awaitingAnswer: string[];
      /** Steps whose check refused them: it ran to its end, and did not exit 0. */
      failedCheck: string[];
      /** Steps whose check did not finish — stopped, or killed before it exited (`refusedCheck`). No verdict on the work. */
      unfinishedCheck: string[];
      /** Steps that ended without the closeout they were asked for. */
      unsigned: string[];
      /** Steps that declared no check: done on their own word. */
      unverified: string[];
      /** Looping steps that asked for another round on the last one their `rounds:` allows. */
      exhausted: string[];
      /**
       * Steps whose tries cost their `budget:` or more where another session of them is the way on, and looping steps whose round waits on
       * one (`stepStatus`).
       */
      overBudget: string[];
      /**
       * Steps whose harness ended their session at their `budget:`, and those of them a recheck then failed (`budgetStopped`): the
       * stop stays said beside the check.
       */
      budgetExhausted: string[];
      /**
       * Steps that signed off having been denied a call, and say `denials: fail`: nothing after them is filed, and no check of them ran.
       */
      denied: string[];
      /** Gated steps that signed off and wait for a person's `nemia approve` (`stepStatus`): nothing after them is filed. */
      awaitingApproval: string[];
      /** The steps worked on the base branch itself (`--no-worktree`): there is nothing to merge. */
      direct: boolean;
    };

/**
 * Whether a result branch is on the run's base branch, as its place's `standing` says it (`merged` on a `BranchReader`):
 *
 *   false        it is not
 *   'unchanged'  it is, and only because nothing is committed on it past the run's base — where it was cut
 *   true         it is, with commits past the run's base: work a person merged
 *
 * `decision` calls a run merged on `true` whatever its steps said, and on `'unchanged'` only when every
 * step succeeded: a branch that never moved says nothing merged, and a run that failed or waits on a
 * person has not merged for having nothing to merge. Neither while a step waits at its gate: the gate
 * is a person's word on the record, and a merge is not that word — a run `--after` it waits for both.
 */
export type Merged = boolean | 'unchanged';

/** Whether a step's task is still live, `pending` or `running`: never for a step with no task. */
function liveTask(taskId: string | null | undefined, phaseOf: (taskId: string) => TaskPhase) {
  return taskId ? ['pending', 'running'].includes(phaseOf(taskId)) : false;
}

/** Whether a step's current check exited refusing the work (`refusedCheck`): never for a step with no check on its record. */
function refusedOwnCheck(run: Run, name: string, phaseOf: (taskId: string) => TaskPhase, verdictOf: (step: string) => Verdict | undefined) {
  const check = run.steps[name]?.check;
  return check !== undefined && refusedCheck(checksPhase(check, phaseOf), verdictOf(name));
}

/** `merged`, asked once per branch: a second call for the same branch returns what the first read. */
function once(merged: (branch: string) => Merged) {
  const said = new Map<string, Merged>();
  return ((branch) => {
    const known = said.get(branch);
    if (known !== undefined) return known;
    const read = merged(branch);
    said.set(branch, read);
    return read;
  }) satisfies (branch: string) => Merged;
}

/**
 * What is left for a person to do about this run (`Decision`). Pure. Read on `assess`'s inputs: a step a round due files again is held
 * on no budget (`roundSpans`).
 *
 * `running` names what it waits on, each once: a step whose agent or check is still going, one ready, a step the next tick tries again
 * and a loop going round again.
 *
 * A run that worked directly on its base branch is never asked whether it merged: git's answer is always yes. Every result branch is
 * asked, not some — a fan-out that ends in two branches has not merged because one did — each once, and none after the first that is
 * not on the base branch. A step waiting at its gate is a person's word not yet given, and the run is not merged while one does.
 *
 * The steps are told apart by how each ended on its own work (`ownStatus`): blocked, a question; failed or stopped, a thing that broke;
 * a check that refused, a thing the run can name; a check that did not finish, one to run again. Being over budget is said beside that,
 * in `overBudget`, never in its place. A loop out of rounds, a cap reached and a call denied broke nothing: each makes the run `waiting`,
 * a person's call. A step the run goes on without (`omitted`) is in none of them: it asks nobody anything, and fails nothing.
 *
 * Off the one read of the run (`AssessRead`) and its assessment (`assessed`, `assess` on that read where a caller has not judged it): each
 * step's standing is the assessment's (`stepWords`), so `nemia decide` stands no step the pass does not.
 * @param read The one read of the run: its steps, its record and what the store says of each of its tasks.
 * @param merged Asks git whether a result branch is on the base branch.
 * @param assessed The run's assessment off `read`; `assess` on it by default.
 */
export function decision(read: AssessRead, merged: (branch: string) => Merged, assessed: Assessment = assess(read)) {
  const { steps, run, phaseOf, signedOff: closeoutOf, asked: askedCloseout, verdictOf, spendOf } = read;
  if (run.cancelledAt) return { kind: 'cancelled', at: run.cancelledAt } satisfies Decision;

  const { status, ready, omit, retry, round } = assessed;
  const standingOf = assessed.stepWords;
  const refiled = roundSpans(steps, round);
  const statusOf = new Map([...standingOf].map(([name, st]) => [name, refiled.has(name) ? st.own : st.status]));
  if (status === 'running') {
    const live = steps
      .filter((s) => {
        const atWork = stepMeaningOf(statusOf.get(s.name) ?? 'pending').atWork;
        return atWork === 'check' || (atWork === 'session' && liveTask(run.steps[s.name]?.taskId, phaseOf));
      })
      .map((s) => s.name);
    return {
      kind: 'running',
      waiting: [...new Set([...live, ...ready, ...omit, ...retry.map((r) => r.step), ...round.map((r) => r.step)])].sort(),
    } satisfies Decision;
  }

  const branches = resultBranchesOf(run, steps);

  const direct = run.branch !== undefined && branches.includes(run.branch);

  const stands = once(merged);
  const atGate = waitingAtGates(steps, run, statusOf, runWords(steps, run, phaseOf, closeoutOf, askedCloseout, spendOf, verdictOf));
  const awaitingApproval = atGate;
  const onBase = branches.length > 0 && !direct && !awaitingApproval.length && branches.every(stands);
  if (onBase && branches.every((b) => stands(b) === true)) return { kind: 'merged', branches } satisfies Decision;

  const named = (is: (meaning: StepMeaning) => boolean) =>
    [...standingOf]
      .filter(([, st]) => !isOmitted(st.status) && is(stepMeaningOf(st.own)))
      .map(([name]) => name)
      .sort();
  const awaitingAnswer = named((m) => m.asks);
  const failed = named((m) => m.breaksRun && !m.checkFailed);
  const checkFailed = named((m) => m.checkFailed);
  const unfinishedCheck = checkFailed.filter((name) => !refusedOwnCheck(run, name, phaseOf, verdictOf));
  const failedCheck = checkFailed.filter((name) => !unfinishedCheck.includes(name));
  const unsigned = named((m) => m.closeoutRefused);
  const unverified = named((m) => m.onItsWord);
  const exhausted = named((m) => m.outOfRounds);
  const pastBudget = steps
    .filter((s) => stepMeaningOf(statusOf.get(s.name) ?? 'pending').budget === 'over')
    .map((s) => s.name)
    .sort();
  const budgetExhausted = [...named((m) => m.budget === 'cut'), ...checkFailed.filter((name) => budgetStopped(run, name, spendOf))].sort();
  const denied = named((m) => m.deniedACall);
  const outcome =
    failed.length || checkFailed.length
      ? 'failed'
      : awaitingAnswer.length ||
          unsigned.length ||
          exhausted.length ||
          pastBudget.length ||
          budgetExhausted.length ||
          denied.length ||
          awaitingApproval.length
        ? 'waiting'
        : 'succeeded';
  if (onBase && outcome === 'succeeded') return { kind: 'merged', branches } satisfies Decision;
  return {
    kind: 'awaiting',
    outcome,
    branches,
    failed,
    awaitingAnswer,
    failedCheck,
    unfinishedCheck,
    unsigned,
    unverified,
    exhausted,
    overBudget: pastBudget,
    budgetExhausted,
    denied,
    awaitingApproval,
    direct,
  } satisfies Decision;
}

/** Whether the session of a step's current try was ended at its budget: its `budget exhausted`, kept by a recheck on the same task. */
const budgetStopped = (run: Run, name: string, spendOf: SpendOf) => {
  const taskId = run.steps[name]?.taskId;
  return Boolean(taskId && spendOf(taskId)?.budgetEnded);
};

/**
 * A step's `cost` line on `nemia decide`, under its `used`: what its current try cost (`used`, as `consumption` reads it) and what it read,
 * by price (`readWords`: `read 21.4M · wrote 412k · peak 167k`, its peak against the step's `context:`) — and for a step more than one
 * of whose tries ran, in a session of its own or answering an earlier try's (`triesThatRan`), what they have cost together (`stepSpend`) —
 * then the cap in force on it. Pure. A try at work with no cost yet says what its session has spent so far (`$16.26 so far`, the spend's
 * `live`); `not measured` where nobody measured and nothing was said, never $0, and nothing of what it read where nobody counted that.
 * @param step The step's spec, or undefined where the workflow no longer has it.
 * @param run The run's record.
 * @param name The step's name.
 * @param used What the step's current try used, or undefined where nothing was read of it.
 * @param spendOf What each task spent, by its id, or undefined where nothing is recorded of it.
 */
export function costLine(step: StepSpec | undefined, run: Run, name: string, used: Consumed | undefined, spendOf: SpendOf) {
  const all = stepSpend(run, name, spendOf);
  const current = used?.costUsd !== undefined ? dollars(used.costUsd) : all.live ? `${dollars(all.live.usd)} so far` : 'not measured';
  const read = readWords(used, step?.context);
  const record = run.steps[name];
  const ran = triesThatRan([...(record?.tries ?? []), { taskId: record?.taskId ?? null }]);
  const spent =
    ran > 1
      ? `${current === 'not measured' ? 'this try not measured' : `${current} this try`}${read ? ` · ${read}` : ''} · ${spendKnown(all) ? spentWord(all) : 'not measured'} over ${tryOf(run, name)} tries`
      : `${current}${read ? ` · ${read}` : ''}`;
  const cap = step ? budgetOf(step, run) : undefined;
  return `cost  ${spent}${cap !== undefined ? ` · budget ${budgetWord(cap)}` : ''}`;
}

/**
 * The run's `cost` on `nemia decide`, after its steps: every step's tries together (`runSpend`), with how many ended sessions have no cost
 * on them — or `not measured`. Pure. None before any session has ended.
 * @param run The run's record.
 * @param spendOf What each task spent, by its id, or undefined where nothing is recorded of it.
 */
export function runCostLines(run: Run, spendOf: SpendOf) {
  const said = runCostWords(run, spendOf);
  return said === null ? [] : [`cost  ${said}`];
}

/**
 * What the run has cost, in `runCostLines`' words without their label: `run $12.40`, with how many ended attempts had no cost on them, or
 * `run not measured`; with what the sessions at work have spent so far added in, `run $32.32 so far`; null before any attempt has ended
 * and while none at work has said what it spent.
 * @param run The run's record.
 * @param spendOf What each task spent, by its id, or undefined where nothing is recorded of it.
 */
export function runCostWords(run: Run, spendOf: SpendOf) {
  const spent = runSpend(run, spendOf);
  if (!spent.measured && !spent.unmeasured && !spent.live) return null;
  if (!spent.measured && !spent.live) return 'run not measured';
  return `run ${dollars(spent.usd + (spent.live?.usd ?? 0))}${spent.live ? ' so far' : ''}${spent.unmeasured ? ` measured · ${spent.unmeasured} session${spent.unmeasured > 1 ? 's' : ''} not measured` : ''}`;
}

/**
 * The steps waiting at their gate, by name: where they stand (`statusOf`), and a step never filed where the run's words read it there
 * (`runWords`) — a gated table condition whose table answered.
 */
function waitingAtGates(
  steps: readonly StepSpec[],
  run: Run,
  statusOf: ReadonlyMap<string, StepStatus>,
  words: ReadonlyMap<string, StepStatus>,
) {
  const waits = (name: string) =>
    stepMeaningOf(statusOf.get(name) ?? 'pending').atGate ||
    (!run.steps[name]?.taskId && stepMeaningOf(words.get(name) ?? 'pending').atGate);
  return steps
    .filter((s) => waits(s.name))
    .map((s) => s.name)
    .sort();
}
