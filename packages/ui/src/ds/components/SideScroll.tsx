"use client";

import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";

import { ChevronLeftIcon, ChevronRightIcon } from "../icons";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { focusRing, tv } from "../utils";
import IconButton from "./IconButton";

/**
 * The kit's box that scrolls sideways, as a recipe: its parts (`slots`), which
 * `SideArrows` draws from too. It is the one drawn where neither
 * `SideScrollRecipeContext` nor `RecipesProvider` gives one; a project's own
 * is `extendSideScrollRecipe`. The arrows themselves are drawn by the
 * `iconButton` recipe.
 */
export const sideScrollRecipe = tv({
  slots: {
    // The gap is what an arrow's 48dp target reaches below it.
    base: "flex max-w-full min-w-0 flex-col gap-2",
    arrows: "flex items-center justify-between gap-2",
    // One that leads nowhere keeps its place, so the other never moves.
    arrow: "data-[leads=nowhere]:invisible",
    // The ring stands outside it: one drawn inside would pass under whatever
    // is positioned in what it holds, a card for one.
    scroller: [focusRing(), "min-w-0 overflow-x-auto"],
  },
});

/** The type of this component's recipe: the kit's, or a project's extension of it. */
export type SideScrollRecipe = typeof sideScrollRecipe;

type SideScrollPart = "arrows" | "arrow" | "scroller";

/** What a project adds to this component's recipe: `RecipeExtension` says what
 *  each part does. */
export type SideScrollRecipeExtension = RecipeExtension<
  "base" | SideScrollPart,
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    sideScroll: SideScrollRecipe;
  }
}

/**
 * A project's box that scrolls sideways: a recipe (the kit's unless another is
 * given) with the project's classes added. Given to `RecipesProvider` as
 * `sideScroll`, every `SideScroll` and `SideArrows` under it is drawn with it.
 *
 *   const sideScroll = extendSideScrollRecipe({
 *     slots: { arrows: "justify-end", scroller: "pb-2" },
 *   });
 */
