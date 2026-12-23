import { Badge, Label } from '@/components/ui/ds';
import { BADGE_MAX } from '@/components/ui/ds/components/Badge';
import { cn } from '@/components/ui/ds/utils';
import { RollingCount } from './RollingCount';

/**
 * The kit's badge with a count of what waits on you that rolls when it changes: the kit draws the pill, as wide as its own figure,
 * which is hidden, and the look's `RollingCount` lies over it, since the kit's `Badge` takes a value alone. Nothing is drawn at 0,
 * and past 999 the kit's own `999+`, which does not roll. It says nothing aloud, as the kit's does: what holds it names the count.
 * @param props.value The count as it stands.
 * @param props.className What the caller adds, to place it.
 */
export function CountBadge({ value, className }: { value: number; className?: string }) {
  if (value > BADGE_MAX) return <Badge value={value} color="primary" className={className} />;
  if (value === 0) return null;
  return (
    <span aria-hidden="true" data-count-badge={value} className={cn('relative inline-flex shrink-0', className)}>
      <Badge value={value} color="primary" className="*:invisible" />
      <Label
        size="small"
        component="span"
        colorRole="on-primary"
        className="pointer-events-none absolute inset-0 inline-flex items-center justify-center"
      >
        <RollingCount value={value} />
      </Label>
    </span>
  );
}
