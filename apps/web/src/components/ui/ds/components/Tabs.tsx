"use client";

import {
  Component,
  createContext,
  useContext,
  useRef,
  useState,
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
  type TabListProps as AriaTabListProps,
  type TabPanelProps as AriaTabPanelProps,
  type TabProps as AriaTabProps,
  type TabsProps as AriaTabsProps,
} from "react-aria-components";

import { Badge, badgeAccessibleText, type BadgeValue } from "./Badge";
import { renderIcon, type IconProp } from "../icons";
import { composeTailwindRenderProps } from "../render-props";
import { cn, focusRing, tv } from "../utils";
import { Title } from "../primitives/Typography";


const styles = tv({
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
    tab: [
      "group/tab relative isolate flex cursor-pointer items-stretch justify-center",
      "min-h-12 px-4 outline-none",
      "disabled:cursor-default",
    ],
    stateLayer:
      "pointer-events-none absolute inset-0 -z-10 opacity-0 transition-opacity motion-reduce:transition-none duration-short-4 group-hover/tab:state-opacity-hover group-data-focus-visible/tab:state-opacity-focus group-data-pressed/tab:state-opacity-pressed group-disabled/tab:opacity-0",
    // Label and indicator share a grid so the primary indicator can be exactly
    // as wide as the content above it.
    content: "grid justify-items-center",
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
    variant: {
      primary: {
        // The indicator's row and its 24dp least width, kept in every tab:
        // the label stands at the same place with and without it.
        content: "min-w-6 grid-rows-[1fr_3px]",
        indicator: "row-start-2 h-[3px] w-full [justify-self:left] rounded-t-[3px] bg-[color:var(--md-comp-primary-navigation-tab-active-indicator-color,var(--md-sys-color-primary))]",
      },
      secondary: {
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
    isSelected: { true: {}, false: {} },
    isDisabled: {
      true: {
        label: "text-on-surface/38",
        icon: "text-on-surface/38",
      },
    },
    hasStackedIcon: {
      true: {
        // `…with-icon-and-label-text.container.height`
        tab: "min-h-16",
        labelRow: "flex-col gap-1",
      },
    },
  },
  compoundVariants: [
    {
      variant: "primary",
      isSelected: true,
      class: {
        label: "text-[color:var(--md-comp-primary-navigation-tab-with-label-text-active-label-text-color,var(--md-sys-color-primary))]",
        icon: "text-[color:var(--md-comp-primary-navigation-tab-with-icon-active-icon-color,var(--md-sys-color-primary))]",
        stateLayer: "bg-[color:var(--md-comp-primary-navigation-tab-with-label-text-active-label-text-color,var(--md-sys-color-primary))]",
      },
    },
    {
      variant: "primary",
      isSelected: false,
      class: {
        label: "text-on-surface-variant",
        icon: "text-on-surface-variant",
        // `…inactive.pressed.state-layer.color` is `primary`, unlike hover and
        // focus, which are `on-surface`.
        stateLayer: "bg-on-surface group-data-pressed/tab:bg-[color:var(--md-comp-primary-navigation-tab-with-label-text-active-label-text-color,var(--md-sys-color-primary))]",
      },
    },
    {
      variant: "secondary",
      isSelected: true,
      class: {
        label: "text-on-surface",
        icon: "text-on-surface",
        stateLayer: "bg-on-surface",
      },
    },
    {
      variant: "secondary",
      isSelected: false,
      class: {
        label: "text-on-surface-variant",
        icon: "text-on-surface-variant",
        stateLayer: "bg-on-surface",
      },
    },
  ],
  defaultVariants: { variant: "primary", isSelected: false },
});

type TabsVariant = "primary" | "secondary";

/** Set once on `Tabs`; every `Tab` reads it rather than being told again. */
const VariantContext = createContext<TabsVariant>("primary");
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
      one, and the spec asks for it to sit under the primary row. */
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
 * It is read after the tab's name ("Inbox, 3").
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
 */
export function Tabs({
  variant = "primary",
  className,
  children,
  ...props
}: TabsProps) {
  const s = styles({ variant });

  return (
    <VariantContext.Provider value={variant}>
      <AriaTabs
        data-slot="tabs"
        data-variant={variant}
        {...props}
        className={composeTailwindRenderProps(className, s.base())}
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
};

/**
 * The row of tabs: React Aria's `TabList`, holding the `Tab`s, with the
 * 1dp `surface-variant` divider along its bottom edge. It needs an
 * `aria-label` (or `aria-labelledby`) to name the set. By default the tabs
 * divide its width equally, as Material's fixed tabs do; `isScrollable`
 * sizes each tab to its label and scrolls the row sideways, for a set that
 * cannot fit.
 *
 * Spec: https://m3.material.io/components/tabs/{overview,specs,guidelines,accessibility}
 */
export function TabList<T extends object>({
  isScrollable = false,
  className,
  ...props
}: TabListProps<T>) {
  const s = styles({ variant: useContext(VariantContext) });

  return (
    <ScrollableContext.Provider value={isScrollable}>
      <AriaTabList
        data-slot="tab-list"
        data-scrollable={isScrollable || undefined}
        {...props}
        className={composeTailwindRenderProps(
          className,
          s.list({
            className: isScrollable
              ? "overflow-x-auto"
              : // Fixed tabs divide the row into equal sections.
                "",
          }),
        )}
      />
    </ScrollableContext.Provider>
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
};

/**
 * One tab: React Aria's `Tab`, its `id` matching the `TabPanel` it shows.
 * It draws the label (`title-small`), an optional 24dp `icon` stacked above
 * it (a 64dp tab) or, with `iconPosition="start"`, beside it (48dp), the
 * state layer, the active indicator and an optional `badge`, all in the
 * variant its `Tabs` set. A disabled tab fades to 38 % and is skipped by
 * the arrow keys.
 *
 * Spec: https://m3.material.io/components/tabs/{overview,specs,guidelines,accessibility}
 */
export function Tab({
  icon,
  iconPosition = "top",
  badge,
  badgeLabel,
  className,
  children,
  ...props
}: TabProps) {
  const variant = useContext(VariantContext);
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
    styles({ variant, isSelected, isDisabled, hasStackedIcon });

  return (
    <AriaTab
      data-slot="tab"
      aria-label={badgeName}
      {...props}
      className={composeRenderProps(className, (caller, renderProps) =>
        cn(
          focusRing({
            className: slotsFor(
              renderProps.isSelected,
              renderProps.isDisabled,
            ).tab({
              // Fixed tabs divide the row into equal sections; scrollable ones
              // size to their labels. The ring is drawn inside: a tab fills
              // the list's height, and a list that scrolls cuts what is
              // drawn outside it.
              className: cn("-outline-offset-3", isScrollable ? "shrink-0" : "flex-1"),
            }),
          }),
          caller,
        ),
      )}
    >
      {({ isSelected, isDisabled }) => {
        const s = slotsFor(isSelected, isDisabled);

        return (
          <>
            <span data-slot="state-layer" className={s.stateLayer()} />
            <span className={s.content()}>
              <span className={s.labelRow()}>
                {icon ? (
                  <span className={s.iconBox()}>
                    {renderIcon(icon, 24, s.icon())}
                    {hasStackedIcon && badge !== undefined ? (
                      <Badge value={badge} anchored />
                    ) : null}
                  </span>
                ) : null}
                <Title size="small" component="span" className={s.label()}>
                  {children}
                  {badgeText !== undefined && badgeName === undefined ? (
                    <span className="sr-only">{`, ${badgeText}`}</span>
                  ) : null}
                </Title>
                {!hasStackedIcon && badge !== undefined ? (
                  <Badge value={badge} />
                ) : null}
              </span>
              <SelectionIndicator
                data-slot="tab-indicator"
                className={s.indicator()}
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
  const s = styles({
    variant: useContext(VariantContext),
    way: useContext(WayContext),
  });
  const ref = useRef<HTMLDivElement>(null);

  return (
    <AriaTabPanel
      data-slot="tab-panel"
      {...props}
      ref={ref}
      className={composeTailwindRenderProps(className, s.panel())}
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
