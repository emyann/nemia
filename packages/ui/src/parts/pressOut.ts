/**
 * How a button of the look holds a press that is still out: it takes no second one, keeps its look, its place in the tab order and the
 * focus, and is said to be waiting. For the look's own parts (`CutPress`), which a page takes instead; the kit's own buttons do the same
 * by `isLoading`. React Aria's own `isPending` is not used: it makes a submit button a plain one, and announces the wait by a node that
 * names nothing once the button has gone. The saying alone (`useWaitSaid`) serves those that refuse a second change some other way
 * (`PendingSwitch`, `SelectField`, `SuggestField`, `RadioTileGroup`).
 */
'use client';

import { useEffect, useRef, type MouseEvent, type RefObject } from 'react';
import { announce } from '../ds/utils.ts';

/** What a screen reader hears as a wait starts under the focus, where its button says nothing of its own. */
export const WORKING = 'Working…';

/** Cancels a click before the button or its form hears of it: Enter in a form's field submits by clicking its submit button. */
const cancelled = (event: MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

/** The events a press starts by. */
const STARTS = ['pointerdown', 'keydown'] as const;

/**
 * Keeps the start of a press from every handler of the button, those a trigger around it hands it by context included (a `Menu`, a
 * `Select`, a `FileTrigger`), which no prop of its own takes off. An arrow opens a menu or a select, and a letter picks in one, so of the
 * keys Tab and Escape alone go on.
 */
const unheard = (event: Event) => {
  if (!(event instanceof KeyboardEvent) || (event.key !== 'Tab' && event.key !== 'Escape')) event.stopPropagation();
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
 * Says a wait to a screen reader once, as it starts, if what waits has the focus.
 * @param held What waits, or holds it: read for whether the focus is in it.
 * @param pending Whether the wait is still out.
 * @param said What a screen reader hears.
 */
export function useWaitSaid(held: RefObject<HTMLElement | null>, pending: boolean, said: string) {
  const was = useRef(false);
  useEffect(() => {
    if (pending && !was.current && held.current?.contains(document.activeElement)) announce(said);
    was.current = pending;
  }, [held, pending, said]);
}

/**
 * What a button wears, after its own props, by whether its press is out: nothing at rest. A submit button stays one, since a form of one
 * field with no submit button is submitted by Enter all the same. The wait is announced once, as it starts, if the button has the focus.
 * @param button The button, read for whether it has the focus.
 * @param pending Whether its press is still out.
 * @param said What a screen reader hears as the wait starts.
 */
export function usePressOut(button: RefObject<HTMLButtonElement | null>, pending: boolean, said: string) {
  useWaitSaid(button, pending, said);
  useEffect(() => {
    const held = button.current;
    if (!pending || held === null) return undefined;
    for (const start of STARTS) held.addEventListener(start, unheard, { capture: true });
    return () => {
      for (const start of STARTS) held.removeEventListener(start, unheard, { capture: true });
    };
  }, [button, pending]);
  return pending ? OUT : {};
}
