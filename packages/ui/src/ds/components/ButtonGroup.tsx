"use client";

import * as React from "react";
import {
  Toolbar,
  type ToolbarProps,
  ToggleButtonGroup,
  type ToggleButtonGroupProps,
} from "react-aria-components";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/** Material's five button sizes, shared by `Button`, `IconButton`, the
 *  button group and the split button. */
export type ButtonSize = "xsmall" | "small" | "medium" | "large" | "xlarge";

export type ButtonGroupContextValue = {
  variant: "standard" | "connected";
  size?: ButtonSize;
  /** A connected group's corners, where it names them. */
  shape?: ButtonGroupShape;
};

/** What a `ButtonGroup` hands its buttons: its variant, and its size and its
 *  shape where it sets them. `null` outside a group. */
export const ButtonGroupContext =
  React.createContext<ButtonGroupContextValue | null>(null);

/**
 * Material's button group, as a recipe: the group (`base`) and what it gives
 * the buttons in it (`item` to each, `button` and `iconButton` to each kind).
 * It is the one drawn where neither `ButtonGroupRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendButtonGroupRecipe`.
 */
export const buttonGroupRecipe = tv({
  slots: {
    base: "flex items-center",
    item: "",
    button: "",
    iconButton: "",
  },
  variants: {
    variant: {
      // The standard group hugs its buttons; the connected one spans the
      // surface it is placed on, and its buttons share that width, never
      // under 48dp.
      standard: { base: "inline-flex w-fit" },
      connected: { base: "w-full gap-0.5", item: "flex-1 min-w-12" },
    },
    size: {
      xsmall: {},
      small: {},
      medium: {},
      large: {},
      xlarge: {},
    },
    // The corners of a connected group's buttons, by name, whole: at rest,
    // pressed and selected, from the size's measures (the rules below). The
    // outer corners are full and the inner ones small, smaller still pressed,
    // and full selected. Inner and outer are read from the button's place
    // among its siblings, so a group's buttons are its direct children.
    // `none` is a standard group, whose buttons keep their own.
    shape: {
      round: {
        item: "rounded-(--button-corner-full) not-first:rounded-s-(--button-corner-inner) not-last:rounded-e-(--button-corner-inner) not-first:data-pressed:rounded-s-(--button-corner-inner-pressed) not-last:data-pressed:rounded-e-(--button-corner-inner-pressed) not-first:data-selected:not-data-pressed:rounded-s-(--button-corner-full) not-last:data-selected:not-data-pressed:rounded-e-(--button-corner-full)",
      },
      none: {},
    },
    // What a press does to a standard group's button, in the place of its own
    // dip. `widen` is Material's: it widens so that its neighbours move, a
    // button through its side padding and an icon button through its width.
    // `none` gives the button its own press back.
    press: {
      widen: {
        button: "data-pressed:px-(--button-pressed-padding)",
        iconButton: "data-pressed:w-(--button-pressed-width)",
      },
      none: {},
    },
  },
  compoundVariants: [
    // The corners a shape may read, by size
    // (`md.comp.button-group.connected.<size>.*`): inner ones 8/8/8/16/20dp,
    // 4/4/4/12/16dp pressed. Full is exactly half the size's height, or the
    // theme's where that is smaller. Any more, and the two outer corners
    // exceed the side they share: a browser then shrinks all four together,
    // and draws the small inner ones square.
    { variant: "connected", size: "xsmall", class: { item: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(4))] [--button-corner-inner:var(--md-sys-shape-corner-small)] [--button-corner-inner-pressed:var(--md-sys-shape-corner-extra-small)]" } },
    { variant: "connected", size: "small", class: { item: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(5))] [--button-corner-inner:var(--md-sys-shape-corner-small)] [--button-corner-inner-pressed:var(--md-sys-shape-corner-extra-small)]" } },
    { variant: "connected", size: "medium", class: { item: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(7))] [--button-corner-inner:var(--md-sys-shape-corner-small)] [--button-corner-inner-pressed:var(--md-sys-shape-corner-extra-small)]" } },
    { variant: "connected", size: "large", class: { item: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(12))] [--button-corner-inner:var(--md-sys-shape-corner-large)] [--button-corner-inner-pressed:var(--md-sys-shape-corner-medium)]" } },
    { variant: "connected", size: "xlarge", class: { item: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(17))] [--button-corner-inner:var(--md-sys-shape-corner-large-increased)] [--button-corner-inner-pressed:var(--md-sys-shape-corner-large)]" } },
    // The space between a standard group's buttons
    // (`md.comp.button-group.standard.<size>.between-space`), and what a press
    // widens one to: by 15% of its height
    // (`.pressed.item.width.multiplier`, read against a square icon button's
    // width).
    { variant: "standard", size: "xsmall", class: { base: "gap-[18px]", item: "[--button-pressed-padding:14.4px] [--button-pressed-width:36.8px]" } },
    { variant: "standard", size: "small", class: { base: "gap-3", item: "[--button-pressed-padding:19px] [--button-pressed-width:46px]" } },
    { variant: "standard", size: "medium", class: { base: "gap-2", item: "[--button-pressed-padding:28.2px] [--button-pressed-width:64.4px]" } },
    { variant: "standard", size: "large", class: { base: "gap-2", item: "[--button-pressed-padding:55.2px] [--button-pressed-width:110.4px]" } },
    { variant: "standard", size: "xlarge", class: { base: "gap-2", item: "[--button-pressed-padding:74.2px] [--button-pressed-width:156.4px]" } },
  ],
  defaultVariants: { variant: "standard", size: "small", shape: "round", press: "widen" },
});

