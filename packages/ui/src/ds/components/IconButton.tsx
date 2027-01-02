"use client";

import { createContext, forwardRef, useCallback, useRef } from "react";
import { bounceMotion, pressArea, pressMotion, useLeaving } from "../motion";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { focusRing, tv } from "../utils";
import type React from "react";
import {
  ToggleButton as AriaToggleButton,
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
  type ButtonRenderProps as AriaButtonRenderProps,
  Link as AriaLink,
  type LinkProps as AriaLinkProps,
  type ToggleButtonProps,
  composeRenderProps,
} from "react-aria-components";
import { type IconComponent } from "../icons";
import { type ButtonSize, useButtonGroup } from "./ButtonGroup";
import { Badge, badgeAccessibleText, type BadgeValue, hasBadge } from "./Badge";
import { LoadingGlyph, useLoadingPress } from "./loading-button";

/**
 * Material's icon button, as a recipe: its parts (`slots`), and on each axis
 * (`variant`, `size`, `shape`) the values Material names. It is the one drawn
 * where neither `IconButtonRecipeContext` nor `RecipesProvider` gives one; a
 * project's own is `extendIconButtonRecipe`.
 */
export const iconButtonRecipe = tv({
  slots: {
    base: [
      focusRing(),
      // The root does not clip, so that the target of the two smaller sizes
      // may reach beyond it: the state layer takes the rounding itself.
      "group/icon-button relative inline-flex shrink-0 items-center justify-center p-0",
      bounceMotion,
    ],
    // Tinted by each value with the content colour it is drawn under: a
    // primary-coloured layer over a `bg-primary` button would be invisible.
    stateLayer: [
      // `corner-shape` is not inherited as a radius is: the layer takes it too.
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] transition-opacity motion-reduce:transition-none pointer-events-none",
      "opacity-0 group-hover/icon-button:state-opacity-hover group-data-focus-visible/icon-button:state-opacity-focus group-data-pressed/icon-button:state-opacity-pressed",
    ],
    // Positioned, so a badge is anchored on the icon's corner.
    icon: "relative inline-flex",
  },
  variants: {
    // The default button of each style, whole. What a toggle and `container`
    // make of it are the rules below.
    variant: {
      standard: {
        base: "bg-transparent",
        icon: "text-on-surface-variant",
        stateLayer: "bg-on-surface-variant",
      },
      filled: {
        base: "bg-primary",
        icon: "text-on-primary",
        stateLayer: "bg-on-primary",
      },
      tonal: {
        base: "bg-secondary-container",
        icon: "text-on-secondary-container",
        stateLayer: "bg-on-secondary-container",
      },
      outlined: {
        base: "bg-transparent border [--press-outline:1px] border-outline-variant",
        icon: "text-on-surface-variant",
        stateLayer: "bg-on-surface-variant",
      },
    },
    // Width and height as a pair, never `size-*`: a caller's `h-8 w-8` then
    // wins through the merge.
    size: {
      xsmall: { base: "w-8 h-8" },
      small: { base: "w-10 h-10" },
      medium: { base: "w-14 h-14" },
      large: { base: "w-24 h-24" },
      xlarge: { base: "w-34 h-34" },
    },
    // The corners, by name, whole: at rest, pressed and selected, from the
    // size's corner measures (the rules below). `none` is a
    // button whose corners are its connected group's. `square` wears the
    // corner shape of the project's DESIGN.md, and its full corner does not,
    // as Button's.
    shape: {
      round:
        "rounded-(--button-corner-full) data-pressed:rounded-(--button-corner-pressed) data-selected:not-data-pressed:rounded-(--button-corner-square)",
      square:
        "rounded-(--button-corner-square) [corner-shape:var(--md3-corner-shape)] data-pressed:rounded-(--button-corner-pressed) data-selected:not-data-pressed:rounded-(--button-corner-full) data-selected:not-data-pressed:[corner-shape:round] [--corner-shape-time:var(--md3-duration-short-4)] data-selected:not-data-pressed:[--corner-shape-time:0s]",
      none: {},
    },
    // What a press does to the whole button. `dip` is the kit's 97 %
    // (`DESIGN.md`, "Motion"); `none` leaves it still, as a button of a
    // standard group is, which widens instead. The dip comes with the growth
    // of the `::before` that keeps the press under the pointer (`motion.ts`,
    // `pressArea`): a dip at another depth writes its own.
    press: {
      dip: `${pressMotion.dip} ${pressArea.target}`,
      none: {},
    },
    // The prop `isContained`: `own` where it is left out (the variant's own
    // look), `drawn` where it is true, `none` where it is false. Named, since
    // `tv` does not tell a boolean left out from `false`.
    container: {
      own: {},
      drawn: {},
      none: {},
    },
    // `none` is the default button; a toggle is `unselected` or `selected`.
    selection: {
      none: {},
      unselected: {},
      selected: {},
    },
    isDisabled: {
      true: {},
      false: {},
    },
  },
  // In this order, since a later rule wins: a container drawn, a toggle's
  // colours, a container taken away, disabled.
  compoundVariants: [
    // What a size gives the pointer, kept apart from its value so that a
    // project's own width and height do not lose it. `xsmall` and `small`
    // draw less than Material's 48dp target, so a centred, invisible
    // `::before` answers for them: 48 by 48, or the button's own box where a
    // connected group stretches it. The others answer over their own box.
    {
      size: ["xsmall", "small"],
      class: { base: "before:absolute before:inset-[min(50%-1.5rem,-1*var(--press-outline,0px))] before:content-['']" },
    },
    { size: ["medium", "large", "xlarge"], class: { base: pressArea.box } },
    // And what it gives a shape: Button's three corner measures. Full stops at
    // three quarters of the height, so that its bounce is seen (`Button.tsx`).
    { size: "xsmall", class: { base: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(6))] [--button-corner-square:var(--md-sys-shape-corner-medium)] [--button-corner-pressed:var(--md-sys-shape-corner-small)]" } },
    { size: "small", class: { base: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(7.5))] [--button-corner-square:var(--md-sys-shape-corner-medium)] [--button-corner-pressed:var(--md-sys-shape-corner-small)]" } },
    { size: "medium", class: { base: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(10.5))] [--button-corner-square:var(--md-sys-shape-corner-large)] [--button-corner-pressed:var(--md-sys-shape-corner-medium)]" } },
    { size: "large", class: { base: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(18))] [--button-corner-square:var(--md-sys-shape-corner-extra-large)] [--button-corner-pressed:var(--md-sys-shape-corner-large)]" } },
    { size: "xlarge", class: { base: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(25.5))] [--button-corner-square:var(--md-sys-shape-corner-extra-large)] [--button-corner-pressed:var(--md-sys-shape-corner-large)]" } },
    // The outline's width follows the size.
    { variant: "outlined", size: "large", class: { base: "border-2 [--press-outline:2px]" } },
    { variant: "outlined", size: "xlarge", class: { base: "border-3 [--press-outline:3px]" } },
    {
      variant: "standard",
      container: "drawn",
      class: {
        base: "bg-surface-container-lowest shadow-elevation-1",
        icon: "text-on-surface",
        stateLayer: "bg-on-surface",
      },
    },
    {
      variant: "outlined",
      container: "drawn",
      class: { base: "bg-surface", icon: "text-on-surface", stateLayer: "bg-on-surface" },
    },
    // Toggle
    {
      variant: "filled",
      selection: "unselected",
      class: {
        base: "bg-surface-container",
        icon: "text-on-surface-variant",
        stateLayer: "bg-on-surface-variant",
      },
    },
    {
      variant: "tonal",
      selection: "selected",
      class: { base: "bg-secondary", icon: "text-on-secondary", stateLayer: "bg-on-secondary" },
    },
    {
      variant: "outlined",
      selection: "selected",
      class: {
        base: "bg-inverse-surface border-transparent",
        icon: "text-inverse-on-surface",
        stateLayer: "bg-inverse-on-surface",
      },
    },
    // The layer reads the icon's component token
    // (`md.comp.icon-button.standard.selected.*`) as the icon does: a theme
    // that points the icon elsewhere moves the layer with it.
    {
      variant: "standard",
      selection: "selected",
      class: {
        icon: "text-[color:var(--md-comp-icon-button-standard-selected-icon-color,var(--md-sys-color-primary))]",
        stateLayer:
          "bg-[color:var(--md-comp-icon-button-standard-selected-icon-color,var(--md-sys-color-primary))]",
      },
    },
    {
      variant: "standard",
      selection: "selected",
      container: "drawn",
      class: {
        base: "bg-secondary-container",
        icon: "text-on-secondary-container",
        stateLayer: "bg-on-secondary-container",
      },
    },
    {
      variant: "filled",
      container: "none",
      class: { base: "bg-transparent", icon: "text-primary", stateLayer: "bg-primary" },
    },
    {
      variant: "tonal",
      container: "none",
      class: { base: "bg-transparent", icon: "text-secondary", stateLayer: "bg-secondary" },
    },
    // Disabled: the icon at 38 %, a drawn container at 10 %
    // (`md.comp.icon-button.disabled.container.opacity`), never the whole
    // button dimmed.
    {
      isDisabled: true,
      class: {
        base: "pointer-events-none bg-on-surface/10 shadow-none",
        icon: "text-on-surface/38",
      },
    },
    { isDisabled: true, variant: ["standard", "outlined"], class: { base: "bg-transparent" } },
    { isDisabled: true, container: "none", class: { base: "bg-transparent" } },
    { isDisabled: true, container: "drawn", class: { base: "bg-on-surface/10" } },
    {
      isDisabled: true,
      variant: "outlined",
      selection: "selected",
      class: { base: "bg-on-surface/10" },
    },
  ],
  defaultVariants: {
    variant: "filled",
    size: "small",
    shape: "round",
    press: "dip",
    container: "own",
    selection: "none",
    isDisabled: false,
  },
});

