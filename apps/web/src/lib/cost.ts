/**
 * What a run or a step cost, as the board says it: the api's words — the package's — put side by side, and never a sum worked out here.
 * Pure.
 */
import type { Spent } from './api/judged.ts';
import type { StepView } from './runView';

type Priced = Pick<StepView, 'spent' | 'budget'>;
type Tried = Pick<StepView['timeline'][number], 'used' | 'sessionOf'>;

/**
 * What one try of a step cost itself, in the api's words (`$0.40`, `not measured`), or, for one that ran nothing of its own, whose session
 * it is in. Null for a try with neither.
 * @param t The try on the clock, with what it used and the try whose session it shares.
 */
export function tryCostText(t: Tried) {
  if (t.used) return t.used.cost;
  return t.sessionOf === null ? null : `in try ${t.sessionOf}'s session`;
}

/**
 * What a step's tries have cost, as its node and the inspector say it: of its cap where it has one (`$4.25 of $3`), all of them where it
 * has none (`$4.25`), or its cap before anything of it was measured (`budget $3`). Null for a step with neither: nothing measured, and no
 * cap.
 * @param step The step, its cost so far and its cap read.
 */
export function costText(step: Priced) {
  if (step.budget) return step.budget.of ?? `budget ${step.budget.said}`;
  return step.spent?.said ?? null;
}

/**
 * Whether a step's tries have cost its cap or more — what holds it, where another session of it is the way on: what its cost is drawn red
 * for.
 * @param step The step, its cap read.
 */
export const pastBudget = (step: Pick<Priced, 'budget'>) => step.budget?.over === true;

/**
 * What a cost adds up, on hover: how many ended sessions the harness priced — and for a cost that reads `≥`, how many had no cost on them,
 * so the figure is the least it was; and that a session still running is in it only once it ends, when its harness prices it.
 * @param spent The cost, with how many sessions were measured and how many had no cost.
 */
export function spentTitle(spent: Spent) {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const missing = spent.unmeasured ? `; ${spent.unmeasured} unpriced, so at least this` : '';
  return `${plural(spent.measured, 'session')} priced${missing}. Running sessions count once they end.`;
}
