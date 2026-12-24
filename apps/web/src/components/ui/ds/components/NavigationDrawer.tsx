"use client";

import React from "react";
import {
  Button as AriaButton,
  Dialog as AriaDialog,
  Link as AriaLink,
  Modal as AriaModal,
  ModalOverlay,
} from "react-aria-components";

import { Badge, badgeAccessibleText, BADGE_MAX, hasBadge } from "./Badge";
import {
  destinationName,
  type NavigationItem,
} from "./BottomNavigation";
import { Divider } from "./Divider";
import { scrimMotion, slideMotion, useLeaving, useSwipe } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { Label, Title } from "../primitives/Typography";
import { focusRing, tv } from "../utils";

/**
 * Material's navigation drawer, as a recipe: its parts (`slots`) and what a
 * selected destination is. It is the one drawn where neither
 * `NavigationDrawerRecipeContext` nor `RecipesProvider` gives one; a project's
 * own is `extendNavigationDrawerRecipe`.
 *
 * Whether it floats (`variant`) is not its look: only a rule names it.
 */
export const navigationDrawerRecipe = tv({
  slots: {
    // 360dp, 16dp on the trailing corners only (`corner.large.end`).
    base: "flex h-full w-90 max-w-full flex-col rounded-r-shape-large",
    // "Left padding 28dp / Right padding 28dp", minus the 12dp the active
    // indicator is already inset by, so the pill lands 12dp from the edge and
    // its content 28dp.
    inner: "flex flex-col gap-1 overflow-y-auto px-4 py-3",
    header: "flex shrink-0 flex-col gap-3 px-6 pt-4",
    footer: "mt-auto px-4 pb-4",
    // Between two groups: the classes of the kit's `Divider`.
    divider: "my-2",
    headline: "text-on-surface-variant px-6 pt-4 pb-2",
    list: "flex list-none flex-col",
    destination: [
      focusRing(),
      // `…active-indicator.height` 56dp, full-pill, 16dp of inner padding.
      // The whole row is the active indicator, so it carries its fill.
      "group/navigation-drawer-item relative flex h-14 w-full items-center gap-3 overflow-hidden rounded-shape-full px-4",
    ],
    stateLayer: [
      "pointer-events-none absolute inset-0 rounded-[inherit] [corner-shape:inherit] bg-on-surface opacity-0 transition-opacity motion-reduce:transition-none",
      "group-hover/navigation-drawer-item:state-opacity-hover group-data-focus-visible/navigation-drawer-item:state-opacity-focus group-data-pressed/navigation-drawer-item:state-opacity-pressed",
    ],
    icon: "shrink-0 transition-colors motion-reduce:transition-none duration-short-4",
    // Start-aligned, as the spec draws it: a `<button>` centres its text.
    label: "min-w-0 flex-1 truncate text-start transition-colors motion-reduce:transition-none duration-short-4",
    // The badge label text (anatomy element 5).
    trailing: [
      "shrink-0 transition-colors motion-reduce:transition-none duration-short-4",
      // Text only fades: scaled, it would be squeezed.
      "motion-safe:data-exiting:transition-opacity motion-safe:data-exiting:duration-short-4 motion-safe:data-exiting:ease-emphasized-accelerate motion-safe:data-exiting:opacity-0",
    ],
    // The modal drawer's two: what darkens the page, and the box that slides.
    scrim: ["bg-scrim/50 fixed inset-0 z-50 backdrop-blur-sm", scrimMotion],
    panel: ["fixed top-0 left-0 h-full w-fit", slideMotion.left],
  },
  variants: {
    variant: {
      standard: { base: "bg-surface" },
      // `…modal.container.{color,elevation}`.
      // The browser scrolls it up and down and leaves the sideways swipe. The
      // list says so again: a box that scrolls allows every direction anew.
      modal: {
        base: "touch-pan-y touch-pinch-zoom bg-surface-container-low shadow-elevation-1",
        inner: "touch-pan-y touch-pinch-zoom",
      },
    },
    selection: {
      unselected: {
        icon: "text-on-surface-variant",
        label: "text-on-surface-variant",
        trailing: "text-on-surface-variant",
      },
      selected: {
        destination: "bg-secondary-container",
        icon: "text-on-secondary-container",
        // `…active.label-text.weight` is the prominent (bold) weight.
        label: "font-bold text-on-secondary-container",
        trailing: "text-on-secondary-container",
      },
    },
  },
  defaultVariants: { variant: "standard", selection: "unselected" },
});

