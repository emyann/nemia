import { useSyncExternalStore } from 'react';
import { focusManager } from '@tanstack/react-query';

/** Whether the board's tab is in view, as its reads know it: a check of what a person types is not asked while it is hidden. */
export const useTabShown = () =>
  useSyncExternalStore(
    (told) => focusManager.subscribe(told),
    () => focusManager.isFocused(),
    () => true,
  );
