"use client";

import { createContext, type ReactNode } from "react";

import { Body, Label } from "../primitives/Typography";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import type { MenuItemProps } from "./MenuItem";

/**
 * The client part of `MenuItem.tsx`, which is the file to import from: a
 * recipe reaches a component through a React context, and `MenuItem.tsx`
 * stays server-safe for a page that passes it an icon component.
 */

/**
 * Material's menu item, as a recipe: its parts (`slots`) and what a selected
 * row is. It is the one drawn where neither `MenuItemRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendMenuItemRecipe`.
 */
export const menuItemRecipe = tv({
  slots: {
    base: "group w-full min-h-[48px] py-2 pl-3 pr-3 flex items-center relative overflow-hidden transition-colors motion-reduce:transition-none duration-short-4 cursor-pointer rounded-shape-extra-small",
    stateLayer: [
      "absolute inset-0 transition motion-reduce:transition-none pointer-events-none",
      "bg-on-surface opacity-0 group-hover:state-opacity-hover group-data-focus-visible:state-opacity-focus group-data-pressed:state-opacity-pressed group-data-dragging:state-opacity-dragged",
    ],
    content: "flex flex-col justify-center grow",
    label: "text-on-surface",
    supportingText: "text-on-surface-variant",
    shortcut: "text-on-surface-variant ml-auto",
    leadingIcon:
      "mr-3 flex items-center justify-center shrink-0 text-on-surface-variant",
    trailingIcon:
      "ml-3 flex items-center justify-center shrink-0 text-on-surface-variant",
  },
  // In this order, since a later axis wins.
  variants: {
    // Disabled: content at 38% of on-surface, and no state layer, since a
    // disabled row answers neither hover nor press.
    isDisabled: {
      true: {
        base: "text-on-surface/38 cursor-default",
        stateLayer: "hidden",
        label: "text-on-surface/38",
        supportingText: "text-on-surface/38",
        shortcut: "text-on-surface/38",
        leadingIcon: "text-on-surface/38",
        trailingIcon: "text-on-surface/38",
      },
      false: {},
    },
    // Baseline menu spec: selected container = surface-container-highest,
    // text stays on-surface; callers add a second cue (checkmark).
    selection: {
      unselected: {},
      selected: {
        base: "bg-surface-container-highest",
        stateLayer: "bg-on-surface",
      },
    },
  },
  defaultVariants: { isDisabled: false, selection: "unselected" },
});

/** The type of a menu item's recipe: Material's, or a project's extension of it. */
export type MenuItemRecipe = typeof menuItemRecipe;

/** What a project adds to a menu item's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type MenuItemRecipeExtension = RecipeExtension<
  | "base"
  | "stateLayer"
  | "content"
  | "label"
  | "supportingText"
  | "shortcut"
  | "leadingIcon"
  | "trailingIcon",
  { selection: "unselected" | "selected" },
  { isDisabled?: boolean },
  // The row says which it is: there is no default to change.
  Record<never, never>
>;

declare module "../recipes-provider" {
  interface Recipes {
    menuItem: MenuItemRecipe;
  }
}

/**
 * A project's menu item: a recipe (Material's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `menuItem`, every row under it is drawn with it,
 * those of `Menu`, `ContextMenu`, `Select` and `PhoneField` included.
 *
 *   const menuItem = extendMenuItemRecipe({
 *     slots: { base: "rounded-none", stateLayer: "group-hover:opacity-0" },
 *     variants: {
 *       selection: { selected: { base: "bg-tertiary-container", label: "text-on-tertiary-container" } },
 *     },
 *   });
 *
 * `selection` is `unselected` or `selected`; a `selected` of the project's
 * says every part's colour, and one it leaves out is the plain row's. A state's
 * effect is left out by the class that undoes it on the part `stateLayer`,
 * read from the item around the row as `group-hover:`,
 * `group-data-focus-visible:` and `group-data-pressed:`. The keyboard's place
 * in a menu shows as that focus layer alone: leave it in, or draw another. A
 * rule may name `isDisabled`.
 */
export function extendMenuItemRecipe(
  extension: MenuItemRecipeExtension,
  from: MenuItemRecipe = menuItemRecipe,
): MenuItemRecipe {
  return extendRecipe("MenuItem", from, extension);
}

/** A recipe for the menu rows under it alone. It wins over `RecipesProvider`,
    the usual way; empty where none is given. */
export const MenuItemRecipeContext = createContext<MenuItemRecipe | null>(null);

type MenuItemViewProps = Omit<MenuItemProps, "leadingIcon" | "trailingIcon"> & {
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
};

/** `MenuItem`, drawn: its icons are already elements. */
export function MenuItemView({
  label,
  supportingText,
  shortcut,
  leadingIcon,
  trailingIcon,
  isDisabled,
  isSelected,
  className,
  classNames,
}: MenuItemViewProps) {
  const recipe = useRecipe("menuItem", MenuItemRecipeContext, menuItemRecipe);
  const s = recipe({ isDisabled, selection: isSelected ? "selected" : "unselected" });

  return (
    <div data-slot="menu-item-content" className={s.base({ className })}>
      <div
        data-slot="state-layer"
        className={s.stateLayer({ className: classNames?.stateLayer })}
      />
      <div className="relative flex w-full items-center">
        {leadingIcon && (
          <div
            data-slot="menu-item-leading-icon"
            className={s.leadingIcon({ className: classNames?.leadingIcon })}
          >
            {leadingIcon}
          </div>
        )}
        <div
          data-slot="menu-item-text"
          className={s.content({ className: classNames?.content })}
        >
          <Label
            data-slot="menu-item-label"
            className={s.label({ className: classNames?.label })}
            component="div"
            size="large"
          >
            {label}
          </Label>
          {/* A space between the two lines, which the flex column does not
              draw: a `Select` shows its chosen row as its trigger's text, and
              without it that text runs "NeverAnyone with…", which the
              trigger's name ("Never Anyone with…") does not contain. */}
          {supportingText && " "}
          {supportingText && (
            <Body
              data-slot="menu-item-supporting-text"
              className={s.supportingText({ className: classNames?.supportingText })}
              component="div"
            >
              {supportingText}
            </Body>
          )}
        </div>
        {shortcut && (
          <Label
            data-slot="menu-item-shortcut"
            className={s.shortcut({ className: classNames?.shortcut })}
            component="div"
            size="large"
          >
            {shortcut}
          </Label>
        )}
        {trailingIcon && (
          <div
            data-slot="menu-item-trailing-icon"
            className={s.trailingIcon({ className: classNames?.trailingIcon })}
          >
            {trailingIcon}
          </div>
        )}
      </div>
    </div>
  );
}
