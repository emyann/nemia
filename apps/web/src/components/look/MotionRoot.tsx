/**
 * The board's own motion, beside what moves in a list (`Moving`), by its motion rule (`DESIGN.md`, *Motion*). `MotionRoot` loads
 * Motion's features once the first page is drawn, so they are not in Home's first load, and gives the kit the board's recipes, which hold
 * a table's and a grid list's rows still, draw a FAB and what grows in place (`grow.recipe.ts`), draw every switch as a plate
 * (`switch.recipe.ts`), give a tag the meanings' colours (`tag.recipe.ts`) and every field of a form its cut (`ui/parts`,
 * `field.recipe.ts`), and give a button whose press is still out the look's wait (`pending.recipe.ts`); `PageFade` brings a page's
 * content in when the person moves to another page, rising, or along its tabs the way they went; and `SlideAlong` brings in the view a
 * choice of a strip opens, the same way. Under reduced motion each is drawn at once.
 */
import { LazyMotion, m, useReducedMotion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { RecipesProvider } from 'ui/ds';
import { extendDisclosureRecipe } from 'ui/ds/components/Disclosure';
import { extendGridListRecipe } from 'ui/ds/components/GridList';
import { extendTableRecipe } from 'ui/ds/components/Table';
import { MOTION, motionOf, type PageWay } from 'ui/facts/motion';
import { comboBoxCutRecipe, fieldCutRecipe, selectCutRecipe } from 'ui/parts';
import { pageWayOf } from '@/lib/pageWay';
import { fabMenuCutRecipe, growButtonRecipe, growPlateRecipe } from './grow.recipe';
import { pendingRecipe } from './pending.recipe';
import { switchPlateRecipe } from './switch.recipe';
import { meaningTagRecipe } from './tag.recipe';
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
 * its menu and the surface a FAB or a button grows into wear the look's cut, as do a switch that is on and every field of a form; a tag
 * takes the meanings as colours; a button whose press is still out draws the look's wait; and a fold's chevron says its own fold alone.
 */
const RECIPES = {
  disclosure: extendDisclosureRecipe(OWN_CHEVRON),
  table: extendTableRecipe(STILL_ROWS),
  gridList: extendGridListRecipe(STILL_ROWS),
  button: growButtonRecipe,
  growSurface: growPlateRecipe,
  fabMenu: fabMenuCutRecipe,
  switch: switchPlateRecipe,
  tag: meaningTagRecipe,
  field: fieldCutRecipe,
  select: selectCutRecipe,
  comboBox: comboBoxCutRecipe,
  loadingButton: pendingRecipe,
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
