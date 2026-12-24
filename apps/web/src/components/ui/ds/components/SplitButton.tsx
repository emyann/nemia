"use client";

import * as React from "react";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import { ChevronDownIcon, type IconComponent } from "../icons";
import Button, { type ButtonVariants, defineButtonShape } from "./Button";
import { ButtonGroupContext, type ButtonSize } from "./ButtonGroup";
import { Menu, type MenuItemType } from "./Menu";

/**
 * Material's split button, as a recipe: the box around the two halves
 * (`base`), what each half adds to the kit's `Button` (`leading`,
 * `trailing`), and the trailing half's icon (`chevron`). It is the one drawn
 * where neither `SplitButtonRecipeContext` nor `RecipesProvider` gives one; a
 * project's own is `extendSplitButtonRecipe`.
 */
export const splitButtonRecipe = tv({
  slots: {
    base: "inline-flex items-stretch gap-0.5",
    leading: "",
    trailing: "",
    // The trailing icon turns over while the menu is open.
    chevron:
      "transition-transform motion-reduce:transition-none duration-short-4 ease-standard group-aria-expanded/button:rotate-180",
  },
  variants: {
    // The halves' colours are `Button`'s, by the variant of the same name.
    variant: {
      elevated: {},
      filled: {},
      tonal: {},
      outlined: {},
    },
    // The halves' side padding, `md.comp.split-button.<size>.leading-button.*`
    // and `.trailing-button.*`.
    size: {
      xsmall: { leading: "ps-3 pe-[10px]", trailing: "px-[13px]" },
      small: { leading: "ps-4 pe-3", trailing: "px-[13px]" },
      medium: { leading: "px-6", trailing: "px-[15px]" },
      large: { leading: "px-12", trailing: "px-[29px]" },
      xlarge: { leading: "px-16", trailing: "px-[43px]" },
    },
    // The corners of each half, by name, whole: at rest, hovered, focused,
    // pressed, and for the trailing one while its menu is open
    // (`aria-expanded:`), from the size's measures (the rules below).
    shape: {
      round: {
        leading:
          "rounded-(--button-corner-full) rounded-e-(--button-corner-inner) hover:rounded-e-(--button-corner-inner-active) data-focus-visible:rounded-e-(--button-corner-inner-active) data-pressed:rounded-e-(--button-corner-inner-active)",
        trailing:
          "rounded-(--button-corner-full) rounded-s-(--button-corner-inner) not-aria-expanded:hover:rounded-s-(--button-corner-inner-active) not-aria-expanded:data-focus-visible:rounded-s-(--button-corner-inner-active) not-aria-expanded:data-pressed:rounded-s-(--button-corner-inner-active) aria-expanded:rounded-s-(--button-corner-full)",
      },
    },
  },
  compoundVariants: [
    // The corners a shape may read, by size (`md.comp.split-button.<size>.*`):
    // inner ones 4/4/4/8/12dp, and 8/12/12/20/20dp hovered, focused and
    // pressed. Full is half the height, as in a connected group
    // (`ButtonGroup.tsx`).
    {
      size: "xsmall",
      class: {
        leading: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(4))] [--button-corner-inner:var(--md-sys-shape-corner-extra-small)] [--button-corner-inner-active:var(--md-sys-shape-corner-small)]",
        trailing: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(4))] [--button-corner-inner:var(--md-sys-shape-corner-extra-small)] [--button-corner-inner-active:var(--md-sys-shape-corner-small)]",
      },
    },
    {
      size: "small",
      class: {
        leading: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(5))] [--button-corner-inner:var(--md-sys-shape-corner-extra-small)] [--button-corner-inner-active:var(--md-sys-shape-corner-medium)]",
        trailing: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(5))] [--button-corner-inner:var(--md-sys-shape-corner-extra-small)] [--button-corner-inner-active:var(--md-sys-shape-corner-medium)]",
      },
    },
    {
      size: "medium",
      class: {
        leading: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(7))] [--button-corner-inner:var(--md-sys-shape-corner-extra-small)] [--button-corner-inner-active:var(--md-sys-shape-corner-medium)]",
        trailing: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(7))] [--button-corner-inner:var(--md-sys-shape-corner-extra-small)] [--button-corner-inner-active:var(--md-sys-shape-corner-medium)]",
      },
    },
    {
      size: "large",
      class: {
        leading: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(12))] [--button-corner-inner:var(--md-sys-shape-corner-small)] [--button-corner-inner-active:var(--md-sys-shape-corner-large-increased)]",
        trailing: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(12))] [--button-corner-inner:var(--md-sys-shape-corner-small)] [--button-corner-inner-active:var(--md-sys-shape-corner-large-increased)]",
      },
    },
    {
      size: "xlarge",
      class: {
        leading: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(17))] [--button-corner-inner:var(--md-sys-shape-corner-medium)] [--button-corner-inner-active:var(--md-sys-shape-corner-large-increased)]",
        trailing: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(17))] [--button-corner-inner:var(--md-sys-shape-corner-medium)] [--button-corner-inner-active:var(--md-sys-shape-corner-large-increased)]",
      },
    },
  ],
  defaultVariants: { variant: "filled", size: "small", shape: "round" },
});