/** The type of a button group's recipe: Material's, or a project's extension of it. */
export type ButtonGroupRecipe = typeof buttonGroupRecipe;

/**
 * The names a connected group's `shape` takes: `round`, Material's. A project
 * that adds a shape to its recipe adds its name here
 * (`extendButtonGroupRecipe` shows how).
 */
export interface ButtonGroupShapes {
  round: true;
}

type ButtonGroupShape = keyof ButtonGroupShapes;
/** What a press does to a standard group's button (the recipe's `press` axis). */
type ButtonGroupPress = "widen" | "none";

/** What a project adds to a button group's recipe, or puts in place of a value
 *  of it: `RecipeExtension` says what each part does. */
export type ButtonGroupRecipeExtension = RecipeExtension<
  "base" | "item" | "button" | "iconButton",
  {
    size: ButtonSize;
    shape: ButtonGroupShape | "none";
    press: ButtonGroupPress;
  },
  // A rule may name the variant, and no value replaces one: it is structure,
  // and the measures a shape and a press read are rules that name it.
  { variant?: "standard" | "connected" },
  { size: ButtonSize; shape: ButtonGroupShape; press: ButtonGroupPress }
>;

declare module "../recipes-provider" {
  interface Recipes {
    buttonGroup: ButtonGroupRecipe;
  }
}

/**
 * A project's button group: a recipe (Material's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `buttonGroup`, every group under it is drawn with it.
 *
 *   const cut = "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel]";
 *   const buttonGroup = extendButtonGroupRecipe({
 *     variants: { shape: { cut: { item: cut } } },
 *     defaultVariants: { shape: "cut", press: "none" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/ButtonGroup" {
 *     interface ButtonGroupShapes { cut: true }
 *   }
 *
 * The corners of a connected group are this recipe's, never `Button`'s or
 * `IconButton`'s: Material's depend on the place in the row, which a button's
 * shape does not know. A project that wants its shape in a group gives it
 * here too, as `item`, whole: a `cut` that names no `data-pressed:` corner
 * keeps still. It may read the size's three measures
 * (`rounded-(--button-corner-full)`, `rounded-s-(--button-corner-inner)`,
 * `rounded-s-(--button-corner-inner-pressed)`).
 *
 * The variants are not replaced: what a project changes of one is a rule
 * (`compoundVariants: [{ variant: "connected", class: { base: "gap-1" } }]`).
 *
 * A default `size` sets the group's space alone: only a size given to the
 * group as a prop reaches its buttons, whose default is their own recipe's.
 */