export function extendSideScrollRecipe(
  extension: SideScrollRecipeExtension,
  from: SideScrollRecipe = sideScrollRecipe,
): SideScrollRecipe {
  return extendRecipe("SideScroll", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const SideScrollRecipeContext = createContext<SideScrollRecipe | null>(null);

/* ---- how a box stands, and what moves it -------------------------------- */

/** A box laid out at a fraction of a pixel never stands at its very end. */
const SLACK = 1;
/** What stays in view from one press to the next, so that the place is kept. */
const KEPT = 48;

/** Whether a box scrolls, and whether there is more before what it shows and
    after it, in the reading direction. `scrolls` is null until it is read. */
type Stand = { scrolls: boolean | null; before: boolean; after: boolean };

function standOf(el: HTMLElement): Stand {
  const most = el.scrollWidth - el.clientWidth;
  // Right to left, a browser counts from 0 down.
  const at = Math.abs(el.scrollLeft);
  return {
    scrolls: most > SLACK,
    before: most > SLACK && at > SLACK,
    after: most - at > SLACK,
  };
}

/** How the box `el` stands, read again as it scrolls, and as it or what it
    holds changes. */
function useStand(el: HTMLElement | null) {
  const [stand, setStand] = useState<Stand>({ scrolls: null, before: false, after: false });
  useLayoutEffect(() => {
    if (!el) return;
    const read = () => {
      const next = standOf(el);
      setStand((now) =>
        now.scrolls === next.scrolls && now.before === next.before && now.after === next.after
          ? now
          : next,
      );
    };
    const sizes = new ResizeObserver(read);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(el);
      for (const child of el.children) sizes.observe(child);
    };
    // A text that grows inside a child as wide as the box resizes nothing: it
    // is heard of here.
    const contents = new MutationObserver(() => {
      watch();
      read();
    });
    read();
    watch();
    contents.observe(el, { childList: true, characterData: true, subtree: true });
    el.addEventListener("scroll", read, { passive: true });
    return () => {
      sizes.disconnect();
      contents.disconnect();
      el.removeEventListener("scroll", read);
    };
  }, [el]);
  return stand;
}

/** Moves the box alone, by all but a strip of what it shows. */
function scrollBox(el: HTMLElement, way: "before" | "after") {
  const isRtl = getComputedStyle(el).direction === "rtl";
  const step = Math.max(el.clientWidth - KEPT, el.clientWidth / 2);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollTo({
    left: el.scrollLeft + ((way === "after") === isRtl ? -step : step),
    behavior: still ? "instant" : "smooth",
  });
}

/** What the two arrows are called. */
type ArrowLabels = { before?: string; after?: string };

/** The two arrows, one at each end. */
function Arrows({
  box,
  stand,
  labels,
  parts: s,
  arrowClass,
}: {
  box: HTMLElement | null;
  stand: Stand;
  labels: ArrowLabels | undefined;
  parts: ReturnType<SideScrollRecipe>;
  arrowClass: string | undefined;
}) {
  const arrow = (way: "before" | "after") => (
    <IconButton
      data-slot="side-scroll-arrow"
      data-leads={stand[way] ? way : "nowhere"}
      variant="outlined"
      size="xsmall"
      icon={way === "before" ? ChevronLeftIcon : ChevronRightIcon}
      aria-label={
        way === "before" ? (labels?.before ?? "Scroll back") : (labels?.after ?? "Scroll forward")
      }
      // The box is the keyboard's stop, and its own keys scroll it.
      excludeFromTabOrder
      preventFocusOnPress
      onPress={() => box && scrollBox(box, way)}
      className={s.arrow({ className: arrowClass })}
      classNames={{ icon: "rtl:-scale-x-100" }}
    />
  );
  return (
    <>
      {arrow("before")}
      {arrow("after")}
    </>
  );
}

type Named =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-label"?: undefined; "aria-labelledby": string };

export type SideScrollProps = Omit<
  ComponentProps<"div">,
  "children" | "aria-label" | "aria-labelledby"
> &
  Named & {
    /** What may be wider than the box: a row that does not wrap, a table. */
    children: ReactNode;
    /** What the arrows are called: "Scroll back" and "Scroll forward" by
        default. */
    arrowLabels?: ArrowLabels;
    /** Classes for the named parts. */
    classNames?: Partial<Record<SideScrollPart, string>>;
  };

/**
 * A box that scrolls sideways where what it holds is wider than it, with an
 * arrow for each side that has more: a wide table, a row of pictures, a plan.
 *
 *   <SideScroll aria-label="Sales by month">
 *     <div className="flex w-max gap-3">…</div>
 *   </SideScroll>
 *
 * Nothing is drawn but the box while all of it fits. Once it does not, a row
 * above it holds the two arrows, the one that leads back at its start and the
 * one that leads on at its end, and each shows only while there is more that
 * way. A press moves the box by what it shows less 48dp, smoothly, or at once
 * under `prefers-reduced-motion: reduce`; touch, a wheel and the scroll bar
 * move it as ever. For a box that scrolls by a part of its own, see
 * `SideArrows`.
 *
 * **Not a `Carousel`.** A carousel is a set of items, each sized and placed by
 * its layout. Take this one for a content that only happens to be wide, and
 * neither where the content can wrap.
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The place of the arrows**:
 *   https://m3.material.io/components/carousel/accessibility, "Avoid adding
 *   buttons into the carousel container or beside it. Place any buttons above
 *   or below".
 * - **The arrows**: https://m3.material.io/components/icon-buttons/specs: the
 *   kit's `IconButton`, `outlined` and `xsmall`, which answers over 48dp.
 * - **Right to left**:
 *   https://m3.material.io/foundations/layout/bidirectionality-rtl: the row and
 *   its chevrons are mirrored.
 *
 * **Keyboard.** The box is one tab stop while it scrolls, and none while all
 * of it fits; its arrow keys are the browser's own. The two buttons are for a
 * pointer: Tab passes over them, and a press leaves the focus where it was. So
 * the box needs a name, `aria-label` or `aria-labelledby`.
 *
 * On a server the box is drawn without its arrows, which come once the page is
 * live and push it down by their height.
 *
 * Its look is a recipe (`sideScrollRecipe`, `extendSideScrollRecipe`). Parts,
 * each with its key in `classNames`: `arrows`
 * (`data-slot="side-scroll-arrows"`), `arrow` (`side-scroll-arrow`, with
 * `data-leads`) and `scroller` (`side-scroll-scroller`). The root is
 * `data-slot="side-scroll"` and takes `className`.
 */
export function SideScroll({
  children,
  arrowLabels,
  className,
  classNames,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: SideScrollProps) {
  const recipe = useRecipe("sideScroll", SideScrollRecipeContext, sideScrollRecipe);
  const s = recipe();
  // In state, not in a ref object: set as the page is drawn, it has the box
  // read before the page is painted.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const stand = useStand(box);
  return (
    <div data-slot="side-scroll" {...props} className={s.base({ className })}>
      {stand.scrolls && (
        <div
          data-slot="side-scroll-arrows"
          className={s.arrows({ className: classNames?.arrows })}
        >
          <Arrows
            box={box}
            stand={stand}
            labels={arrowLabels}
            parts={s}
            arrowClass={classNames?.arrow}
          />
        </div>
      )}
      <div
        ref={setBox}
        role="group"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        // A stop until it is read, so that a page without its script can
        // still be scrolled by the keyboard.
        tabIndex={stand.scrolls === false ? undefined : 0}
        data-slot="side-scroll-scroller"
        className={s.scroller({ className: classNames?.scroller })}
      >
        {children}
      </div>
    </div>
  );
}

export type SideArrowsProps = Omit<ComponentProps<"div">, "children"> & {
  /** The box that scrolls sideways, by its ref. It is drawn with this one. */
  box: RefObject<HTMLElement | null>;
  /** What the arrows are called: "Scroll back" and "Scroll forward" by
      default. */
  arrowLabels?: ArrowLabels;
  /** Classes for the named parts. */
  classNames?: { arrow?: string };
};

/**
 * The row of arrows of `SideScroll` alone, for a box that scrolls by a part of
 * its own: a text area, a code listing, a part of another library.
 *
 *   const box = useRef<HTMLPreElement>(null);
 *   <SideArrows box={box} />
 *   <pre ref={box} tabIndex={0} aria-label="Response" role="group" className="overflow-x-auto">…</pre>
 *
 * It draws nothing while all of the box fits, and each arrow shows only while
 * there is more that way, as in `SideScroll`, whose comment says what a press
 * does. Put the row above the box or below it, never over it, with 8dp between
 * them for the arrows' targets. The box is yours: give it the keyboard's stop
 * (`tabIndex={0}`), a name and the kit's ring (`focusRing`), since Tab passes
 * over the arrows.
 *
 * Material 3 does not describe this component. Its pages are `SideScroll`'s:
 * https://m3.material.io/components/carousel/accessibility for the place of the
 * arrows, https://m3.material.io/components/icon-buttons/specs for the arrows.
 *
 * Its look is `SideScroll`'s recipe (`sideScrollRecipe`): the root is the part
 * `arrows` (`data-slot="side-scroll-arrows"`) and takes `className`, and
 * `arrow` (`side-scroll-arrow`) is a key of `classNames`.
 */
export function SideArrows({
  box,
  arrowLabels,
  className,
  classNames,
  ...props
}: SideArrowsProps) {
  const recipe = useRecipe("sideScroll", SideScrollRecipeContext, sideScrollRecipe);
  const s = recipe();
  // Read once everything is drawn: a box that stands after its arrows has no
  // ref yet when theirs is set. And at each draw, for a box that is replaced.
  const [el, setEl] = useState<HTMLElement | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect -- the same box sets nothing.
  useEffect(() => setEl(box.current));
  const stand = useStand(el);
  if (!stand.scrolls) return null;
  return (
    <div data-slot="side-scroll-arrows" {...props} className={s.arrows({ className })}>
      <Arrows
        box={el}
        stand={stand}
        labels={arrowLabels}
        parts={s}
        arrowClass={classNames?.arrow}
      />
    </div>
  );
}

export default SideScroll;