/** The type of a split button's recipe: Material's, or a project's extension of it. */
export type SplitButtonRecipe = typeof splitButtonRecipe;

/** The names `shape` takes: `round`, Material's. A project that adds a shape
 *  to its recipe adds its name here (`extendSplitButtonRecipe` shows how). */
export interface SplitButtonShapes {
  round: true;
}

/** The names `variant` takes: Material's four, open as `SplitButtonShapes` is.
 *  One of the project's is a variant of its `Button`'s recipe too. */
export interface SplitButtonVariants {
  elevated: true;
  filled: true;
  tonal: true;
  outlined: true;
}

type SplitButtonShape = keyof SplitButtonShapes;
type SplitButtonVariant = keyof SplitButtonVariants;

/** What a project adds to a split button's recipe, or puts in place of a value
 *  of it: `RecipeExtension` says what each part does. */
export type SplitButtonRecipeExtension = RecipeExtension<
  "base" | "leading" | "trailing" | "chevron",
  { variant: SplitButtonVariant; size: ButtonSize; shape: SplitButtonShape },
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    splitButton: SplitButtonRecipe;
  }
}

/**
 * A project's split button: a recipe (Material's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `splitButton`, every split button under it is drawn
 * with it.
 *
 *   const splitButton = extendSplitButtonRecipe({
 *     variants: {
 *       shape: {
 *         cut: {
 *           leading: "rounded-none rounded-bl-[12px] [corner-shape:bevel]",
 *           trailing: "rounded-none rounded-tr-[12px] [corner-shape:bevel]",
 *         },
 *       },
 *     },
 *     defaultVariants: { shape: "cut", variant: "tonal" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/SplitButton" {
 *     interface SplitButtonShapes { cut: true }
 *   }
 *
 * The halves' corners are this recipe's, never `Button`'s: an inner corner and
 * an outer one differ. Their colours, their dip and their states are
 * `Button`'s, so a variant of the project's is a value of both recipes, here
 * an empty one (`quiet: {}`). A shape may read the size's three measures
 * (`rounded-(--button-corner-full)`, `rounded-e-(--button-corner-inner)`,
 * `rounded-e-(--button-corner-inner-active)`).
 */
export function extendSplitButtonRecipe(
  extension: SplitButtonRecipeExtension,
  from: SplitButtonRecipe = splitButtonRecipe,
): SplitButtonRecipe {
  return extendRecipe("SplitButton", from, extension);
}

/** A recipe for the split buttons under it alone. It wins over
    `RecipesProvider`, the usual way; empty where none is given. */
export const SplitButtonRecipeContext = React.createContext<SplitButtonRecipe | null>(null);

/** The halves' shape, as `Button` is told it: the recipe's classes, which each
 *  half is given as a `className`, are all its corners. */
const drawnHere = defineButtonShape("");

/** `md.comp.split-button.<size>.trailing-button.icon.size`. */
const chevronSizes: Record<ButtonSize, number> = {
  xsmall: 22,
  small: 22,
  medium: 26,
  large: 38,
  xlarge: 50,
};

export type SplitButtonProps = {
  /** Material's four styles for a split button, which has no text style, or
   *  one the project named in its recipe. Left out, it is the recipe's
   *  default: `filled` in Material's. */
  variant?: SplitButtonVariant;
  /** Material's five sizes, as `Button`'s. Left out, it is the recipe's
   *  default: `small` in Material's. */
  size?: ButtonSize;
  /** The halves' corners: `round`, Material's, or a shape the project named in
   *  its recipe (`extendSplitButtonRecipe`). Left out, it is the recipe's
   *  default. */
  shape?: SplitButtonShape;
  /** The leading button's label. */
  children?: React.ReactNode;
  /** The leading button's icon. With no children, give `aria-label`. */
  icon?: IconComponent;
  /** The leading button's own name, where it shows an icon alone. */
  "aria-label"?: string;
  onPress?: () => void;
  isDisabled?: boolean;
  /** The trailing button's name: the options it opens ("More watch
   *  options"). Required: the trailing button shows an icon alone. */
  menuLabel: string;
  /** The menu's items, as `Menu`'s. */
  items: MenuItemType[];
  onOpenChange?: (isOpen: boolean) => void;
  className?: string;
  /** Classes for the named parts. */
  classNames?: { leading?: string; trailing?: string; chevron?: string; menu?: string };
};

