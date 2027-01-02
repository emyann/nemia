"use client";

import {
  Component,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  composeRenderProps,
  type Key,
  SelectionIndicator,
  Tab as AriaTab,
  TabList as AriaTabList,
  TabListStateContext,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  TabsContext,
  useSlottedContext,
  type TabListProps as AriaTabListProps,
  type TabPanelProps as AriaTabPanelProps,
  type TabProps as AriaTabProps,
  type TabsProps as AriaTabsProps,
} from "react-aria-components";

import { Badge, badgeAccessibleText, type BadgeValue, hasBadge } from "./Badge";
import { ChevronLeftIcon, ChevronRightIcon, renderIcon, type IconProp } from "../icons";
import { useLeaving } from "../motion";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { focusRing, tv } from "../utils";
import { Title } from "../primitives/Typography";
import IconButton from "./IconButton";

/**
 * Material's tabs, as one recipe: the parts of the set, its row, its tabs and its
 * panels (`slots`), and the values of `variant` and `selection`. It is the one
 * drawn where neither `TabsRecipeContext` nor `RecipesProvider` gives one; a
 * project's own is `extendTabsRecipe`.
 *
 * A variant's value is its plain look, an unselected tab's; what a selected one
 * changes is a rule.
 */
export const tabsRecipe = tv({
  slots: {
    // Positioned: a leaving panel is placed in it. While a panel slides it is
    // 12px out of the tabs, which would give a box that scrolls something to
    // scroll sideways: the tabs clip for as long, and not at rest, where a
    // ring or a shadow may reach out of them. The clip is put on as a panel
    // enters, and goes in one step when the slide's own time has passed.
    base: [
      "relative flex flex-col",
      "motion-safe:transition-[overflow-x] motion-safe:transition-discrete motion-safe:duration-0 motion-safe:delay-[calc(var(--md3-duration-short-2)+var(--md3-duration-short-4))]",
      "motion-safe:has-[[data-slot=tab-panel][data-entering]]:transition-none motion-safe:has-[[data-slot=tab-panel][data-entering]]:overflow-x-clip",
    ],
    list: [
      "relative flex w-full items-stretch",
      // The 1dp divider under the row (`…navigation-tab.divider.*`), drawn on
      // the list so it runs the full width whether tabs fill it or scroll.
      "after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-surface-variant",
    ],
    // Drawn only where the list is given arrows, or something beside it or at
    // the end: what holds them all. What does not fit goes under the tabs.
    row: "flex w-full flex-wrap items-center",
    // The list between its arrows, over the divider, which is then the
    // strip's. It takes the width left, unless something stands right after
    // the tabs. Arrows take the place of the scroll bar.
    strip: [
      "relative flex min-w-0 grow items-stretch [&:has(+[data-slot=tab-list-beside])]:grow-0",
      "after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-surface-variant",
      "[&>[data-slot=tab-list]]:after:hidden [&:has(>[data-slot=tab-list-arrow])>[data-slot=tab-list]]:[scrollbar-width:none]",
    ],
    arrow: "shrink-0 self-center",
    beside: "flex shrink-0 items-center",
    end: "ms-auto flex shrink-0 items-center",
    // The ring is drawn inside: a tab fills the list's height, and a list that
    // scrolls cuts what is drawn outside it.
    tab: [
      focusRing(),
      "group/tab relative isolate flex cursor-pointer items-stretch justify-center",
      "min-h-12 px-4 outline-none -outline-offset-3",
      "disabled:cursor-default",
    ],
    stateLayer:
      "pointer-events-none absolute inset-0 -z-10 rounded-[inherit] [corner-shape:inherit] opacity-0 transition-opacity motion-reduce:transition-none duration-short-4 group-hover/tab:state-opacity-hover group-data-focus-visible/tab:state-opacity-focus group-data-pressed/tab:state-opacity-pressed group-disabled/tab:opacity-0",
    // Label and indicator share a grid so the primary indicator can be exactly
    // as wide as the content above it. It hands the tab's shape on to an indicator that fills the tab.
    content: "grid justify-items-center rounded-[inherit] [corner-shape:inherit]",
    labelRow: "row-start-1 flex items-center gap-2 self-center py-2",
    // The icon's box, which a badge on a stacked icon is anchored on.
    iconBox: "relative flex shrink-0",
    icon: "size-6 shrink-0",
    label: "whitespace-nowrap",
    // Only the selected tab holds one, and React Aria sets it off from where
    // the last one was. It measures that place before the old width is
    // applied: kept on the physical left, in both directions, and with the
    // width first, it starts exactly there.
    indicator:
      "transition-[width,translate] motion-reduce:transition-none duration-medium-1 ease-standard",
    // React Aria puts a panel in the tab order when nothing in it can take
    // focus, so it shows the ring like any stop. Drawn inside, as a table's
    // cells draw theirs: a panel runs to the edges of what holds it.
    // The old panel goes in `short-2`, and the new one waits for it.
    panel: [
      focusRing(),
      "py-4 -outline-offset-2",
      "motion-safe:transition-[opacity,translate] motion-safe:duration-short-4 motion-safe:delay-(--md3-duration-short-2) motion-safe:ease-standard-decelerate",
      "motion-safe:data-entering:transition-none motion-safe:data-entering:opacity-0",
      "motion-safe:data-exiting:duration-short-2 motion-safe:data-exiting:delay-0 motion-safe:data-exiting:ease-standard-accelerate motion-safe:data-exiting:opacity-0",
    ],
  },
  variants: {
    isDisabled: { true: {}, false: {} },
    variant: {
      primary: {
        label: "text-on-surface-variant",
        icon: "text-on-surface-variant",
        // `…inactive.pressed.state-layer.color` is `primary`, unlike hover and
        // focus, which are `on-surface`.
        stateLayer: "bg-on-surface group-data-pressed/tab:bg-[color:var(--md-comp-primary-navigation-tab-with-label-text-active-label-text-color,var(--md-sys-color-primary))]",
        // The indicator's row and its 24dp least width, kept in every tab:
        // the label stands at the same place with and without it.
        content: "min-w-6 grid-rows-[1fr_3px]",
        indicator: "row-start-2 h-[3px] w-full [justify-self:left] rounded-t-[3px] bg-[color:var(--md-comp-primary-navigation-tab-active-indicator-color,var(--md-sys-color-primary))]",
      },
      secondary: {
        label: "text-on-surface-variant",
        icon: "text-on-surface-variant",
        stateLayer: "bg-on-surface",
        // Full-tab width and square, so it is positioned against the tab
        // rather than the label.
        content: "grid-rows-[1fr]",
        indicator: "absolute bottom-0 left-0 h-0.5 w-full bg-primary",
      },
    },
    // The way the person went. The new panel comes from there, and the old
    // one leaves against it.
    way: {
      forward: {
        panel:
          "motion-safe:data-entering:translate-x-3 motion-safe:data-exiting:-translate-x-3 motion-safe:rtl:data-entering:-translate-x-3 motion-safe:rtl:data-exiting:translate-x-3",
      },
      back: {
        panel:
          "motion-safe:data-entering:-translate-x-3 motion-safe:data-exiting:translate-x-3 motion-safe:rtl:data-entering:translate-x-3 motion-safe:rtl:data-exiting:-translate-x-3",
      },
    },
    selection: { unselected: {}, selected: {} },
    hasStackedIcon: {
      true: {
        // `…with-icon-and-label-text.container.height`
        tab: "min-h-16",
        labelRow: "flex-col gap-1",
      },
      false: {},
    },
    // Fixed tabs divide the row into equal sections; scrollable ones size to
    // their labels.
    isScrollable: {
      true: { list: "overflow-x-auto", tab: "shrink-0" },
      false: { tab: "flex-1" },
    },
  },
  compoundVariants: [
    {
      variant: "primary",
      selection: "selected",
      class: {
        label: "text-[color:var(--md-comp-primary-navigation-tab-with-label-text-active-label-text-color,var(--md-sys-color-primary))]",
        icon: "text-[color:var(--md-comp-primary-navigation-tab-with-icon-active-icon-color,var(--md-sys-color-primary))]",
        stateLayer: "bg-[color:var(--md-comp-primary-navigation-tab-with-label-text-active-label-text-color,var(--md-sys-color-primary))]",
      },
    },
    {
      variant: "secondary",
      selection: "selected",
      class: {
        label: "text-on-surface",
        icon: "text-on-surface",
      },
    },
    // Last, over Material's rules and over what any variant's value says. A
    // project's rules come after it, and owe their own disabled colour.
    {
      isDisabled: true,
      class: { label: "text-on-surface/38", icon: "text-on-surface/38" },
    },
  ],
  defaultVariants: {
    isDisabled: false,
    variant: "primary",
    selection: "unselected",
    hasStackedIcon: false,
    isScrollable: false,
  },
});

