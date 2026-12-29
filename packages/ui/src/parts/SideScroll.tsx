/**
 * What holds more sideways than it shows has an arrow to each side (`DESIGN.md`, *Scroll bars*): the box that scrolls with its row of
 * arrows above it (`SideScroll`), the row alone for a box that scrolls itself (`SideArrows`), and one line with an arrow at each end of
 * such a box (`SideEnds`). The box stays the browser's own, so a wheel, a swipe, the arrow keys and its scroll bar move it as ever. What a
 * press does, and whether a line needs its arrows, is decided by `facts/sideScroll.ts`.
 */
'use client';

import { useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import { Body, ChevronLeftIcon, ChevronRightIcon, IconButton } from '../ds/index.ts';
import { cn, focusRing } from '../ds/utils.ts';
import { MOTION, stillAsked } from '../facts/motion.ts';
import { sideFits, sidePlace, sideStands, sideTo, type SideItem, type SideView, type SideWay } from '../facts/sideScroll.ts';

/** What a box holds that sizes it: its children, and those of a child that is no box itself. */
const HELD = ':scope > *, :scope > .contents > *';

/** What marks a whole item of a counted row. */
const ITEM = '[data-side-item]';

/** What marks an item on its way out, or the list that goes with all of its own. */
const LEAVING = '[data-leaving]';

/** What a person does on a box that ends a glide: they move it themselves. */
const THEIRS = ['wheel', 'pointerdown', 'keydown'] as const;

/** A box as it stands, in whole pixels, or null while it is not laid out. */
const viewOf = (el: HTMLElement) => {
  const [room, whole] = [el.clientWidth, el.scrollWidth];
  if (room === 0) return null;
  return { left: Math.min(Math.max(0, Math.round(el.scrollLeft)), whole - room), room, whole } satisfies SideView;
};

/** How far `el` is laid out from the page's left edge, whatever moves it as it is drawn and however far a box around it is scrolled. */
const laidLeft = (el: HTMLElement) => {
  let left = el.offsetLeft;
  for (let at = el.offsetParent; at instanceof HTMLElement; at = at.offsetParent) left += at.offsetLeft + at.clientLeft;
  return left;
};

/**
 * Where each item `items` selects in a box, but one that is leaving, stands across what it holds, in the order they are written: its
 * place, not where it is drawn on its way there, since nothing has it read again once it arrives.
 */
const itemsOf = (el: HTMLElement, { whole }: SideView, items: string) =>
  [...el.querySelectorAll<HTMLElement>(items)]
    .filter((item) => item.closest(LEAVING) === null)
    .map((item) => {
      const from = Math.max(0, laidLeft(item) - laidLeft(el) - el.clientLeft);
      return { from, to: Math.min(whole, Math.max(from + 1, from + item.offsetWidth)) } satisfies SideItem;
    });

/** Which items of `items` are whole in view, in words: `2–3 of 5`, `2 of 5` for one, and none where no item is whole. */
const inView = (at: SideView, items: readonly SideItem[]) => {
  const shown = items.map((item) => sidePlace(at, item) === 'shown');
  const [first, last] = [shown.indexOf(true) + 1, shown.lastIndexOf(true) + 1];
  if (first === 0) return null;
  return `${first === last ? first : `${first}–${last}`} of ${items.length}`;
};

/** The nearest item past the edge the arrow `way` leads over, or null where none is marked there. */
const nextOf = (at: SideView, way: SideWay, items: readonly SideItem[]) => {
  const past = items.filter((item) => [way, 'across'].includes(sidePlace(at, item)));
  return (way === 'after' ? past[0] : past.at(-1)) ?? null;
};

/** How far along its way a glide is, `along` of its time gone: the look's standard decelerate, `MOTION.page`'s own curve. */
const eased = (along: number) => 3 * Math.cbrt(along) ** 2 - 2 * along;

/** What the arrows are drawn from: whether the box scrolls, where each leads, and what is said of its items. */
type Side = ReturnType<typeof sideStands> & { said: string | null };

/** Whether two readings of a box draw the same. */
const same = (a: Side | null, b: Side | null) =>
  a === b || (a?.scrolls === b?.scrolls && a?.before === b?.before && a?.after === b?.after && a?.said === b?.said);

/**
 * Calls `sized` as a box or what it holds changes size, and `theirs` as a person moves the box themselves; what it returns ends both.
 * @param el The box.
 * @param sized Told of a change of size, and once as it starts.
 * @param theirs Told of a wheel, a pointer down or a key on the box.
 */
const attend = (el: HTMLElement, sized: () => void, theirs: () => void) => {
  const watch = new ResizeObserver(sized);
  watch.observe(el);
  for (const held of el.querySelectorAll(HELD)) watch.observe(held);
  for (const done of THEIRS) el.addEventListener(done, theirs, { passive: true });
  return () => {
    watch.disconnect();
    for (const done of THEIRS) el.removeEventListener(done, theirs);
  };
};

/**
 * How a box stands, read again at each draw, as it scrolls and as it or what it holds changes size, the press of an arrow, and the way to a
 * place (`go`), gliding or at once. A glide ends where the box is moved by anything else on its way: that place is the later word.
 * @param box The box that scrolls.
 * @param items What selects its whole items, which are counted and moved by, or null for a box that marks none.
 */
function useSide(box: RefObject<HTMLElement | null>, items: string | null) {
  const [side, setSide] = useState<Side | null>(null);
  const glide = useRef<{ frame: number; to: number } | null>(null);
  const stop = () => {
    if (glide.current) cancelAnimationFrame(glide.current.frame);
    glide.current = null;
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const read = () => {
      const at = viewOf(el);
      const next = at && { ...sideStands(at), said: items === null ? null : inView(at, itemsOf(el, at, items)) };
      setSide((now) => (same(now, next) ? now : next));
    };
    read();
    const ends = attend(el, read, stop);
    el.addEventListener('scroll', read, { passive: true });
    return () => {
      ends();
      el.removeEventListener('scroll', read);
    };
  });
  useLayoutEffect(() => stop, []);
  const go = (el: HTMLElement, to: number, glides: boolean) => {
    stop();
    if (!glides || stillAsked()) {
      el.scrollTo({ left: to, behavior: 'instant' });
      return;
    }
    const from = el.scrollLeft;
    let began: number | undefined;
    let left = from;
    const step = (time: number) => {
      if (Math.abs(el.scrollLeft - left) > 1) {
        glide.current = null;
        return;
      }
      const since = began ?? time;
      began = since;
      const along = Math.min(1, (time - since) / (MOTION.page.duration * 1000));
      el.scrollTo({ left: from + (to - from) * eased(along), behavior: 'instant' });
      left = el.scrollLeft;
      glide.current = along < 1 ? { frame: requestAnimationFrame((f) => step(f)), to } : null;
    };
    glide.current = { frame: requestAnimationFrame((f) => step(f)), to };
  };
  const press = (way: SideWay) => {
    const el = box.current;
    const now = el && viewOf(el);
    if (!now) return;
    const at = { ...now, left: Math.min(glide.current?.to ?? now.left, now.whole - now.room) };
    if (!sideStands(at)[way]) return;
    go(el, sideTo(at, way, items === null ? null : nextOf(at, way, itemsOf(el, now, items))), true);
  };
  return { side, press, go };
}

