import type { ComponentProps } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { ProposalPhase } from 'objects';
import { Label } from '@/components/ui/ds';
import { ink } from '@/lib/meaning';
import { widensHue } from '@/lib/proposals';
import { cn } from '@/lib/utils';

/** What the mark means, on hover. */
const WIDENS_TITLE = 'An object it changes reaches further than it did: read each change before approving it.';

/**
 * The mark of a change that widens access: a shield and WIDENS after a hairline, yellow while the proposal waits on the person and
 * grey once it is judged (`widensHue`), with what widening means on hover. The chip, the proposal's page and its chat draw this one.
 * @param props.phase The proposal's phase, which colours the mark.
 * @param props.className Classes added to the mark.
 */
export function WidensMark({
  phase,
  className,
  ...rest
}: { phase: ProposalPhase } & Omit<ComponentProps<typeof Label>, 'size' | 'component'>) {
  const hue = widensHue(phase);
  return (
    <Label
      size="small"
      component="span"
      data-widens
      data-meaning={hue}
      title={WIDENS_TITLE}
      {...rest}
      className={cn('relative inline-flex items-center gap-1 pl-[7px] uppercase', ink[hue], className)}
    >
      <span aria-hidden="true" className="absolute top-0 bottom-0 left-0 w-px bg-outline-variant" />
      <ShieldAlert size={13} aria-hidden="true" />
      WIDENS
    </Label>
  );
}
