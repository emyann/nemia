import type { ReactNode } from 'react';
import { cn } from '@/components/ui/ds/utils';
import { ProgressLine } from './ProgressLine';

type RereadingProps = {
  /** Whether what it holds is of an earlier read, the next one still out. */
  rereading: boolean;
  /** What is being read, the line's name to a screen reader ("Reading path…"). */
  label: string;
  /** The box's own classes. */
  className?: string;
  /** The content, as it was last read. */
  children: ReactNode;
};

/**
 * Content already shown while it is read again: it stays, in its own ink, under a thin line (`ProgressLine`), and its box is
 * `aria-busy`. Never dimmed: text at part of its opacity is too faint to read. For a first read, with nothing yet to keep, take `Reading`.
 */
export function Rereading({ rereading, label, className, children }: RereadingProps) {
  return (
    <div aria-busy={rereading || undefined} className={cn('relative', className)}>
      {rereading && <ProgressLine label={label} />}
      {children}
    </div>
  );
}
