/**
 * A count that rolls once when a press changes it: the new figure comes in from the side the count grows from, below when it rises and
 * above when it falls, as the old one leaves (`rolling.css`). It draws its first figure at once, and under reduced motion every figure.
 * It is for a count a person's own press moves; a value that ticks by itself never rolls.
 */
import { useState } from 'react';
import { cn } from '@/lib/utils';

/** Whether the person asked for less motion, read as the count changes. */
const stillAsked = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The count, in figures of one width.
 * @param props.value The count as it stands.
 */
export function RollingCount({ value }: { value: number }) {
  const [shown, setShown] = useState<{ now: number; was: number | null }>({ now: value, was: null });
  if (shown.now !== value) setShown({ now: value, was: stillAsked() ? null : shown.now });
  const { now, was } = shown;
  const way = was !== null && now < was ? 'down' : 'up';
  return (
    <span data-rolling-count={was === null ? 'still' : way} className="inline-grid overflow-hidden align-bottom tabular-nums">
      {was !== null && (
        <span key={`was-${was}`} aria-hidden="true" className="rolling-out" onAnimationEnd={() => setShown({ now, was: null })}>
          {was}
        </span>
      )}
      <span key={now} className={cn('[grid-area:1/1]', was !== null && 'rolling-in')}>
        {now}
      </span>
    </span>
  );
}
