'use client';

import type { ReactNode } from 'react';
import { Meter } from 'react-aria-components';
import { cn } from '../ds/utils.ts';
import { percent } from '../facts/percent.ts';

/**
 * An upright mark of an amount across a `LimitMeter`'s track, centred on its place.
 * @param props.of What the mark stands for, which `data-mark` says.
 * @param props.at Its place, in whole thousandths of the track.
 * @param props.className Its height, its thickness and its ink.
 */
export function LimitMark({ of, at, className }: { of: string; at: number; className: string }) {
  return <span data-mark={of} className={cn('absolute -translate-x-1/2', className)} style={{ left: percent(at) }} />;
}

/**
 * The one meter of an amount against its limit: a 6 pixel track and its fill, in ink, or in the failure hue near or past the limit. Its
 * caller places the fill and the marks by a scale of its own, and says the figures in words beside it. A screen reader hears `label` and
 * `said`, under the one role `meter` (React Aria writes `meter progressbar`, whose value axe reads as on no role). It is as wide as its
 * place, and moves nothing.
 * @param props.label What is measured.
 * @param props.said The amount against its limit in words.
 * @param props.value The amount, in whole units of its own.
 * @param props.limit Its limit in the same unit, above zero.
 * @param props.fill How much of the track is filled, in whole thousandths.
 * @param props.stands How the amount stands to its limit: `within` it is ink, `near` and `over` the failure hue.
 * @param props.className The bar's height, which its marks may fill.
 * @param props.children Its marks, each a `LimitMark`.
 */
export function LimitMeter({
  label,
  said,
  value,
  limit,
  fill,
  stands,
  className,
  children,
}: {
  label: string;
  said: string;
  value: number;
  limit: number;
  fill: number;
  stands: 'within' | 'near' | 'over';
  className: string;
  children: ReactNode;
}) {
  return (
    <Meter
      aria-label={label}
      value={value}
      maxValue={limit}
      valueLabel={said}
      data-limit-bar={stands}
      className={cn('relative block w-full min-w-0', className)}
      render={(props) => <div {...props} role="meter" aria-valuenow={props['aria-valuenow']} />}
    >
      <span aria-hidden="true">
        <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 bg-surface-container-highest">
          <span
            data-fill
            className={cn('absolute inset-y-0 left-0', stands === 'within' ? 'bg-on-surface' : 'bg-failure')}
            style={{ width: percent(fill) }}
          />
        </span>
        {children}
      </span>
    </Meter>
  );
}