/** The type of an icon button recipe: Material's, or a project's extension of it. */
export type IconButtonRecipe = typeof iconButtonRecipe;

/**
 * The names `shape` takes: Material's two. A project that adds a shape to its
 * recipe adds its name here (`extendIconButtonRecipe` shows how).
 */
export interface IconButtonShapes {
  round: true;
  square: true;
}

/** The names `variant` takes: Material's four, open as `IconButtonShapes` is. */
export interface IconButtonVariants {
  standard: true;
  filled: true;
  tonal: true;
  outlined: true;
}

type IconButtonVariant = keyof IconButtonVariants;
type IconButtonShape = keyof IconButtonShapes;
type IconButtonSize = ButtonSize;
type IconButtonSelection = "none" | "unselected" | "selected";
/** What a press does to the whole button (the recipe's `press` axis). */
type IconButtonPress = "dip" | "none";
/** What `isContained` asks (the recipe's `container` axis). */
type IconButtonContainer = "own" | "drawn" | "none";

/** What a project adds to an icon button's recipe, or puts in place of a value
 *  of it: `RecipeExtension` says what each part does. */
export type IconButtonRecipeExtension = RecipeExtension<
  "base" | "stateLayer" | "icon",
  {
    variant: IconButtonVariant;
    size: IconButtonSize;
    shape: IconButtonShape | "none";
    press: IconButtonPress;
    container: IconButtonContainer;
  },
  {
    selection?: IconButtonSelection | IconButtonSelection[];
    isDisabled?: boolean;
  },
  {
    variant: IconButtonVariant;
    size: IconButtonSize;
    shape: IconButtonShape;
    press: IconButtonPress;
    container: IconButtonContainer;
  }
