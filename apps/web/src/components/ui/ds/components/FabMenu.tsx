"use client";

import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { fabMenuMotion, pressArea, pressMotion, useLeaving } from "../motion";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { focusRing, tv } from "../utils";
import { type IconComponent, XIcon } from "../icons";

/**
 * Material's FAB menu, as a recipe: its parts (`slots`), and on each axis
 * (`color`, `size`, `shape`, `motion`, `press`) the values Material names. It
 * is the one drawn where neither `FabMenuRecipeContext` nor `RecipesProvider`
 * gives one; a project's own is `extendFabMenuRecipe`.
 */
export const fabMenuRecipe = tv({
  slots: {
    // DOM order is the focus order Material gives (the FAB, then the items
    // from the top); the column is reversed so the items stand above it. They
    // come out from behind it: it is drawn over them, in a layer of their own.
    base: "relative isolate inline-flex flex-col-reverse items-end gap-2",
    fab: [
      focusRing(),
      "group/fab relative z-1 inline-flex shrink-0 items-center justify-center shadow-elevation-3 hover:shadow-elevation-4",
      pressArea.box,
    ],
    fabStateLayer: [
      // `corner-shape` is not inherited as a radius is: the layer takes it too.
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] pointer-events-none opacity-0 transition-opacity motion-reduce:transition-none",
      "group-hover/fab:state-opacity-hover group-data-focus-visible/fab:state-opacity-focus group-data-pressed/fab:state-opacity-pressed",
    ],
    // Both icons in one cell: one shows closed, the other open.
    fabIcons: "relative grid shrink-0 place-items-center",
    fabIcon: "col-start-1 row-start-1 inline-flex",
    closeIcon: "col-start-1 row-start-1 inline-flex",
    list: "flex flex-col items-end gap-1",
    // An item's place, which keeps still as the item moves. A flex box, or
    // the button would stand on a line of text and move by a few pixels.
    row: "group/fab-menu-row relative flex",
    // What a project draws between an item and the FAB. Material draws
    // nothing there, and a part with no class is not in the page.
    connector: "",
    item: [
      focusRing(),
      "group/item relative inline-flex h-14 items-center gap-2 px-6 shadow-none",
      "text-title-medium font-title-medium",
      "hover:shadow-elevation-4 data-focus-visible:shadow-elevation-3 data-pressed:shadow-elevation-3",
      pressArea.box,
    ],
    itemStateLayer: [
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] pointer-events-none opacity-0 transition-opacity motion-reduce:transition-none",
      "group-hover/item:state-opacity-hover group-data-focus-visible/item:state-opacity-focus group-data-pressed/item:state-opacity-pressed",
    ],
    icon: "relative inline-flex shrink-0",
    label: "relative whitespace-nowrap",
  },
  variants: {
    color: {
      primary: {
        fab: "bg-primary text-on-primary",
        fabStateLayer: "bg-on-primary",
        item: "bg-primary-container text-on-primary-container",
        itemStateLayer: "bg-on-primary-container",
      },
      secondary: {
        fab: "bg-secondary text-on-secondary",
        fabStateLayer: "bg-on-secondary",
        item: "bg-secondary-container text-on-secondary-container",
        itemStateLayer: "bg-on-secondary-container",
      },
      tertiary: {
        fab: "bg-tertiary text-on-tertiary",
        fabStateLayer: "bg-on-tertiary",
        item: "bg-tertiary-container text-on-tertiary-container",
        itemStateLayer: "bg-on-tertiary-container",
      },
    },
    // The FAB it opens from, the prop `fabSize`; open, it is the 56dp close
    // button (the rules below).
    size: {
      small: { fab: "w-10 h-10" },
      medium: { fab: "w-14 h-14" },
      large: { fab: "w-24 h-24" },
    },
    // The corners, whole. The FAB's come from a measure that its size sets,
    // and that the open menu sets again.
    shape: {
      round: { fab: "rounded-(--fab-menu-corner)", item: "rounded-shape-full" },
    },
    // How it opens and closes. `none` is at once: its list is not drawn while
    // it leaves, or the fade of an item's press would keep it on the page.
    motion: {
      grow: {
        fab: fabMenuMotion.fab,
        fabIcon: fabMenuMotion.icon,
        closeIcon: fabMenuMotion.icon,
        item: fabMenuMotion.item,
      },
      none: {
        fab: fabMenuMotion.still,
        item: fabMenuMotion.still,
        list: "data-exiting:hidden",
      },
    },
    // What a press does to the FAB and to an item: the kit's 97 %, with the
    // growth of the `::before` that keeps the press under the pointer
    // (`motion.ts`, `pressArea`), or nothing.
    press: {
      dip: {
        fab: `${pressMotion.dip} ${pressArea.target}`,
        item: `${pressMotion.dip} ${pressArea.target}`,
      },
      none: {},
    },
    // Named by rules alone. A menu that is closing is `closed`.
    state: { open: {}, closed: {} },
    // Whether the items play their entrance: not in a menu that is open from
    // the start.
    enters: { true: {}, false: {} },
  },
  // In this order, since a later rule wins: a size's corner, then the open
  // menu's.
  compoundVariants: [
    // `md.comp.fab.*.container.shape`. Rules, so that a project's own size
    // does not lose its corner.
    { size: "small", class: { fab: "[--fab-menu-corner:var(--md-sys-shape-corner-medium)]" } },
    { size: "medium", class: { fab: "[--fab-menu-corner:var(--md-sys-shape-corner-large)]" } },
    { size: "large", class: { fab: "[--fab-menu-corner:var(--md-sys-shape-corner-extra-large)]" } },
    // Round: half of 56dp rather than `full` itself, whose 9999px would spend
    // the change where nothing is seen of it. A theme's smaller `full` holds.
    {
      state: "open",
      class: {
        fab: "w-14 h-14 [--fab-menu-corner:min(var(--md-sys-shape-corner-full),1.75rem)]",
        fabIcon: "opacity-0",
      },
    },
    { state: "closed", class: { closeIcon: "opacity-0" } },
    // Where an item comes from, once there is something to come from.
    { motion: "grow", enters: true, class: { item: fabMenuMotion.itemStart } },
  ],
  defaultVariants: {
    color: "primary",
    size: "medium",
    shape: "round",
    motion: "grow",
    press: "dip",
    state: "closed",
    enters: false,
  },
});