/**
 * One arrow: dimmed by its ink where it leads nowhere, and still there, so the focus stays on it at the end. What it answers a finger over
 * stops at the row's end, past which it would make the page scroll sideways.
 */
function Arrow({ way, leads, press }: { way: SideWay; leads: boolean; press: (way: SideWay) => void }) {
  return (
    <IconButton
      variant="outlined"
      size="xsmall"
      icon={way === 'before' ? ChevronLeftIcon : ChevronRightIcon}
      aria-label={way === 'before' ? 'Scroll left' : 'Scroll right'}
      aria-disabled={!leads}
      onPress={() => press(way)}
      className={cn(
        way === 'before' ? 'before:left-0' : 'before:right-0',
        leads ? 'border-outline' : 'cursor-default border-outline-variant',
      )}
      classNames={leads ? { icon: 'text-on-surface' } : { icon: 'text-on-surface-variant', stateLayer: 'hidden' }}
    />
  );
}

/** The row of the two arrows, one at each end, with what is said between them; nothing while the box shows all it holds. */
function Row({ side, press, cut, className }: Pick<ReturnType<typeof useSide>, 'side' | 'press'> & { cut?: number; className?: string }) {
  if (!side?.scrolls) return null;
  return (
    <div
      data-side-arrows
      className={cn('relative z-10 flex items-center justify-between gap-2 py-1.5', cut !== undefined && 'pl-1.5', className)}
      style={cut === undefined ? undefined : { paddingRight: cut + 4 }}
    >
      <Arrow way="before" leads={side.before} press={press} />
      {side.said !== null && (
        <Body size="small" component="span" colorRole="on-surface-variant" data-side-said className="tabular-nums">
          {side.said}
        </Body>
      )}
      <Arrow way="after" leads={side.after} press={press} />
    </div>
  );
}

/**
 * The row of arrows alone, for a box that scrolls sideways by a part of its own, drawn after that box.
 * @param props.box The box, by its ref.
 */
