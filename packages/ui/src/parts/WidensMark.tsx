'use client';

import type { ComponentProps } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Label } from '../ds/index.ts';
import { ink } from '../facts/meaning.ts';
import { cn } from '../ds/utils.ts';

/** The colour of the mark: the person's while the change waits on them, and grey after. */
export type WidensHue = 'yours' | 'grey';

/** What the mark means, on hover. */
const WIDENS_TITLE = 'Widens access. Read each change before approving.';

/**
 * The mark of a change that widens access: a shield and WIDENS after a hairline, yellow while the change waits on the person and
 * grey once it is judged, with what widening means on hover.
 * @param props.hue What the mark is coloured by: `yours` while the change waits on the person, `grey` after.
 * @param props.className Classes added to the mark.
 */
export function WidensMark({ hue, className, ...rest }: { hue: WidensHue } & Omit<ComponentProps<typeof Label>, 'size' | 'component'>) {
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