/** The type of a FAB menu recipe: Material's, or a project's extension of it. */
export type FabMenuRecipe = typeof fabMenuRecipe;

/**
 * The names `color` takes: Material's three colour sets. A project that adds
 * one to its recipe adds its name here (`extendFabMenuRecipe` shows how).
 */
export interface FabMenuColors {
  primary: true;
  secondary: true;
  tertiary: true;
}

type FabMenuColor = keyof FabMenuColors;
type FabMenuSize = "small" | "medium" | "large";
type FabMenuState = "open" | "closed";

/** What a project adds to a FAB menu's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type FabMenuRecipeExtension = RecipeExtension<
  | "base"
  | "fab"
  | "fabStateLayer"
  | "fabIcons"
  | "fabIcon"
  | "closeIcon"
  | "list"
  | "row"
  | "connector"
  | "item"
  | "itemStateLayer"
  | "icon"
  | "label",
  {
    color: FabMenuColor;
    size: FabMenuSize;
    shape: "round";
    motion: "grow" | "none";
    press: "dip" | "none";
  },
  { state?: FabMenuState | FabMenuState[]; enters?: boolean }
>;

declare module "../recipes-provider" {
  interface Recipes {
    fabMenu: FabMenuRecipe;
  }
}

/**
 * A project's FAB menu: a recipe (Material's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `fabMenu`, with the project's other recipes, every
 * FAB menu under it is drawn with it.
 *
 *   const fabMenu = extendFabMenuRecipe({
 *     slots: {
 *       list: "pe-10",
 *       connector:
 *         "absolute start-full top-1/2 w-3 h-[calc(1.75rem+var(--fab-menu-index)*3.75rem+0.5rem)] border-t border-e border-outline",
 *     },
 *     variants: {
 *       shape: {
 *         round: {
 *           fab: "rounded-none rounded-tr-[16px] [corner-shape:bevel]",
 *           item: "rounded-none rounded-tr-[12px] [corner-shape:bevel]",
 *         },
 *       },
 *     },
 *     compoundVariants: [
 *       {
 *         state: "open",
 *         class: { fab: "rounded-tr-[0px] bg-tertiary text-on-tertiary", fabStateLayer: "bg-on-tertiary" },
 *       },
 *     ],
 *   });
 *
 * **States.** A rule may name `state`, `open` or `closed`, for what the FAB
 * and the other parts are in each. A menu that is closing is `closed`: its
 * items and connectors, still on the page, carry `data-exiting`. Open, the FAB
 * is 56dp whatever its size, unless a `state: "open"` rule of the project's
 * gives another width and height. A replaced `round` holds in both states.
 *
 * **An item's place.** Each row gives its item and its connector
 * `--fab-menu-index`, the number of items between it and the FAB (0 for the
 * nearest), and `--fab-menu-rank`, the same from 0 to 1 for the furthest:
 * the first for a length, the second for a delay that does not grow with the
 * number of items.
 *
 * **`connector`** is drawn once an item, beside it in its row, and only where
 * it has a class. It takes no pointer and is hidden from a screen reader. The
 * row keeps still, so a line does not follow an item that slides. The items
 * and connectors stay until the last transition among them has ended: to stay
 * drawn until its item has left, a connector waits, under
 * `motion-safe:data-exiting:`, for the item's delay and duration.
 *
 * **Motion.** `defaultVariants: { motion: "none" }` opens and closes at once.
 * For another curve alone, set the bounce's token on the root:
 * `slots: { base: "[--md-sys-motion-easing-expressive-fast-spatial:cubic-bezier(…)]" }`.
 * A `grow` of the project's is the whole transition of each part, the
 * shadow's and the dip's included, and takes with it the kit's rule for where
 * an item comes from: a rule on `enters: true` says it again
 * (`motion-safe:starting:opacity-0`). Keep a delay and its duration at 350 ms
 * together, and everything still under reduced motion.
 *
 * A colour of the project's own is said to TypeScript once, where the project
 * keeps its types:
 *
 *   declare module "@/components/ui/ds/components/FabMenu" {
 *     interface FabMenuColors { ink: true }
 *   }
 *
 * A size of the project's own keeps the size's corner (`--fab-menu-corner`),
 * which is a rule of the recipe. The icons' sizes are not the recipe's.
 */