/** The names `variant` takes: Material's two. A project that adds one to its
 *  recipe adds its name here (`extendTabsRecipe` shows how). */
export interface TabsVariants {
  primary: true;
  secondary: true;
}

type TabsVariant = keyof TabsVariants;
type TabPart =
  | "stateLayer"
  | "content"
  | "labelRow"
  | "iconBox"
  | "icon"
  | "label"
  | "indicator";
type TabListPart = "row" | "strip" | "arrow" | "beside" | "end";

/** The type of a set of tabs's recipe: the kit's, or a project's extension of it. */
export type TabsRecipe = typeof tabsRecipe;

/** What a project adds to a set of tabs's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type TabsRecipeExtension = RecipeExtension<
  "base" | "list" | TabListPart | "tab" | TabPart | "panel",
  { variant: TabsVariant; selection: "unselected" | "selected" },
  {
    isDisabled?: boolean;
    hasStackedIcon?: boolean;
    isScrollable?: boolean;
    way?: "forward" | "back";
  },
  // A tab says which of the two it is: there is no default to change.
  { variant: TabsVariant },
  // The set, its row and its panels are drawn once for all the tabs.
  { selection: "tab" | TabPart }
>;

declare module "../recipes-provider" {
  interface Recipes {
    tabs: TabsRecipe;
  }
}

/**
 * A project's tabs: a recipe (Material's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `tabs`, every set under it is drawn with it.
 *
 *   const tabs = extendTabsRecipe({
 *     slots: { stateLayer: "group-hover/tab:opacity-0" },
 *     variants: {
 *       variant: {
 *         boxed: {
 *           list: "gap-1 after:hidden",
 *           tab: "rounded-t-shape-small",
 *           label: "text-on-surface-variant",
 *           icon: "text-on-surface-variant",
 *           stateLayer: "bg-on-surface",
 *           indicator: "absolute inset-0 -z-20 rounded-[inherit] [corner-shape:inherit] bg-secondary-container",
 *         },
 *       },
 *     },
 *     compoundVariants: [
 *       { variant: "boxed", selection: "selected", class: { label: "text-on-secondary-container" } },
 *       { variant: "boxed", isDisabled: true, class: { label: "text-on-surface/38" } },
 *     ],
 *     defaultVariants: { variant: "boxed" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Tabs" {
 *     interface TabsVariants { boxed: true }
 *   }
 *
 * A variant's value is an unselected tab, its state layer's colour included, and
 * says where the indicator stands: only the selected tab holds one. What a
 * selected tab changes is a rule of `selection: "selected"`; a `selected` given
 * in `variants` is one for every variant, and takes Material's rules for it
 * away. A project's rules come after the kit's, the 38 % of a disabled tab
 * included: one that colours a selected tab is followed by one of
 * `isDisabled: true`, as above, or a tab both selected and disabled is not
 * dimmed. A state's effect is left out by the class that undoes it on the part
 * `stateLayer`: `group-hover/tab:`, `group-data-focus-visible/tab:` and
 * `group-data-pressed/tab:`.
 *
 * A rule may name `isDisabled`, `hasStackedIcon`, `isScrollable` and `way`
 * (`forward`, `back`: a panel's). How the indicator and the panels move is the
 * kit's.
 */
