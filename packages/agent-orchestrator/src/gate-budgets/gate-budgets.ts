/**
 * The budgets a gate shows (`GateBudgets`): before its approval, those its step's closeout proposes for the steps after it; after it, the
 * caps the approval set — each with the step's own `budget:` and whether the amount is above it — and the run's line: what it has spent,
 * and the most it may cost under these caps — and, where that most passes the cost line its factory set for its workflow (`Run.costLine`,
 * `pastTheLine`), the line in a sentence a person reads as it is. Read by the Run object's gate (`gateOf`, tries.verb.ts) and by `nemia
 * decide`. What recent runs of the workflow cost is handed in (`StepCost`), read by the Run object alone while a gate waits; once approved,
 * it is what the approval kept. Pure.
 */
import type { Closeout } from '../closeout/index.ts';
import type { MeasuredCosts, Run } from '../record/record.ts';
import { budgetOf, hasGate, runSpend, spentWord, stepSpend, type Spend, type SpendOf } from '../status/status.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import { dollars } from '../money/money.ts';
import type { StepSpec } from '../step/step.ts';
import { aboveTheWorkflow, budgetRefusals, ceilingsOf, laterSteps, pastTheLine, proposedBudgets } from '../budget/budget.ts';
import type { StepCost } from '../costs/index.ts';
import { basename } from 'node:path';
import type { GateBudgetsFrom } from 'objects';

/**
 * One budget at a gate: the step, the amount and its words, why the step proposed it (null where the person gave the amount), the step's
 * own `budget:` (null where it has none), whether the amount is above it, what recent runs of the workflow measured of the step (null
 * where none did, none was read, or its approval kept none), and what its tries have cost this run in dollars.
 */
export type GateBudget = {
  step: string;
  usd: number;
  said: string;
  why: string | null;
  workflow: number | null;
  above: boolean;
  measured: Pick<StepCost, 'runs' | 'median' | 'p90'> | null;
  spent: number;
};

/**
 * The run's cost line where the most it may cost under a gate's caps passes it: the line in dollars, and a sentence naming the most, the
 * line, the factory and the workflow, which the board and `nemia decide` show as it is.
 */
type GateLine = { usd: number; said: string };

/**
 * The budgets at a gate (`GateBudget`), where they come from, the run's line in a person's words, what the run has spent, what the later
 * steps with no budget here may still spend under their caps in force (`rest`, naming those with no cap), and its cost line where the caps
 * pass it (`GateLine`), absent otherwise.
 */
export type GateBudgets = {
  from: GateBudgetsFrom;
  steps: GateBudget[];
  said: string;
  spent: { usd: number; said: string };
  rest: { usd: number; uncapped: string[] };
  line?: GateLine;
};

/**
 * The budgets at `step`'s gate, or undefined for a step with no gate, an approval that set no cap, or a closeout that proposes none or
 * budgets the run refuses (`budgetRefusals`):
 * the caps of the approval of the try it is on where it set some, else what its closeout `said` proposes. The run's line counts each step
 * at the most it may cost — the larger of its cap here (or its cap in force, for a step not here) and what its tries have cost — and names
 * the steps with no cap, which bound nothing.
 * @param run The run the gate is on.
 * @param step The step whose gate is read.
 * @param steps The workflow's steps.
 * @param said The step's closeout, an error where it did not read, or undefined where it has none.
 * @param spendOf What each try of a step has cost, read from its task.
 * @param costs What recent runs of the workflow cost, a line per step measured, which an approval's own figures replace; none where nobody
 * read them.
 */
export function gateBudgets(
  run: Run,
  step: StepSpec,
  steps: readonly StepSpec[],
  said: Closeout | { error: string } | undefined,
  spendOf: SpendOf,
  costs: readonly StepCost[] = [],
) {
  if (!hasGate(step, run)) return undefined;
  const proposed = proposedBudgets(step, said);
  const approval = approvalOf(run, step.name);
  const approved = Object.entries(approval?.budgets ?? {}).map(([name, usd]) => ({
    step: name,
    usd,
    why: proposed.find((p) => p.step === name && p.usd === usd)?.why ?? null,
  }));
  if (!approval && budgetRefusals(step, steps, said).length) return undefined;
  const from: GateBudgetsFrom = approval ? 'approved' : 'proposed';
  const rows = approval ? approved : proposed;
  if (!rows.length) return undefined;
  const above = aboveTheWorkflow(rows, ceilingsOf(steps));
  const budgets = rows.map((r) => ({
    step: r.step,
    usd: r.usd,
    said: dollars(r.usd),
    why: r.why,
    workflow: steps.find((s) => s.name === r.step)?.budget ?? null,
    above: above.includes(r.step),
    measured: (approval ? approval.measured : measuredCosts(costs, [r.step]))?.[r.step] ?? null,
    spent: stepSpend(run, r.step, spendOf).usd,
  }));
  const bound = runBound(run, steps, budgets, spendOf);
  const spend = runSpend(run, spendOf);
  const line = run.costLine;
  return {
    from,
    steps: budgets,
    said: `the run has spent ${spentWord(spend)}; ${boundWords(bound)}`,
    spent: { usd: spend.usd + (spend.live?.usd ?? 0), said: spentWord(spend) },
    rest: restOf(run, step, steps, budgets, spendOf),
    ...(line !== undefined && pastTheLine(bound.most, line) ? { line: { usd: line, said: lineWords(run, bound.most, line) } } : {}),
  };
}

