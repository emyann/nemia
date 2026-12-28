import { Button, type ButtonProps } from 'react-aria-components';
import { Body, TooltipTrigger } from 'ui/ds';
import { HeldTooltip } from './HeldTooltip';
import type { Breakdown } from '@/lib/breakdown';
import type { ReactNode } from 'react';
import { cn, focusRing } from 'ui/ds/utils';

/**
 * A breakdown's rows as a list of terms, then its closing note under a rule. Drawn on its own where something already holds the
 * headline; `BreakdownPreview` hangs it off a trigger.
 */
export function BreakdownRows({ breakdown }: { breakdown: Breakdown }) {
  return (
    <>
      <Body size="medium" component="div" className="contents">
        <dl data-breakdown className="m-0 mt-1 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          {breakdown.rows.map((row) => (
            <div key={row.what} data-breakdown-row={row.what} className="contents">
              <dt>{row.what}</dt>
              <dd className={cn('m-0 text-end font-mono', !row.none && 'text-on-surface')}>{row.said}</dd>
            </div>
          ))}
        </dl>
      </Body>
      {breakdown.foot && (
        <Body size="small" data-breakdown-foot className="m-0 mt-2 border-t border-outline-variant pt-2">
          {breakdown.foot}
        </Body>
      )}
    </>
  );
}

/**
 * A breakdown as a preview over a trigger of the caller's own: the kit's rich tooltip, its headline the breakdown's own and its body
 * the rows (`BreakdownRows`), which opens on focus at once and on a resting pointer, and asks the api nothing — the answer the trigger
 * is drawn from carries the rows.
 *
 * `children` is the trigger, and must take the focus, since the keyboard opens a tooltip by focusing it: a link, a button, or anything
 * inside the kit's `Focusable`. The look's stat tile hangs its sticker here, and every figure that opens its own (`BreakdownButton`), so
 * one drawing serves them all.
 */
export function BreakdownPreview({ breakdown, children }: { breakdown: Breakdown; children: ReactNode }) {
  return (
    <TooltipTrigger delay={200} closeDelay={150}>
      {children}
      <HeldTooltip variant="rich" headline={breakdown.head}>
        <BreakdownRows breakdown={breakdown} />
      </HeldTooltip>
    </TooltipTrigger>
  );
}

/**
 * A figure that opens its breakdown: words drawn as a button, which presses nothing, so that the keyboard and a resting pointer both open
 * the preview over them. It takes the kit's focus ring; `className` is the words' ink and type.
 */
export function BreakdownButton({ breakdown, className, ...button }: ButtonProps & { breakdown: Breakdown; className?: string }) {
  return (
    <BreakdownPreview breakdown={breakdown}>
      <Button {...button} className={cn('cursor-default', focusRing(), className)} />
    </BreakdownPreview>
  );
}