>;

declare module "../recipes-provider" {
  interface Recipes {
    iconButton: IconButtonRecipe;
  }
}

/**
 * A project's icon button: a recipe (Material's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `iconButton`, with the project's other recipes,
 * every icon button under it is drawn with it.
 *
 *   const iconButton = extendIconButtonRecipe({
 *     variants: {
 *       shape: { cut: "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel]" },
 *       variant: {
 *         quiet: { base: "bg-surface-container-high", icon: "text-on-surface", stateLayer: "bg-on-surface" },
 *       },
 *     },
 *     compoundVariants: [
 *       {
 *         variant: "quiet",
 *         selection: "selected",
 *         class: { base: "bg-tertiary", icon: "text-on-tertiary", stateLayer: "bg-on-tertiary" },
 *       },
 *       { variant: "quiet", container: "none", class: { base: "bg-transparent" } },
 *     ],
 *     defaultVariants: { shape: "cut" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/IconButton" {
 *     interface IconButtonShapes { cut: true }
 *     interface IconButtonVariants { quiet: true }
 *   }
 *
 * What a value may read is the button's state as React Aria marks it, and the
 * size's three corner measures, as in `extendButtonRecipe` (`Button.tsx`).
 *
 * A variant of the project's, new or in the place of one of Material's, says
 * itself, with a rule each, what it is where Material's differ:
 * `selection: "selected"` (without it a toggle's two states look alike),
 * `container: "none"` and `"drawn"` (without them `isContained` changes
 * nothing), and `isDisabled: true` where the grey container of a disabled
 * button is not wanted. Nothing warns of one left out.
 *
 * A size of the project's own (`variants.size.small`) keeps the 48dp target
 * and the size's corner measures, which are rules of the recipe. The icon's size is not the recipe's.
 */
