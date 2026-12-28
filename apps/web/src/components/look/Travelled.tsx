/**
 * A card that becomes its run's head: `travelFrom` keeps the box of the card a start leaves from, and `Travelled`, the head of the run's
 * page, starts from that box and settles in its own, once, its words coming in as it grows. The two pages are never drawn together, so the
 * box is kept in the window between them, for as long as `leftStands` says (`lib/travel.ts`); a head opened any other way, or under
 * reduced motion, is drawn at once. The move is the browser's own `element.animate`, so no style of it stays on the head.
 */
import { useLayoutEffect, useRef, type HTMLAttributes } from 'react';
import { stillAsked } from 'ui/facts/motion';
import { leftStands, startOf, TRAVEL_MS, type Left } from '@/lib/travel';

/** The card that left last, until its run's head has taken it. */
let left: Left | null = null;

/** The window's clock, in the whole milliseconds `leftStands` counts. */
const now = () => Math.round(performance.now());

/**
 * Keeps where the card `name` stands in the window, for the head of the run it started: called as the start is taken, before the page
 * changes. A card that is not on the page leaves nothing.
 * @param name The card's name, which its part carries as `data-travels`.
 * @param run The id of the run it became.
 */
export function travelFrom(name: string, run: string) {
  const box = document.querySelector(`[data-travels="${CSS.escape(name)}"]`)?.getBoundingClientRect();
  left = box ? { run, box: { left: box.left, top: box.top, width: box.width, height: box.height }, at: now(), takenAt: null } : null;
}

/** Whether a card that left still stands for the page about to be drawn, which is then drawn at once so that its head alone moves. */
export const travelling = () => leftStands(left, null, now());

/** Plays `head` from the box of `from` to its own, from `since` milliseconds in; answers what stops it. */
function play(head: HTMLElement, from: Left, since: number) {
  const { x, y, sx, sy } = startOf(from.box, head.getBoundingClientRect());
  const easing = getComputedStyle(head).getPropertyValue('--md-sys-motion-easing-emphasized');
  const moves = [
    head.animate(
      [
        {
          transformOrigin: '0 0',
          transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})`,
          backgroundColor: 'var(--md-sys-color-surface-container)',
        },
        { transformOrigin: '0 0', transform: 'none', backgroundColor: 'transparent' },
      ],
      { duration: TRAVEL_MS, easing },
    ),
    ...[...head.children].map((child) => child.animate([{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 1 }], TRAVEL_MS)),
  ];
  for (const move of moves) move.currentTime = since;
  return () => moves.forEach((move) => move.cancel());
}

/**
 * The head of the run `run`, which its card becomes where it left for it (`travelFrom`). Drawn again while it moves, as the router
 * settles, it goes on from where it was. It is measured once the whole page is drawn and its scroll is back at the top, before it is seen.
 * @param props.as The element it is.
 * @param props.run The run's id.
 */
export function Travelled({ as: As = 'div', run, ...rest }: { as?: 'div' | 'header'; run: string } & HTMLAttributes<HTMLElement>) {
  const head = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const at = now();
    if (left === null || head.current === null || stillAsked() || !leftStands(left, run, at)) return undefined;
    const taken = { ...left, takenAt: left.takenAt ?? at };
    left = taken;
    const on = head.current;
    let stop: (() => void) | null = null;
    let gone = false;
    queueMicrotask(() => {
      if (!gone) stop = play(on, taken, at - taken.takenAt);
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, [run]);
  return <As ref={head} data-travelled {...rest} />;
}
