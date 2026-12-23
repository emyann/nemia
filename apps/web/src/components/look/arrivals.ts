/**
 * What newly waits on the person, for the lists and frames that say so (`arriving.css`), by the board's motion rule (`DESIGN.md`,
 * *Motion*). It is worked out from the keys seen at the read before (`arrivedOf`), never from a row mounting: the first row of an empty
 * list mounts with its list and has still arrived, and a page opened or loaded again announces nothing. It is over once it has played, so
 * a part drawn again later under what arrived does not play it again.
 */
import { useEffect, useState } from 'react';
import { arrivedOf, type Seen } from '@/lib/arrivals';

/** Whether two reads hold the same keys in the same order. */
const sameKeys = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((key, at) => key === b[at]);

/** What plays under the parts marked `data-arrives` now, the edges and the rings of `arriving.css`; none under reduced motion. */
const playing = () =>
  [...document.querySelectorAll('[data-arrives]')]
    .flatMap((part) => part.getAnimations({ subtree: true }))
    .filter((move) => move instanceof CSSAnimation && move.animationName.startsWith('wait-'));

/**
 * Tells of each key whether it has just arrived, not having waited at the read before, until its edge and its ring have played; its part
 * then carries `data-arrives`.
 * @param keys What waits now, or null while its read is out, which keeps what was seen.
 * @param view What the list shows (a factory, a filter): a change of it is a first read again.
 */
export function useArrivals(keys: readonly string[] | null, view = '') {
  const [kept, setKept] = useState<{ view: string; seen: Seen | null }>({ view, seen: null });
  const was = kept.view === view ? kept.seen : null;
  const seen = keys === null || (was !== null && sameKeys(was.keys, keys)) ? was : { keys, arrived: arrivedOf(was, keys) };
  if (kept.view !== view || seen !== was) setKept({ view, seen });
  const drawn = kept.seen;
  useEffect(() => {
    if (drawn === null || drawn.arrived.length === 0) return undefined;
    let left = false;
    void Promise.allSettled(playing().map((move) => move.finished)).then(() => {
      if (!left) setKept((now) => (now.seen === drawn ? { ...now, seen: { ...drawn, arrived: [] } } : now));
    });
    return () => {
      left = true;
    };
  }, [drawn]);
  return (key: string) => seen?.arrived.includes(key) ?? false;
}