export function extendIconButtonRecipe(
  extension: IconButtonRecipeExtension,
  from: IconButtonRecipe = iconButtonRecipe,
): IconButtonRecipe {
  return extendRecipe("IconButton", from, extension);
}

/** A recipe for the icon buttons under it alone. It wins over
    `RecipesProvider`, the usual way, wherever each one sits; empty where none
    is given. */
export const IconButtonRecipeContext = createContext<IconButtonRecipe | null>(null);

/** Material's icon size in each container (`md.comp.icon-button.<size>.icon.size`). */
const iconSizes: Record<IconButtonSize, number> = {
  xsmall: 20,
  small: 24,
  medium: 24,
  large: 32,
  xlarge: 40,
};

type BaseIconButtonProps = {
  /** The colour style: Material's four, or one the project named in its
   *  recipe. Left out, it is the recipe's default: `filled` in Material's. */
  variant?: IconButtonVariant;
  /**
   * Material's five sizes: 32, 40, 56, 96 and 136 pixels square. Default
   * `small`, Material's, or the size of the group the button is in.
   */
  size?: IconButtonSize;
  /**
   * `round` (default) or `square`, Material's two shapes, or one the project
   * named in its recipe (`extendIconButtonRecipe`). Left out, it is the recipe's default. A button
   * of a connected group keeps its group's corners.
   */
  shape?: IconButtonShape;
  /**
   * Draws the container. Left out, `filled` and `tonal` draw theirs, as
   * Material's do, and `standard` and `outlined` draw none.
   */
  isContained?: boolean;
  icon: IconComponent;
  "aria-label": string;
  /**
   * A badge on the icon: a count, a short status, or `true` for the small
   * dot. Its words are joined to `aria-label` ("Notifications, 3").
   */
  badge?: BadgeValue;
  /** What the badge says to a screen reader, when the count alone is not
      enough ("3 unread"). */
  badgeLabel?: string;
  /** Classes for the named parts. */
  classNames?: {
    icon?: string;
    stateLayer?: string;
  };
};

/** The states the styles read — common to React Aria `Button` and `Link`. */
type IconButtonRenderProps = Pick<
  AriaButtonRenderProps,
  "isHovered" | "isPressed" | "isFocused" | "isFocusVisible" | "isDisabled"
>;

type StandardIconButtonProps = BaseIconButtonProps &
  Omit<AriaButtonProps, "children" | "className"> &
  Pick<
    AriaLinkProps,
    "href" | "target" | "rel" | "routerOptions" | "download"
  > & {
    isToggle?: false;
    className?: string | ((renderProps: IconButtonRenderProps) => string);
    /** The action this button started is running: a round arc, or the glyph
     *  the project chose, takes the icon's place, and the button refuses
     *  every press until it is false again: the pointer, the keyboard, a
     *  click from code, and what a trigger around it (a menu, a select, a
     *  file trigger) would open. Tab and Escape still work. It keeps its
     *  name, its badge, its look, its place in the tab order and the focus,
     *  and `isDisabled` is ignored meanwhile. A submit button stays one and
     *  sends nothing, though its form can still be sent another way (a second
     *  submit button, `form.requestSubmit()`): guard `onSubmit` where it has
     *  one. A link (`href`) draws the glyph and still acts. */
    isLoading?: boolean;
    /** What a screen reader hears when the button starts loading while it
     *  holds the focus: the project's words (`extendLoadingButtonRecipe`), or
     *  "Loading". */
    loadingLabel?: string;
  };

