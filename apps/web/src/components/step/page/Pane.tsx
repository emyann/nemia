import type { ReactNode } from 'react';
import { RollingCount } from '@/components/look';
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

/** A count in a hairline box, mono, for a tab's label, which rolls when it changes. */
export function Count({ n }: { n: number }) {
  return (
    <Body size="small" component="span" data-count className="ms-1.5 border border-outline-variant px-1 font-mono">
      <RollingCount value={n} />
    </Body>
  );
}

/**
 * A quiet small line of words, in the muted ink.
 * @param props.mono Whether the words are set in mono.
 * @param props.className Classes for it.
 * @param props.children The words.
 */
export function Note({ mono = false, className, children }: { mono?: boolean; className?: string; children: ReactNode }) {
  return (
    <Body size="small" component="span" colorRole="on-surface-variant" className={cn(mono && 'font-mono', className)}>
      {children}
    </Body>
  );
}
