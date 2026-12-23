/**
 * The budgets a gated step proposes for the steps after it, at its gate, and the caps its approval set, under the approval: the rows the
 * api says (`step.gate.budgets`, objects' `StepGate`), read only or in a table with caps to type (`GateBudgetTable`), what an approval
 * sends of what the person typed (`budgetsGiven`), and the most the run can still spend under it (`stillToSpend`).
 */
import type { StepView } from '../../lib/runView';
import type { Frozen } from '../../lib/frozen';
import { budgetWord, dollars } from '../../lib/money';
import { AmountField } from '../field/AmountField';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label } from '@/components/ui/ds';
import { GateSection } from './GateSection';

/** The budgets a gated step proposed for the steps after it, or the caps its approval set, as the api says each. */
export type GateBudgets = NonNullable<NonNullable<StepView['gate']>['budgets']>;
/** One row of a gate's budgets, as the api says it. */
type BudgetRowRead = Frozen<GateBudgets['steps'][number]>;
/** A cap a person gives a later step at the gate, as the approval's body carries it. */
export type GivenBudget = { step: string; usd: number };
/** What a person typed in each budget's amount field, by step: a step not there is left as proposed. */
export type Amounts = Readonly<Record<string, string>>;

/** The amount a field holds, or null where it holds no number above zero. */
const amountOf = (text: string) => {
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
export const budgetsGiven = (budgets: Frozen<GateBudgets> | null | undefined, amounts: Amounts) => {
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
export const stillToSpend = (budgets: Frozen<GateBudgets>, amounts: Amounts) =>
  budgets.steps.reduce((sum, row) => sum + Math.max((amountOf(amounts[row.step] ?? '') ?? row.usd) - row.spent, 0), budgets.rest.usd);

/**
 * What the gate says where the run may cost more than the line its factory set, under the caps as they stand in the fields: the api's
 * sentence while they are the proposal's, the same of the caps typed once one differs, and nothing once they keep it within the line.
 */
const pastLine = (budgets: Frozen<GateBudgets>, amounts: Amounts) => {
  const { line } = budgets;
  if (!line || budgetsGiven(budgets, amounts).given.length === 0) return line?.said ?? null;
  const most = budgets.spent.usd + stillToSpend(budgets, amounts);
  return most > line.usd ? `at most ${dollars(most)} passes the factory's line of ${budgetWord(line.usd)}` : null;
};

/** The steps no cap bounds, said after the most: `, but for land, which has no cap`. */
const uncappedWords = (names: readonly string[]) =>
  names.length > 0 ? `, but for ${names.join(', ')}, which ${names.length > 1 ? 'have' : 'has'} no cap` : '';

/** A cell of a figure that recent runs measured, drawn only where the gate has the room for it. */
const MEASURED = 'hidden py-1 pl-4 text-left font-mono @md/gate:table-cell';

/** What recent runs measured of a row's step in words, and why its cap was proposed. */
function Reason({ row }: { row: BudgetRowRead }) {
  const { measured } = row;
  return (
    <li data-reason={row.step} className="break-words">
      <span className="font-medium text-on-surface">{row.step}</span>
      {row.why !== null && <span data-why>{` ${row.why}`}</span>}{' '}
      <span className="font-mono">
        {measured
          ? `median ${dollars(measured.median)} · p90 ${dollars(measured.p90)} · ${measured.runs} ${measured.runs === 1 ? 'run' : 'runs'}`
          : 'not measured yet'}
        {row.workflow !== null && ` · its own budget ${budgetWord(row.workflow)}`}
      </span>
    </li>
  );
}

/** One budget to answer: its step, its cap in a field, and what recent runs measured of it. */
function CapRow({ row, typed, onTyped }: { row: BudgetRowRead; typed: string | undefined; onTyped: (step: string, text: string) => void }) {
  const usd = amountOf(typed ?? '') ?? row.usd;
  const above = row.workflow !== null && usd > row.workflow;
  return (
    <tr data-budget={row.step} data-above={above ? '' : undefined}>
      <th scope="row" className="w-full min-w-0 py-1 pr-4 text-left font-normal break-words">
        {row.step}
        {above && row.workflow !== null && (
          <Body size="small" component="span" data-above-words className="block text-yours">
            {`above the workflow's ${budgetWord(row.workflow)}`}
          </Body>
        )}
      </th>
      <td className="py-1">
        <AmountField
          variant="filled"
          aria-label={`The budget of ${row.step}, in dollars`}
          value={typed === undefined ? row.usd : typed.trim() === '' ? null : Number(typed)}
          onAmount={(amount) => onTyped(row.step, amount === null ? '' : String(amount))}
          className="w-28"
          inputClassName="h-8 min-h-8 px-2 py-1 font-mono text-on-surface"
        />
      </td>
      <td className={MEASURED} data-median>
        {dollars(row.measured?.median ?? null)}
      </td>
      <td className={MEASURED} data-p90>
        {dollars(row.measured?.p90 ?? null)}
      </td>
    </tr>
  );
}

/** A column's heading in the table of caps. */
const HeadWord = ({ children }: { children: string }) => (
  <Body size="small" component="span" colorRole="on-surface-variant">
    {children}
  </Body>
);

/**
 * The budgets a gated step proposes, at its gate: a table of each later step, its cap in a field, and the median and p90 of what recent
 * runs cost it, which a narrow gate leaves to the fold; then one line of the most the run can still spend under the caps as typed and
 * what it has spent, a sentence where that passes the factory's cost line, and a fold of why each cap was proposed.
 * @param props.budgets The gate's budgets, its step's proposal.
 * @param props.amounts What the person typed for each later step.
 * @param props.onAmounts Hears what they typed.
 */
export function GateBudgetTable({
  budgets,
  amounts,
  onAmounts,
}: {
  budgets: Frozen<GateBudgets>;
  amounts: Amounts;
  onAmounts: (next: Amounts) => void;
}) {
  const past = pastLine(budgets, amounts);
  return (
    <GateSection name="budgets" title="Budgets" note="It proposes; change one before you approve">
      <Body size="medium" component="div" data-gate-budgets="proposed">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th scope="col" className="pb-1 text-left font-normal">
                <HeadWord>step</HeadWord>
              </th>
              <th scope="col" className="pb-1 text-left font-normal">
                <HeadWord>cap</HeadWord>
              </th>
              <th scope="col" className="hidden pb-1 pl-4 text-left font-normal @md/gate:table-cell">
                <HeadWord>median</HeadWord>
              </th>
              <th scope="col" className="hidden pb-1 pl-4 text-left font-normal @md/gate:table-cell">
                <HeadWord>p90</HeadWord>
              </th>
            </tr>
          </thead>
          <tbody>
            {budgets.steps.map((row) => (
              <CapRow
                key={row.step}
                row={row}
                typed={amounts[row.step]}
                onTyped={(step, text) => onAmounts({ ...amounts, [step]: text })}
              />
            ))}
          </tbody>
        </table>
      </Body>
      <Body size="small" data-still-to-spend colorRole="on-surface-variant" className="break-words">
        {`At most ${dollars(stillToSpend(budgets, amounts))} more under these caps${uncappedWords(budgets.rest.uncapped)}; ${budgets.spent.said} spent.`}
      </Body>
      {past !== null && (
        <Body size="small" data-past-line className="break-words text-yours">
          {past}
        </Body>
      )}
      <Disclosure data-fold="reasons">
        <DisclosureTrigger className="min-h-6 px-0 py-0">
          <Body size="small" component="span" colorRole="on-surface-variant">
            Why these caps
          </Body>
        </DisclosureTrigger>
        <DisclosurePanel isUnstyled>
          <Body size="small" component="div" colorRole="on-surface-variant">
            <ul className="space-y-2 pt-2">
              {budgets.steps.map((row) => (
                <Reason key={row.step} row={row} />
              ))}
            </ul>
          </Body>
        </DisclosurePanel>
      </Disclosure>
    </GateSection>
  );
}

/**
 * The budgets of a gate, read only: per later step, its amount, the step's own `budget:`, the words `above the workflow's $X` where the
 * amount is above it, and why the step proposed it; then the run's line, what it has spent and the most it may cost under these caps, as
 * the api says it, and, where that most passes the cost line its factory set for the run, the api's sentence saying so, drawn as what a
 * person weighs (`data-past-line`). Approved, the caps the approval set (`Approved`); proposed, as a closeout's view shows them. A person
 * changes one in the gate (`GateBudgetTable`).
 */
export function GateBudgetRows({ step, budgets }: { step: string; budgets: Frozen<GateBudgets> }) {
  const proposed = budgets.from === 'proposed';
  return (
    <section
      aria-label={proposed ? `The budgets ${step} proposes` : `The budgets the approval of ${step} set`}
      data-gate-budgets={budgets.from}
      className="space-y-2 border-t border-outline-variant pt-3"
    >
      <Label size="medium" component="h3" colorRole="on-surface-variant">
        {proposed ? (
          <>
            Budgets <span className="text-on-surface">{step}</span> proposes.
          </>
        ) : (
          'The budgets the approval set for the steps after it'
        )}
      </Label>
      <ul className="space-y-2">
        {budgets.steps.map((row) => (
          <BudgetRow key={row.step} row={row} />
        ))}
      </ul>
      <Body size="small" data-said className="break-words border-t border-outline-variant pt-2">
        {budgets.said}
      </Body>
      {budgets.line && (
        <Body size="small" data-past-line className="break-words font-medium text-yours">
          {budgets.line.said}
        </Body>
      )}
    </section>
  );
}

/** One step's budget, read only: its name, its amount, its own budget, the words where the amount is above it, and why. */
function BudgetRow({ row }: { row: BudgetRowRead }) {
  return (
    <li data-budget={row.step} data-above={row.above ? '' : undefined} className="min-w-0 space-y-0.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{row.step}</span>{' '}
        <span data-amount className="font-mono text-on-surface">
          {row.said}
        </span>{' '}
        <Body size="small" component="span" colorRole="on-surface-variant" data-own>
          {row.workflow === null ? 'no budget of its own' : `its own budget ${budgetWord(row.workflow)}`}
        </Body>{' '}
        {row.above && row.workflow !== null && (
          <Body size="small" component="span" data-above-words className="font-medium text-yours">
            {`above the workflow's ${budgetWord(row.workflow)}`}
          </Body>
        )}
      </div>
      {row.why !== null && (
        <Body size="small" data-why className="break-words">
          {row.why}
        </Body>
      )}
    </li>
  );
}
