"use client";

import { createContext, type ReactNode } from "react";
import {
  Toolbar as AriaToolbar,
  type ToolbarProps as AriaToolbarProps,
} from "react-aria-components";

import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { tv } from "../utils";

/**
 * Material's toolbar, as a recipe: its parts (`slots`) and the values of `color`.
 * It is the one drawn where neither `ToolbarRecipeContext` nor `RecipesProvider`
 * gives one; a project's own is `extendToolbarRecipe`.
 *
 * Where it stands (`variant`, `orientation`) is not its look: only a rule names
 * it.
 */
export const toolbarRecipe = tv({
  slots: {
    base: "flex items-center",
    group: "inline-flex items-center gap-2",
    fab: [
      // `…floating.fab.{standard,vibrant}.container.color`, `…container.shape`
      // (large) and `…container.elevation` (level 1), over the kit's FAB.
      "contents",
      "[&_[data-slot=button]]:rounded-shape-large [&_[data-slot=button]]:shadow-elevation-1 [&_[data-slot=button]:hover]:shadow-elevation-2",
    ],
  },
  variants: {
    variant: {
      docked: {
        // `…docked.container.{height,leading-space,trailing-space,min-spacing,
        // max-spacing}`, square.
        base: "h-16 w-full justify-evenly gap-1 px-4 min-[600px]:justify-center min-[600px]:gap-8",
      },
      floating: {
        // `…floating.container.{height,shape,elevation,leading-space,
        // between-space}`.
        base: "inline-flex gap-1 rounded-shape-full shadow-elevation-3",
      },
    },
    orientation: {
      horizontal: {},
      vertical: { base: "flex-col", group: "flex-col" },
    },
    color: {
      standard: {
        base: [
          "bg-surface-container text-on-surface-variant",
          // A selected standard toggle: `…standard.selected.button.container
          // .color` and `…selected.icon.color`, and its state layer.
          "[&_[data-slot=icon-button][data-variant=standard][data-selected]:not([data-disabled])]:bg-secondary-container",
          "[&_[data-slot=icon-button][data-variant=standard][data-selected]:not([data-disabled])_[data-slot=icon-button-icon]]:text-on-secondary-container",
          "[&_[data-slot=icon-button][data-variant=standard][data-selected]_[data-slot=state-layer]]:bg-on-secondary-container",
        ],
        fab: "[&_[data-slot=button]]:bg-secondary-container [&_[data-slot=button]]:text-on-secondary-container [&_[data-slot=button]_*]:text-on-secondary-container [&_[data-slot=button]_[data-slot=state-layer]]:bg-on-secondary-container",
      },
      vibrant: {
        base: [
          "bg-primary-container text-on-primary-container",
          // `…vibrant.icon.color` and its hover, focus and pressed layer.
          "[&_[data-slot=icon-button][data-variant=standard]:not([data-disabled])_[data-slot=icon-button-icon]]:text-on-primary-container",
          "[&_[data-slot=icon-button][data-variant=standard]_[data-slot=state-layer]]:bg-on-primary-container",
          // `…vibrant.selected.button.container.color`, `…selected.icon.color`.
          "[&_[data-slot=icon-button][data-variant=standard][data-selected]:not([data-disabled])]:bg-surface-container",
          "[&_[data-slot=icon-button][data-variant=standard][data-selected]:not([data-disabled])_[data-slot=icon-button-icon]]:text-on-surface",
          "[&_[data-slot=icon-button][data-variant=standard][data-selected]_[data-slot=state-layer]]:bg-on-surface",
          // `…vibrant.label-text.color` on a text button.
          "[&_[data-slot=button][data-variant=text]:not([data-disabled])]:text-on-primary-container [&_[data-slot=button][data-variant=text]:not([data-disabled])_*]:text-on-primary-container",
          "[&_[data-slot=button][data-variant=text]_[data-slot=state-layer]]:bg-on-primary-container",
        ],
        fab: "[&_[data-slot=button]]:bg-tertiary-container [&_[data-slot=button]]:text-on-tertiary-container [&_[data-slot=button]_*]:text-on-tertiary-container [&_[data-slot=button]_[data-slot=state-layer]]:bg-on-tertiary-container",
      },
    },
  },
  compoundVariants: [
    { variant: "floating", orientation: "horizontal", class: { base: "h-16 px-2" } },
    // `…floating.vertical.container.width`.
    { variant: "floating", orientation: "vertical", class: { base: "w-16 py-2" } },
  ],
  defaultVariants: {
    variant: "docked",
    orientation: "horizontal",
    color: "standard",
  },
});

