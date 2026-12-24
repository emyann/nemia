import { Meter } from 'react-aria-components';
import { cn } from '@/components/ui/ds/utils';
import { LIMIT_AT, limitFillOf } from '@/lib/limitBar';

/** A share in whole thousandths as CSS writes it. */
const percent = (share: number) => `${share / 10}%`;

/**
 * An amount against its limit: a 6 pixel track with a tick where the limit stands, always at the same place, the amount in ink up to its
 * share of it and, past the limit, running over the tick in the failure hue. The page says the amount and the limit in words beside it; a
 * screen reader hears `label` and `said`, under the one role `meter` (React Aria writes `meter progressbar`, whose value axe reads as on no
 * role). It is as wide as its place, and moves nothing.
 * @param props.value The amount, in whole units of its own (millionths of a dollar, bytes).
 * @param props.limit Its limit in the same unit, above zero.
 * @param props.label What is measured.
 * @param props.said The amount against its limit in words (`$12 of $20`).
 * @param props.near Whether it is close enough to its limit to be a failure already, by its caller's rule.
 */
export function LimitBar({
  value,
  limit,
  label,
  said,
  near = false,
}: {
  value: number;
  limit: number;
  label: string;
  said: string;
  near?: boolean;
}) {
  const { fill, over } = limitFillOf(value, limit);
  return (
    <Meter
      aria-label={label}
      value={value}
      maxValue={limit}
      valueLabel={said}
      data-limit-bar={over ? 'over' : near ? 'near' : 'within'}
      className="relative block h-3.5 w-full min-w-0"
      render={(props) => <div {...props} role="meter" aria-valuenow={props['aria-valuenow']} />}
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 bg-surface-container-highest">
        <span
          data-fill
          className={cn('absolute inset-y-0 left-0', over || near ? 'bg-failure' : 'bg-on-surface')}
          style={{ width: percent(fill) }}
        />
      </span>
      <span
        aria-hidden="true"
        data-tick
        className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-on-surface-variant"
        style={{ left: percent(LIMIT_AT) }}
      />
    </Meter>
  );
}
