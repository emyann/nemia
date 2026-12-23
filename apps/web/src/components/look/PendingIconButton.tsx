import type { ComponentProps } from 'react';
import { IconButton } from '@/components/ui/ds';
import { Pending } from './Pending';

/** What the kit's `IconButton` takes that this one does not: the kit's own wait, and what makes it a link or a toggle. */
type Untaken = 'isPending' | 'isToggle' | 'isSelected' | 'href' | 'target' | 'rel' | 'routerOptions' | 'download';

type PendingIconButtonProps = Omit<Exclude<ComponentProps<typeof IconButton>, { isToggle: true }>, Untaken> & {
  /** Whether its press, or what its menu asked for, is still out. */
  pending: boolean;
};

/**
 * The kit's `IconButton` whose press may be still out, a `Menu`'s trigger included. While it is `pending` it draws the look's wait
 * (`Pending`) for its icon, keeps its look, its name and the focus, and takes no press, whatever `isDisabled` says. It waits by React
 * Aria's own `isPending`, not by `usePressOut`: a menu hands its trigger the press by context, which only `isPending` takes off.
 */
export function PendingIconButton({ pending, icon, isDisabled, ...props }: PendingIconButtonProps) {
  return <IconButton {...props} icon={pending ? Pending : icon} isPending={pending} isDisabled={isDisabled === true && !pending} />;
}
