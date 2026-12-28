"use client";

import React from "react";
import {
  MenuTrigger,
  Menu as AriaMenu,
  type Placement,
  Popover,
  MenuItem as AriaMenuItem,
  Separator,
  type SeparatorProps,
  type Selection,
} from "react-aria-components";
import { CheckIcon } from "../icons";
import { popUpMotion } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import MenuItem, { type MenuItemProps } from "./MenuItem";

/**
 * Material's menu, as a recipe: its parts (`slots`), and no axis. It is the one
 * drawn where neither `MenuRecipeContext` nor `RecipesProvider` gives one; a
 * project's own is `extendMenuRecipe`. `ContextMenu` draws from it too, and an
 * item's look is `MenuItem`'s recipe.
 */
export const menuRecipe = tv({
  slots: {
    base: [
      "bg-surface-container-high rounded-shape-extra-small shadow-elevation-2 p-1 min-w-[112px] max-w-[280px] outline-hidden",
      popUpMotion,
    ],
    header: "border-b border-outline-variant px-3 pt-2 pb-3 mb-1 text-on-surface",
    // Menus spec: divider 1dp, 8dp above and below, as wide as the container
    // (the -mx-1 takes back the menu's own 4dp padding).
    divider: "-mx-1 my-2 h-px border-0 bg-outline-variant",
  },
});

/** The type of a menu's recipe: the kit's, or a project's extension of it. */
export type MenuRecipe = typeof menuRecipe;

/** What a project adds to a menu's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type MenuRecipeExtension = RecipeExtension<
  "base" | "header" | "divider",
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    menu: MenuRecipe;
  }
}

/**
 * A project's menu: a recipe (Material's unless another is given) with the
 * project's classes added to its parts. Given to `RecipesProvider` as `menu`,
 * every `Menu` and `ContextMenu` under it is drawn with it.
 *
 *   const menu = extendMenuRecipe({
 *     slots: {
 *       base: "rounded-none border border-outline shadow-none",
 *       divider: "bg-outline",
 *     },
 *   });
 *
 * It has no axis. `base` is the surface: a padding of its own changes the
 * divider's margins too, which take back Material's 4dp. An item's look is
 * `MenuItem`'s recipe (`menuItem`). A select's and a split button's menus are
 * their own. The menu unrolls from the edge that touches its trigger, and that
 * motion is the kit's.
 */