export function extendButtonGroupRecipe(
  extension: ButtonGroupRecipeExtension,
  from: ButtonGroupRecipe = buttonGroupRecipe,
): ButtonGroupRecipe {
  return extendRecipe("ButtonGroup", from, extension);
}

/** A recipe for the button groups under it alone. It wins over
    `RecipesProvider`, the usual way; empty where none is given. */
export const ButtonGroupRecipeContext = React.createContext<ButtonGroupRecipe | null>(null);

const useButtonGroupRecipe = () =>
  useRecipe("buttonGroup", ButtonGroupRecipeContext, buttonGroupRecipe);

/** The recipe's default on each axis. */
const defaultsOf = (recipe: ButtonGroupRecipe) =>
  configOf(recipe).defaultVariants as {
    variant: "standard" | "connected";
    size: ButtonSize;
    shape: ButtonGroupShape;
    press: ButtonGroupPress;
  };

/** What a recipe is called with, where a name may be a project's own. */
type Look = Parameters<ButtonGroupRecipe>[0];

/** The names a group is drawn with, for its root and its buttons alike: only a
 *  connected group gives corners, and only a standard one answers a press. */
function lookOf(
  recipe: ButtonGroupRecipe,
  variant: "standard" | "connected",
  shape: ButtonGroupShape | undefined,
) {
  const defaults = defaultsOf(recipe);
  const isConnected = variant === "connected";
  return {
    variant,
    shape: isConnected ? (shape ?? defaults.shape) : "none",
    press: isConnected ? "none" : defaults.press,
  } as const;
}

/**
 * What the group a button is in gives it, or `null` outside a group: for
 * `Button` and `IconButton`.
 */
export function useButtonGroup() {
  const recipe = useButtonGroupRecipe();
  const group = React.useContext(ButtonGroupContext);
  if (!group) return null;
  const look = lookOf(recipe, group.variant, group.shape);
  return {
    /** The group's size, where it was given one. */
    size: group.size,
    /** The corners are the group's: the button asks its own recipe for none. */
    givesCorners: group.variant === "connected",
    /** The group answers a press in the place of the button's own dip. */
    takesPress: look.press !== "none",
    /** The group's classes for a button of `size`, which may not be the group's. */
    classes: (part: "button" | "iconButton", size: ButtonSize) => {
      const parts = recipe({ ...look, size } as Look);
      return `${parts.item()} ${parts[part]()}`;
    },
  };
}

type GroupBaseProps = {
  /** The buttons' size, handed to each `Button` and `IconButton` in the
   *  group that sets none. Left out, the group's space is the recipe's
   *  default (`small`, Material's) and each button has its own. */
  size?: ButtonSize;
  className?: string;
  children?: React.ReactNode;
};

type SelectionProps = Pick<
  ToggleButtonGroupProps,
  | "selectedKeys"
  | "defaultSelectedKeys"
  | "onSelectionChange"
  | "disallowEmptySelection"
  | "isDisabled"
  | "aria-label"
  | "aria-labelledby"
  | "aria-describedby"
> & {
  id?: string;
  /** One button selected at a time (`radiogroup`), or several
   *  (`aria-pressed` per button). Each button is a toggle with an `id`. */
  selectionMode: "single" | "multiple";
};

type StandardGroupProps = GroupBaseProps & {
  variant?: "standard";
  selectionMode?: undefined;
} & Pick<
    ToolbarProps,
    "aria-label" | "aria-labelledby" | "aria-describedby"
  > & { id?: string };

export type ButtonGroupProps =
  | StandardGroupProps
  | (GroupBaseProps & SelectionProps & { variant?: "standard" })
  | (GroupBaseProps &
      SelectionProps & {
        variant: "connected";
        /** The corners of its buttons: `round`, Material's, or a shape the
         *  project named in its recipe (`extendButtonGroupRecipe`). Left out,
         *  it is the recipe's default. */
        shape?: ButtonGroupShape;
      });

