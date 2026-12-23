import { useRef, type ComponentProps, type MouseEvent, type RefObject } from 'react';
import { Switch } from '@/components/ui/ds';
import { Pending } from './Pending';
import { useWaitSaid, WORKING } from './pressOut';

/** Keeps the focus where it is as a press lands on the switch: read-only, it would drop it on the page. */
const keepsFocus = (event: MouseEvent) => event.preventDefault();

type PendingSwitchProps = Omit<ComponentProps<typeof Switch>, 'isReadOnly' | 'inputRef'> & {
  /** The switch's input, for a caller that gives it the focus. */
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Whether its change is still out. */
  pending: boolean;
};

/**
 * The kit's `Switch` whose change may be still out. While it is `pending` it draws the look's wait (`Pending`) after its label and takes
 * no other change, by the pointer or the keyboard; it is read-only, not disabled, so it keeps its look and the focus, whatever
 * `isDisabled` says. Which value it shows meanwhile is the caller's.
 */
export function PendingSwitch({ pending, isDisabled, inputRef, children, ...props }: PendingSwitchProps) {
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  useWaitSaid(input, pending, WORKING);
  return (
    <Switch
      {...props}
      onMouseDown={pending ? keepsFocus : undefined}
      inputRef={input}
      isReadOnly={pending}
      isDisabled={isDisabled === true && !pending}
    >
      <span className="inline-flex min-w-0 items-center gap-2">
        <span className="min-w-0">{children}</span>
        {pending && <Pending size={16} />}
      </span>
    </Switch>
  );
}
