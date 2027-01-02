import { LimitMark, LimitMeter } from 'ui/parts';
import { LIMIT_AT, limitFillOf } from '@/lib/limitBar';

/**
 * An amount against its limit: the one meter (`LimitMeter`) with a tick where the limit stands, always at the same place, the amount in ink
 * up to its share of it and, past the limit, running over the tick in the failure hue. The page says the amount and the limit in words
 * beside it. It is as wide as its place, and moves nothing.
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
    <LimitMeter
      label={label}
      said={said}
      value={value}
      limit={limit}
      fill={fill}
      stands={over ? 'over' : near ? 'near' : 'within'}
      className="h-3.5"
    >
      <LimitMark of="limit" at={LIMIT_AT} className="inset-y-0 w-0.5 bg-on-surface-variant" />
    </LimitMeter>
  );
}
