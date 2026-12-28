import type { ComponentProps, JSX, ReactNode } from 'react';
import { Column, Label, Row } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { FRAMED_ROW } from '@/components/look';
import { Moving } from 'ui/parts';

/** A column of a table of the Roles page, its heading in the look's small caps. */
export function HeadColumn({
  children,
  className,
  ...column
}: Omit<ComponentProps<typeof Column>, 'children' | 'className'> & { children: string; className?: string }) {
  return (
    <Column {...column} className={cn('uppercase', className)}>
      <Label size="small" component="span">
        {children}
      </Label>
    </Column>
  );
}

/**
 * A row that rises in as it comes; a plain `tr` (`render`), since the kit's moves its rows itself.
 * @param row its key in the table, its words for a search by typing, its cells and its marks.
 */
export function MovingRow(row: { id: string; textValue: string; children: ReactNode; [mark: `data-${string}`]: string }) {
  return (
    <Moving
      as={Row}
      render={(drawn) => <tr {...(drawn as JSX.IntrinsicElements['tr'])} />}
      moved="row"
      folds={false}
      className={FRAMED_ROW}
      {...row}
    />
  );
}