/** The type of a navigation drawer's recipe: the kit's, or a project's extension of it. */
export type NavigationDrawerRecipe = typeof navigationDrawerRecipe;

type FramePart =
  | "inner"
  | "header"
  | "headline"
  | "list"
  | "divider"
  | "footer"
  | "scrim"
  | "panel";
type DestinationPart = "destination" | "stateLayer" | "icon" | "label" | "trailing";
type PartClassNames = Partial<Record<FramePart | DestinationPart, string>>;

/** What a project adds to a navigation drawer's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type NavigationDrawerRecipeExtension = RecipeExtension<
  "base" | FramePart | DestinationPart,
  { selection: "unselected" | "selected" },
  { variant?: "standard" | "modal" },
  // A destination says which it is: there is no default to change.
  Record<never, never>,
  // The drawer is drawn once for all its destinations.
  { selection: DestinationPart }
>;

declare module "../recipes-provider" {
  interface Recipes {
    navigationDrawer: NavigationDrawerRecipe;
  }
}

/**
 * A project's navigation drawer: a recipe (Material's unless another is given)
 * with the project's values added, or put in place of those of the same name.
 * Given to `RecipesProvider` as `navigationDrawer`, every drawer under it is
 * drawn with it.
 *
 *   const navigationDrawer = extendNavigationDrawerRecipe({
 *     slots: {
 *       base: "rounded-none",
 *       destination: "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel]",
 *       stateLayer: "group-hover/navigation-drawer-item:opacity-0",
 *     },
 *     variants: {
 *       selection: {
 *         selected: {
 *           destination: "bg-tertiary-container",
 *           icon: "text-on-tertiary-container",
 *           label: "text-on-tertiary-container",
 *           trailing: "text-on-tertiary-container",
 *         },
 *       },
 *     },
 *     compoundVariants: [{ variant: "modal", class: { base: "bg-surface-container-high" } }],
 *   });
 *
 * **The active indicator is the whole row**, so its shape is the part
 * `destination`'s, selected or not, and its state layer takes it. `selection` is
 * `unselected` or `selected`; a `selected` of the project's says the row's fill
 * and the colours of the icon, the label and the badge's text, `trailing`. A
 * state's effect is left out by the class that undoes it on the part
 * `stateLayer`: `group-hover/navigation-drawer-item:`,
 * `group-data-focus-visible/navigation-drawer-item:` and
 * `group-data-pressed/navigation-drawer-item:`.
 *
 * A rule may name `variant` (`standard`, `modal`): each says the drawer's colour,
 * so a project changes that by a rule, which comes after Material's and wins.
 * `scrim` and `panel` are the modal drawer's, and their motion is the kit's.
 */
