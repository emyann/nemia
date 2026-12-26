/**
 * How a graph wider than its room scrolls inside its box: where it starts, so the step that waits on the person is seen, and the edges
 * that fade where more of it lies beyond them (`GraphMark`).
 */
import type { CSSProperties } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

/** Where a stretch of a mark starts and ends across it, in pixels; `Infinity` where it runs to the mark's end. */
export type Stretch = { from: number; to: number };

/** The width an edge fades over where a mark scrolls, in pixels. */
const FADE = 28;

/** The least width it fades over, where the step that waits on the person takes nearly the whole box, in pixels. */
const FADE_LEAST = 8;

/** Whether more of a mark lies before and after what its box shows, and the width its edges fade over there, in pixels. */
export type Beyond = { before: boolean; after: boolean; fade: number };

/**
 * A mask that fades the edge of a box where more of it lies beyond that edge: the sign it scrolls.
 * @param more Where more of the mark lies, and how wide the edges fade.
 */
export const fadeOf = (more: Beyond) => {
  const mask = `linear-gradient(to right, ${more.before ? 'transparent' : 'black'} 0, black ${more.fade}px, black calc(100% - ${more.fade}px), ${more.after ? 'transparent' : 'black'} 100%)`;
  return more.before || more.after ? ({ maskImage: mask, WebkitMaskImage: mask } satisfies CSSProperties) : undefined;
};

/**
 * How far a box `room` wide starts scrolled over a mark `content` wide, and the width its edges fade over, so `shown` stands whole and
 * clear of them: scrolled no further than that asks, so not at all where it stands clear already, the fade narrower where `shown` takes
 * nearly the whole box, and the start of `shown` first where the box is too narrow for all of it.
 */
const startOf = (content: number, room: number, shown: Stretch) => {
  const spare = Math.floor(room - (Math.min(content, shown.to) - shown.from));
  const fade = Math.max(FADE_LEAST, Math.min(FADE, spare));
  const needed = Math.ceil(Math.min(content, shown.to + fade) - room);
  return { left: Math.max(0, Math.min(needed, shown.from - fade)), fade };
};

/**
 * Whether the box scrolls sideways, as its room changes, and where more of it lies: a box that does is reached by the keyboard, so its
 * whole can be scrolled to. It starts, at once and with no motion, where the step that waits on the person (`shown`) stands whole, and
 * keeps to it as its room or that step changes, until the person scrolls it themselves.
 * @param content How wide the mark is laid out, in pixels: by an estimate of its names, so where the step shown ends the mark the box is
 * asked how wide its name came out.
 * @param shown Where the step that waits on the person stands in it, or null where none does.
 */
export function useScrolls(content: number, shown: Stretch | null) {
  const box = useRef<HTMLDivElement>(null);
  const theirs = useRef(false);
  const [scrolls, setScrolls] = useState(false);
  const [more, setMore] = useState<Beyond>({ before: false, after: false, fade: FADE });
  const [from, to] = [shown?.from ?? 0, shown?.to ?? 0];
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let placed = { room: 0, left: 0 };
    const whole = () => (to === Infinity || (to > content && content > el.clientWidth) ? Math.max(content, el.scrollWidth) : content);
    const read = () => {
      const past = whole() - el.clientWidth;
      setScrolls(past > 1);
      const { fade } = startOf(whole(), el.clientWidth, { from, to });
      setMore({ before: el.scrollLeft > 1, after: el.scrollLeft < past - 1, fade });
    };
    const place = () => {
      if (!theirs.current) el.scrollLeft = startOf(whole(), el.clientWidth, { from, to }).left;
      placed = { room: el.clientWidth, left: el.scrollLeft };
      read();
    };
    const moved = () => {
      if (el.clientWidth === placed.room && Math.abs(el.scrollLeft - placed.left) > 1) theirs.current = true;
      read();
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    el.addEventListener('scroll', moved, { passive: true });
    document.fonts.addEventListener('loadingdone', place);
    return () => {
      document.fonts.removeEventListener('loadingdone', place);
      watch.disconnect();
      el.removeEventListener('scroll', moved);
    };
  }, [content, from, to]);
  return { box, scrolls, more };
}
