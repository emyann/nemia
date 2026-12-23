import { ProgressIndicator } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';

/** How thick the line is, in pixels. */
const THICK = 2;

type ProgressLineProps = {
  /** What is under way, its name to a screen reader ("Reading page…"). */
  label: string;
  /** `late` waits `--reading-after` (`reading.css`) before it shows, so what is over sooner draws nothing; `now` shows it at once. */
  at?: 'late' | 'now';
};

/**
 * A thin line along the top of the box that holds it (which is `relative`), for work under way over what is already shown: a page on its
 * way, content read again. The kit's linear `ProgressIndicator`, indeterminate, in ink on no track, since the kit's yellow means a move
 * that waits on the person. It takes no room and no press.
 */
export function ProgressLine({ label, at = 'late' }: ProgressLineProps) {
  return (
    <ProgressIndicator
      data-progress-line
      isIndeterminate
      aria-label={label}
      thickness={THICK}
      className={cn(
        'pointer-events-none absolute inset-x-0 top-0 z-20',
        '[&_[data-slot=progress-active-indicator]]:bg-on-surface [&_[data-slot=progress-track]]:bg-transparent',
        at === 'late' && 'reading-late',
      )}
    />
  );
}