/** The type of a toolbar's recipe: the kit's, or a project's extension of it. */
export type ToolbarRecipe = typeof toolbarRecipe;

/** The names `color` takes: Material's two. A project that adds one to its recipe
 *  adds its name here (`extendToolbarRecipe` shows how). */
export interface ToolbarColors {
  standard: true;
  vibrant: true;
}

type ToolbarColor = keyof ToolbarColors;

/** What a project adds to a toolbar's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type ToolbarRecipeExtension = RecipeExtension<
  "base" | "group" | "fab",
  { color: ToolbarColor },
  { variant?: "docked" | "floating"; orientation?: "horizontal" | "vertical" }
>;

declare module "../recipes-provider" {
  interface Recipes {
    toolbar: ToolbarRecipe;
  }
}

/**
 * A project's toolbar: a recipe (Material's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `toolbar`, every toolbar under it is drawn with it.
 *
 *   const toolbar = extendToolbarRecipe({
 *     variants: {
 *       color: {
 *         quiet: {
 *           base: "bg-surface text-on-surface [&_[data-slot=icon-button-icon]]:text-on-surface",
 *           fab: "[&_[data-slot=button]]:bg-surface [&_[data-slot=button]_*]:text-on-surface",
 *         },
 *       },
 *     },
 *     compoundVariants: [
 *       { variant: "floating", class: { base: "rounded-shape-small", fab: "[&_[data-slot=button]]:rounded-shape-small" } },
 *     ],
 *     defaultVariants: { color: "quiet" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Toolbar" {
 *     interface ToolbarColors { quiet: true }
 *   }
 *
 * A colour says the bar's, and paints it onto the kit's controls in it by their
 * slots, as Material's two do: one that says nothing of them leaves each its own.
 *
 * A rule may name `variant` (`docked`, `floating`) and `orientation`. **A
 * floating toolbar's corners are changed by a rule on `variant: "floating"`**,
 * which comes after Material's and wins, and so is its elevation.
 */
