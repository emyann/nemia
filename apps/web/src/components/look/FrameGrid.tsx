import type { ReactNode } from 'react';
import { FRAME_AREA, FRAME_EDGE } from '@/lib/classes';

/**
 * How wide a page's content may grow, never where it starts, which is the frame's left edge for each: `wide` the whole of the frame's
 * grid, `reading` its measure, `--frame-measure`, and `bleed` the whole column with no grid, for a page that fills the window by
 * height or wears a ground across it.
 */
export type PageSpan = 'wide' | 'reading' | 'bleed';

/**
 * The frame's one grid: the edges (`FRAME_EDGE`), the gutter (`--frame-gutter`, 1rem, 1.5rem from a 3xl column) and four, eight then twelve
 * columns by the page's column (the frame's named container), never by the window. The grid is the frame's one content area
 * (`FRAME_AREA`): fluid up to `--frame-max`, from the left edge. What it holds takes the `span` it is given, from the same edge
 * (`reading` runs to `--frame-measure` at most).
 *
 * @param props.span - how much of the grid the page takes.
 * @param props.fills - whether what it holds takes the height left in a column that is a flex column.
 * @param props.className - what the span's own box adds (its layout inside).
 * @param props.children - the page.
 */
export function FrameGrid({
  span,
  fills = false,
  className,
  children,
}: {
  span: Exclude<PageSpan, 'bleed'>;
  fills?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`w-full py-6 ${fills ? 'flex flex-1 flex-col ' : ''}${FRAME_EDGE}`}>
      <div
        data-frame-grid
        className={`grid grid-cols-4 gap-x-(--frame-gutter) [--frame-gutter:--spacing(4)] @3xl/page:grid-cols-8 @3xl/page:[--frame-gutter:--spacing(6)] @7xl/page:grid-cols-12 ${fills ? 'flex-1 ' : ''}${FRAME_AREA}`}
      >
        <div
          data-frame-span={span}
          className={`col-span-full min-w-0 ${fills ? 'flex flex-col ' : ''}${span === 'reading' ? 'w-full max-w-(--frame-measure) ' : ''}${className ?? ''}`.trimEnd()}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
