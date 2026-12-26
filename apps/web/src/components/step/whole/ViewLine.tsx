/** The line over what the page's main view draws: its name in the mono face, a few words of it, and the rule under both. */
import type { ReactNode } from 'react';
import { Body, Title } from '@/components/ui/ds';

/** The id of the line, which a link of the side section leads down to where the page is one column. */
export const VIEW_LINE = 'step-view';

/**
 * The line.
 * @param props.name What the view is of.
 * @param props.children The words beside its name; none, and it is its name alone.
 */
export function ViewLine({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <div
      id={VIEW_LINE}
      data-view-line
      className="flex min-w-0 scroll-mt-4 flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-on-surface pb-2"
    >
      <Title size="medium" component="h2" className="min-w-0 font-mono break-words">
        {name}
      </Title>
      {children && (
        <Body size="small" component="div" colorRole="on-surface-variant" className="min-w-0 break-words">
          {children}
        </Body>
      )}
    </div>
  );
}

/** Brings the line to the top of the page where it is out of the upper half of the window, as in a narrow column. */
export function toViewLine() {
  const line = document.getElementById(VIEW_LINE);
  const top = line?.getBoundingClientRect().top ?? 0;
  if (top < 0 || top > window.innerHeight / 2) line?.scrollIntoView({ block: 'start' });
}
