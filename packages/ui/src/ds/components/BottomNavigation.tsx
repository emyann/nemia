"use client";

import React from "react";
import {
  Button as AriaButton,
  Link as AriaLink,
} from "react-aria-components";

import {
  Badge,
  badgeAccessibleText,
  type BadgeColor,
  type BadgeValue,
  hasBadge,
} from "./Badge";
import { type IconComponent } from "../icons";
import { useLeaving } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { Label } from "../primitives/Typography";
import { focusRing, tv } from "../utils";

/**
 * Material's navigation bar, as a recipe: its parts (`slots`) and what a selected
 * destination is. It is the one drawn where neither
 * `BottomNavigationRecipeContext` nor `RecipesProvider` gives one; a project's
 * own is `extendBottomNavigationRecipe`.
 */
export const bottomNavigationRecipe = tv({
  slots: {
    // 80dp container on `surface-container` at elevation level 2, square
    // corners, spanning the full width of its parent.
    base: "bg-surface-container shadow-elevation-2",
    list: "flex h-20 list-none items-stretch",
    // Vertical items divide the container into equal-width segments.
    item: "flex-1",
    destination: [
      focusRing(),
      "group/bottom-navigation-item flex h-full w-full flex-col items-center justify-center gap-1 px-1",
    ],
    // The active indicator: 64×32, pill-shaped, and the box the state layer
    // is painted in. It does not clip, so a badge may reach past its edge.
    indicator:
      "relative flex h-8 w-16 shrink-0 items-center justify-center rounded-shape-full",
    // Its colour, an element of its own: it grows from behind the icon, in
    // width alone, and squeezes neither the icon nor the badge.
    fill: "absolute inset-0 rounded-[inherit] [corner-shape:inherit] bg-secondary-container motion-reduce:transition-none",
    stateLayer: [
      "pointer-events-none absolute inset-0 rounded-[inherit] [corner-shape:inherit] bg-on-surface opacity-0 transition-opacity motion-reduce:transition-none",
      "group-hover/bottom-navigation-item:state-opacity-hover group-data-focus-visible/bottom-navigation-item:state-opacity-focus group-data-pressed/bottom-navigation-item:state-opacity-pressed",
    ],
    // The icon's 24dp box, which a badge is anchored on.
    iconBox: "relative flex",
    icon: "transition-colors motion-reduce:transition-none duration-short-4",
    // Never truncated: at large text sizes the label wraps and the bar grows.
    label: "w-full text-center transition-colors motion-reduce:transition-none duration-short-4",
  },
  variants: {
    selection: {
      unselected: {
        icon: "text-on-surface-variant",
        label: "text-on-surface-variant",
      },
      selected: {
        icon: "text-on-secondary-container",
        // Active label: `on-surface` at the prominent (bold) weight, so the
        // selection is carried by more than colour alone.
        label: "font-bold text-on-surface",
      },
    },
    // How the indicator comes and goes, whatever a project's `selected` is.
    isActive: {
      true: {
        fill: "scale-x-100 opacity-100 transition-[scale,opacity] duration-[var(--md3-duration-medium-3),var(--md3-duration-short-2)] ease-[var(--md-sys-motion-easing-expressive-fast-spatial),var(--md-sys-motion-easing-standard)]",
      },
      false: {
        // It fades where it is, and is drawn in once nothing is seen of it.
        fill: "scale-x-0 opacity-0 transition-[scale,opacity] duration-[0s,var(--md3-duration-short-4)] delay-[var(--md3-duration-short-4),0s] ease-standard",
      },
    },
  },
  defaultVariants: { selection: "unselected", isActive: false },
});

/** The type of a navigation bar's recipe: the kit's, or a project's extension of it. */
export type BottomNavigationRecipe = typeof bottomNavigationRecipe;

type DestinationPart =
  | "destination"
  | "indicator"
  | "fill"
  | "stateLayer"
  | "iconBox"
  | "icon"
  | "label";
type PartClassNames = Partial<Record<"list" | "item" | DestinationPart, string>>;

/** What a project adds to a navigation bar's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type BottomNavigationRecipeExtension = RecipeExtension<
  "base" | "list" | "item" | DestinationPart,
  { selection: "unselected" | "selected" },
  { isActive?: boolean },
  // A destination says which it is: there is no default to change.
  Record<never, never>,
  // The bar is drawn once for all its destinations.
  { selection: DestinationPart }
>;

declare module "../recipes-provider" {
  interface Recipes {
    bottomNavigation: BottomNavigationRecipe;
  }
}

/**
 * A project's navigation bar: a recipe (Material's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `bottomNavigation`, every bar under it is drawn with
 * it.
 *
 *   const bottomNavigation = extendBottomNavigationRecipe({
 *     slots: {
 *       indicator: "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel]",
 *       fill: "bg-tertiary-container",
 *       stateLayer: "group-hover/bottom-navigation-item:opacity-0",
 *     },
 *     variants: {
 *       selection: { selected: { icon: "text-on-tertiary-container", label: "text-primary" } },
 *     },
 *   });
 *
 * **The active indicator's shape is the part `indicator`'s**: its colour, `fill`,
 * and the state layer take it. `selection` is `unselected` or `selected`, and
 * holds the colours of the icon and the label; a `selected` of the project's says
 * both, and one it leaves out is inherited. The indicator is seen under the
 * selected destination alone, and how it grows and fades is the kit's: a rule
 * may name `isActive`, which carries that. A state's effect is left out by the
 * class that undoes it on the part `stateLayer`:
 * `group-hover/bottom-navigation-item:`,
 * `group-data-focus-visible/bottom-navigation-item:` and
 * `group-data-pressed/bottom-navigation-item:`.
 */
