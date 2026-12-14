import type { ReactNode } from 'react';
import { Body, Label } from '@/components/ui/ds';
import { cn } from '@/lib/utils';

/**
 * One part of a tab: a small uppercase heading over its content, the heading an h2 straight under the page's h1.
 * @param props.title The heading, one or two words.
 * @param props.note One short line under it, or none.
 * @param props.className Classes for the part.
 * @param props.children The content.
 */
export function Pane({ title, note, className, children }: { title: string; note?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={cn('min-w-0 space-y-2', className)}>
      <Label size="medium" component="h2" colorRole="on-surface-variant" className="uppercase">
        {title}
      </Label>
      {note !== undefined && (
        <Body size="small" colorRole="on-surface-variant">
          {note}
        </Body>
      )}
      {children}
    </section>
  );
}

/** A count in a hairline box, mono, for a tab's label. */
export function Count({ n }: { n: number }) {
  return (
    <span data-count className="ms-1.5 border border-outline-variant px-1 font-mono text-label-small tabular-nums">
      {n}
    </span>
  );
}
