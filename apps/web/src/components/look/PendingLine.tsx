import type { ReactNode } from 'react';
import { Body } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { Pending } from './Pending';

type PendingLineProps = {
  /** What is under way, in a few words ("Reading servers…"): what a person sees beside the glyph, and what a screen reader hears. */
  children: ReactNode;
  /** `late` waits `--reading-after` (`reading.css`) before it shows, for a read; `now` shows it at once, for what a press asked. */
  at?: 'late' | 'now';
  /** Where the line sits. */
  className?: string;
};

/**
 * The wait's glyph (`Pending`) with its words, one status line that wraps: for a read that takes a harness or git, or whose answer is a
 * line, where shapes of what is coming would say nothing. A read whose answer has a shape takes `Reading`.
 */
export function PendingLine({ children, at = 'late', className }: PendingLineProps) {
  return (
    <Body
      size="medium"
      component="div"
      role="status"
      className={cn('flex min-w-0 items-start gap-2', at === 'late' && 'reading-late', className)}
    >
      <Pending />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </Body>
  );
}
