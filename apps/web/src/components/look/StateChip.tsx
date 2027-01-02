import type { HTMLAttributes, ReactNode } from 'react';
import { Body } from 'ui/ds';
import { cn } from 'ui/ds/utils';

/**
 * The small chip of a state: its word in the mono face on one line, in a box a tag's height is too tall for. The box alone is the chip's;
 * the colours are its caller's, a form of `ui/facts/meaning`. What it is given besides, a title or a data attribute, goes on the box.
 * @param props.className The state's ground and ink, and what its place asks of the box.
 * @param props.children The word.
 */
export function StateChip({
  className,
  children,
  ...rest
}: { className?: string; children: ReactNode } & Omit<HTMLAttributes<HTMLSpanElement>, 'color'>) {
  return (
    <Body
      size="small"
      component="span"
      {...rest}
      className={cn('inline-flex items-center px-1.5 py-0.5 font-mono leading-none whitespace-nowrap', className)}
    >
      {children}
    </Body>
  );
}