export function extendFabMenuRecipe(
  extension: FabMenuRecipeExtension,
  from: FabMenuRecipe = fabMenuRecipe,
): FabMenuRecipe {
  return extendRecipe("FabMenu", from, extension);
}

/** A recipe for the FAB menus under it alone. It wins over `RecipesProvider`,
    wherever each one sits; empty where none is given. */
export const FabMenuRecipeContext = React.createContext<FabMenuRecipe | null>(null);

/** The FAB's icon by size; the close button's is 20dp. */
const fabIconSizes: Record<FabMenuSize, number> = { small: 24, medium: 24, large: 36 };

export type FabMenuItem = {
  id: string;
  label: string;
  icon?: IconComponent;
  onAction?: () => void;
};

export type FabMenuProps = {
  /** The FAB's name, describing the menu it opens ("Create"). */
  "aria-label": string;
  /** The FAB's icon; open, it is a close icon. */
  icon: IconComponent;
  /** Two to six related actions, each with a label (Material). */
  items: FabMenuItem[];
  /** Material's three colour sets, or one the project named in its recipe;
   *  match the FAB's colour style. Left out, it is the recipe's default:
   *  `primary` in Material's. */
  color?: FabMenuColor;
  /** The size of the FAB it opens from. Left out, it is the recipe's default:
   *  `medium` (56dp) in Material's. */
  fabSize?: FabMenuSize;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  className?: string;
  /** Classes for the named parts. */
  classNames?: {
    fab?: string;
    fabStateLayer?: string;
    fabIcons?: string;
    fabIcon?: string;
    closeIcon?: string;
    list?: string;
    row?: string;
    /** Drawn, once an item, only where it or the recipe has a class. */
    connector?: string;
    item?: string;
    itemStateLayer?: string;
    icon?: string;
    label?: string;
  };
};