export function extendTabsRecipe(
  extension: TabsRecipeExtension,
  from: TabsRecipe = tabsRecipe,
): TabsRecipe {
  return extendRecipe("Tabs", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const TabsRecipeContext = createContext<TabsRecipe | null>(null);

/** Set once on `Tabs`; every part under it reads it rather than being told
    again. Empty outside one: it is then the recipe's default. */
const VariantContext = createContext<TabsVariant | undefined>(undefined);

/** What the recipe is called with, but for `variant`. */
type TabsState = Omit<NonNullable<Parameters<TabsRecipe>[0]>, "variant">;

/** The recipe drawn here, asked with `own`, else with the variant around it,
    else with its default. A root (`isRoot`) does not read what is around it:
    one inside another takes the default. */
function useTabs(own?: TabsVariant, isRoot = false) {
  const recipe = useRecipe("tabs", TabsRecipeContext, tabsRecipe);
  const around = useContext(VariantContext);
  sayUnknownNames("Tabs", recipe, { variant: own });
  const variant =
    own ??
    (isRoot ? undefined : around) ??
    (configOf(recipe).defaultVariants.variant as TabsVariant);
  return {
    variant,
    partsFor: (state: TabsState = {}) =>
      recipe({ ...state, variant } as Parameters<TabsRecipe>[0]),
  };
}
/** `TabList` tells its tabs whether they share the width or size to content. */
const ScrollableContext = createContext(false);

type Way = "forward" | "back";
/** `Tabs` tells its panels which way the person last went. */
const WayContext = createContext<Way | undefined>(undefined);

/** Compares the selected tab with the one before it, in the row's order, in
    the render that changes the panels. With no tab before it, or one that is
    gone from the row, there is no way: the panel only fades. */
function WayProvider({ children }: { children: ReactNode }) {
  // None while React Aria reads the tabs out of the tree.
  const state = useContext(TabListStateContext);
  const key = state?.selectedKey ?? null;
  const [last, setLast] = useState<{ key: Key | null; way?: Way }>({ key });
  if (key !== last.key) {
    const keys = state ? [...state.collection.getKeys()] : [];
    const from = last.key === null ? -1 : keys.indexOf(last.key);
    const to = key === null ? -1 : keys.indexOf(key);
    const way = to > from ? "forward" : "back";
    setLast({ key, way: from < 0 || to < 0 ? undefined : way });
  }
  return <WayContext.Provider value={last.way}>{children}</WayContext.Provider>;
}

/** What places a leaving panel, by the inline properties it takes over. */
const PLACED = [
  "position",
  "top",
  "left",
  "width",
  "height",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
] as const;
type Place = Partial<Record<(typeof PLACED)[number], string>>;

/** A computed length to write back inline. It is said to three decimals and
    cut to 1/64 px as it is read: a hair more, or the last word may wrap. */
const sameLength = (value: string) => `${parseFloat(value) + 0.01}px`;

/**
 * Takes a leaving panel out of the flow at its own place, so that what is
 * below the tabs goes at once where it will stay. The new panel is on the page
 * in the same commit that marks this one as leaving, and has moved it by then:
 * its place is read just before that commit, which only a class component can
 * do (`getSnapshotBeforeUpdate`).
 */
class LeavingPlace extends Component<{
  panel: RefObject<HTMLElement | null>;
  isLeaving: boolean;
  children: ReactNode;
}> {
  /** The inline values the placement took over, the caller's own. */
  given: Place = {};

  getSnapshotBeforeUpdate(before: { isLeaving: boolean }): Place | null {
    const panel = this.props.panel.current;
    if (!panel || before.isLeaving || !this.props.isLeaving) return null;
    // The used size, which `offset*` would round to a whole pixel. It is said
    // for the panel's own `box-sizing`, as it is then read.
    const { width, height } = getComputedStyle(panel);
    return {
      position: "absolute",
      top: `${panel.offsetTop}px`,
      left: `${panel.offsetLeft}px`,
      width: sameLength(width),
      height: sameLength(height),
      "margin-top": "0",
      "margin-right": "0",
      "margin-bottom": "0",
      "margin-left": "0",
    };
  }

  componentDidUpdate(
    before: { isLeaving: boolean },
    _state: unknown,
    place: Place | null,
  ) {
    const style = this.props.panel.current?.style;
    if (!style) return;
    if (place) {
      for (const name of PLACED) {
        this.given[name] = style.getPropertyValue(name);
        style.setProperty(name, place[name]!);
      }
    } else if (before.isLeaving && !this.props.isLeaving) {
      // Gone back to before it had left: what the caller wrote is put back.
      for (const name of PLACED)
        style.setProperty(name, this.given[name] ?? "");
    }
  }

  render() {
    return this.props.children;
  }
}

/* ---------------------------------------------------------------------- */

export type TabsProps = AriaTabsProps & {
  /** `primary` is the only set on a screen; `secondary` is the level below
      one, and the spec asks for it to sit under the primary row. Or a name the
      project gave its recipe. Left out, it is the recipe's default: `primary`
      in Material's. */
  variant?: TabsVariant;
  children: ReactNode;
};

/**
 * Material tabs — one row of destinations over the region they control.
 *
 *   <Tabs>
 *     <TabList aria-label="Time range">
 *       <Tab id="day">Today</Tab>
 *       <Tab id="week">This week</Tab>
 *     </TabList>
 *     <TabPanel id="day">…</TabPanel>
 *     <TabPanel id="week">…</TabPanel>
 *   </Tabs>
 *
 * Spec: https://m3.material.io/components/tabs/overview · .../specs ·
 * .../guidelines · .../accessibility
 *
 * **`primary` vs `secondary` is the spec's own split**, not a look: primary
 * tabs are the only set on a screen; secondary tabs are the second level,
 * always placed *below* a primary set, with a quieter indicator and the same
 * function. The measurements are the spec's — 48dp rows (64dp once a tab
 * stacks an icon over its label), a 24dp icon, a 1dp `surface-variant` divider
 * under the row, and an active indicator 3dp tall with rounded top corners and
 * a 24dp minimum length for primary, 2dp and square for secondary
 * (`md.comp.{primary,secondary}-navigation-tab.*`). Colours follow the tokens:
 * a primary set paints its active label, icon and indicator `primary` and its
 * inactive ones `on-surface-variant`; a secondary set paints the active label
 * `on-surface` and keeps the indicator `primary`.
 *
 * The primary indicator hugs its label rather than spanning the tab — that is
 * what "inset on each side, minimum length 24dp" means — so the label and the
 * indicator share a two-row grid inside the tab, and the indicator is the
 * width of the row above it. The secondary indicator spans the whole tab.
 *
 * Behaviour is React Aria's `Tabs`, which is what the accessibility page asks
 * for: arrows move between tabs, the selected tab is the only one in the tab
 * order, and each panel is labelled by its tab. Every tab is at least 48dp
 * tall, so nothing here goes under the 48×48 touch target the spec's
 * "avoid applying density" note protects.
 *
 * **Badges.** `badge` draws the kit's `Badge`: on the icon of a tab whose
 * icon is stacked over its label, and after the label, at the tab's trailing
 * edge, where the label follows the icon on one line or there is no icon (the
 * badge guidelines: a large badge must not overlap what follows the icon).
 * It is read after the tab's name ("Inbox, 3"). One that is cleared shrinks and
 * fades away.
 *
 * **Motion.** One indicator glides to the selected tab in `medium-1`. The old
 * panel slides 12px against the way the person went and fades, in `short-2`;
 * the new one then comes 12px from that way in `short-4`. Both are mirrored
 * right-to-left, and nothing plays on first render. For the `short-2` that both
 * panels are there, the old one keeps its place out of the flow, and what is
 * below does not jump.
 *
 * Deviations: **the content fades as it slides** (Material slides tabs without
 * a fade); **no swipe** between panels (a pointer gesture the kit does not
 * own, and the spec itself warns it collides with other swipeable content).
 * Vertical orientation is React
 * Aria's, not Material's: the spec has horizontal tabs only, so a vertical set
 * gets the behaviour but keeps the horizontal anatomy.
 *
 * **Its look is a recipe** (`tabsRecipe`), one for the set and all it holds: a
 * project adds a variant of its own, gives its classes to a part, or changes the
 * default, with `extendTabsRecipe` and `RecipesProvider`. The roots are `base`
 * (`data-slot="tabs"`), `list` (`tab-list`), `tab` (`tab`) and `panel`
 * (`tab-panel`), each reached by its component's `className`; `Tab` lists the
 * parts of a tab, and `TabList` those of the row.
 */
export function Tabs({
  variant: variantProp,
  className,
  children,
  ...props
}: TabsProps) {
  const { variant, partsFor } = useTabs(variantProp, true);

  return (
    <VariantContext.Provider value={variant}>
      <AriaTabs
        data-slot="tabs"
        data-variant={variant}
        {...props}
        className={composeTailwindRenderProps(className, partsFor().base())}
      >
        <WayProvider>{children}</WayProvider>
      </AriaTabs>
    </VariantContext.Provider>
  );
}

export type TabListProps<T extends object> = AriaTabListProps<T> & {
  /**
   * Size tabs to their labels and scroll the row instead of dividing the
   * width equally. The spec's answer for a set that cannot fit — and for the
   * longer labels and larger counts that come with it.
   */
  isScrollable?: boolean;
  /**
   * With `isScrollable`, in a horizontal set: an arrow at each end while the
   * tabs are wider than the row, and the open tab kept in view.
   */
  showArrows?: boolean;
  /** What a screen reader calls the arrows: `before`, the one at the start
      ("Previous tabs"), and `after` ("Next tabs"). In the page's language. */
  arrowLabels?: { before?: string; after?: string };
  /** What stands right after the last tab, such as a button that adds one. */
  beside?: ReactNode;
  /** What stands at the row's far end, such as a filter of all the panels. */
  end?: ReactNode;
  /** Classes for the named parts of the row: drawn only with `showArrows`,
      `beside` or `end`. */
  classNames?: Partial<Record<TabListPart, string>>;
};

/** Where a row of tabs is, in pixels from its start, in either direction. */
type Span = { start: number; end: number };

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/**
 * Scrolls a row of tabs: a press of an arrow brings the next cut tab whole
 * into view, and the open tab is kept in view, until the person scrolls the row
 * themselves and again once another tab is open. React Aria brings a tab into
 * view only as it takes the focus. The list alone is scrolled: `scrollIntoView`
 * would move the page.
 */
function useTabScroll(strip: RefObject<HTMLElement | null>, isOn: boolean) {
  const state = useContext(TabListStateContext);
  // The collection is a new one at each render of the tabs.
  const keys = JSON.stringify([...(state?.collection.getKeys() ?? [])]);
  const selectedKey = state?.selectedKey;
  const [view, setView] = useState({ isCut: false, isAtStart: true, isAtEnd: true });
  const isFollowing = useRef(true);
  /** Where a smooth scroll of ours is going, and where the last one left the row. */
  const aim = useRef<number | null>(null);
  const aimedAt = useRef(0);
  const placed = useRef(0);

  const [scroll] = useState(() => {
    const listIn = () => strip.current?.querySelector<HTMLElement>('[role="tablist"]');
    const tabsOf = (list: Element) => [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
    const isRtl = (list: Element) => getComputedStyle(list).direction === "rtl";
    const at = (list: Element) => Math.abs(list.scrollLeft);
    const spanOf = (list: Element, tab: Element): Span => {
      const row = list.getBoundingClientRect();
      const box = tab.getBoundingClientRect();
      const start = (isRtl(list) ? row.right - box.right : box.left - row.left) + at(list);
      return { start, end: start + box.width };
    };

    const go = (list: HTMLElement, to: number, isSmooth: boolean) => {
      const end = list.scrollWidth - list.clientWidth;
      const left = Math.max(0, Math.min(to, end));
      const moves = isSmooth && !matchMedia(REDUCED_MOTION).matches;
      aim.current = moves && Math.abs(left - at(list)) >= 1 ? left : null;
      aimedAt.current = performance.now();
      list.scrollTo({
        left: isRtl(list) ? -left : left,
        behavior: moves ? "smooth" : "instant",
      });
      if (!moves) placed.current = at(list);
    };

    /** Brings the open tab whole into view. */
    const reveal = (isSmooth: boolean) => {
      const list = listIn();
      const open = list?.querySelector('[role="tab"][aria-selected="true"]');
      if (!list || !open) return;
      const from = at(list);
      const { start, end } = spanOf(list, open);
      const isWide = end - start > list.clientWidth;
      if (start < from - 1 || (isWide && start > from + 1)) go(list, start, isSmooth);
      else if (!isWide && end > from + list.clientWidth + 1)
        go(list, end - list.clientWidth, isSmooth);
      // It is in view: a scroll of ours on its way elsewhere stops here.
      else if (aim.current !== null) go(list, from, false);
      else placed.current = from;
    };

    /** Brings the first tab that is cut or hidden on one side whole into view.
        A second press counts from where the first is going. */
    const step = (way: Way) => {
      const list = listIn();
      if (!list) return;
      isFollowing.current = false;
      const width = list.clientWidth;
      const from = aim.current ?? at(list);
      const spans = tabsOf(list).map((tab) => spanOf(list, tab));
      if (way === "forward") {
        const next = spans.find(({ end }) => end > from + width + 1);
        // A tab wider than the row goes by, a row's width at a time.
        if (next) go(list, Math.min(next.end - width, from + width), true);
      } else {
        const next = spans.findLast(({ start }) => start < from - 1);
        if (next) go(list, Math.max(next.start, from - width), true);
      }
    };

    return { listIn, tabsOf, at, reveal, step };
  });

  useLayoutEffect(() => {
    const box = strip.current;
    const list = scroll.listIn();
    if (!isOn || !box || !list) return;
    const measure = () => {
      const next = {
        // The strip's width, never the list's: the arrows narrow that one, and
        // would make and unmake themselves.
        isCut: list.scrollWidth > box.clientWidth + 1,
        isAtStart: scroll.at(list) < 1,
        isAtEnd: scroll.at(list) >= list.scrollWidth - list.clientWidth - 1,
      };
      setView((now) =>
        now.isCut === next.isCut &&
        now.isAtStart === next.isAtStart &&
        now.isAtEnd === next.isAtEnd
          ? now
          : next,
      );
    };
    const settle = () => {
      if (isFollowing.current) scroll.reveal(false);
      measure();
    };
    const onScroll = () => {
      const now = scroll.at(list);
      if (aim.current !== null) {
        if (Math.abs(now - aim.current) < 1) {
          aim.current = null;
          placed.current = now;
        }
      } else if (Math.abs(now - placed.current) >= 1) {
        // Not ours: the person's.
        isFollowing.current = false;
        placed.current = now;
      }
      measure();
    };
    const onScrollEnd = () => {
      // The end of the scroll before this one, when a press comes as it ends.
      if (aim.current !== null && performance.now() - aimedAt.current < 100) return;
      aim.current = null;
      placed.current = scroll.at(list);
    };
    /** The person takes the row out of a smooth scroll of ours. */
    const onTake = (event: Event) => {
      if (event instanceof WheelEvent && event.deltaX === 0 && !event.shiftKey) return;
      aim.current = null;
    };
    settle();
    const observer = new ResizeObserver(settle);
    for (const el of [box, list, ...scroll.tabsOf(list)]) observer.observe(el);
    const passive = { passive: true };
    list.addEventListener("scroll", onScroll, passive);
    list.addEventListener("scrollend", onScrollEnd, passive);
    list.addEventListener("wheel", onTake, passive);
    list.addEventListener("touchmove", onTake, passive);
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", onScroll);
      list.removeEventListener("scrollend", onScrollEnd);
      list.removeEventListener("wheel", onTake);
      list.removeEventListener("touchmove", onTake);
    };
    // Every tab is observed: another set of them is observed anew.
  }, [strip, scroll, isOn, keys]);

  // After React Aria's own effects, which bring a tab chosen by the keyboard
  // into view at once.
  const lastKey = useRef(selectedKey);
  useEffect(() => {
    if (lastKey.current === selectedKey) return;
    lastKey.current = selectedKey;
    isFollowing.current = true;
    if (isOn) scroll.reveal(true);
  }, [scroll, isOn, selectedKey]);

  return { ...view, isCut: isOn && view.isCut, step: scroll.step };
}

/** Whether a slot holds something to draw. */
const isFilled = (node: ReactNode) => node != null && typeof node !== "boolean" && node !== "";

/** What `TabList` draws around the list where it is given more than tabs. */
function TabRow({
  isScrollable,
  showArrows = false,
  arrowLabels,
  beside,
  end,
  classNames,
  children,
}: Pick<
  TabListProps<object>,
  "isScrollable" | "showArrows" | "arrowLabels" | "beside" | "end" | "classNames"
> & { children: ReactNode }) {
  const s = useTabs().partsFor({ isScrollable });
  const isVertical = useSlottedContext(TabsContext)?.orientation === "vertical";
  const strip = useRef<HTMLDivElement>(null);
  const { isCut, isAtStart, isAtEnd, step } = useTabScroll(
    strip,
    showArrows && !!isScrollable && !isVertical,
  );
  const arrow = {
    "data-slot": "tab-list-arrow",
    variant: "standard",
    size: "small",
    className: s.arrow({ className: classNames?.arrow }),
    classNames: { icon: "rtl:-scale-x-100" },
    // For a pointer: the keyboard has the arrow keys, from tab to tab.
    excludeFromTabOrder: true,
    preventFocusOnPress: true,
    // React Aria gives the focus back to what had it: with nothing to give it
    // back to, the browser would leave it here.
    onMouseDown: (event: MouseEvent) => event.preventDefault(),
  } as const;
  return (
    <div data-slot="tab-list-row" className={s.row({ className: classNames?.row })}>
      <div
        ref={strip}
        data-slot="tab-list-strip"
        className={s.strip({ className: classNames?.strip })}
      >
        {isCut ? (
          <IconButton
            {...arrow}
            icon={ChevronLeftIcon}
            aria-label={arrowLabels?.before ?? "Previous tabs"}
            isDisabled={isAtStart}
            onPress={() => step("back")}
          />
        ) : null}
        {children}
        {isCut ? (
          <IconButton
            {...arrow}
            icon={ChevronRightIcon}
            aria-label={arrowLabels?.after ?? "Next tabs"}
            isDisabled={isAtEnd}
            onPress={() => step("forward")}
          />
        ) : null}
      </div>
      {isFilled(beside) ? (
        <div data-slot="tab-list-beside" className={s.beside({ className: classNames?.beside })}>
          {beside}
        </div>
      ) : null}
      {isFilled(end) ? (
        <div data-slot="tab-list-end" className={s.end({ className: classNames?.end })}>
          {end}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The row of tabs: React Aria's `TabList`, holding the `Tab`s, with the
 * 1dp `surface-variant` divider along its bottom edge. It needs an
 * `aria-label` (or `aria-labelledby`) to name the set. By default the tabs
 * divide its width equally, as Material's fixed tabs do; `isScrollable`
 * sizes each tab to its label and scrolls the row sideways, for a set that
 * cannot fit.
 *
 *   <TabList
 *     aria-label="Menu sections"
 *     isScrollable
 *     showArrows
 *     beside={<IconButton variant="standard" icon={PlusIcon} aria-label="New section" />}
 *     end={<Button variant="text">Share</Button>}
 *   >
 *
 * `showArrows` gives a scrollable row an arrow at each end while its tabs are
 * wider than it. A press brings the next cut tab whole into view; one with
 * nowhere to go is disabled. They are for a pointer, and out of the tab order:
 * the keyboard goes from tab to tab by the arrow keys. With it the open tab is
 * kept in view too, when it is chosen from outside and when the row changes
 * size, until the person scrolls the row. `beside` stands right after the tabs
 * and `end` at the row's far end, both outside the tab list and after it in the
 * tab order; what does not fit goes under the tabs. A slot that is filled only
 * at times is given `null` or `false` meanwhile, and the list stays as it is.
 *
 * Parts, drawn only with one of the three, each with its `data-slot` and its
 * key in `classNames`: `row` (`tab-list-row`), `strip` (`tab-list-strip`: the
 * list, its arrows and the divider), `arrow` (`tab-list-arrow`, each one),
 * `beside` (`tab-list-beside`) and `end` (`tab-list-end`). The list keeps
 * `className`.
 *
 * Not Material's: the arrows, `beside` and `end`. Its page has scrollable tabs
 * mostly for touch, and nothing in the row but tabs.
 *
 * Spec: https://m3.material.io/components/tabs/{overview,specs,guidelines,accessibility}
 */
export function TabList<T extends object>({
  isScrollable = false,
  showArrows = false,
  arrowLabels,
  beside,
  end,
  classNames,
  className,
  ...props
}: TabListProps<T>) {
  const { partsFor } = useTabs();
  // None while React Aria reads the tabs out of the tree: nothing but them
  // is drawn there.
  const isRead = useContext(TabListStateContext) === null;
  const hasRow = !isRead && (showArrows || beside !== undefined || end !== undefined);

  const list = (
    <ScrollableContext.Provider value={isScrollable}>
      <AriaTabList
        data-slot="tab-list"
        data-scrollable={isScrollable || undefined}
        {...props}
        className={composeTailwindRenderProps(
          className,
          partsFor({ isScrollable }).list(),
        )}
      />
    </ScrollableContext.Provider>
  );
  if (!hasRow) return list;
  return (
    <TabRow {...{ isScrollable, showArrows, arrowLabels, beside, end, classNames }}>{list}</TabRow>
  );
}

export type TabProps = AriaTabProps & {
  /** Leading icon. Stacked above the label by default — the spec's 64dp row. */
  icon?: IconProp;
  /** `start` puts the icon inline with the label, 8dp before it, at 48dp. */
  iconPosition?: "top" | "start";
  /**
   * A badge: a count, a short status, or `true` for the small dot. On a
   * stacked icon it sits on the icon; otherwise after the label.
   */
  badge?: BadgeValue;
  /** What the badge says to a screen reader, when the count alone is not
      enough ("3 unread"). */
  badgeLabel?: string;
  children?: ReactNode;
  /** Classes for the named parts. */
  classNames?: Partial<Record<TabPart, string>>;
};

/** A tab's badge, until it has left. A component of its own, rendered inside
    React Aria's render function: `Tab` itself also runs in the hidden tree the
    collection is read from, where its badge is never drawn. */
function TabBadge({ value, anchored }: { value?: BadgeValue; anchored?: boolean }) {
  const { shown, leaving } = useLeaving(hasBadge(value) ? value : undefined);
  if (shown === undefined) return null;
  return <Badge {...leaving} value={shown} anchored={anchored} />;
}

/**
 * One tab: React Aria's `Tab`, its `id` matching the `TabPanel` it shows.
 * It draws the label (`title-small`), an optional 24dp `icon` stacked above
 * it (a 64dp tab) or, with `iconPosition="start"`, beside it (48dp), the
 * state layer, the active indicator and an optional `badge`, all in the
 * variant its `Tabs` set. A disabled tab fades to 38 % and is skipped by
 * the arrow keys.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `stateLayer`
 * (`state-layer`), `content` (`tab-content`), `labelRow` (`tab-label-row`),
 * `iconBox` (`tab-icon-box`), `icon` (the icon itself, which carries no
 * `data-slot`), `label` (`tab-label`) and `indicator` (`tab-indicator`, in the
 * selected tab alone). The root is `data-slot="tab"` and takes `className`.
 *
 * Spec: https://m3.material.io/components/tabs/{overview,specs,guidelines,accessibility}
 */
export function Tab({
  icon,
  iconPosition = "top",
  badge,
  badgeLabel,
  className,
  classNames,
  children,
  ...props
}: TabProps) {
  const { partsFor } = useTabs();
  const isScrollable = useContext(ScrollableContext);
  const hasStackedIcon = Boolean(icon) && iconPosition === "top";
  const badgeText = badgeAccessibleText(badge, badgeLabel);
  // The badge's words after the tab's name: on `aria-label` when the label is
  // plain text, else in a visually hidden span after it.
  const badgeName =
    badgeText !== undefined && typeof children === "string"
      ? `${children}, ${badgeText}`
      : undefined;

  const slotsFor = (isSelected: boolean, isDisabled: boolean) =>
    partsFor({
      selection: isSelected ? "selected" : "unselected",
      isDisabled,
      hasStackedIcon,
      isScrollable,
    });

  return (
    <AriaTab
      data-slot="tab"
      aria-label={badgeName}
      {...props}
      className={composeRenderProps(className, (caller, { isSelected, isDisabled }) =>
        slotsFor(isSelected, isDisabled).tab({ className: caller }),
      )}
    >
      {({ isSelected, isDisabled }) => {
        const s = slotsFor(isSelected, isDisabled);

        return (
          <>
            <span
              data-slot="state-layer"
              className={s.stateLayer({ className: classNames?.stateLayer })}
            />
            <span
              data-slot="tab-content"
              className={s.content({ className: classNames?.content })}
            >
              <span
                data-slot="tab-label-row"
                className={s.labelRow({ className: classNames?.labelRow })}
              >
                {icon ? (
                  <span
                    data-slot="tab-icon-box"
                    className={s.iconBox({ className: classNames?.iconBox })}
                  >
                    {renderIcon(icon, 24, s.icon({ className: classNames?.icon }))}
                    {hasStackedIcon ? <TabBadge value={badge} anchored /> : null}
                  </span>
                ) : null}
                <Title
                  size="small"
                  component="span"
                  data-slot="tab-label"
                  className={s.label({ className: classNames?.label })}
                >
                  {children}
                  {badgeText !== undefined && badgeName === undefined ? (
                    <span className="sr-only">{`, ${badgeText}`}</span>
                  ) : null}
                </Title>
                {hasStackedIcon ? null : <TabBadge value={badge} />}
              </span>
              <SelectionIndicator
                data-slot="tab-indicator"
                className={s.indicator({ className: classNames?.indicator })}
              />
            </span>
          </>
        );
      }}
    </AriaTab>
  );
}

export type TabPanelProps = AriaTabPanelProps;

/**
 * The content a tab shows: React Aria's `TabPanel`, its `id` matching its
 * `Tab`'s, labelled by that tab and shown only while it is selected. It
 * draws 16dp of space above and below its content and nothing else. It slides
 * and fades in as its tab is chosen, and stays on the page, inert, for the
 * moment it takes to leave.
 *
 * Spec: https://m3.material.io/components/tabs/{overview,specs,guidelines,accessibility}
 */
export function TabPanel({ className, children, ...props }: TabPanelProps) {
  const way = useContext(WayContext);
  const isShown = useContext(TabListStateContext)?.selectedKey === props.id;
  // The way it came or left by, kept until it is next chosen or left. A panel
  // on its way out does not turn when the person does: that would restart its
  // transition, and React Aria (since 1.23) never removes a panel whose exit
  // was cut short.
  const [held, setHeld] = useState({ isShown, way });
  if (held.isShown !== isShown) setHeld({ isShown, way });
  const { partsFor } = useTabs();
  const ref = useRef<HTMLDivElement>(null);

  return (
    <AriaTabPanel
      data-slot="tab-panel"
      {...props}
      ref={ref}
      className={composeTailwindRenderProps(className, partsFor({ way: held.way }).panel())}
    >
      {composeRenderProps(children, (children, { isExiting }) => (
        <LeavingPlace panel={ref} isLeaving={isExiting}>
          {children}
        </LeavingPlace>
      ))}
    </AriaTabPanel>
  );
}

export default Tabs;