export function extendToolbarRecipe(
  extension: ToolbarRecipeExtension,
  from: ToolbarRecipe = toolbarRecipe,
): ToolbarRecipe {
  return extendRecipe("Toolbar", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const ToolbarRecipeContext = createContext<ToolbarRecipe | null>(null);

export type ToolbarProps = AriaToolbarProps & {
  /** `docked` spans the bottom of the window; `floating` floats over it. */
  variant?: "docked" | "floating";
  /** `standard` for low emphasis, `vibrant` to draw attention, or a name the
      project gave its recipe. Left out, it is the recipe's default: `standard`
      in Material's. */
  color?: ToolbarColor;
  /** A floating toolbar's FAB, set 8dp after it: the kit's `Button
      variant="fab"`. */
  fab?: ReactNode;
  /** Classes for the named parts, drawn where there is a `fab`. */
  classNames?: { group?: string; fab?: string };
};

/**
 * Material 3 toolbar: a row (or a column) of the actions that belong to the
 * current page, docked to the bottom of the window or floating over the
 * content, optionally beside a FAB.
 *
 *   <Toolbar aria-label="Message">                       docked, standard
 *     <IconButton variant="standard" icon={Archive} aria-label="Archive" />
 *     …
 *   </Toolbar>
 *   <Toolbar variant="floating" color="vibrant"          floating, vibrant,
 *            fab={<Button variant="fab" icon={Plus} aria-label="New" />}>  FAB
 *     …
 *   </Toolbar>
 *
 * Spec: https://m3.material.io/components/toolbars/overview · .../specs ·
 * .../guidelines · .../accessibility
 *
 * **The two variants** (`md.comp.toolbar.{docked,floating}.*`):
 *
 * - **docked** (default) spans its container's width, 64dp high, square, on
 *   `surface-container`, with 16dp at each end. Its items are spaced evenly
 *   in a compact window and centred, 32dp apart, from a medium one (600dp)
 *   up, as the adaptive guidelines show. It replaces the baseline bottom app
 *   bar, which Material no longer recommends and the kit does not ship.
 * - **floating** is only as wide as its items, 64dp high (64dp wide when
 *   `orientation="vertical"`), fully rounded at elevation 3, with 8dp at
 *   each end and 4dp between items. Keep it 16dp from the window's edge
 *   (24dp when vertical); the margin is the layout's, not the toolbar's.
 *
 * **The two colours** (`color`): `standard` is `surface-container` with
 * `on-surface-variant` icons and a selected toggle on `secondary-container`;
 * `vibrant` is `primary-container` with `on-primary-container` icons and a
 * selected toggle on `surface-container` / `on-surface`. The toolbar paints
 * them onto the kit's own children by their slots: a `standard` `IconButton`
 * (its icon, its state layer, its selected container) and a `text` `Button`
 * (its label), so a child needs no colour props. Filled and tonal buttons
 * keep their own colours, which is how the guidelines emphasise one action.
 * A disabled child keeps the kit's `on-surface` at 38 %.
 *
 * **`fab`** sets a FAB 8dp after a floating toolbar
 * (`md.comp.toolbar.floating.fab.*`): pass the kit's `Button variant="fab"`,
 * and the toolbar draws it at Material's toolbar FAB, `secondary-container`
 * beside a standard toolbar and `tertiary-container` beside a vibrant one,
 * with large corners at elevation 1. It is outside the `toolbar` role, a tab
 * stop of its own.
 *
 * **Behaviour** is React Aria's `Toolbar`: the `toolbar` role (the
 * accessibility page's "on web, use the toolbar role"), `aria-orientation`,
 * and the arrow keys between its controls (Up and Down when vertical). Give
 * it an `aria-label` when a page has more than one.
 *
 * Deviations:
 * - **Tab.** Material's keyboard table reads "Tab or Arrows" between the
 *   controls. React Aria's toolbar is the WAI-ARIA toolbar: the arrows move
 *   between its controls and Tab leaves it, so the toolbar is one stop in the
 *   tab order, and Tab comes back to the control last focused.
 * - **Scrolling.** Hiding or collapsing on scroll needs a scroll container
 *   the kit does not own, as with `TopAppBar`.
 *
 * Its look is a recipe (`toolbarRecipe`): a project adds a colour of its own, or
 * changes the default, with `extendToolbarRecipe` and `RecipesProvider`. The root
 * is `data-slot="toolbar"` with `data-variant` and `data-color`, and takes
 * `className`. Its other parts, each with its `data-slot` and its key in
 * `classNames`, are there with a `fab`: `group` (`toolbar-group`), around both,
 * and `fab` (`toolbar-fab`).
 */
export function Toolbar({
  variant = "docked",
  color: colorProp,
  orientation = "horizontal",
  fab,
  className,
  classNames,
  ...props
}: ToolbarProps) {
  const recipe = useRecipe("toolbar", ToolbarRecipeContext, toolbarRecipe);
  sayUnknownNames("Toolbar", recipe, { color: colorProp });
  const color = colorProp ?? (configOf(recipe).defaultVariants.color as ToolbarColor);
  const s = recipe({ variant, color, orientation } as Parameters<ToolbarRecipe>[0]);

  const toolbar = (
    <AriaToolbar
      data-slot="toolbar"
      data-variant={variant}
      data-color={color}
      orientation={orientation}
      {...props}
      className={composeTailwindRenderProps(className, s.base())}
    />
  );

  if (fab === undefined || fab === null) return toolbar;

  // `…floating.fab.between-space`: 8dp between the toolbar and its FAB.
  return (
    <div data-slot="toolbar-group" className={s.group({ className: classNames?.group })}>
      {toolbar}
      <div data-slot="toolbar-fab" className={s.fab({ className: classNames?.fab })}>
        {fab}
      </div>
    </div>
  );
}

export default Toolbar;