/**
 * What recent runs measured of `steps`, by step, as an approval keeps it: a step none measured is not there.
 * @param costs What recent runs of the workflow cost, a line per step measured.
 * @param steps The steps asked about.
 */
export const measuredCosts = (costs: readonly StepCost[], steps: readonly string[]) =>
  Object.fromEntries(
    costs.filter((c) => steps.includes(c.step)).map(({ step, runs, median, p90 }) => [step, { runs, median, p90 }]),
  ) satisfies MeasuredCosts;

/**
 * What the sessions after the gate that have no budget in `budgets` may still spend: each one's cap in force less what its tries have cost,
 * never below nothing, and the names of those with no cap. A node that runs no session spends nothing and is not named.
 */
function restOf(run: Run, step: StepSpec, steps: readonly StepSpec[], budgets: readonly GateBudget[], spendOf: SpendOf) {
  const later = laterSteps(steps, step.name);
  const uncapped: string[] = [];
  let usd = 0;
  for (const s of steps) {
    if (s.kind !== 'step' || !later.includes(s.name) || budgets.some((b) => b.step === s.name)) continue;
    const cap = budgetOf(s, run);
    if (cap === undefined) uncapped.push(s.name);
    else usd += Math.max(cap - stepSpend(run, s.name, spendOf).usd, 0);
  }
  return { usd, uncapped };
}

/**
 * Whether a gate of `run` proposes budgets no one has approved yet: the one time what recent runs cost is worth reading beside them.
 * @param run The run whose gates are read.
 * @param steps The workflow's steps.
 * @param said A step's closeout, by its name, or undefined where it has none.
 */
export const budgetsAwait = (run: Run, steps: readonly StepSpec[], said: (step: string) => Closeout | { error: string } | undefined) =>
  steps.some((s) => hasGate(s, run) && !approvalOf(run, s.name) && proposedBudgets(s, said(s.name)).length > 0);

/** The most the run may cost under `budgets` and the caps in force on every other step, and the steps with no cap, which bound nothing. */
type RunBound = { most: number; uncapped: string[] };

/** The run's bound: each step counted at the larger of its cap (here, else in force) and what its tries have cost. */
function runBound(run: Run, steps: readonly StepSpec[], budgets: readonly GateBudget[], spendOf: SpendOf) {
  const uncapped: string[] = [];
  let most = 0;
  for (const s of steps) {
    const cap = budgets.find((b) => b.step === s.name)?.usd ?? budgetOf(s, run);
    const cost = stepSpend(run, s.name, spendOf).usd;
    if (cap === undefined) uncapped.push(s.name);
    most += Math.max(cap ?? 0, cost);
  }
  return { most, uncapped };
}

/** The bound in words, naming the steps with no cap. */
const boundWords = ({ most, uncapped }: RunBound) =>
  uncapped.length
    ? `at most ${dollars(most)} under these caps, but for ${uncapped.join(', ')}, which ${uncapped.length > 1 ? 'have' : 'has'} no cap`
    : `at most ${dollars(most)} under these caps`;

/** What a run that has not started has spent. */
const UNSPENT: Spend = { usd: 0, measured: 0, unmeasured: 0 };

/**
 * The budgets a step proposes as its gate would show them with no run behind it (a preview): each figure as proposed, nothing spent,
 * nothing measured, and no budget of a workflow beside it. Undefined where it proposes none.
 * @param proposed The budgets, as the step's output gives them (`proposedBudgets`).
 */
export const budgetsUnspent = (proposed: ReturnType<typeof proposedBudgets>) =>
  proposed.length === 0
    ? undefined
    : ({
        from: 'proposed',
        steps: proposed.map(({ step, usd, why }) => ({
          step,
          usd,
          said: dollars(usd),
          why,
          workflow: null,
          above: false,
          measured: null,
          spent: UNSPENT.usd,
        })),
        said: boundWords({ most: proposed.reduce((sum, { usd }) => sum + usd, 0), uncapped: [] }),
        spent: { usd: UNSPENT.usd, said: spentWord(UNSPENT) },
        rest: { usd: 0, uncapped: [] },
      } satisfies GateBudgets);

/** The sentence of a line passed: the most, the line, the factory that set it and the workflow it is set for. */
const lineWords = (run: Run, most: number, line: number) =>
  `at most ${dollars(most)} under these caps passes the cost line of ${dollars(line)} factory ${run.factory ?? 'default'} sets for ${basename(run.workflowDir)}`;

/**
 * The budgets at every gate of `run` that has some (`gateBudgets`), by its step: what `nemia decide` carries beside its gate lines.
 * @param run The run whose gates are read.
 * @param steps The workflow's steps.
 * @param said A step's closeout, by its name, or undefined where it has none.
 * @param spendOf What each try of a step has cost, read from its task.
 */
export const gatesBudgets = (run: Run, steps: readonly StepSpec[], said: (step: string) => Closeout | undefined, spendOf: SpendOf) =>
  Object.fromEntries(
    steps.flatMap((s) => {
      const at = gateBudgets(run, s, steps, said(s.name), spendOf);
      return at ? [[s.name, at] as const] : [];
    }),
  );