export function SideArrows({ box }: { box: RefObject<HTMLElement | null> }) {
  const { side, press } = useSide(box, null);
  return <Row side={side} press={press} />;
}

/** What a line was last read at: which item it keeps in view, and every width that can move that item. */
type Kept = { key: string | number | null; line: number; room: number; whole: number };

/**
 * One line with an arrow at each end of a box that scrolls sideways by itself, for a strip that must grow no taller: both arrows while the
 * line would hide more than empty room, and neither else. One item is kept in view: at once as the line is first drawn or changes size,
 * until the person moves the box, and by the arrows' own glide once another is held.
 * @param props.box The box, by its ref.
 * @param props.items What selects the whole items an arrow brings.
 * @param props.held What selects the one item kept in view.
 * @param props.heldKey What changes when another item is held.
 * @param props.spare The empty room at the end of what the box holds, in pixels.
 * @param props.className The line's classes.
 * @param props.children The box, or what holds it.
 */
export function SideEnds({
  box,
  items,
  held,
  heldKey,
  spare,
  className,
  children,
}: {
  box: RefObject<HTMLElement | null>;
  items: string;
  held: string;
  heldKey: string | number | null;
  spare: number;
  className?: string;
  children: ReactNode;
}) {
  const line = useRef<HTMLDivElement>(null);
  const kept = useRef<Kept | null>(null);
  const moved = useRef(false);
  const [fits, setFits] = useState(true);
  const { side, press, go } = useSide(box, items);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const read = () => {
      const at = viewOf(el);
      const room = line.current?.clientWidth ?? 0;
      const last = kept.current;
      kept.current = at && { key: heldKey, line: room, room: at.room, whole: at.whole };
      if (!at || room === 0) return;
      setFits(sideFits(room, at.whole, spare));
      const another = last !== null && last.key !== heldKey;
      if (another) moved.current = false;
      const sized = last?.line !== room || last.room !== at.room || last.whole !== at.whole;
      if (moved.current || !(another || sized)) return;
      const [item] = itemsOf(el, at, held);
      const place = item && sidePlace(at, item);
      if (item && (place === 'before' || place === 'after')) go(el, sideTo(at, place, item), another);
    };
    read();
    return attend(el, read, () => {
      moved.current = true;
    });
  });
  const arrow = (way: SideWay) =>
    !fits &&
    side && (
      <Arrow
        way={way}
        leads={side[way]}
        press={() => {
          moved.current = true;
          press(way);
        }}
      />
    );
  return (
    <div ref={line} data-side-ends className={cn('flex min-w-0 items-center gap-2', className)}>
      {arrow('before')}
      <div className="min-w-0 flex-1">{children}</div>
      {arrow('after')}
    </div>
  );
}

/**
 * A box that scrolls sideways where what it holds is wider than it, under a row with an arrow to each side while it does. It is a stop of
 * the keyboard only while it scrolls, or until it is measured. Its other attributes (its `data-` marks) go to the box.
 * @param props.label What the box holds, as a screen reader names it.
 * @param props.cut The cut of the frame whose top the box stands at, in pixels, which the arrows stand clear of.
 * @param props.counted Whether it holds a row of whole items, each marked `data-side-item`: the arrows then move by them, and the row
 * says which are in view.
 * @param props.head What stands at the start of the line of arrows, always drawn: the arrows are then together at the line's right while
 * the box scrolls, so nothing in the head moves as they come or go. In less than 32rem they take the next line whole, one at each end.
 * @param props.className The box's classes.
 * @param props.outerClassName The classes of what holds the arrows and the box.
 */
export function SideScroll({
  label,
  cut,
  counted = false,
  head,
  className,
  outerClassName,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { label: string; cut?: number; counted?: boolean; head?: ReactNode; outerClassName?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const { side, press } = useSide(box, counted ? ITEM : null);
  return (
    <div className={cn('max-w-full min-w-0', head !== undefined && '@container/side', outerClassName)}>
      {head === undefined ? (
        <Row side={side} press={press} cut={cut} />
      ) : (
        <div data-side-head className="relative z-10 flex flex-wrap items-center gap-x-2 gap-y-2">
          {head}
          <Row side={side} press={press} cut={cut} className="w-full py-0 @lg/side:ml-auto @lg/side:w-auto" />
        </div>
      )}
      <div
        {...props}
        ref={box}
        role="group"
        aria-label={label}
        data-side-scroll
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a box that scrolls is reached by the keyboard
        tabIndex={side === null || side.scrolls ? 0 : undefined}
        className={cn('overflow-x-auto overflow-y-hidden', focusRing(), '-outline-offset-2', className)}
      >
        {children}
      </div>
    </div>
  );
}
