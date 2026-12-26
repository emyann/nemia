/**
 * One section of a gate: a heading in small caps, a few words beside it, and what it holds, parted from the section before it by a
 * hairline and by nothing else, so a gate is one frame with no box inside. A title inside it is a level under its heading.
 */
import type { ReactNode } from 'react';
import { Body, Label } from '@/components/ui/ds';
import { HeadingUnder } from '@/lib/headingUnder';
import { cn } from '@/lib/utils';

/**
 * A gate's section.
 * @param props.name What the section is, for whoever reads the page (`data-gate-section`).
 * @param props.title Its heading.
 * @param props.quiet Whether the heading is said to a screen reader alone, for a section whose lines speak for themselves.
 * @param props.yours Whether the heading is in the ink of what waits on a person.
 * @param props.note The words beside its heading.
 * @param props.action What stands at the end of the heading's row, under it where the two do not fit.
 */
export function GateSection({
  name,
  title,
  quiet = false,
  yours = false,
  note,
  action,
  children,
}: {
  name: string;
  title: string;
  quiet?: boolean;
  yours?: boolean;
  note?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      data-gate-section={name}
      aria-label={title}
      className="min-w-0 space-y-3 border-t border-outline-variant py-5 first:border-t-0 first:pt-0 last:pb-0"
    >
      <div className={quiet ? 'sr-only' : 'flex flex-wrap items-baseline gap-x-3 gap-y-1'}>
        <Label size="medium" component="h3" className={cn('uppercase', yours ? 'text-yours' : 'text-on-surface-variant')}>
          {title}
        </Label>
        {note !== undefined && (
          <Body size="small" component="span" colorRole="on-surface-variant" className="min-w-0 break-words">
            {note}
          </Body>
        )}
        {action !== undefined && <div className="ml-auto">{action}</div>}
      </div>
      <HeadingUnder value="h4">{children}</HeadingUnder>
    </section>
  );
}
