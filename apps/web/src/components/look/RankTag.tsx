import type { HTMLAttributes, ReactNode } from 'react';
import { Tag } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { rungOf, type Rung, type RungScale } from '@/lib/rank';
import { CutTag } from './CutTag';

/**
 * How each rung is drawn: the kit tag's neutral variant, the ink it takes in place of the variant's, and the edge of its cut. The filled
 * rung is the look's own ink, as a chosen tile's index is: the kit's neutral filled tag is a mid grey.
 */
const RUNGS: Record<Rung, { variant: 'filled' | 'tonal' | 'outlined'; ink: string; edge: false | 'solid' | 'dashed' }> = {
  filled: { variant: 'filled', ink: 'bg-on-surface text-background', edge: false },
  tonal: { variant: 'tonal', ink: '', edge: false },
  outlined: { variant: 'outlined', ink: 'text-on-surface', edge: 'solid' },
  dashed: { variant: 'outlined', ink: '', edge: 'dashed' },
};

/**
 * A ranked value of a scale of two to four levels as a cut tag, drawn by fill and tone and never by a hue: the highest filled, then tonal,
 * outlined, and the lowest dashed, so more ink is more of what the scale names (`DESIGN.md`, *A rank*). A screen reader hears its place
 * after its word (`2 of 3`).
 * @param props.level Its level, 1 the lowest.
 * @param props.of How many levels its scale has; a longer scale is `Level`'s.
 */
export function RankTag({
  level,
  of,
  className,
  children,
  ...rest
}: { level: number; of: RungScale; children: ReactNode } & Omit<HTMLAttributes<HTMLSpanElement>, 'color'>) {
  const rung = rungOf(level, of);
  const { variant, ink, edge } = RUNGS[rung];
  return (
    <CutTag edge={edge}>
      <Tag data-rung={rung} variant={variant} color="neutral" {...rest} className={cn('uppercase', ink, className)}>
        {children}
        <span className="sr-only">{`, ${level} of ${of}`}</span>
      </Tag>
    </CutTag>
  );
}
