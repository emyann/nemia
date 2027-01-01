import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTabShown } from './useTabShown';
import type { DraftCheck, DraftChecked } from './viewCheck';

/** How long a text or a draft rests before Nemia's check of it is asked, in milliseconds. */
export const CHECK_PAUSE = 500;

/**
 * A typed text as it was when it last rested for `CHECK_PAUSE`: what a check of it is asked with.
 * @param text The text as it is now.
 */
export function useRested(text: string) {
  const [rested, setRested] = useState(text);
  useEffect(() => {
    const pause = window.setTimeout(() => setRested(text), CHECK_PAUSE);
    return () => window.clearTimeout(pause);
  }, [text]);
  return rested;
}

/**
 * The api's dry run of a form's save, asked each time the draft has rested: its last answer, kept while a newer one is on its way, and
 * whether it is of the draft as it is now; null while there is nothing to ask. None is asked while the tab is hidden. It
 * holds nothing back: a save never waits on it.
 * @param of What the draft is of: `scope`, its name and the version it was read at; `draft`, what a save would send, which a change of
 *   asks again; `asks`, whether there is a view to check; and `check`, which asks the dry run of that draft, its signal aborted by a
 *   newer one.
 */
export function useDraftCheck(of: {
  scope: readonly (string | null)[];
  draft: unknown;
  asks: boolean;
  check: (signal: AbortSignal) => Promise<DraftChecked>;
}) {
  const { scope, draft, asks, check } = of;
  const text = JSON.stringify(draft);
  const rested = useRested(text);
  const tabShown = useTabShown();
  const { data, isPlaceholderData } = useQuery({
    queryKey: ['draft-check', ...scope, rested],
    queryFn: ({ signal }) => check(signal),
    enabled: asks && tabShown && rested === text,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    placeholderData: keepPreviousData,
  });
  if (!asks) return null satisfies DraftCheck | null as DraftCheck | null;
  return {
    answer: data ?? null,
    fresh: rested === text && data !== undefined && !isPlaceholderData,
  } satisfies DraftCheck as DraftCheck | null;
}