/**
 * MD3 split button: a leading button for the main action and a trailing
 * button that opens a menu of related ones, 2dp apart.
 *
 * Both halves are the kit's `Button`, in its elevated, filled (default),
 * tonal or outlined style and its five sizes; the trailing one is the
 * trigger of the kit's `Menu`, opened 4dp below it ("The menu should be 4dp
 * from the split button"). Tab reaches the leading button, then the trailing
 * one; Space or Enter activates either. The trailing button carries
 * `aria-haspopup` and `aria-expanded`, and its own name (`menuLabel`), as
 * Material's accessibility page asks; the menu is React Aria's (arrow keys,
 * Escape back to the trailing button).
 *
 * Specs (`md.comp.split-button.<size>.*`): outer corners full; inner corners
 * 4/4/4/8/12dp, 8/12/12/20/20dp hovered, focused and pressed; while the menu
 * is open the trailing button's inner corner is full and its icon turns
 * over. The trailing button's side padding is 13/13/15/29/43dp round a
 * 22/22/26/38/50dp icon; the leading one's is the button's, but 10 and 12dp
 * on the inner side at `xsmall` and `small`. Colours, states and the
 * disabled look are `Button`'s.
 *
 * The look is a recipe (`splitButtonRecipe`): a project gives the halves
 * corners of its own, or changes a default, with `extendSplitButtonRecipe` and
 * `RecipesProvider`. A project's `Button` shape does not change the halves.
 *
 * The root is `data-slot="split-button"` with `data-variant` and
 * `data-size`. The halves are `data-slot="button"`, reached with
 * `classNames.leading` and `classNames.trailing`; the trailing one's icon with
 * `classNames.chevron`, and the menu's surface with `classNames.menu`.
 *
 * Deviations, by name:
 * - **Selected icon.** Material centres the trailing icon while the menu is
 *   open; here it stays centred throughout, its padding being even.
 *
 * Spec: https://m3.material.io/components/split-button/{overview,specs,guidelines,accessibility}
 */
export function SplitButton(props: SplitButtonProps) {
  const {
    children,
    icon,
    onPress,
    isDisabled,
    menuLabel,
    items,
    onOpenChange,
    className,
    classNames,
  } = props;
  const recipe = useRecipe("splitButton", SplitButtonRecipeContext, splitButtonRecipe);
  const defaults = configOf(recipe).defaultVariants as Required<
    Pick<SplitButtonProps, "variant" | "size" | "shape">
  >;
  const variant = props.variant ?? defaults.variant;
  const size = props.size ?? defaults.size;
  const { shape } = props;
  sayUnknownNames("SplitButton", recipe, { variant, size, shape });
  const { base, leading, trailing, chevron } = recipe({ variant, size, shape } as Parameters<
    typeof recipe
  >[0]);
  // The halves are drawn by `Button`, in the variant of the same name.
  const half = {
    variant: variant as keyof ButtonVariants,
    size,
    shape: drawnHere,
    isDisabled,
  } as const;
  const Chevron = React.useMemo(() => {
    const iconSize = chevronSizes[size];
    function SplitChevron({ className }: { className?: string }) {
      return <ChevronDownIcon size={iconSize} className={className} />;
    }
    return SplitChevron;
  }, [size]);

  return (
    <div
      data-slot="split-button"
      data-variant={variant}
      data-size={size}
      className={base({ className })}
    >
      {/* The halves are no buttons of a group this one may stand in. */}
      <ButtonGroupContext.Provider value={null}>
        <Button
          {...half}
          icon={icon}
          onPress={onPress}
          aria-label={props["aria-label"]}
          className={leading({ className: classNames?.leading })}
        >
          {children}
        </Button>
        <Menu
          items={items}
          placement="bottom end"
          offset={4}
          onOpenChange={onOpenChange}
          className={classNames?.menu}
          triggerButton={
            <Button
              {...half}
              icon={Chevron}
              aria-label={menuLabel}
              className={trailing({ className: classNames?.trailing })}
              classNames={{ icon: chevron({ className: classNames?.chevron }) }}
            />
          }
        />
      </ButtonGroupContext.Provider>
    </div>
  );
}

export default SplitButton;
