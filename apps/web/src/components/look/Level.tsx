import { cn } from '@/components/ui/ds/utils';

/** The pips' box and each pip's, by size: `small` before a word in a line, `medium` at a tile's head, `large` across its column. */
const SIZES = {
  small: { box: 'inline-flex gap-0.5', pip: 'h-2 w-1' },
  medium: { box: 'inline-flex gap-0.5', pip: 'h-2.5 w-1.5' },
  large: { box: 'flex w-full gap-0.5', pip: 'h-[5px] flex-1' },
} as const;

/**
 * A value's place on its scale as flat pips, one a level, those up to its own filled, in the ink of the text it stands beside: for a scale
 * too long for `RankTag`, or whose length varies, and at the head of a ranked tile. A screen reader hears it as `3 of 5`.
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
  const { box, pip } = SIZES[size];
  return (
    <span role="img" aria-label={`${level} of ${of}`} data-level={level} className={cn(box, className)}>
      {Array.from({ length: of }, (_, i) => (
        <span
          key={i}
          data-pip={i < level ? 'filled' : 'empty'}
          className={cn(pip, i < level ? 'bg-current' : 'border border-current/60')}
        />
      ))}
    </span>
  );
}