export function extendBottomNavigationRecipe(
  extension: BottomNavigationRecipeExtension,
  from: BottomNavigationRecipe = bottomNavigationRecipe,
): BottomNavigationRecipe {
  return extendRecipe("BottomNavigation", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const BottomNavigationRecipeContext = React.createContext<BottomNavigationRecipe | null>(null);

export type NavigationItem = {
  /** Stable id — also the key `onSelectionChange` reports. */
  id: string;
  /** Visible text under the icon. One or two words; never truncated. */
  label: string;
  icon: IconComponent;
  /**
   * Rendered while the destination is active. Material wants a *filled* icon
   * there; the kit takes icons structurally and ships none, so pass the filled
   * member of your set. Without it the indicator alone marks the selection.
   */
  activeIcon?: IconComponent;
  /** With `href` the destination is a link (`<a>`); without it, a button. */
  href?: string;
  /**
   * Overrides the accessible name when the visible label is ambiguous
   * ("Library" → "Music library"). Defaults to the visible label.
   */
  ariaLabel?: string;
  /**
   * A badge on the icon: a count (`3`, shown as "999+" above 999), a short
   * status, or `true` for the small dot. 0 draws nothing. It is read after
   * the destination's name: "Inbox, 3", "Inbox, New notification".
   */
  badge?: BadgeValue;
  /** What the badge says to a screen reader, when the count alone is not
      enough ("3 unread"). */
  badgeLabel?: string;
  /**
   * The badge's colour role, `Badge`'s `color`: Material's `error` when left
   * out. The others are not Material's, for a project whose colours mean
   * something else. The drawer's badge text keeps its own colour; only its
   * dot takes this.
   */
  badgeColor?: BadgeColor;
};

/**
 * The accessible name a destination takes with a badge: its `ariaLabel`, or
 * its visible label, then the badge's words ("Inbox, 3"). Without a badge,
 * the item's own `ariaLabel` (the visible label names it otherwise). Shared
 * by the bar, the rail and the drawer.
 */
export function destinationName(item: NavigationItem) {
  const text = badgeAccessibleText(item.badge, item.badgeLabel);
  if (text === undefined) return item.ariaLabel;
  return `${item.ariaLabel ?? item.label}, ${text}`;
}

export type BottomNavigationProps = Omit<
  React.ComponentPropsWithoutRef<"nav">,
  "children"
> & {
  /** Three to five destinations. */
  items: NavigationItem[];
  /** Controlled: the id of the active destination (`null` for none). */
  selectedKey?: string | null;
  /** Uncontrolled starting value. */
  defaultSelectedKey?: string | null;
  /** Fired with the id of the destination that was activated. */
  onSelectionChange?: (key: string) => void;
  /** Classes for the named parts, in every destination alike. */
  classNames?: PartClassNames;
};

/**
 * Material 3 navigation bar — three to five top-level destinations at the
 * bottom of a compact or medium window, each an icon, a label and, when
 * active, a pill-shaped indicator.
 *
 * It is a `<nav>` holding a list of links (items with `href`) or buttons, with
 * `aria-current="page"` on the active one — **not** a tab set. A navigation
 * bar takes you to another page; it does not swap a panel inside the current
 * one, so there is no tab/tabpanel relationship to express, and Tab (not the
 * arrow keys) moves between destinations, exactly as the spec's keyboard table
 * says.
 *
 * Spec: https://m3.material.io/components/navigation-bar/{overview,specs,guidelines,accessibility}
 *
 * Deliberate deviations:
 * - The *baseline* navigation bar (80dp, vertical items), not the M3-Expressive
 *   "flexible" one (64dp, horizontal items in medium windows) — the kit's
 *   token set is the baseline one, and the flexible bar has no tokens yet.
 * - Active destinations do not switch to a filled icon unless the item carries
 *   an `activeIcon`: the kit has no icon library of its own to pull the filled
 *   member from.
 *
 * A destination's `badge` is the kit's `Badge`, anchored on its icon, and is
 * read after its name (Material's badges page, accessibility). Its
 * `badgeColor` draws it in another role than Material's `error` (`Badge`'s
 * `color`, not Material's). A badge that is cleared shrinks and fades away.
 *
 * The indicator (`data-slot="bottom-navigation-indicator"`) grows out from
 * behind the icon when a destination is chosen, in width alone, and bounces;
 * the one it leaves fades. Nothing plays when the bar first appears.
 *
 * Its look is a recipe (`bottomNavigationRecipe`): a project gives its own shape
 * to the indicator, its own classes to a part, or its own `selected`, with
 * `extendBottomNavigationRecipe` and `RecipesProvider`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `list`
 * (`bottom-navigation-list`), `item` (`bottom-navigation-list-item`),
 * `destination` (`bottom-navigation-item`, the link or button), `indicator`
 * (`bottom-navigation-indicator-box`, the shape), `fill`
 * (`bottom-navigation-indicator`, its colour), `stateLayer` (`state-layer`),
 * `iconBox` (`bottom-navigation-icon-box`), `icon` (the icon itself, which
 * carries no `data-slot`) and `label` (`bottom-navigation-label`). The root is
 * `data-slot="bottom-navigation"` and takes `className`.
 */
export function BottomNavigation({
  items,
  selectedKey,
  defaultSelectedKey = null,
  onSelectionChange,
  className,
  classNames,
  "aria-label": ariaLabel = "Primary",
  ...navProps
}: BottomNavigationProps) {
  const [ownKey, setOwnKey] = React.useState(defaultSelectedKey);
  const activeKey = selectedKey !== undefined ? selectedKey : ownKey;

  const recipe = useRecipe(
    "bottomNavigation",
    BottomNavigationRecipeContext,
    bottomNavigationRecipe,
  );
  const s = recipe();

  return (
    <nav
      data-slot="bottom-navigation"
      aria-label={ariaLabel}
      className={s.base({ className })}
      {...navProps}
    >
      <ul
        data-slot="bottom-navigation-list"
        className={s.list({ className: classNames?.list })}
      >
        {items.map((destination) => (
          <li
            key={destination.id}
            data-slot="bottom-navigation-list-item"
            className={s.item({ className: classNames?.item })}
          >
            <Destination
              recipe={recipe}
              classNames={classNames}
              item={destination}
              isActive={destination.id === activeKey}
              onSelect={() => {
                // Uncontrolled only: a controlled bar follows its own prop.
                if (selectedKey === undefined) setOwnKey(destination.id);
                onSelectionChange?.(destination.id);
              }}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Destination({
  recipe,
  classNames,
  item,
  isActive,
  onSelect,
}: {
  recipe: BottomNavigationRecipe;
  classNames?: PartClassNames;
  item: NavigationItem;
  isActive: boolean;
  onSelect: () => void;
}) {
  const s = recipe({ selection: isActive ? "selected" : "unselected", isActive });
  const Icon = (isActive && item.activeIcon) || item.icon;
  const name = destinationName(item);
  const { shown, leaving } = useLeaving(hasBadge(item.badge) ? item : undefined);

  const content = (
    <>
      <span
        data-slot="bottom-navigation-indicator-box"
        className={s.indicator({ className: classNames?.indicator })}
      >
        <span
          data-slot="bottom-navigation-indicator"
          className={s.fill({ className: classNames?.fill })}
        />
        {/* The state layer belongs to the indicator, not the whole item:
            "a touch ripple passes through the indicator". */}
        <span
          data-slot="state-layer"
          className={s.stateLayer({ className: classNames?.stateLayer })}
        />
        <span
          data-slot="bottom-navigation-icon-box"
          className={s.iconBox({ className: classNames?.iconBox })}
        >
          <Icon size={24} className={s.icon({ className: classNames?.icon })} />
          {shown ? (
            <Badge
              {...leaving}
              value={shown.badge}
              color={shown.badgeColor}
              anchored
            />
          ) : null}
        </span>
      </span>
      <Label
        component="span"
        size="medium"
        data-slot="bottom-navigation-label"
        className={s.label({ className: classNames?.label })}
      >
        {item.label}
      </Label>
    </>
  );

  // React Aria `Link` gives the same press and hover behaviour as `Button` on
  // a real `<a>`, and routes through the app's RouterProvider (adapters/).
  if (item.href !== undefined) {
    return (
      <AriaLink
        data-slot="bottom-navigation-item"
        data-active={isActive || undefined}
        href={item.href}
        aria-current={isActive ? "page" : undefined}
        aria-label={name}
        onPress={onSelect}
        className={s.destination({ className: classNames?.destination })}
      >
        {content}
      </AriaLink>
    );
  }

  return (
    <AriaButton
      data-slot="bottom-navigation-item"
      data-active={isActive || undefined}
      aria-current={isActive ? "page" : undefined}
      aria-label={name}
      onPress={onSelect}
      className={s.destination({ className: classNames?.destination })}
    >
      {content}
    </AriaButton>
  );
}

export default BottomNavigation;
