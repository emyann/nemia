/**
 * How a graph wider than its room scrolls inside its box: where it starts, so the step that waits on the person is seen, and the edges
 * that fade where more of it lies beyond them, with no name or figure cut by one (`GraphMark`).
 */
import type { CSSProperties } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

/** Where a stretch of a mark starts and ends across it, in pixels; `Infinity` where it runs to the mark's end. */
export type Stretch = { from: number; to: number };

/** The width an edge fades over where a mark scrolls, in pixels. */
const FADE = 28;

/** The least width it fades over, where the step that waits on the person takes nearly the whole box, in pixels. */
const FADE_LEAST = 8;

/** How wide the edge of a mark's box fades before and after what it shows, in pixels: 0 where nothing more lies beyond it. */
export type Beyond = { before: number; after: number };

/** What a mark writes, each read whole or not at all. */
const WRITTEN = '[data-named], [data-loop-label], [data-lane-label], [data-figure]';

/** Where what `one` writes starts and ends across the window: its lines, where they stand in a wider place kept for them. */
const spanOf = (one: Element) => {
  const drawn = one.children.length > 0 ? [...one.children] : [one];
  const at = drawn.map((part) => part.getBoundingClientRect()).filter((part) => part.width > 0);
  return { from: Math.min(...at.map((part) => part.left)), to: Math.max(...at.map((part) => part.right)) };
};

/**
 * Leaves out of the box `el` each thing written that an edge with more beyond it would cut (`data-cut`), and says how wide each edge
 * fades, no further than the first thing left whole. What is wider than the box is cut all the same.
 * @param el The box.
 * @param more Whether more lies before and after what it shows.
 * @param fade The most an edge fades over.
 */
function cutAt(el: HTMLElement, more: { before: boolean; after: boolean }, fade: number) {
  const box = el.getBoundingClientRect();
  const left = more.before ? box.left + FADE_LEAST : -Infinity;
  const right = more.after ? box.right - FADE_LEAST : Infinity;
  const spans = [...el.querySelectorAll(WRITTEN)].map((one) => ({ one, ...spanOf(one) }));
  const whole = spans.filter(({ one, from, to }) => {
    const crossed = (from < left && to > box.left) || (to > right && from < box.right);
    const cut = crossed && to - from <= el.clientWidth - 2 * FADE_LEAST;
    one.toggleAttribute('data-cut', cut);
    return !cut && from >= left && to <= right;
  });
  return {
    before: more.before ? Math.min(fade, ...whole.map(({ from }) => from - box.left)) : 0,
    after: more.after ? Math.min(fade, ...whole.map(({ to }) => box.right - to)) : 0,
  } satisfies Beyond;
}

/**
 * A mask that fades the edge of a box where more of it lies beyond that edge: the sign it scrolls.
 * @param more How wide each edge fades, 0 where nothing more lies beyond it.
 */
export const fadeOf = (more: Beyond) => {
  const mask = `linear-gradient(to right, transparent 0, black ${more.before}px, black calc(100% - ${more.after}px), transparent 100%)`;
  return more.before > 0 || more.after > 0 ? ({ maskImage: mask, WebkitMaskImage: mask } satisfies CSSProperties) : undefined;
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
 * keeps to it as its room or that step changes, until the person scrolls it themselves. What it writes is read again each time it is drawn.
 * @param content How wide the mark is laid out, in pixels: by an estimate of its names, so where the step shown ends the mark the box is
 * asked how wide its name came out.
 * @param shown Where the step that waits on the person stands in it, or null where none does.
 */
export function useScrolls(content: number, shown: Stretch | null) {
  const box = useRef<HTMLDivElement>(null);
  const theirs = useRef(false);
  const [scrolls, setScrolls] = useState(false);
  const [more, setMore] = useState<Beyond>({ before: 0, after: 0 });
  const again = useRef<(() => void) | null>(null);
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
      const next = cutAt(el, { before: el.scrollLeft > 1, after: el.scrollLeft < past - 1 }, fade);
      setMore((now) => (now.before === next.before && now.after === next.after ? now : next));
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
    again.current = read;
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
  useLayoutEffect(() => again.current?.());
  return { box, scrolls, more };
}