/**
 * MD3 button group: buttons and icon buttons that answer to each other, in
 * Material's two variants.
 *
 * - **`standard`** (default): the group hugs its buttons, with Material's
 *   space between them (18/12/8/8/8dp from `xsmall` to `xlarge`), and a
 *   pressed button widens, with a bounce, so that its neighbours move.
 * - **`connected`**: the buttons sit 2dp apart and span the group's width,
 *   which spans its surface. Outer corners are full, inner ones follow the
 *   size, and a pressed or selected button changes only its own corners,
 *   which bounce.
 *   Material files connected groups under selection: it takes
 *   `selectionMode`.
 *
 * Without `selectionMode` the group is React Aria's `Toolbar`
 * (`role="toolbar"`): the container takes no focus, Tab lands on its first
 * button, the arrow keys move between buttons, Space or Enter activates one
 * and the next Tab leaves the group, as Material's accessibility page asks.
 * With `selectionMode` it is a `ToggleButtonGroup`: `single` is a
 * `radiogroup` of radios, `multiple` a group of buttons with `aria-pressed`.
 * Its children are then `Button`s or `IconButton`s with `isToggle` and an
 * `id`. The group needs no label of its own (Material: label each button);
 * `aria-label` is taken where a page wants one.
 *
 * The group hands its `size` and its variant to each button through
 * `ButtonGroupContext`; a button's own `size` wins. The root is
 * `data-slot="button-group"` with `data-variant` and `data-size`.
 *
 * The look is a recipe (`buttonGroupRecipe`): a project gives a connected
 * group corners of its own, or turns the widening of a standard one off, with
 * `extendButtonGroupRecipe` and `RecipesProvider`. A project's `Button` shape
 * does not enter a connected group by itself. The parts `item`, `button` and
 * `iconButton` are the buttons, which take their own `className`.
 *
 * Deviations, by name:
 * - **Corners by position.** Inner and outer corners are read from
 *   `:first-child` and `:last-child`: a button wrapped in another element
 *   (a tooltip trigger's span, say) loses its place, so keep the buttons the
 *   group's direct children.
 * - **XS inner corner.** The specs page's caption gives 4dp; the token table
 *   (`md.comp.button-group.connected.xsmall.inner-corner.corner-size`) gives
 *   8dp, which is what is drawn.
 * - **Pressed width.** Material widens a pressed button by 15% of its width.
 *   Here it widens by 15% of its height (a square icon button's width),
 *   through its padding.
 * - **Overflow menu.** Material's trailing buttons "can be customized" to
 *   collapse into an overflow menu at small widths. Not built: put a `Menu`
 *   behind the group's last icon button where a page needs one.
 * - **Density.** Not built: every size is Material's default density.
 *
 * Spec: https://m3.material.io/components/button-groups/{overview,specs,guidelines,accessibility}
 */
export function ButtonGroup(props: ButtonGroupProps) {
  const { size, className, children } = props;
  const recipe = useButtonGroupRecipe();
  const defaults = defaultsOf(recipe);
  const variant = props.variant ?? defaults.variant;
  const shape = props.variant === "connected" ? props.shape : undefined;
  if (shape) sayUnknownNames("ButtonGroup", recipe, { shape });
  const context = React.useMemo(() => ({ variant, size, shape }), [variant, size, shape]);
  const common = {
    "data-slot": "button-group",
    "data-variant": variant,
    "data-size": size ?? defaults.size,
    className: recipe({ ...lookOf(recipe, variant, shape), size } as Look).base({ className }),
  };

  const labelling = {
    id: props.id,
    "aria-label": props["aria-label"],
    "aria-labelledby": props["aria-labelledby"],
    "aria-describedby": props["aria-describedby"],
  };
  const group =
    props.selectionMode !== undefined ? (
      <ToggleButtonGroup
        {...labelling}
        {...common}
        selectionMode={props.selectionMode}
        selectedKeys={props.selectedKeys}
        defaultSelectedKeys={props.defaultSelectedKeys}
        onSelectionChange={props.onSelectionChange}
        disallowEmptySelection={props.disallowEmptySelection}
        isDisabled={props.isDisabled}
      >
        {children}
      </ToggleButtonGroup>
    ) : (
      <Toolbar {...labelling} {...common}>
        {children}
      </Toolbar>
    );

  return (
    <ButtonGroupContext.Provider value={context}>{group}</ButtonGroupContext.Provider>
  );
}

export default ButtonGroup;
