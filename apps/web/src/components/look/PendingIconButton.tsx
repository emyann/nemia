import { useRef, type ComponentProps } from 'react';
import { IconButton } from '@/components/ui/ds';
import { Pending } from './Pending';
import { usePressOut, WORKING } from './pressOut';

/** What the kit's `IconButton` takes that this one does not: the kit's own wait, and what makes it a link or a toggle. */
type Untaken = 'ref' | 'isPending' | 'isToggle' | 'isSelected' | 'href' | 'target' | 'rel' | 'routerOptions' | 'download';

type PendingIconButtonProps = Omit<Exclude<ComponentProps<typeof IconButton>, { isToggle: true }>, Untaken> & {
  /** Whether its press, or what its menu asked for, is still out. */
  pending: boolean;
};

/**
 * The kit's `IconButton` whose press may be still out, a `Menu`'s trigger included. While it is `pending` it draws the look's wait
 * (`Pending`) for its icon, keeps its look, its name and the focus, and takes no press and opens no menu, whatever `isDisabled` says.
 */
export function PendingIconButton({ pending, variant, ...props }: PendingIconButtonProps) {
  const button = useRef<HTMLButtonElement>(null);
  const out = usePressOut(button, pending, WORKING);
  return <IconButton {...props} variant={variant} {...(pending && { icon: Pending })} {...out} ref={button} />;
}
