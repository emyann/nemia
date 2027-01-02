import { Body } from '../ds/index.ts';
import { amountPlace, budgetScale } from '../facts/budgetBar.ts';
import { dollars, millionthsOf } from '../facts/money.ts';
import { percent } from '../facts/percent.ts';
import { LimitMark, LimitMeter } from './LimitMeter.tsx';

/** What recent runs measured of a step: the median and the 90th percentile of what it cost them, in dollars. */
type Measured = { readonly median: number; readonly p90: number };

/** The row's amounts in words, for whoever hears the bar. */
const saidOf = (cap: number, spent: number, measured: Measured | null) =>
  [
    `${dollars(spent)} spent of ${dollars(cap)}`,
    ...(measured ? [`median ${dollars(measured.median)}`, `p90 ${dollars(measured.p90)}`] : []),
  ].join(', ');

/** The thin, quiet mark of a measured figure, a little short of the cap's. */
const MEASURED = 'inset-y-0.5 w-px bg-on-surface-variant';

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
 * A step's budget on one bar, the one meter (`LimitMeter`): the fill is what the step has spent, the thick mark its cap, and the two thin
 * ones the median and the 90th percentile of what recent runs cost, each said under its own. The row has a scale of its own
 * (`budgetScale`), whose largest amount stands at nine tenths, so none runs off, whichever it is. It moves nothing: a cap typed is drawn
 * at once.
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
  return (
    <div className="min-w-0 space-y-1">
      <LimitMeter
        label={`Spent of the budget of ${step}`}
        said={saidOf(cap, spent, measured)}
        value={amounts.spent}
        limit={amounts.cap}
        fill={placeOf(amounts.spent)}
        stands={amounts.spent > amounts.cap ? 'over' : 'within'}
        className="h-4"
      >
        {places && <LimitMark of="median" at={places.median} className={MEASURED} />}
        {places && <LimitMark of="p90" at={places.p90} className={MEASURED} />}
        <LimitMark of="cap" at={placeOf(amounts.cap)} className="inset-y-0 w-0.5 bg-on-surface" />
      </LimitMeter>
      {measured && places && <Words measured={measured} {...places} />}
    </div>
  );
}
