/**
 * The budgets a step proposes for the steps after it, before the approval that sets them: the amount a field holds (`amountOf`), what an
 * approval sends of what a person typed (`budgetsGiven`), the most the run can still spend (`stillToSpend`), and what a closeout's own
 * field says where no gate judged it (`budgetsSaid`). Pure.
 */
import { Option, Schema } from 'effect';
import type { ViewBudgets } from './viewParts.ts';

/** A cap a person gives a later step at the gate, as the approval's body carries it. */
export type GivenBudget = { step: string; usd: number };

/** What a person typed in each budget's amount field, by step: a step not there is left as proposed. */
export type Amounts = Readonly<Record<string, string>>;

/**
 * The amount a field holds, or null where it holds no number above zero.
 * @param text What was typed.
 */
export const amountOf = (text: string) => {
  const usd = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(usd) && usd > 0 ? usd : null;
};

/**
 * What a person gave at the gate of its step's proposal (`budgets` while `from: 'proposed'`; nothing else gives anything), off what they
 * typed (`amounts`): the rows whose amount they changed to another amount above zero (`given`), in the proposal's order — a field put back
 * to the proposal's amount gives nothing — and the rows whose field holds no such amount (`unread`), which Approve waits on.
 *
 * @param budgets the budgets of the gate, none where it has none
 * @param amounts what the person typed for each later step, by its name
 */
export const budgetsGiven = (budgets: ViewBudgets | null | undefined, amounts: Amounts) => {
  const given: GivenBudget[] = [];
  const unread: string[] = [];
  for (const row of budgets?.from === 'proposed' ? budgets.steps : []) {
    const text = amounts[row.step];
    if (text === undefined) continue;
    const usd = amountOf(text);
    if (usd === null) unread.push(row.step);
    else if (usd !== row.usd) given.push({ step: row.step, usd });
  }
  return { given, unread };
};

/**
 * The most the run can still spend under the caps as they stand in the fields: each row's cap, as typed where it holds an amount, less
 * what its step has cost, never below nothing; and what the later steps with no row here may still spend.
 *
 * @param budgets the budgets of the gate
 * @param amounts what the person typed for each later step, by its name
 */
export const stillToSpend = (budgets: ViewBudgets, amounts: Amounts) =>
  budgets.steps.reduce((sum, row) => sum + Math.max((amountOf(amounts[row.step] ?? '') ?? row.usd) - row.spent, 0), budgets.rest.usd);

/** The rows a field shaped as budgets holds: a step, its amount, and why. */
const SAID = Schema.Array(Schema.Struct({ step: Schema.String, usd: Schema.Finite, why: Schema.optional(Schema.NullOr(Schema.String)) }));

/**
 * The budgets a closeout's field says, where no gate made anything of them: each row's step, amount and reason, in the field's order; null
 * for a value that is no such list, which is then drawn as it came.
 * @param value The field's value.
 */
export const budgetsSaid = (value: unknown) =>
  Option.match(Schema.decodeUnknownOption(SAID)(value), {
    onNone: () => null,
    onSome: (rows) => rows.map(({ step, usd, why }) => ({ step, usd, why: why ?? null })),
  });
