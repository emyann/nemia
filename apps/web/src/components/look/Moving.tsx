/**
 * The look's motion parts, the one file of the components that imports Motion (`motion/react`; `test/look.test.ts` refuses any other):
 * what moves on the board, by its motion rule (`DESIGN.md`, *Motion*), decided by `motionOf` (`src/lib/motion.ts`). `MotionRoot` loads
 * Motion's features once the first page is drawn, so they are not in Home's first load; `MovingGroup` holds the items of one list and
 * `Moving` is one of them, a card that fades and closes the gap by its place, or a row that fades and folds; `useEmptied` says when the
 * list's empty form may be drawn, after the last item has gone; and `PageFade` fades a page's content in when the person moves to
 * another page. Whoever asked their system for reduced motion sees none of it: items come and go at once.
 */
import { AnimatePresence, LayoutGroup, LazyMotion, m, useIsPresent, useReducedMotion } from 'motion/react';
import { useEffect, useState, type ComponentPropsWithoutRef, type ComponentType, type ElementType, type ReactNode } from 'react';
import { MOTION, motionOf } from '@/lib/motion';

/** Motion's features, loaded when the root first draws and kept: a dynamic import, so the first chunk does not carry them. */
const loadFeatures = () => import('@/lib/motionFeatures').then((file) => file.default);

/**
 * Motion for everything under it: the lean `m` parts draw at once, and their features load after. The board's frame and each story's
 * stage hold one.
 * @param children What draws under the root.
 */
export function MotionRoot({ children }: { children: ReactNode }) {
  return <LazyMotion features={loadFeatures}>{children}</LazyMotion>;
}

/**
 * The items of one list, which come, go and change place together. A change of `view` (a new page of results, a filter, a sort) draws the
 * list again at once, and so does its first draw: only an item that comes or goes within one view moves.
 * @param view What the list shows, as a word: the group is drawn again whenever it changes.
 * @param onExited Called once every item that was leaving has gone, for `useEmptied`.
 * @param children The list's `Moving` items, each with its own key.
 */
export function MovingGroup({ view = '', onExited, children }: { view?: string; onExited?: () => void; children: ReactNode }) {
  return (
    <LayoutGroup>
      <AnimatePresence key={view} initial={false} onExitComplete={onExited}>
        {children}
      </AnimatePresence>
    </LayoutGroup>
  );
}

/**
 * Whether a list's empty form may be drawn: `count` is 0 and the last item's exit has played, so the form does not cut it short. Under
 * reduced motion, or where the list is empty as it first draws or as its `view` changes, at once.
 * @param count How many items the list holds now.
 * @param view What the list shows, as the group is given it.
 * @returns `drawn`, whether to draw the empty form, and `onExited`, which the group is given.
 */
export function useEmptied(count: number, view = '') {
  const still = useReducedMotion() ?? false;
  const [gone, setGone] = useState(count === 0);
  const [seen, setSeen] = useState(view);
  if (seen !== view) {
    setSeen(view);
    setGone(count === 0);
  } else if (count > 0 && gone) setGone(false);
  return { drawn: count === 0 && (gone || still), onExited: () => setGone(true) };
}

/** A part of Motion's lean `m`, made once for each element or component that is moved. */
const parts = new Map<unknown, ComponentType<Record<string, unknown>>>();

/** The lean motion part for `as`: an element's tag, or a component that takes a `ref` and a `style`. */
const partOf = (as: ElementType) => {
  const made = parts.get(as) ?? m.create(as as ComponentType<Record<string, unknown>>);
  parts.set(as, made);
  return made;
};

/** What a `Moving` item takes besides what the element or component it draws takes. */
type MovingOwn = {
  /** What moves: a `card` of a grid, which fades and lets the others close the gap, or a `row` of a list, which fades and folds. */
  moved: 'card' | 'row';
  /** Whether a row folds its height as it comes and goes; a row of a table cannot fold, and only fades. Defaults to true. */
  folds?: boolean;
};

/**
 * One item of a `MovingGroup`: it fades in as it arrives (unless it came with the list), and as it leaves it fades out in place, marked
 * `data-leaving`, `inert` and `aria-hidden` from the moment it goes so a person and a test reach only what stays.
 * @param as The element it draws (`li` or `div`), or a component that takes a `ref` and a `style`. Defaults to `div`.
 */
export function Moving<T extends ElementType = 'div'>({
  as,
  moved,
  folds = true,
  ...rest
}: MovingOwn & { as?: T } & Omit<ComponentPropsWithoutRef<T>, 'as' | 'moved' | 'folds'>) {
  const still = useReducedMotion() ?? false;
  const present = useIsPresent();
  const [folding, setFolding] = useState(false);
  const Part = partOf(as ?? 'div');
  const motion = motionOf({ moved, still, first: false }, MOTION);
  const fold = motion.collapse && folds;
  const gap = fold ? { height: 0 } : {};
  return (
    // oxlint-disable-next-line react/static-components -- partOf makes each part once and returns the same, so it holds across renders
    <Part
      {...rest}
      data-leaving={present ? undefined : ''}
      inert={present ? undefined : true}
      aria-hidden={present ? undefined : true}
      layout={motion.layout}
      initial={motion.initial ? { ...motion.initial, ...gap } : false}
      animate={fold ? { ...motion.animate, height: 'auto' } : motion.animate}
      exit={motion.exit ? { ...motion.exit, ...gap } : undefined}
      transition={motion.transition}
      onAnimationStart={() => setFolding(true)}
      onAnimationComplete={() => setFolding(false)}
      style={fold && (folding || !present) ? { overflow: 'hidden' } : undefined}
    />
  );
}

/** Whether a page has been drawn in this window: the frame's first page is drawn at once, every later one fades in. */
let framed = false;

/**
 * A page's content, which fades in when the person moves to another page, its frame (the sidebar, the head, the tabs, the machine bar)
 * staying still. Give it a `key` that names the page drawn, so a change of page draws it new; the page it replaces goes at once.
 * @param className The box's classes: it takes the place of the page's column, so it passes the column's layout on.
 * @param children The page.
 */
export function PageFade({ className, children }: { className?: string; children: ReactNode }) {
  const still = useReducedMotion() ?? false;
  const [first] = useState(() => !framed);
  useEffect(() => {
    framed = true;
  }, []);
  const motion = motionOf({ moved: 'page', still, first }, MOTION);
  return (
    <m.div data-page-fade className={className} initial={motion.initial ?? false} animate={motion.animate} transition={motion.transition}>
      {children}
    </m.div>
  );
}