type ToggleIconButtonProps = BaseIconButtonProps &
  Omit<ToggleButtonProps, "children"> & {
    isToggle: true;
  };

type IconButtonProps = StandardIconButtonProps | ToggleIconButtonProps;

/**
 * MD3 icon button: a default button, a link with `href`, or a toggle with
 * `isToggle`, in Material's four colour styles (`variant`: standard, filled,
 * tonal, outlined), five sizes (`size`) and two shapes (`shape`). Those names
 * and their defaults are Material's recipe (`iconButtonRecipe`); a project adds its own shapes and
 * variants, changes a default, and turns the dip off, with
 * `extendIconButtonRecipe` and `RecipesProvider` (`docs/theming.md`,
 * "A component's recipe").
 *
 * | `size` | container | icon | outlined outline |
 * | --- | --- | --- | --- |
 * | `xsmall` | 32dp | 20dp | 1dp |
 * | `small` (default) | 40dp | 24dp | 1dp |
 * | `medium` | 56dp | 24dp | 1dp |
 * | `large` | 96dp | 32dp | 2dp |
 * | `xlarge` | 136dp | 40dp | 3dp |
 *
 * Colours are Material's per style, for the default button, the unselected
 * toggle and the selected one. Disabled, the icon is `on-surface` at 38 % and
 * a drawn container `on-surface` at 10 %, the icon button's own token (other
 * components' disabled containers are at 12 %).
 *
 * **Target.** `xsmall` and `small` draw less than Material's 48 by 48 target,
 * so each answers over a centred, invisible 48 by 48 area: 8 pixels beyond an
 * `xsmall` button's edge, 4 beyond a `small` one's. Leave that much room
 * around it. Where two targets overlap, the later button in the document
 * answers in the overlap; in a `Table`'s dense row of 40 pixels, each button
 * so answers over at least 48 by 40. An ancestor that clips (`overflow-hidden`)
 * cuts the target at its edge: a `Table` does, so a button in its last row
 * answers down to the table's edge and no further.
 *
 * In a `ButtonGroup` it takes the group's size where it sets none, and the
 * group's corners (connected) or pressed width (standard).
 *
 * Corners, which bounce from one to the next (`DESIGN.md`, "Motion"):
 * `round` is full at rest and 12/12/16/28/28dp selected, `square` the other
 * way round, and both are 8/8/12/16/16dp pressed. `square` wears the corner
 * shape the project's DESIGN.md gives (`--md3-corner-shape`), but never on its
 * full corner. A `className`
 * that gives other corners gives the `data-pressed:` and `data-selected:`
 * ones too.
 *
 * **Badge.** `badge` draws the kit's `Badge` on the icon's top trailing
 * corner, and its words follow the label in the button's name ("Notifications,
 * 3"; "Notifications, New notification" for `badge` true), as Material's
 * badges page asks. Material suggests the small badge where room is tight, as
 * in an app bar. A badge that is cleared shrinks and fades away.
 *
 * **Loading.** `isLoading` refuses every press and draws the wait in the
 * icon's place, at its size and in its colour: the glyph the project gave its
 * loading buttons (`extendLoadingButtonRecipe`), else the shapes it gave its
 * loading indicator, else a round arc. A toggle takes no `isLoading`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `icon`
 * (`icon-button-icon`), `stateLayer` (`state-layer`). The root is
 * `data-slot="icon-button"` with `data-variant`, `data-size` and `data-shape`,
 * and takes `className`.
 *
 * Gaps against Material's pages, by name:
 * - **Narrow and wide widths**: every size is square, Material's default
 *   width.
 * - **Tooltip on hover**: Material's web button shows its label in a tooltip.
 *   Not built in; wrap the button in a `TooltipTrigger`.
 * - **Filled icon when selected**: a selected toggle should show the filled
 *   version of its icon. The button draws the `icon` it is given; swap it
 *   from the toggle's state.
 *
 * Not Material's:
 * - **Press**: a pressed button dips to 97 % (`DESIGN.md`, "Motion"), and
 *   stays so while a menu or a popover it opened is open. In a standard
 *   `ButtonGroup` it widens, as Material's does, and does not dip. The dip is
 *   the recipe's `press` axis (`dip`, the default, or `none`).
 * - **`isContained`**: `isContained={false}` on `filled` or `tonal` draws only
 *   the icon, in `primary` or `secondary`; `isContained` on `standard` draws
 *   a `surface-container-lowest` container at elevation 1, and on `outlined`
 *   a `surface` one.
 *
 * Spec: https://m3.material.io/components/icon-buttons/{overview,specs,guidelines,accessibility}
 */
