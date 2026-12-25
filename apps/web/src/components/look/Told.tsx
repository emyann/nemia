import type { ReactNode } from 'react';
import { Focusable, TooltipTrigger } from '@/components/ui/ds';
import { cn, focusRing } from '@/components/ui/ds/utils';
import { HeldTooltip } from './HeldTooltip';

/**
 * A node of a graph not wrapped: a focusable mark whose words the kit's tooltip says, on hover and on focus.
 * @param props.said The words.
 * @param props.children The mark.
 */
export function Told({ said, children }: { said: string; children: ReactNode }) {
  return (
    <TooltipTrigger delay={300}>
      <Focusable>
        <span
          role="img"
          aria-label={said}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard opens the step's tooltip by focusing it
          tabIndex={0}
          className={cn('grid size-full place-items-center outline-none', focusRing())}
        >
          {children}
        </span>
      </Focusable>
      <HeldTooltip>{said}</HeldTooltip>
    </TooltipTrigger>
  );
}
