/**
 * How a button of the look holds a press that is still out: it takes no second one, keeps its look, its place in the tab order and the
 * focus, and is said to be waiting. For the look's own parts (`CutPress`, `PendingButton`), which a page takes instead.
 */
import { useEffect, useRef, type MouseEvent, type RefObject } from 'react';
import { announce } from '@/components/ui/ds/utils';

/** What a screen reader hears as a wait starts under the focus, where its button says nothing of its own. */
export const WORKING = 'Working…';

/** Cancels a click before the button or its form hears of it: Enter in a form's field submits by clicking its submit button. */
const cancelled = (event: MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

/** What React Aria's button wears while its press is out: no press of its own, off to a screen reader alone, every click cancelled. */
const OUT = {
  isDisabled: false,
  'aria-disabled': true,
  onPress: undefined,
  onPressStart: undefined,
  onPressEnd: undefined,
  onPressUp: undefined,
  onClickCapture: cancelled,
} as const;

/**
 * What a button wears, after its own props, by whether its press is out: nothing at rest. A submit button stays one, since a form of one
 * field with no submit button is submitted by Enter all the same. The wait is announced once, as it starts, if the button has the focus.
 * @param button The button, read for whether it has the focus.
 * @param pending Whether its press is still out.
 * @param said What a screen reader hears as the wait starts.
 */
export function usePressOut(button: RefObject<HTMLButtonElement | null>, pending: boolean, said: string) {
  const was = useRef(false);
  useEffect(() => {
    if (pending && !was.current && button.current?.contains(document.activeElement)) announce(said);
    was.current = pending;
  }, [button, pending, said]);
  return pending ? OUT : {};
}