/**
 * MD3 FAB menu: a FAB that opens two to six related actions above it, and
 * turns into their close button.
 *
 * Built as a disclosure of buttons, as Material's accessibility page
 * describes it: the FAB is a React Aria `Button` with `aria-expanded` and
 * `aria-controls`, named for the menu it opens. Opening keeps focus on it
 * ("initial focus remains on the close button, which takes the place of the
 * original FAB"); Tab then moves through the items from the top, each a
 * button named by its label. Space or Enter activates the focused button: an
 * item fires its action and closes the menu, focus going back to the FAB.
 *
 * The FAB turns into the close button in size, corners and icon, and back. The
 * items come out from behind it one after another, the nearest first, and
 * leave the same way. It all ends within 350 ms; positions, sizes and corners
 * bounce, colour and opacity do not. A closed menu's items stay on the page
 * until they have left, inert and marked `data-exiting`, while the state, the
 * focus and `onOpenChange` do not wait. A menu open from the start does not
 * play.
 *
 * Specs (`md.comp.fab.*`): closed, the FAB has Material's corners, `medium`,
 * `large` or `extra-large` by its size. The kit's plain FAB
 * (`Button variant="fab"`) is still round.
 *
 * Specs (`md.comp.fab-menu.*`): the close button is 56dp round at elevation
 * 3 (4 hovered), its icon 20dp, 8dp above it the items, 4dp apart. Each item
 * is 56dp tall, round, hugging its label: 24dp side padding, a 24dp icon,
 * 8dp to a `title-medium` label, no elevation (4 hovered, 3 focused and
 * pressed). `color`: the close button is `<color>` on `on-<color>`, the items
 * `<color>-container` on `on-<color>-container`. Place the menu at the
 * window's trailing edge (`fixed bottom-4 end-4`): it grows upwards.
 *
 * The look is a recipe (`fabMenuRecipe`), which a project extends
 * (`extendFabMenuRecipe`): the shape, the colours, the motion, the press, and
 * a part drawn between each item and the FAB.
 *
 * The root is `data-slot="fab-menu"` with `data-color` and `data-state`
 * (`open`, `closed`), and takes `className`. Parts, each with its `data-slot`
 * and its key in `classNames`: `fab` (`fab-menu-fab`), `fabIcons`
 * (`fab-menu-fab-icons`), `fabIcon` (`fab-menu-fab-icon`), `closeIcon`
 * (`fab-menu-close-icon`), `list` (`fab-menu-list`), `row` (`fab-menu-row`,
 * around each item), `connector` (`fab-menu-connector`), `item`
 * (`fab-menu-item`), `icon` (`fab-menu-icon`), `label` (`fab-menu-label`),
 * and `fabStateLayer` and `itemStateLayer` (`state-layer`).
 *
 * Deviations, by name:
 * - **Escape** closes the menu and returns focus to the FAB; a press outside
 *   it closes it too. The kit's additions: Material's page lists Tab, Space
 *   and Enter.
 * - **Web menu.** Material's web guidance opens a menu component from the
 *   FAB on large windows; this is the FAB menu itself, at every width (use
 *   `Menu` with a FAB trigger where a page wants the other).
 * - **Motion.** An item slides up by its own height and fades; Material's
 *   items also widen as they appear. The FAB and the items dip to 97 % while
 *   pressed (`DESIGN.md`, "Motion").
 * - **Scrolling.** Items that do not fit are not scrolled behind the close
 *   button: keep to six.
 * - **Close button anchor.** A small or large FAB's close button takes its
 *   bottom trailing corner, not its top one.
 *
 * Spec: https://m3.material.io/components/fab-menu/{overview,specs,guidelines,accessibility}
 */
