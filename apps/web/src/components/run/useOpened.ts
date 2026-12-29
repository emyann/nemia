import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/lib/useReducedMotion';

/** How long a list of parts takes to open or close, in milliseconds. */
const TAKES = 280;

/** How much of each list is drawn, by its fold's id, from 0 to 1. */
type Opened = Readonly<Record<string, number>>;

/** The lists named in `key`, each open whole. */
const wholeOf = (key: string) =>
  Object.fromEntries(key.split(' ').flatMap((id) => (id === '' ? [] : [[id, 1] as [string, number]]))) satisfies Opened;

/** The way from one to the other at `t`, from 0 to 1. */
const between = (from: Opened, to: Opened, t: number) =>
  Object.fromEntries(
    [...new Set([...Object.keys(from), ...Object.keys(to)])].map((id) => [id, (from[id] ?? 0) * (1 - t) + (to[id] ?? 0) * t] as const),
  ) satisfies Opened;

/**
 * How much of each list of parts is drawn while it opens or closes, one number a list that travels to its end; at once under reduced
 * motion. A press while one travels sets off from where it is.
 * @param open The folds that are open.
 */
export function useOpened(open: ReadonlySet<string>) {
  const still = useReducedMotion();
  const key = [...open].sort().join(' ');
  const [drawn, setDrawn] = useState(() => wholeOf(key));
  const last = useRef(drawn);
  useEffect(() => {
    const [from, to] = [last.current, wholeOf(key)];
    if (Object.keys(between(from, to, 0)).every((id) => from[id] === to[id])) return;
    const began = performance.now();
    const step = (now: number) => {
      const t = still ? 1 : Math.min(1, Math.max(0, (now - began) / TAKES));
      last.current = t === 1 ? to : between(from, to, t);
      setDrawn(last.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    let frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key, still]);
  return still ? wholeOf(key) : drawn;
}