export function extendNavigationDrawerRecipe(
  extension: NavigationDrawerRecipeExtension,
  from: NavigationDrawerRecipe = navigationDrawerRecipe,
): NavigationDrawerRecipe {
  return extendRecipe("NavigationDrawer", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const NavigationDrawerRecipeContext = React.createContext<NavigationDrawerRecipe | null>(null);

/** A group of destinations, optionally under its own headline. */
export type NavigationSection = {
  /** `title-small`, `on-surface-variant`, above the group. */
  headline?: React.ReactNode;
  items: NavigationItem[];
};

export type NavigationDrawerProps = {
  /** A single group. Use `sections` for more than one. */
  items?: NavigationItem[];
  /** Groups, separated by a `Divider`. Takes precedence over `items`. */
  sections?: NavigationSection[];
  /** The `title-small` line above the first group. */
  headline?: React.ReactNode;
  /**
   * Above the headline: a logo, a workspace switcher, a search field. Kept
   * separate from `headline` because that one is a heading, and a heading is
   * the wrong element to put a control inside.
   */
  header?: React.ReactNode;
  /** Controlled: the id of the active destination (`null` for none). */
  selectedKey?: string | null;
  /** Uncontrolled starting value. */
  defaultSelectedKey?: string | null;
  /** Fired with the id of the destination that was activated. */
  onSelectionChange?: (key: string) => void;
  /** `standard` sits inline; `modal` floats over a scrim. */
  variant?: "standard" | "modal";
  /** Modal only. */
  isOpen?: boolean;
  /** Modal only: Escape, a click outside, a swipe towards the edge, or a
      destination being chosen. */
  onClose?: () => void;
  /** Pinned to the bottom — an account row, a theme toggle. */
  footer?: React.ReactNode;
  /** Accessible name of the `<nav>`. */
  "aria-label"?: string;
  className?: string;
  /** Classes for the named parts, in every destination alike. */
  classNames?: PartClassNames;
};

/**
 * Material navigation drawer — the full-height list of destinations an
 * expanded window can keep open, or a compact one can pull over the content.
 *
 *   <NavigationDrawer items={items} selectedKey="orders" />          standard
 *   <NavigationDrawer variant="modal" isOpen={open} onClose={close}  modal
 *                     items={items} headline="Acme" />
 *
 * Spec: https://m3.material.io/components/navigation-drawer/overview ·
 * .../specs · .../guidelines · .../accessibility
 *
 * Both forms the spec defines:
 *
 * - **standard** sits inline in the layout on `surface` at elevation 0. It is
 *   the persistent drawer of a wide window: no scrim, nothing to dismiss.
 * - **modal** floats over a scrim on `surface-container-low` at elevation 1,
 *   traps focus, and closes on Escape or a click outside — React Aria's
 *   `ModalOverlay` + `Modal` + `Dialog`. It slides in from the window's edge
 *   over 300 ms and back out over 200, whatever opened it, and is drawn at
 *   once under reduced motion: CSS transitions on `data-entering` and
 *   `data-exiting`, with no animation library. By touch or pen it follows a
 *   swipe towards the left edge, and closes on a flick, or on a slow drag
 *   past half its width; let go earlier, it returns. It goes on at the
 *   finger's speed, without a bounce (`useSwipe`, `motion.ts`). A mouse does
 *   not move it, so its text can be selected, and neither does a drag on a
 *   field or a slider in it.
 *
 * The measurements are the spec's: a 360dp container with 16dp rounded
 * trailing corners (`md.comp.navigation-drawer.container.{width,shape}`,
 * `…{standard,modal}.container.{color,elevation}`), 28dp of side padding,
 * and destinations that are a 56dp full-pill active indicator inset 12dp
 * (`…active-indicator.{height,shape}`, "Active indicator padding 12dp"). An
 * active destination is `secondary-container` behind an
 * `on-secondary-container` icon and a **bold** label — the spec's
 * `label-large.weight.prominent`, so the selection is carried by weight as
 * well as colour. `headline` is the optional `title-small`
 * `on-surface-variant` line above the list, and `sections` puts a `Divider`
 * (the kit's, not a hand-rolled border) between groups.
 *
 * Like the rail and the bar, it is a `<nav>` of links or buttons with
 * `aria-current="page"` on the active one, not a tab set: Tab moves between
 * destinations and the arrow keys are not bound.
 *
 * **Badges.** A destination's `badge` is the drawer's own "badge label
 * text" (its anatomy, element 5): the count as `label-large` text at the
 * trailing end of the row, `on-surface-variant`, `on-secondary-container`
 * on the active one, never the red `Badge` the bar and the rail draw. It is
 * read after the name ("Inbox, 24"). A badge of `true`, which has no text,
 * shows its `badgeLabel` as that text; without one it falls back to the small
 * `Badge` dot, so that an unread mark is never drawn as nothing. A
 * destination's `badgeColor` colours that dot only: the text is the drawer's
 * own label, not a filled badge. A count that is cleared fades away, and the
 * dot shrinks as it fades.
 *
 * Deviations: no bottom-anchored drawer
 * (`…bottom.container.shape` describes a compact-window variant the kit's
 * `SideSheet` already covers), and — as with the rail — no filled active icon
 * unless the item carries an `activeIcon`.
 *
 * Its look is a recipe (`navigationDrawerRecipe`): a project gives its own shape
 * to the row, its own classes to a part, or its own `selected`, with
 * `extendNavigationDrawerRecipe` and `RecipesProvider`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `header`
 * (`navigation-drawer-header`), `headline` (`navigation-drawer-headline`),
 * `inner` (`navigation-drawer-inner`), `list` (`navigation-drawer-list`),
 * `divider` (`divider`), `footer` (`navigation-drawer-footer`) and, of a modal
 * drawer, `scrim` (`navigation-drawer-overlay`) and `panel`
 * (`navigation-drawer-panel`); in a destination, `destination`
 * (`navigation-drawer-item`, the link or button), `stateLayer` (`state-layer`),
 * `icon` (the icon itself, which carries no `data-slot`), `label`
 * (`navigation-drawer-label`) and `trailing` (`navigation-drawer-badge`). The
 * root is `data-slot="navigation-drawer"` with `data-variant`, and takes
 * `className`.
 */
export function NavigationDrawer({
  items,
  sections,
  headline,
  header,
  selectedKey,
  defaultSelectedKey = null,
  onSelectionChange,
  variant = "standard",
  isOpen = false,
  onClose,
  footer,
  "aria-label": ariaLabel = "Primary",
  className,
  classNames,
}: NavigationDrawerProps) {
  const [ownKey, setOwnKey] = React.useState(defaultSelectedKey);
  const activeKey = selectedKey !== undefined ? selectedKey : ownKey;

  const recipe = useRecipe(
    "navigationDrawer",
    NavigationDrawerRecipeContext,
    navigationDrawerRecipe,
  );
  const s = recipe({ variant });
  const groups: NavigationSection[] = sections ?? [{ items: items ?? [] }];

  const select = (id: string) => {
    // Uncontrolled only: a controlled drawer follows its own prop.
    if (selectedKey === undefined) setOwnKey(id);
    onSelectionChange?.(id);
    if (variant === "modal") onClose?.();
  };

  const modalRef = React.useRef<HTMLDivElement>(null);
  const startSwipe = useSwipe({
    edge: "left",
    panel: modalRef,
    isOpen,
    distance: (width) => width / 2,
    touchOnly: true,
    onSwipe: (way) => {
      if (way === "away") onClose?.();
    },
  });

  const body = (
    <nav
      onPointerDownCapture={variant === "modal" ? startSwipe : undefined}
      data-slot="navigation-drawer"
      data-variant={variant}
      aria-label={ariaLabel}
      className={s.base({ className })}
    >
      {header ? (
        <div
          data-slot="navigation-drawer-header"
          className={s.header({ className: classNames?.header })}
        >
          {header}
        </div>
      ) : null}

      {headline ? (
        <Title
          size="small"
          component="h2"
          data-slot="navigation-drawer-headline"
          className={s.headline({ className: classNames?.headline })}
        >
          {headline}
        </Title>
      ) : null}

      <div
        data-slot="navigation-drawer-inner"
        className={s.inner({ className: classNames?.inner })}
      >
        {groups.map((group, index) => (
          <React.Fragment key={index}>
            {index > 0 ? (
              <Divider
                variant="middle-inset"
                className={s.divider({ className: classNames?.divider })}
              />
            ) : null}
            {group.headline ? (
              <Title
                size="small"
                component="h3"
                data-slot="navigation-drawer-headline"
                className={s.headline({ className: classNames?.headline })}
              >
                {group.headline}
              </Title>
            ) : null}
            <ul
              data-slot="navigation-drawer-list"
              className={s.list({ className: classNames?.list })}
            >
              {group.items.map((destination) => (
                <li key={destination.id}>
                  <Destination
                    recipe={recipe}
                    classNames={classNames}
                    item={destination}
                    variant={variant}
                    isActive={destination.id === activeKey}
                    onSelect={() => select(destination.id)}
                  />
                </li>
              ))}
            </ul>
          </React.Fragment>
        ))}
      </div>

      {footer ? (
        <div
          data-slot="navigation-drawer-footer"
          className={s.footer({ className: classNames?.footer })}
        >
          {footer}
        </div>
      ) : null}
    </nav>
  );

  if (variant !== "modal") return body;

  return (
    <ModalOverlay
      data-slot="navigation-drawer-overlay"
      isOpen={isOpen}
      isDismissable
      onOpenChange={(open) => {
        if (!open) onClose?.();
      }}
      className={s.scrim({ className: classNames?.scrim })}
    >
      <AriaModal
        ref={modalRef}
        data-slot="navigation-drawer-panel"
        className={s.panel({ className: classNames?.panel })}
      >
        {/* The dialog is what traps focus and returns it; the nav inside is
            still the navigation landmark. */}
        <AriaDialog aria-label={ariaLabel} className="h-full outline-hidden">
          {body}
        </AriaDialog>
      </AriaModal>
    </ModalOverlay>
  );
}

function Destination({
  recipe,
  classNames,
  item,
  variant,
  isActive,
  onSelect,
}: {
  recipe: NavigationDrawerRecipe;
  classNames?: PartClassNames;
  item: NavigationItem;
  variant: "standard" | "modal";
  isActive: boolean;
  onSelect: () => void;
}) {
  const s = recipe({ variant, selection: isActive ? "selected" : "unselected" });
  const Icon = (isActive && item.activeIcon) || item.icon;
  const name = destinationName(item);
  // The text the row shows for its badge: the count, or `badgeLabel` for a
  // `true` badge. A `true` badge without one is the small dot.
  const { shown, leaving } = useLeaving(hasBadge(item.badge) ? item : undefined);
  const badgeText =
    shown?.badge === true
      ? shown.badgeLabel
      : badgeAccessibleText(shown?.badge, undefined, BADGE_MAX);

  const content = (
    <>
      <span
        data-slot="state-layer"
        className={s.stateLayer({ className: classNames?.stateLayer })}
      />
      <Icon size={24} className={s.icon({ className: classNames?.icon })} />
      <Label
        component="span"
        size="large"
        data-slot="navigation-drawer-label"
        className={s.label({ className: classNames?.label })}
      >
        {item.label}
      </Label>
      {badgeText !== undefined ? (
        // Already in the name, after a comma: hidden here so it is not read
        // twice.
        <Label
          {...leaving}
          component="span"
          size="large"
          aria-hidden="true"
          data-slot="navigation-drawer-badge"
          className={s.trailing({ className: classNames?.trailing })}
        >
          {badgeText}
        </Label>
      ) : shown ? (
        <Badge {...leaving} value={true} color={shown.badgeColor} />
      ) : null}
    </>
  );

  const shared = {
    "data-slot": "navigation-drawer-item",
    "data-active": isActive || undefined,
    "aria-current": isActive ? ("page" as const) : undefined,
    "aria-label": name,
    onPress: onSelect,
    className: s.destination({ className: classNames?.destination }),
  };

  if (item.href !== undefined) {
    return (
      <AriaLink {...shared} href={item.href}>
        {content}
      </AriaLink>
    );
  }

  return <AriaButton {...shared}>{content}</AriaButton>;
}

export default NavigationDrawer;