export function extendMenuRecipe(
  extension: MenuRecipeExtension,
  from: MenuRecipe = menuRecipe,
): MenuRecipe {
  return extendRecipe("Menu", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const MenuRecipeContext = React.createContext<MenuRecipe | null>(null);

/** The menu's recipe, drawn: what `Menu` and `ContextMenu` read it by. */
export const useMenu = () => useRecipe("menu", MenuRecipeContext, menuRecipe)();

export type MenuItemType = {
  id: string;
  label: string;
  onAction?: () => void;
  /** Navigate instead of acting: the item renders as a link (`<a>`). */
  href?: string;
  leadingIcon?: MenuItemProps["leadingIcon"];
  trailingIcon?: MenuItemProps["trailingIcon"];
  shortcut?: string;
  /** Unavailable for now: drawn at 38%, skipped by the arrow keys, never
   *  pressed. Keep such an item in the menu when it tells the user the action
   *  exists; leave it out when it never applies. */
  isDisabled?: boolean;
  type?: never;
};

/** A 1dp line between two groups of items. It takes an `id` like any entry,
 *  and is neither focused nor announced as an item. */
export type MenuDividerType = {
  id: string;
  type: "divider";
};

type MenuProps = {
  /** The rows, in order: items, and dividers between groups of them. */
  items: (MenuItemType | MenuDividerType)[];
  /** Makes the items choices instead of actions: `"single"` keeps one
   *  selected (announced as radio items, and choosing closes the menu),
   *  `"multiple"` any number (checkbox items, and the menu stays open until
   *  it is dismissed, as Material asks). A selected row takes the selected
   *  container and a trailing check. Left out, items are actions. */
  selectionMode?: "single" | "multiple";
  /** The selected items' ids, controlled. */
  selectedKeys?: Iterable<string>;
  /** The selected items' ids at first, uncontrolled. The menu keeps the
   *  selection itself from then on, closed or open. */
  defaultSelectedKeys?: Iterable<string>;
  onSelectionChange?: (keys: Selection) => void;
  /** Keeps a selection from being emptied: pressing the selected item of a
   *  single choice then leaves it selected. For a choice that always has a
   *  value, such as a page size or a sort order. */
  disallowEmptySelection?: boolean;
  triggerButton: React.ReactNode;
  placement?: Placement;
  /** The space between the trigger and the menu, in pixels. Left out, React
   *  Aria's default. */
  offset?: number;
  onOpenChange?: (isOpen: boolean) => void;
  /** Static content above the items — an account line, a title. Not focusable. */
  header?: React.ReactNode;
  /** Extra classes on the popover surface (e.g. a width). */
  className?: string;
  /** Classes for the named parts. */
  classNames?: { header?: string };
};

/** A menu's divider: React Aria's `Separator`, drawn with the recipe. `Menu`
 *  gives it the props its collection adds. */
function MenuDivider(props: SeparatorProps) {
  const s = useMenu();
  return <Separator data-slot="menu-divider" {...props} className={s.divider()} />;
}

/**
 * One entry of a menu, as a row or a divider: what `Menu` and `ContextMenu`
 * both draw inside React Aria's `Menu`. Not a component: a collection is
 * built from what its function returns.
 */
export function menuRow(
  item: MenuItemType | MenuDividerType,
  staysOpen: boolean,
) {
  return item.type === "divider" ? (
    <MenuDivider id={item.id} />
  ) : (
    <AriaMenuItem
      data-slot="menu-item"
      key={item.id}
      id={item.id}
      // The row's content is elements, and React Aria takes an item's text
      // from a string alone: without this a typed letter goes to no item.
      textValue={item.label}
      onAction={item.onAction}
      href={item.href}
      isDisabled={item.isDisabled}
      // Material: a multi-select menu stays open until the person dismisses
      // it. Left to itself, React Aria closes it on Enter.
      {...(staysOpen ? { shouldCloseOnSelect: false } : {})}
      // `group`: MenuItem's state layer reads this element's
      // `data-focus-visible` and `data-pressed`. Without it a row reached by
      // the arrow keys shows no focus at all.
      className="group outline-hidden"
    >
      {({ isDisabled, isSelected }) => (
        <MenuItem
          label={item.label}
          leadingIcon={item.leadingIcon}
          // The check is the second cue beside the container colour, as in
          // `SelectItem`.
          trailingIcon={
            isSelected ? <CheckIcon size={24} /> : item.trailingIcon
          }
          shortcut={item.shortcut}
          isDisabled={isDisabled}
          isSelected={isSelected}
        />
      )}
    </AriaMenuItem>
  );
}

/**
 * MD3 menu: a trigger and the popover list of `MenuItem`s it opens, on React
 * Aria `MenuTrigger`.
 *
 *   <Menu
 *     triggerButton={<IconButton aria-label="More" icon={MoreIcon} />}
 *     items={[
 *       { id: "edit", label: "Edit", onAction: edit },
 *       { id: "share", label: "Share", isDisabled: true },
 *       { id: "d1", type: "divider" },
 *       { id: "delete", label: "Delete", onAction: remove },
 *     ]}
 *   />
 *
 * `items` is data: an item is `id`, `label`, then `onAction` or `href`,
 * `leadingIcon`, `trailingIcon`, `shortcut`, `isDisabled`; a divider is
 * `{ id, type: "divider" }`. With `selectionMode` the items are choices
 * (`selectedKeys` / `defaultSelectedKeys`, `onSelectionChange`), as for a
 * sort order or a page size. `triggerButton` is any pressable kit component,
 * `header` static content above the items, `placement` and `offset` where
 * the popover sits, `className` extra classes on its surface.
 *
 * It unrolls from the edge that touches its trigger, on whichever side it was
 * placed, and rolls back up into it as it closes.
 *
 * Material describes no destructive item, and the kit draws none: confirm a
 * destructive action in a dialog.
 *
 * Deviation: Material lets a disabled item take focus. React Aria's menu
 * passes it, and so does this one.
 *
 * Its look is a recipe (`menuRecipe`), which `ContextMenu` shares: a project gives
 * its own classes to a part with `extendMenuRecipe` and `RecipesProvider`. The
 * surface, `base`, is `data-slot="menu-popover"` and takes `className`; `header`
 * (`menu-header`) is a key of `classNames`; `divider` is `menu-divider`. The list
 * in the surface is `data-slot="menu"`.
 *
 * Spec: https://m3.material.io/components/menus/{overview,specs,guidelines,accessibility}
 */
export function Menu(props: MenuProps) {
  const {
    items,
    triggerButton,
    placement = "bottom",
    offset,
    onOpenChange,
    header,
    className,
    classNames,
    selectionMode,
    selectedKeys,
    defaultSelectedKeys,
    onSelectionChange,
    disallowEmptySelection,
  } = props;
  const s = useMenu();
  // The list is unmounted while the menu is closed, so a selection React
  // Aria held inside it would be lost at every close. Uncontrolled, it is
  // held here.
  const [ownKeys, setOwnKeys] = React.useState<Selection>(
    () => new Set(defaultSelectedKeys ?? []),
  );

  // Each opening draws a new list. One asked for again while it leaves is
  // still on the page, `inert` has taken its focus, and only a list that
  // mounts takes the focus.
  const [opening, setOpening] = React.useState(0);

  return (
    <MenuTrigger
      onOpenChange={(isOpen) => {
        if (isOpen) setOpening((n) => n + 1);
        onOpenChange?.(isOpen);
      }}
    >
      {triggerButton}
      <Popover
        placement={placement}
        {...(offset !== undefined ? { offset } : {})}
        data-slot="menu-popover"
        className={s.base({ className })}
      >
        {({ isExiting }) => (
          // Still on the page as it leaves, the list must answer nothing: a
          // second Enter would run the item again.
          <div className="contents" inert={isExiting}>
            {header && (
              <div
                data-slot="menu-header"
                className={s.header({ className: classNames?.header })}
              >
                {header}
              </div>
            )}
            <AriaMenu
              key={opening}
              data-slot="menu"
              items={items}
              className="outline-hidden"
              {...(selectionMode
                ? {
                    selectionMode,
                    disallowEmptySelection,
                    selectedKeys: selectedKeys ?? ownKeys,
                    onSelectionChange: (keys: Selection) => {
                      setOwnKeys(keys);
                      onSelectionChange?.(keys);
                    },
                  }
                : {})}
            >
              {(item) => menuRow(item, selectionMode === "multiple")}
            </AriaMenu>
          </div>
        )}
      </Popover>
    </MenuTrigger>
  );
}

export { MenuItem };
export type { MenuItemProps, MenuProps };
