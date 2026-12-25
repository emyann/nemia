import { cn } from '@/components/ui/ds/utils';
import { cutEdge, cutShape } from './cut';

/** Each pip's box and how long its cut is, in pixels, by size: `small` before a word, `medium` at a tile's head, `large` on the plate. */
const SIZES = {
  small: { pip: 'h-[9px] w-1', cut: 2 },
  medium: { pip: 'h-3 w-1.5', cut: 2 },
  large: { pip: 'h-4 w-2', cut: 3 },
} as const;

/**
 * A value's place on its scale as flat pips, one a level, equal and each cut at its top right, those up to its own filled, in the ink of
 * the text it stands beside: for a scale too long for `RankTag`, or whose length varies, and at the head of a ranked tile. A screen reader
 * hears it as `3 of 5`.
 * @param props.level Its level, 1 the lowest.
 * @param props.of How many levels its scale has.
 * @param props.size How large the pips are.
 */
export function Level({
  level,
  of,
  size = 'small',
  className,
}: {
  level: number;
  of: number;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const { pip, cut } = SIZES[size];
  return (
    <span role="img" aria-label={`${level} of ${of}`} data-level={level} className={cn('inline-flex gap-0.5', className)}>
      {Array.from({ length: of }, (_, i) => (
        <span
          key={i}
          data-pip={i < level ? 'filled' : 'empty'}
          className={cn('shrink-0', pip, i < level ? 'bg-current' : 'bg-current/60')}
          style={{ clipPath: i < level ? cutShape(cut, 'top-right') : cutEdge(cut, 1, 'top-right') }}
        />
      ))}
    </span>
  );
}