export function FabMenu(props: FabMenuProps) {
  const {
    icon: Icon,
    items,
    color: colorProp,
    fabSize,
    isOpen: isOpenProp,
    defaultOpen = false,
    onOpenChange,
    className,
    classNames,
  } = props;
  const [ownOpen, setOwnOpen] = React.useState(defaultOpen);
  const isOpen = isOpenProp ?? ownOpen;
  const setOpen = React.useCallback(
    (open: boolean) => {
      setOwnOpen(open);
      onOpenChange?.(open);
    },
    [onOpenChange],
  );
  const listId = React.useId();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const fabRef = React.useRef<HTMLButtonElement>(null);

  // A press outside the open menu closes it.
  React.useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen, setOpen]);

  const close = () => {
    setOpen(false);
    fabRef.current?.focus();
  };

  // The items stay until the last of them has left.
  const { shown, leaving } = useLeaving<FabMenuItem[], HTMLDivElement>(
    isOpen ? items : undefined,
    { subtree: true },
  );
  // A menu that is open from the start does not play its entrance.
  const [hasBeenClosed, setHasBeenClosed] = React.useState(!isOpen);
  if (!isOpen && !hasBeenClosed) setHasBeenClosed(true);

  // No axis is defaulted here: what the menu leaves out is the recipe's.
  const recipe = useRecipe("fabMenu", FabMenuRecipeContext, fabMenuRecipe);
  const defaults = configOf(recipe).defaultVariants as {
    color: FabMenuColor;
    size: FabMenuSize;
  };
  const color = colorProp ?? defaults.color;
  const size = fabSize ?? defaults.size;
  sayUnknownNames("FabMenu", recipe, { color, size });
  const s = recipe({
    color,
    size,
    state: isOpen ? "open" : "closed",
    enters: hasBeenClosed,
  } as Parameters<FabMenuRecipe>[0]);
  const hasConnector = s.connector({ className: classNames?.connector }) !== "";

  return (
    <div
      ref={rootRef}
      data-slot="fab-menu"
      data-color={color}
      data-state={isOpen ? "open" : "closed"}
      className={s.base({ className })}
      onKeyDown={(event) => {
        if (isOpen && event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}
    >
      <AriaButton
        ref={fabRef}
        data-slot="fab-menu-fab"
        aria-label={props["aria-label"]}
        aria-expanded={isOpen}
        aria-controls={listId}
        onPress={() => setOpen(!isOpen)}
        className={s.fab({ className: classNames?.fab })}
      >
        <span
          data-slot="state-layer"
          className={s.fabStateLayer({ className: classNames?.fabStateLayer })}
        />
        <span
          data-slot="fab-menu-fab-icons"
          className={s.fabIcons({ className: classNames?.fabIcons })}
        >
          <span
            data-slot="fab-menu-fab-icon"
            className={s.fabIcon({ className: classNames?.fabIcon })}
          >
            <Icon size={fabIconSizes[size]} />
          </span>
          <span
            data-slot="fab-menu-close-icon"
            className={s.closeIcon({ className: classNames?.closeIcon })}
          >
            <XIcon size={20} />
          </span>
        </span>
      </AriaButton>
      <div
        {...leaving}
        id={listId}
        role="group"
        aria-label={props["aria-label"]}
        data-slot="fab-menu-list"
        hidden={!shown}
        // Leaving, they take no press and no focus.
        inert={!isOpen}
        className={s.list({ className: classNames?.list })}
      >
        {shown?.map(({ id, label, icon: ItemIcon, onAction }, index) => (
          <div
            key={id}
            data-slot="fab-menu-row"
            style={
              {
                // How many items are between this one and the FAB, and the
                // same from 0, nearest it, to 1, furthest from it.
                "--fab-menu-index": shown.length - 1 - index,
                "--fab-menu-rank":
                  (shown.length - 1 - index) / Math.max(shown.length - 1, 1),
              } as React.CSSProperties
            }
            className={s.row({ className: classNames?.row })}
          >
            {hasConnector && (
              <span
                aria-hidden
                data-slot="fab-menu-connector"
                data-exiting={leaving["data-exiting"]}
                className={s.connector({
                  className: [classNames?.connector, "pointer-events-none"],
                })}
              />
            )}
            <AriaButton
              data-slot="fab-menu-item"
              data-exiting={leaving["data-exiting"]}
              onPress={() => {
                onAction?.();
                close();
              }}
              className={s.item({ className: classNames?.item })}
            >
              <span
                data-slot="state-layer"
                className={s.itemStateLayer({ className: classNames?.itemStateLayer })}
              />
              {ItemIcon && (
                <span
                  data-slot="fab-menu-icon"
                  className={s.icon({ className: classNames?.icon })}
                >
                  <ItemIcon size={24} />
                </span>
              )}
              <span
                data-slot="fab-menu-label"
                className={s.label({ className: classNames?.label })}
              >
                {label}
              </span>
            </AriaButton>
          </div>
        ))}
      </div>
    </div>
  );
}

export default FabMenu;
