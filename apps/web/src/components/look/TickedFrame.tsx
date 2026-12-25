import type { ReactNode } from 'react';
import { cn } from '@/components/ui/ds/utils';
import { cutPoints, cutShape } from './cut';
import { TICKS } from './StillTile';

/** How long the frame's cut is, in pixels. What stands 8 pixels inside it, half of this, clears the cut whole. */
const CUT = 16;

/**
 * The frame a file is looked at in: wide as its place and 16 by 9, never past 70% of the window's height, its top right corner cut and
 * a tick at each of the three others. What it holds stands 8 pixels inside, which clears the cut, in a box of a size of its own: a part
 * that fills it takes `absolute inset-0`. The cut is a layer under what it holds and clips none of it, so a picture keeps its corners
 * and a focus ring is whole.
 */
export function TickedFrame({ children }: { children: ReactNode }) {
  return (
    <div data-ticked-frame className="relative aspect-video max-h-[70vh] min-h-0 w-full text-on-surface">
      <span aria-hidden="true" className="pointer-events-none absolute inset-0">
        <span className="absolute inset-0 bg-outline" style={{ clipPath: cutShape(CUT, 'top-right') }} />
        <span className="absolute inset-0 bg-background" style={{ clipPath: `polygon(${cutPoints(CUT, 1, 'top-right')})` }} />
        {TICKS.map((corner) => (
          <span key={corner} className={cn('absolute size-2 border-on-surface', corner)} />
        ))}
      </span>
      <div className="absolute inset-2">{children}</div>
    </div>
  );
}