const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (props, ref) => {
    if (props.isToggle) {
      return <ToggleIconButton {...props} ref={ref} />;
    }
    return <StandardIconButton {...props} ref={ref} />;
  },
);

IconButton.displayName = "IconButton";

/** What a recipe is called with, where a name may be a project's own. */
type Look = Parameters<IconButtonRecipe>[0];

type Styling = Pick<BaseIconButtonProps, "variant" | "size" | "shape" | "isContained">;

/**
 * How an icon button is drawn: its recipe asked with one look, the same for
 * the root and for each part, and what its group adds. No axis is defaulted
 * here: what a button leaves out is the recipe's.
 */
function useIconButtonStyles({ variant: variantProp, size: sizeProp, shape, isContained }: Styling) {
  const recipe = useRecipe("iconButton", IconButtonRecipeContext, iconButtonRecipe);
  const defaults = configOf(recipe).defaultVariants as {
    variant: IconButtonVariant;
    size: IconButtonSize;
    shape: IconButtonShape;
  };
  const group = useButtonGroup();
  const variant = variantProp ?? defaults.variant;
  const size = sizeProp ?? group?.size ?? defaults.size;
  // A connected group gives the corners; a standard one widens the button
  // that is pressed instead of dipping it.
  const recipeShape = group?.givesCorners ? "none" : shape;
  sayUnknownNames("IconButton", recipe, { variant, size, shape: recipeShape });
  return {
    size,
    layout: group?.classes("iconButton", size) ?? "",
    dataProps: {
      "data-slot": "icon-button",
      "data-variant": variant,
      "data-size": size,
      "data-shape": shape ?? defaults.shape,
    },
    parts: (selection: IconButtonSelection, isDisabled: boolean | undefined) =>
      recipe({
        variant,
        size,
        shape: recipeShape,
        press: group?.takesPress ? "none" : undefined,
        container: isContained === undefined ? undefined : isContained ? "drawn" : "none",
        selection,
        isDisabled,
      } as Look),
  };
}

/** The button's name with its badge's words after it. */
function nameWithBadge(
  ariaLabel: string,
  badge: BadgeValue | undefined,
  badgeLabel: string | undefined,
) {
  const text = badgeAccessibleText(badge, badgeLabel);
  return text === undefined ? ariaLabel : `${ariaLabel}, ${text}`;
}

type IconButtonContentProps = {
  icon: IconComponent;
  isLoading?: boolean;
  badge?: BadgeValue;
  size: IconButtonSize;
  parts: ReturnType<IconButtonRecipe>;
  classNames?: BaseIconButtonProps["classNames"];
};

function IconButtonContent({
  icon: Icon,
  isLoading,
  badge,
  size,
  parts,
  classNames,
}: IconButtonContentProps) {
  const { shown, leaving } = useLeaving(hasBadge(badge) ? badge : undefined);
  return (
    <>
      <div
        data-slot="state-layer"
        className={parts.stateLayer({ className: classNames?.stateLayer })}
      />
      <span
        data-slot="icon-button-icon"
        className={parts.icon({ className: classNames?.icon })}
      >
        {isLoading ? <LoadingGlyph size={iconSizes[size]} /> : <Icon size={iconSizes[size]} />}
        {shown !== undefined ? (
          <Badge {...leaving} value={shown} anchored />
        ) : null}
      </span>
    </>
  );
}

