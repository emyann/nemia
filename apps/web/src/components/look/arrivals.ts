/**
 * What newly waits on the person, for the lists and frames that say so (`arriving.css`), by the board's motion rule (`DESIGN.md`,
 * *Motion*). It is worked out from the keys seen at the read before (`arrivedOf`), never from a row mounting: the first row of an empty
 * list mounts with its list and has still arrived, and a page opened or loaded again announces nothing.
 */
import { useState } from 'react';
import { arrivedOf, type Seen } from '@/lib/arrivals';

/** Whether two reads hold the same keys in the same order. */
const sameKeys = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((key, at) => key === b[at]);

/**
 * Tells of each key whether it has arrived since the first read, for as long as it stays; its part then carries `data-arrives`.
 * @param keys What waits now, or null while its read is out, which keeps what was seen.
 * @param view What the list shows (a factory, a filter): a change of it is a first read again.
 */
export function useArrivals(keys: readonly string[] | null, view = '') {
  const [kept, setKept] = useState<{ view: string; seen: Seen | null }>({ view, seen: null });
  const was = kept.view === view ? kept.seen : null;
  const seen = keys === null || (was !== null && sameKeys(was.keys, keys)) ? was : { keys, arrived: arrivedOf(was, keys) };
  if (kept.view !== view || seen !== was) setKept({ view, seen });
  return (key: string) => seen?.arrived.includes(key) ?? false;
}
