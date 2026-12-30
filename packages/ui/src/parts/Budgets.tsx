/**
 * The budgets a step proposes for the steps after it, or the caps its approval set: a row a step, its amounts on one bar (`BudgetBar`) and
 * its cap beside it, a field to type in where the viewer answers and an amount everywhere else, so an open gate and one long approved read
 * the same. Under the rows stands what the run may still cost, then why each cap was proposed, folded. With no gate it says what the
 * closeout's own field holds and no more. Nothing moves but that fold, from its press: a typed cap moves its mark and the words in place.
 */
'use client';

import { amountOf, budgetsGiven, budgetsSaid, stillToSpend, type Amounts } from '../facts/budgets.ts';
import type { Frozen } from '../facts/frozen.ts';
import { budgetWord, dollars } from '../facts/money.ts';
import type { ViewContext } from '../facts/viewContext.ts';
import type { ViewBudgets } from '../facts/viewParts.ts';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label } from '../ds/index.ts';
import { AmountField } from './AmountField.tsx';
import { BudgetBar } from './BudgetBar.tsx';
import { Json } from './Json.tsx';

/** One row of a gate's budgets, as the api says it. */
type BudgetRowRead = Frozen<ViewBudgets['steps'][number]>;

/**
 * What the gate says where the run may cost more than the line its factory set, under the caps as they stand in the fields: the api's
 * sentence while they are the proposal's, the same of the caps typed once one differs, and nothing once they keep it within the line.
 */
const pastLine = (budgets: ViewBudgets, amounts: Amounts) => {
  const { line } = budgets;
  if (!line || budgetsGiven(budgets, amounts).given.length === 0) return line?.said ?? null;
  const most = budgets.spent.usd + stillToSpend(budgets, amounts);
  return most > line.usd ? `at most ${dollars(most)} passes the factory's line of ${budgetWord(line.usd)}` : null;
};

/** The steps no cap bounds, said after the most: `, but for land, which has no cap`. */
const uncappedWords = (names: readonly string[]) =>
  names.length > 0 ? `, but for ${names.join(', ')}, which ${names.length > 1 ? 'have' : 'has'} no cap` : '';

/** What recent runs measured of a row's step in words, and why its cap was proposed. */
function Reason({ row, proposed }: { row: BudgetRowRead; proposed: boolean }) {
  const { measured, workflow } = row;
  const facts = [
    ...(measured
      ? [`median ${dollars(measured.median)}`, `p90 ${dollars(measured.p90)}`, `${measured.runs} ${measured.runs === 1 ? 'run' : 'runs'}`]
      : proposed
        ? ['not measured yet']
        : []),
    ...(workflow === null ? [] : [`its own budget ${budgetWord(workflow)}`]),
  ];
  return (
    <li data-reason={row.step} className="wrap-anywhere">
      <span className="font-medium text-on-surface">{row.step}</span>
      {row.why !== null && <span data-why>{` ${row.why}`}</span>} <span className="font-mono">{facts.join(' · ')}</span>
    </li>
  );
}

/** Why each cap was proposed, folded under its words. */
function Reasons({ budgets }: { budgets: ViewBudgets }) {
  return (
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
              <Reason key={row.step} row={row} proposed={budgets.from === 'proposed'} />
            ))}
          </ul>
        </Body>
      </DisclosurePanel>
    </Disclosure>
  );
}

/** What was typed in a row's field and what hears it; null where its cap is read. */
type Typing = { readonly typed: string | undefined; readonly onTyped: (text: string) => void } | null;

/** A row's cap: a field where it is answered, an amount where it is read. */
function Cap({ row, typing }: { row: BudgetRowRead; typing: Typing }) {
  if (typing === null)
    return (
      <span data-amount className="font-mono font-medium text-on-surface">
        {row.said}
      </span>
    );
  const { typed, onTyped } = typing;
  return (
    <AmountField
      variant="filled"
      aria-label={`The budget of ${row.step}, in dollars`}
      value={typed === undefined ? row.usd : typed.trim() === '' ? null : Number(typed)}
      onAmount={(amount) => onTyped(amount === null ? '' : String(amount))}
      className="w-28"
      inputClassName="h-8 min-h-8 px-2 py-1 text-right font-mono text-on-surface"
    />
  );
}

/**
 * One step's budget: its name, its bar and its cap, on one line where the part has the room, the bar under the two others where it is
 * narrow. What it has spent stands under the cap once it has, or once the caps are approved.
 */
