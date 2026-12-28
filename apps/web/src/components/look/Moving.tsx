/**
 * The look's motion parts, the one file of the components that imports Motion (`motion/react`; `test/look.test.ts` refuses any other):
 * what moves on the board, by its motion rule (`DESIGN.md`, *Motion*), decided by `motionOf` (`src/lib/motion.ts`). `MotionRoot` loads
 * Motion's features once the first page is drawn, so they are not in Home's first load, and gives the kit the board's recipes, which hold
 * a table's and a grid list's rows still, draw a FAB and what grows in place (`grow.recipe.ts`), and draw every switch as a plate
 * (`switch.recipe.ts`); `MovingGroup` holds the items of one list and `Moving` is one of them, a card that rises in and closes the
 * gap by its place, or a row that rises in and folds; `useEmptied` says when the list's empty form may be drawn, after the last item
 * has gone; and `PageFade` brings a page's content in when the person moves to another page, rising, or along its tabs the way they
 * went; and `SlideAlong` brings in the view a choice of a strip opens, the same way. Whoever asked their system for
 * reduced motion sees none of it: items come and go at once.
 */
import { AnimatePresence, LayoutGroup, LazyMotion, m, useIsPresent, useReducedMotion } from 'motion/react';
import { useEffect, useState, type ComponentPropsWithoutRef, type ComponentType, type ElementType, type ReactNode } from 'react';
import { RecipesProvider } from '@/components/ui/ds';
import { extendDisclosureRecipe } from '@/components/ui/ds/components/Disclosure';
import { extendGridListRecipe } from '@/components/ui/ds/components/GridList';
import { extendTableRecipe } from '@/components/ui/ds/components/Table';
import { MOTION, motionOf, pageWayOf, type PageWay } from '@/lib/motion';
import { fabMenuCutRecipe, growButtonRecipe, growPlateRecipe } from './grow.recipe';
import { switchPlateRecipe } from './switch.recipe';
import { travelling } from './Travelled';

/** Motion's features, loaded when the root first draws and kept: a dynamic import, so the first chunk does not carry them. */
const loadFeatures = () => import('@/lib/motionFeatures').then((file) => file.default);

/** What holds a kit's set of rows still: the time its rows would glide for, unset, so the kit draws another order at once. */
const STILL_ROWS = { slots: { base: 'motion-safe:data-glides:[--glide-time:initial]' } };

/**
 * A fold's chevron turned by its own fold alone: the kit turns it under any open one around it, so a closed fold inside an open one read as
 * open, with nothing under it.
 */
const OWN_CHEVRON = {
  slots: {
    indicator:
      'group-data-expanded/disclosure:rotate-none group-data-expanded/disclosure:group-aria-expanded/disclosure-trigger:rotate-180',
  },
};

/**
 * The board's recipes over the kit's: a table's and a grid list's rows never travel, since a sort is a new page of results, and a FAB,
 * its menu and the surface a FAB or a button grows into wear the look's cut, as does a switch that is on; and a fold's chevron says its
 * own fold alone.
 */
const RECIPES = {
  disclosure: extendDisclosureRecipe(OWN_CHEVRON),
  table: extendTableRecipe(STILL_ROWS),
  gridList: extendGridListRecipe(STILL_ROWS),
  button: growButtonRecipe,
  growSurface: growPlateRecipe,
  fabMenu: fabMenuCutRecipe,
  switch: switchPlateRecipe,
};

/**
 * Motion for everything under it, its `children`: the lean `m` parts draw at once, and their features load after; and the board's
 * recipes for the kit's own parts (`RECIPES`). The board's frame and each story's stage hold one.
 */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures}>
      <RecipesProvider recipes={RECIPES}>{children}</RecipesProvider>
    </LazyMotion>
  );
}

/**
 * The items of one list, which come, go and change place together. A change of `view` (a new page of results, a filter, a sort) draws the
 * list again at once, and so does its first draw: only an item that comes or goes within one view moves. `onExited` is called once every
 * item that was leaving has gone, for `useEmptied`; `children` are the list's `Moving` items, each with its own key.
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
  /** What moves: a `card` of a grid, which the others close the gap of, or a `row` of a list, which folds. */
  moved: 'card' | 'row';
  /** Whether a row folds its height as it comes and goes; a row of a table cannot fold, and only fades. Defaults to true. */
  folds?: boolean;
};

/**
 * One item of a `MovingGroup`: it rises and fades in as it arrives (unless it came with the list), and as it leaves it fades out in
 * place, marked `data-leaving`, `inert` and `aria-hidden` from the moment it goes so a person and a test reach only what stays. `as` is
 * the element it draws (`li` or `div`) or a component that takes a `ref` and a `style`, `div` by default.
 */
export function Moving<T extends ElementType = 'div'>({
  as,
  moved,
  folds = true,
  ...rest
}: MovingOwn & { as?: T } & Omit<ComponentPropsWithoutRef<T>, 'as' | 'moved' | 'folds'>) {
  const still = useReducedMotion() ?? false;
  const present = useIsPresent() || still;
  const [folding, setFolding] = useState(false);
  const Part = partOf(as ?? 'div');
  const motion = motionOf({ moved, still, first: false, way: 'rise' }, MOTION);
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

/** Whether a page has been drawn in this window: the frame's first page is drawn at once, every later one comes in. */
let framed = false;

/**
 * A page's content, which comes in when the person moves to another page, its frame (the sidebar, the head, the tabs, the machine bar)
 * staying still: it slides along its strip of tabs the `way` the person went, or rises. Give it a `key` that names the page drawn, so a
 * change of page draws it new; the page it replaces goes at once. A page whose head a card becomes (`Travelled`) is drawn at once.
 */
export function PageFade({ way = 'rise', className, children }: { way?: PageWay; className?: string; children: ReactNode }) {
  const still = useReducedMotion() ?? false;
  const [first] = useState(() => !framed || travelling());
  useEffect(() => {
    framed = true;
  }, []);
  const motion = motionOf({ moved: 'page', still, first, way }, MOTION);
  return (
    <m.div data-page-fade className={className} initial={motion.initial ?? false} animate={motion.animate} transition={motion.transition}>
      {children}
    </m.div>
  );
}

/**
 * The view the choice `at` of a strip opens, which comes in once as another choice is made: along the strip, the way the person went, or
 * rising where either is not of it. Its first draw is at once, whatever holds it, and the view it replaces goes at once.
 * @param props.at The choice whose view this is.
 * @param props.strip The strip's choices, in their order.
 * @param props.className Classes for the view's own place.
 * @param props.children The view.
 */
export function SlideAlong({
  at,
  strip,
  className,
  children,
}: {
  at: string;
  strip: readonly string[];
  className?: string;
  children: ReactNode;
}) {
  const still = useReducedMotion() ?? false;
  const [shown, setShown] = useState<{ at: string; way: PageWay | null }>({ at, way: null });
  if (shown.at !== at) setShown({ at, way: pageWayOf(strip, shown.at, at) });
  const motion = motionOf({ moved: 'page', still, first: shown.way === null, way: shown.way ?? 'rise' }, MOTION);
  return (
    <m.div
      key={at}
      data-slide-along={at}
      className={className}
      initial={motion.initial ?? false}
      animate={motion.animate}
      transition={motion.transition}
    >
      {children}
    </m.div>
  );
}
