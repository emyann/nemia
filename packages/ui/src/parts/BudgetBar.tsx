'use client';

import { Meter } from 'react-aria-components';
import { Body } from '../ds/index.ts';
import { cn } from '../ds/utils.ts';
import { amountPlace, budgetScale } from '../facts/budgetBar.ts';
import { dollars, millionthsOf } from '../facts/money.ts';

/** What recent runs measured of a step: the median and the 90th percentile of what it cost them, in dollars. */
type Measured = { readonly median: number; readonly p90: number };

/** A place on the track, in whole thousandths, as CSS writes it. */
const percent = (place: number) => `${place / 10}%`;

/** The row's amounts in words, for whoever hears the bar. */
const saidOf = (cap: number, spent: number, measured: Measured | null) =>
  [
    `${dollars(spent)} spent of ${dollars(cap)}`,
    ...(measured ? [`median ${dollars(measured.median)}`, `p90 ${dollars(measured.p90)}`] : []),
  ].join(', ');

/** The upright mark of an amount on the track: thick for the cap, thin for a measured figure. */
function Mark({ of, at }: { of: 'cap' | 'median' | 'p90'; at: number }) {
  return (
    <span
      data-mark={of}
      className={cn('absolute -translate-x-1/2', of === 'cap' ? 'inset-y-0 w-0.5 bg-on-surface' : 'inset-y-0.5 w-px bg-on-surface-variant')}
      style={{ left: percent(at) }}
    />
  );
}

/**
 * The words of the two measured figures under their marks: the median's end at its mark and the p90's start at theirs. The room between
 * them gives way first, then the room before them, so they stay apart and inside the bar wherever the marks stand.
 */
function Words({ measured, median, p90 }: { measured: Measured; median: number; p90: number }) {
  return (
    <Body size="small" component="div" colorRole="on-surface-variant" className="flex min-w-0 font-mono whitespace-nowrap">
      <span data-median className="min-w-max text-right" style={{ flexBasis: percent(median) }}>
        median {dollars(measured.median)}
      </span>
      <span aria-hidden="true" className="min-w-3 shrink-[9999]" style={{ flexBasis: percent(p90 - median) }} />
      <span data-p90 className="shrink-0">
        p90 {dollars(measured.p90)}
      </span>
    </Body>
  );
}

/**
 * A step's budget on one bar: the fill is what the step has spent, the thick mark its cap, and the two thin ones the median and the 90th
 * percentile of what recent runs cost, each said under its own. The row has a scale of its own (`budgetScale`), whose largest amount stands
 * at nine tenths, so none runs off, whichever it is. The fill is ink, and the failure colour once past the cap. It is as wide as its place,
 * and moves nothing: a cap typed is drawn at once.
 * @param props.step The step the budget is for.
 * @param props.cap Its cap, in dollars, above zero.
 * @param props.spent What it has spent, in dollars.
 * @param props.measured What recent runs measured of it; null draws no thin mark and no words.
 */
export function BudgetBar({ step, cap, spent, measured }: { step: string; cap: number; spent: number; measured: Measured | null }) {
  const amounts = {
    cap: millionthsOf(cap),
    spent: millionthsOf(spent),
    measured: measured && { median: millionthsOf(measured.median), p90: millionthsOf(measured.p90) },
  };
  const scale = budgetScale(amounts);
  const placeOf = (amount: number) => amountPlace(amount, scale);
  const places = amounts.measured && { median: placeOf(amounts.measured.median), p90: placeOf(amounts.measured.p90) };
  const over = amounts.spent > amounts.cap;
  return (
    <div className="min-w-0 space-y-1">
      <Meter
        aria-label={`Spent of the budget of ${step}`}
        value={amounts.spent}
        maxValue={amounts.cap}
        valueLabel={saidOf(cap, spent, measured)}
        data-budget-bar={over ? 'over' : 'within'}
        className="relative block h-4 w-full min-w-0"
        render={(props) => <div {...props} role="meter" aria-valuenow={props['aria-valuenow']} />}
      >
        <span aria-hidden="true">
          <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 bg-surface-container-highest">
            <span
              data-fill
              className={cn('absolute inset-y-0 left-0', over ? 'bg-failure' : 'bg-on-surface')}
              style={{ width: percent(placeOf(amounts.spent)) }}
            />
          </span>
          {places && <Mark of="median" at={places.median} />}
          {places && <Mark of="p90" at={places.p90} />}
          <Mark of="cap" at={placeOf(amounts.cap)} />
        </span>
      </Meter>
      {measured && places && <Words measured={measured} {...places} />}
    </div>
  );
}