function Row({ row, proposed, typing }: { row: BudgetRowRead; proposed: boolean; typing: Typing }) {
  const usd = amountOf(typing?.typed ?? '') ?? row.usd;
  const above = row.workflow !== null && usd > row.workflow;
  return (
    <li
      data-budget={row.step}
      data-above={above ? '' : undefined}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-2 py-3 @lg/budgets:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_7rem]"
    >
      <div className="min-w-0 wrap-anywhere">
        {row.step}
        {above && row.workflow !== null && (
          <Body size="small" component="span" data-above-words className="block text-yours">
            {`above the workflow's ${budgetWord(row.workflow)}`}
          </Body>
        )}
      </div>
      <div className="order-last col-span-2 min-w-0 pt-0.5 @lg/budgets:order-none @lg/budgets:col-span-1">
        <BudgetBar step={row.step} cap={usd} spent={row.spent} measured={row.measured} />
        {proposed && row.measured === null && (
          <Body size="small" component="p" colorRole="on-surface-variant" data-not-measured>
            not measured yet
          </Body>
        )}
      </div>
      <div className="flex flex-col items-end">
        <Cap row={row} typing={typing} />
        {(!proposed || row.spent > 0) && (
          <Body size="small" component="span" colorRole="on-surface-variant" data-spent className="font-mono">
            spent {dollars(row.spent)}
          </Body>
        )}
      </div>
    </li>
  );
}

/** The rows, laid out by the room they have. */
function Rows({ budgets, typingOf }: { budgets: ViewBudgets; typingOf: (step: string) => Typing }) {
  return (
    <Body size="medium" component="div" className="@container/budgets min-w-0">
      <ul className="divide-y divide-outline-variant">
        {budgets.steps.map((row) => (
          <Row key={row.step} row={row} proposed={budgets.from === 'proposed'} typing={typingOf(row.step)} />
        ))}
      </ul>
    </Body>
  );
}

/** What the run may cost more than its factory's line, where it may. */
const PastLine = ({ said }: { said: string | null }) =>
  said !== null && (
    <Body size="small" data-past-line className="break-words text-yours">
      {said}
    </Body>
  );

/** The budgets to answer. */
function Answered({ budgets, amounts, onAmounts }: { budgets: ViewBudgets; amounts: Amounts; onAmounts: (next: Amounts) => void }) {
  return (
    <div data-gate-budgets="proposed" className="min-w-0 space-y-3">
      <Rows budgets={budgets} typingOf={(step) => ({ typed: amounts[step], onTyped: (text) => onAmounts({ ...amounts, [step]: text }) })} />
      <Body size="small" data-still-to-spend colorRole="on-surface-variant" className="break-words">
        {`At most ${dollars(stillToSpend(budgets, amounts))} more under these caps${uncappedWords(budgets.rest.uncapped)}; ${budgets.spent.said} spent.`}
      </Body>
      <PastLine said={pastLine(budgets, amounts)} />
      <Reasons budgets={budgets} />
    </div>
  );
}

/** One step's budget as its closeout says it: its name, its amount, and why. */
function RowRead({ step, said, why }: { step: string; said: string; why: string | null }) {
  return (
    <li data-budget={step} className="min-w-0 space-y-0.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{step}</span>{' '}
        <span data-amount className="font-mono text-on-surface">
          {said}
        </span>
      </div>
      {why !== null && (
        <Body size="small" data-why className="break-words">
          {why}
        </Body>
      )}
    </li>
  );
}

/** The budgets the gate holds, read, under a title of their own: the rows, the run's line, and the api's sentence past the cost line. */
function Read({ step, budgets }: { step: string; budgets: ViewBudgets }) {
  const proposed = budgets.from === 'proposed';
  return (
    <section
      aria-label={proposed ? `The budgets ${step} proposes` : `The budgets the approval of ${step} set`}
      data-gate-budgets={budgets.from}
      className="min-w-0 space-y-3 border-t border-outline-variant pt-3"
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
      <Rows budgets={budgets} typingOf={() => null} />
      <Body size="small" data-said colorRole="on-surface-variant" className="break-words">
        {budgets.said}
      </Body>
      <PastLine said={budgets.line?.said ?? null} />
      <Reasons budgets={budgets} />
    </section>
  );
}

/**
 * The budgets.
 * @param props.context What it is drawn from: the gate's budgets, and what writes the amounts typed.
 * @param props.value The closeout's own field, read where no gate holds budgets; drawn as it came where it lists none.
 */
export function Budgets({ context: { data, does }, value }: { context: ViewContext; value?: unknown }) {
  const { step, budgets, amounts } = data;
  if (budgets !== null) {
    if (budgets.from === 'proposed' && does.amounts !== null)
      return <Answered budgets={budgets} amounts={amounts} onAmounts={does.amounts} />;
    return <Read step={step} budgets={budgets} />;
  }
  const said = budgetsSaid(value);
  if (said === null) return <Json value={value} />;
  return (
    <ul data-budgets-said className="min-w-0 space-y-2">
      {said.map((row, at) => (
        <RowRead key={`${at}:${row.step}`} step={row.step} said={dollars(row.usd)} why={row.why} />
      ))}
    </ul>
  );
}
