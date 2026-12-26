/** The line over what the page's main view draws: its name in the mono face, a few words of it, and the rule under both. */
import type { ReactNode } from 'react';
import { Body } from '@/components/ui/ds';
import { laidOutIn } from '@/lib/laidOut';

/**
 * The line.
 * @param props.name What the view is of.
 * @param props.children The words beside its name; none, and it is its name alone.
 */
export function ViewLine({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <div data-view-line className="flex min-w-0 scroll-mt-4 flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-on-surface pb-2">
      <Body size="large" component="h2" className="min-w-0 font-mono break-words">
        {name}
      </Body>
      {children && (
        <Body size="small" component="div" colorRole="on-surface-variant" className="min-w-0 break-words">
          {children}
        </Body>
      )}
    </div>
  );
}

/** The box that scrolls what `from` stands in; null for the window. */
function scrollerOf(from: Element) {
  for (let at = from.parentElement; at !== null && at !== document.body; at = at.parentElement)
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  return null;
}

/** The room left over the line once it is scrolled to: its own `scroll-mt-4`. */
const OVER = 16;

/**
 * Brings the line of the step that `from` stands in to the top of what scrolls it, that scroll alone, where the line is out of its upper
 * half, as in a narrow column.
 * @param from What was pressed.
 */
export function toViewLine(from: Element) {
  const line = from.closest('[data-step-whole]')?.querySelector('[data-view-line]');
  if (!line) return;
  const box = scrollerOf(line);
  const top = box === null ? line.getBoundingClientRect().top : laidOutIn(box, line).top;
  if (top >= 0 && top <= (box?.clientHeight ?? window.innerHeight) / 2) return;
  if (box === null) line.scrollIntoView({ block: 'start' });
  else box.scrollTo({ top: Math.max(0, top + box.scrollTop - OVER) });
}