const StandardIconButton = forwardRef<
  HTMLButtonElement,
  StandardIconButtonProps
>((props, ref) => {
  const {
    className,
    classNames,
    isContained,
    variant,
    size: sizeProp,
    shape,
    icon,
    badge,
    badgeLabel,
    isLoading,
    loadingLabel,
    "aria-label": label,
    href,
    target,
    rel,
    routerOptions,
    download,
    ...buttonProps
  } = props;
  const { size, layout, dataProps, parts } = useIconButtonStyles({
    variant,
    size: sizeProp,
    shape,
    isContained,
  });
  const ariaLabel = nameWithBadge(label, badge, badgeLabel);
  // Held here too, and by one callback: a new one at each render would
  // take the element from the caller's and give it back.
  const own = useRef<HTMLButtonElement | null>(null);
  const hold = useCallback(
    (node: HTMLButtonElement | null) => {
      own.current = node;
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );
  // A link refuses nothing, and is given no handler to lose.
  const waiting = useLoadingPress(own, !!isLoading && href === undefined, loadingLabel);

  const baseStyles = composeRenderProps(
    className,
    (className, { isDisabled }: IconButtonRenderProps) =>
      parts("none", isDisabled).base({ className: [layout, className] }),
  );

  const content = (renderProps: IconButtonRenderProps) => (
    <IconButtonContent
      icon={icon}
      isLoading={isLoading}
      badge={badge}
      size={size}
      parts={parts("none", renderProps.isDisabled)}
      classNames={classNames}
    />
  );

  // With `href` the icon button is a React Aria `Link` (a real `<a>`) with
  // the same anatomy and states — a "close" or "back" that navigates.
  if (href !== undefined) {
    const { isDisabled, onPress, onPressStart, onPressEnd, onPressChange } =
      buttonProps;
    return (
      <AriaLink
        {...dataProps}
        href={href}
        target={target}
        rel={rel}
        routerOptions={routerOptions}
        download={download}
        isDisabled={isDisabled}
        onPress={onPress}
        onPressStart={onPressStart}
        onPressEnd={onPressEnd}
        onPressChange={onPressChange}
        className={baseStyles}
        aria-label={ariaLabel}
        ref={ref as unknown as React.Ref<HTMLAnchorElement>}
      >
        {content}
      </AriaLink>
    );
  }

  return (
    <AriaButton
      {...dataProps}
      {...buttonProps}
      {...waiting}
      className={baseStyles}
      aria-label={ariaLabel}
      ref={hold}
    >
      {content}
    </AriaButton>
  );
});

StandardIconButton.displayName = "StandardIconButton";

const ToggleIconButton = forwardRef<HTMLButtonElement, ToggleIconButtonProps>(
  (props, ref) => {
    const {
      isContained,
      variant,
      size: sizeProp,
      shape,
      className,
      classNames,
      icon,
      badge,
      badgeLabel,
      isSelected,
      "aria-label": label,
      ...toggleButtonProps
    } = props;
    const { size, layout, dataProps, parts } = useIconButtonStyles({
      variant,
      size: sizeProp,
      shape,
      isContained,
    });
    const ariaLabel = nameWithBadge(label, badge, badgeLabel);

    const baseStyles = composeRenderProps(
      className,
      (className, { isSelected, isDisabled }) =>
        parts(isSelected ? "selected" : "unselected", isDisabled).base({
          className: [layout, className],
        }),
    );

    return (
      <AriaToggleButton
        {...dataProps}
        {...toggleButtonProps}
        // Only a controlled toggle hands `isSelected` on: `undefined` would
        // be read as uncontrolled anyway, and `false` must not be invented.
        {...(isSelected !== undefined ? { isSelected } : {})}
        className={baseStyles}
        aria-label={ariaLabel}
        ref={ref}
      >
        {(renderProps) => (
          <IconButtonContent
            icon={icon}
            badge={badge}
            size={size}
            parts={parts(renderProps.isSelected ? "selected" : "unselected", renderProps.isDisabled)}
            classNames={classNames}
          />
        )}
      </AriaToggleButton>
    );
  },
);

ToggleIconButton.displayName = "ToggleIconButton";

export default IconButton;
export { IconButton };
