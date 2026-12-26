/**
 * A list drawn as columns under their heads where its view has the room, and as stacked rows where it has not (`@container/view`), in one
 * markup: a row's cells line up through the list's own grid. A narrow row says in words what a head says over a wide one.
 */
import type { ReactNode } from 'react';
import { Label } from '@/components/ui/ds';
import { cn } from '@/lib/utils';

/** A row of the list: its cells wrap in a line where it is narrow, and take the list's columns where it is wide. */
export const COLUMNS_ROW =
  'flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1.5 border-b border-outline-variant py-3 @3xl/view:col-span-full @3xl/view:grid @3xl/view:grid-cols-subgrid @3xl/view:gap-x-8';

/** What a narrow row says and a wide one's head says over it: kept for a screen reader where it is wide. */
export const HEAD_WORDS = '@3xl/view:sr-only';

/**
 * The list.
 * @param props.name What it is a list of.
 * @param props.heads The head of each column, in order.
 * @param props.columns The columns' widths, as a class for a wide view (`@3xl/view:grid-cols-[…]`).
 * @param props.lastAtEnd Whether the last column stands at the view's end, its head over it.
 * @param props.children Its rows, each an `li` in `COLUMNS_ROW`.
 */
export const Columns = ({
  name,
  heads,
  columns,
  lastAtEnd = false,
  children,
}: {
  name: string;
  heads: readonly string[];
  columns: string;
  lastAtEnd?: boolean;
  children: ReactNode;
}) => (
  <div className={cn('min-w-0 @3xl/view:grid @3xl/view:gap-x-8', columns)}>
    <div
      aria-hidden="true"
      className="hidden border-b border-outline-variant pb-2 @3xl/view:col-span-full @3xl/view:grid @3xl/view:grid-cols-subgrid"
    >
      {heads.map((head) => (
        <Label
          key={head}
          size="small"
          component="span"
          colorRole="on-surface-variant"
          className={cn('min-w-0 break-words uppercase', lastAtEnd && 'last:text-right')}
        >
          {head}
        </Label>
      ))}
    </div>
    <ul aria-label={name} className="m-0 list-none p-0 @3xl/view:contents">
      {children}
    </ul>
  </div>
);
