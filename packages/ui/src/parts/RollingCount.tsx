/**
 * A count that rolls once when it changes, whoever changed it: the new figure comes in from the side the count grows from, below when it
 * rises and above when it falls, as the old one leaves (`rolling.css`). It draws its first figure at once, and under reduced motion every
 * figure. It is for a count of things: a clock, a cost, tokens and the stats page's figures never roll. A count is drawn once its
 * read is in, never as 0 before it, so the first read is drawn and not rolled to.
 */
'use client';

import { useState } from 'react';
import { stillAsked } from '../facts/motion.ts';
import { cn } from '../ds/utils.ts';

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
    <span data-rolling-count={was === null ? 'still' : way} className="inline-grid overflow-clip align-baseline tabular-nums">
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
