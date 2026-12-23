import { useRef } from 'react';
import { Button, type ButtonProps } from '@/components/ui/ds';
import { Pending } from './Pending';
import { usePressOut, WORKING } from './pressOut';

/** What the kit's `Button` takes that this one does not: the kit's own waits, and what makes it a link or a toggle. */
type Untaken = 'isPending' | 'isLoading' | 'loadingLabel' | 'isToggle' | 'href' | 'target' | 'rel' | 'routerOptions' | 'download';

/** `T` without `K`, each member of a union by itself, so a FAB keeps its own sizes. */
type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

type PendingButtonProps = Without<Exclude<ButtonProps, { isToggle: true }>, Untaken> & {
  /** Whether its press is still out. */
  pending: boolean;
  /** What a screen reader hears as the wait starts under the focus: "Working…" where none is given. */
  pendingLabel?: string;
};

/**
 * The kit's `Button` whose press may be still out, in any of its variants. While it is `pending` it draws the look's wait (`Pending`) as
 * its icon and takes no second press, by the pointer, the keyboard or its form; it is not disabled, so it keeps its look and the focus,
 * whatever `isDisabled` says. Its words stay its name. In place of the kit's `isLoading`, whose spinner is not the board's.
 */
export function PendingButton({ pending, pendingLabel = WORKING, ...props }: PendingButtonProps) {
  const button = useRef<HTMLButtonElement>(null);
  const out = usePressOut(button, pending, pendingLabel);
  return <Button {...props} {...(pending && { icon: Pending })} {...out} ref={button} />;
}
