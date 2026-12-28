/**
 * The budgets a step proposes for the steps after it, or the caps its approval set. Where the viewer answers them they are a table with a
 * cap to type in each row, its measured figures left out where the part is narrow, then the most the run can still spend under the caps
 * as typed; else they are read. With no gate it says what the closeout's own field holds and no more. Nothing moves but the fold of the
 * reasons, from its press: a typed cap changes the words under the table in place.
 */
'use client';

import type { ReactNode } from 'react';
import { amountOf, budgetsGiven, budgetsSaid, stillToSpend, type Amounts } from '../facts/budgets.ts';
import type { Frozen } from '../facts/frozen.ts';
import { budgetWord, dollars } from '../facts/money.ts';
import type { ViewContext } from '../facts/viewContext.ts';
import type { ViewBudgets } from '../facts/viewParts.ts';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label } from '../ds/index.ts';
import { AmountField } from './AmountField.tsx';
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

/** A cell of a figure that recent runs measured, drawn only where the part has the room for it. */
const MEASURED = 'hidden py-1 pl-4 text-left font-mono @md/budgets:table-cell';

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

/** The budgets to answer. */
function Answered({ budgets, amounts, onAmounts }: { budgets: ViewBudgets; amounts: Amounts; onAmounts: (next: Amounts) => void }) {
  const past = pastLine(budgets, amounts);
  return (
    <div className="@container/budgets min-w-0 space-y-3">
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
              <th scope="col" className="hidden pb-1 pl-4 text-left font-normal @md/budgets:table-cell">
                <HeadWord>median</HeadWord>
              </th>
              <th scope="col" className="hidden pb-1 pl-4 text-left font-normal @md/budgets:table-cell">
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
    </div>
  );
}

/** What the rows are headed by, over them: whose they are, and one step a row. */
function Listed({ label, from, title, children }: { label: string; from: string; title: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={label} data-gate-budgets={from} className="space-y-2 border-t border-outline-variant pt-3">
      <Label size="medium" component="h3" colorRole="on-surface-variant">
        {title}
      </Label>
      {children}
    </section>
  );
}

/** One step's budget, read: its name, its amount, what else is said of the amount, and why. */
function RowRead({
  step,
  said,
  why,
  above = false,
  children,
}: {
  step: string;
  said: string;
  why: string | null;
  above?: boolean;
  children?: ReactNode;
}) {
  return (
    <li data-budget={step} data-above={above ? '' : undefined} className="min-w-0 space-y-0.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{step}</span>{' '}
        <span data-amount className="font-mono text-on-surface">
          {said}
        </span>{' '}
        {children}
      </div>
      {why !== null && (
        <Body size="small" data-why className="break-words">
          {why}
        </Body>
      )}
    </li>
  );
}

/** The budgets the gate holds, read: with each its step's own budget, then the run's line, and the api's sentence past the cost line. */
function Read({ step, budgets }: { step: string; budgets: ViewBudgets }) {
  const proposed = budgets.from === 'proposed';
  return (
    <Listed
      label={proposed ? `The budgets ${step} proposes` : `The budgets the approval of ${step} set`}
      from={budgets.from}
      title={
        proposed ? (
          <>
            Budgets <span className="text-on-surface">{step}</span> proposes.
          </>
        ) : (
          'The budgets the approval set for the steps after it'
        )
      }
    >
      <ul className="space-y-2">
        {budgets.steps.map((row) => (
          <RowRead key={row.step} step={row.step} said={row.said} why={row.why} above={row.above}>
            <Body size="small" component="span" colorRole="on-surface-variant" data-own>
              {row.workflow === null ? 'no budget of its own' : `its own budget ${budgetWord(row.workflow)}`}
            </Body>{' '}
            {row.above && row.workflow !== null && (
              <Body size="small" component="span" data-above-words className="font-medium text-yours">
                {`above the workflow's ${budgetWord(row.workflow)}`}
              </Body>
            )}
          </RowRead>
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
    </Listed>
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
