"use client";

import * as React from "react";
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
  type ButtonRenderProps as AriaButtonRenderProps,
  Link as AriaLink,
  type LinkProps as AriaLinkProps,
  ToggleButton as AriaToggleButton,
  type ToggleButtonProps as AriaToggleButtonProps,
  composeRenderProps,
} from "react-aria-components";
import { bounceMotion, pressArea, pressMotion } from "../motion";
import { configOf, extendRecipe, type RecipeExtension, sayOnce, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { focusRing, tv } from "../utils";
import { type IconComponent } from "../icons";
import { type ButtonSize, useButtonGroup } from "./ButtonGroup";
import { LoadingGlyph, useLoadingPress } from "./loading-button";

/**
 * Material's corners of a FAB (`md.comp.fab.*.container.shape`), one class a
 * size, each setting the measure `--fab-corner` that the shape of a FAB reads:
 * the plain FAB's here, and the closed button's of `FabMenu`.
 */
export const fabCorners = {
  small: "[--fab-corner:var(--md-sys-shape-corner-medium)]",
  medium: "[--fab-corner:var(--md-sys-shape-corner-large)]",
  large: "[--fab-corner:var(--md-sys-shape-corner-extra-large)]",
} as const;

/**
 * Material's button, as a recipe: its parts (`slots`), and on each axis
 * (`variant`, `size`, `shape`, `color`) the values Material names. It is the
 * one drawn where neither `ButtonRecipeContext` nor `RecipesProvider` gives
 * one; a project's own is `extendButtonRecipe`.
 */
export const buttonRecipe = tv({
  slots: {
    base: [
      focusRing(),
      // The root does not clip, so that the target of the two smaller sizes
      // may reach beyond it: the state layer takes the rounding itself.
      "group/button relative inline-flex shrink-0 items-center justify-center",
      bounceMotion,
    ],
    stateLayer: [
      // `corner-shape` is not inherited as a radius is: the layer takes it too,
      // so that it stays inside corners a project cut or squared.
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] transition motion-reduce:transition-none pointer-events-none",
      "bg-primary opacity-0 group-hover/button:state-opacity-hover group-data-focus-visible/button:state-opacity-focus group-data-pressed/button:state-opacity-pressed group-data-dragging/button:state-opacity-dragged",
    ],
    content: "relative flex items-center justify-center",
    icon: "shrink-0",
    label: "grow",
  },
  variants: {
    variant: {
      filled: {
        base: "bg-primary text-on-primary hover:shadow-elevation-1",
        stateLayer: "bg-on-primary",
      },
      // `md.comp.button.outlined.*`: an outline-variant outline round
      // on-surface-variant content.
      outlined: {
        base: "border [--press-outline:1px] border-outline-variant bg-transparent text-on-surface-variant",
        stateLayer: "bg-on-surface-variant",
      },
      text: {
        base: "bg-transparent text-[color:var(--md-comp-button-text-label-text-color,var(--md-sys-color-primary))]",
        stateLayer: "bg-[color:var(--md-comp-button-text-label-text-color,var(--md-sys-color-primary))]",
      },
      elevated: {
        base: "bg-surface-container-low text-primary shadow-elevation-1 hover:shadow-elevation-2",
      },
      tonal: {
        base: "bg-secondary-container text-on-secondary-container hover:shadow-elevation-1",
        stateLayer: "bg-on-secondary-container",
      },
      fab: {
        base: "bg-primary text-on-primary shadow-elevation-3 hover:shadow-elevation-4",
        stateLayer: "bg-on-primary",
      },
    },
    // `md.comp.button.<size>.*`: height, side padding, icon-to-label space
    // and label role. The FAB's sizes are its own (compounds below).
    size: {
      xsmall: {
        base: "h-8 px-3",
        content: "gap-1",
        label: "text-label-large font-label-large",
      },
      small: {
        base: "h-10 px-4",
        content: "gap-2",
        label: "text-label-large font-label-large",
      },
      medium: {
        base: "h-14 px-6",
        content: "gap-2",
        label: "text-title-medium font-title-medium",
      },
      large: {
        base: "h-24 px-12",
        content: "gap-3",
        label: "text-headline-small font-headline-small",
      },
      xlarge: {
        base: "h-34 px-16",
        content: "gap-4",
        label: "text-headline-large font-headline-large",
      },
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
    // A FAB with a label.
    isExtended: {
      true: {},
      false: {},
    },
    // Colour role the button is drawn in. `error` is the kit's destructive
    // button: MD3 has none, so it is the same anatomy on the error pair
    // (filled = error / on-error, tonal = error-container, outlined and
    // text = error content). Reserve it for actions that delete or cancel.
    color: {
      primary: {},
      error: {},
    },
    // The corners, by name, whole: at rest, pressed and selected
    // (`md.comp.button.<size>.container.shape.*`,
    // `.pressed.container.shape`, `.selected.container.shape.*`). A pressed
    // button squares a little, a selected round one turns square and a
    // selected square one turns round. The morph is part of the shape: a
    // shape that names no pressed corners does not move. `fab` is every
    // FAB's, whatever the default, on the corner its size sets. `none` is a
    // button whose corners are its group's or drawn for it alone.
    // `square` and `fab` wear the corner shape of the project's DESIGN.md
    // (`--md3-corner-shape`), and a full corner never does: cut, a pill is a
    // sliver. So `round` does not, nor `square` while it is selected: it is
    // round at once, and wears the shape again only as its corner gets small
    // (`--corner-shape-time`, `motion.ts`, `bounceMotion`).
    shape: {
      round:
        "rounded-(--button-corner-full) data-pressed:rounded-(--button-corner-pressed) data-selected:not-data-pressed:rounded-(--button-corner-square)",
      square:
        "rounded-(--button-corner-square) [corner-shape:var(--md3-corner-shape)] data-pressed:rounded-(--button-corner-pressed) data-selected:not-data-pressed:rounded-(--button-corner-full) data-selected:not-data-pressed:[corner-shape:round] [--corner-shape-time:var(--md3-duration-short-4)] data-selected:not-data-pressed:[--corner-shape-time:0s]",
      fab: "rounded-(--fab-corner) [corner-shape:var(--md3-corner-shape)]",
      none: {},
    },
    // What a press does to the whole button. `dip` is the kit's 97 %
    // (`DESIGN.md`, "Motion"); `none` leaves it still, as a button of a
    // standard group is, which widens instead.
    // The dip comes with the growth of the `::before` that keeps the press
    // under the pointer (`motion.ts`, `pressArea`): a dip of a project's own
    // at another depth writes its own.
    press: {
      dip: `${pressMotion.dip} ${pressArea.target}`,
      none: {},
    },
  },
  compoundVariants: [
    // What a size gives a shape and the pointer, kept apart from its value so
    // that a project's own height and padding do not lose them: the three
    // corner measures a shape may read, a FAB's corner in the three sizes a
    // FAB has, and the 48dp target of the two smaller sizes. The full corner
    // stops at three quarters of the size's height: from 9999px a corner looks
    // round for most of its way to a small one, and then bounces to below 0, a
    // square. Three quarters and not half, so that a button drawn up to 1.5
    // times its size's height is still a pill. They read Material's shape
    // tokens where the button is, so a part of a page that sets those tokens
    // is followed.
    { size: "xsmall", class: { base: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(6))] [--button-corner-square:var(--md-sys-shape-corner-medium)] [--button-corner-pressed:var(--md-sys-shape-corner-small)] before:absolute before:inset-[min(50%-1.5rem,-1*var(--press-outline,0px))] before:content-['']" } },
    { size: "small", class: { base: ["[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(7.5))] [--button-corner-square:var(--md-sys-shape-corner-medium)] [--button-corner-pressed:var(--md-sys-shape-corner-small)] before:absolute before:inset-[min(50%-1.5rem,-1*var(--press-outline,0px))] before:content-['']", fabCorners.small] } },
    { size: "medium", class: { base: ["[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(10.5))] [--button-corner-square:var(--md-sys-shape-corner-large)] [--button-corner-pressed:var(--md-sys-shape-corner-medium)]", fabCorners.medium] } },
    { size: "large", class: { base: ["[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(18))] [--button-corner-square:var(--md-sys-shape-corner-extra-large)] [--button-corner-pressed:var(--md-sys-shape-corner-large)]", fabCorners.large] } },
    { size: "xlarge", class: { base: "[--button-corner-full:min(var(--md-sys-shape-corner-full),--spacing(25.5))] [--button-corner-square:var(--md-sys-shape-corner-extra-large)] [--button-corner-pressed:var(--md-sys-shape-corner-large)]" } },
    {
      color: "error",
      variant: "filled",
      class: { base: "bg-error text-on-error", stateLayer: "bg-on-error" },
    },
    {
      color: "error",
      variant: "tonal",
      class: {
        base: "bg-error-container text-on-error-container",
        stateLayer: "bg-on-error-container",
      },
    },
    {
      color: "error",
      variant: ["outlined", "text", "elevated"],
      class: { base: "text-error", stateLayer: "bg-error" },
    },
    { color: "error", variant: "outlined", class: { base: "border-error" } },
    // The outline's width follows the size.
    { variant: "outlined", size: "large", class: { base: "border-2 [--press-outline:2px]" } },
    { variant: "outlined", size: "xlarge", class: { base: "border-3 [--press-outline:3px]" } },
    // Toggle colours, `md.comp.button.<variant>.(un)selected.*`.
    {
      variant: "filled",
      selection: "unselected",
      class: {
        base: "bg-surface-container text-on-surface-variant",
        stateLayer: "bg-on-surface-variant",
      },
    },
    {
      variant: "tonal",
      selection: "selected",
      class: { base: "bg-secondary text-on-secondary", stateLayer: "bg-on-secondary" },
    },
    {
      variant: "outlined",
      selection: "selected",
      class: {
        base: "bg-inverse-surface text-inverse-on-surface border-transparent",
        stateLayer: "bg-inverse-on-surface",
      },
    },
    {
      variant: "elevated",
      selection: "selected",
      class: { base: "bg-primary text-on-primary", stateLayer: "bg-on-primary" },
    },
    // FAB sizes: square, the icon alone.
    { variant: "fab", size: "small", class: { base: "w-10 h-10 p-0" } },
    { variant: "fab", size: "medium", class: { base: "w-14 h-14 p-0" } },
    { variant: "fab", size: "large", class: { base: "w-24 h-24 p-0" } },
    // The extended FAB: as wide as its label, on the large corner.
    { shape: "fab", isExtended: true, class: { base: "rounded-shape-large" } },
    // Keyed by the state alone, which only a FAB has: a project's own `fab`
    // variant keeps this layout.
    {
      isExtended: true,
      class: {
        base: "w-auto h-auto min-h-14 px-4 py-2",
        content: "gap-2",
        label: "text-label-large font-label-large",
      },
    },
    // Disabled (`md.comp.button.disabled.*`): content `on-surface` at 38 %,
    // a drawn container `on-surface` at 10 %, an outline at 12 %, no
    // elevation.
    {
      isDisabled: true,
      class: {
        base: "pointer-events-none bg-on-surface/10 text-on-surface/38 shadow-none",
      },
    },
    { isDisabled: true, variant: "text", class: { base: "bg-transparent" } },
    {
      isDisabled: true,
      variant: "outlined",
      class: { base: "bg-transparent border-on-surface/12" },
    },
  ],
  defaultVariants: {
    variant: "filled",
    size: "small",
    selection: "none",
    isDisabled: false,
    isExtended: false,
    color: "primary",
    shape: "round",
    press: "dip",
  },
});

/** The type of a button recipe: Material's, or a project's extension of it. */
export type ButtonRecipe = typeof buttonRecipe;

/** What a project adds to a button's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type ButtonRecipeExtension = RecipeExtension<
  "base" | "stateLayer" | "content" | "icon" | "label",
  {
    variant: keyof ButtonVariants | "fab";
    shape: keyof ButtonShapes | "fab" | "none";
    size: ButtonSize;
    color: ButtonColor;
    press: ButtonPress;
  },
  {
    selection?: ButtonSelection | ButtonSelection[];
    isDisabled?: boolean;
    isExtended?: boolean;
  },
  {
    variant: keyof ButtonVariants;
    shape: keyof ButtonShapes;
    size: ButtonSize;
    color: ButtonColor;
    press: ButtonPress;
  }
>;

declare module "../recipes-provider" {
  interface Recipes {
    button: ButtonRecipe;
  }
}

/**
 * A project's button: a recipe (Material's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `button`, with the project's other recipes, every
 * button under it is drawn with it.
 *
 *   const recipe = extendButtonRecipe({
 *     variants: {
 *       shape: { cut: "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel]" },
 *       variant: { quiet: { base: "bg-surface-container text-on-surface", stateLayer: "bg-on-surface" } },
 *     },
 *     compoundVariants: [
 *       { variant: "quiet", color: "error", class: { base: "text-error", stateLayer: "bg-error" } },
 *     ],
 *     defaultVariants: { shape: "cut" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Button" {
 *     interface ButtonShapes { cut: true }
 *     interface ButtonVariants { quiet: true }
 *   }
 *
 * What a value may read: the state of the button as React Aria marks it
 * (`data-pressed:`, `data-selected:`, `data-hovered:`, `data-focus-visible:`,
 * `data-disabled:`, and `aria-expanded:` while a menu or a popover it opened
 * is open, which is how a value tells that from a press), and the size's three
 * corner measures (`rounded-(--button-corner-full)`,
 * `rounded-(--button-corner-square)`, `rounded-(--button-corner-pressed)`).
 *
 * A variant of the project's says what it is in `color="error"` with a rule
 * of its own, as above, and so does one of Material's the project replaced: a
 * replaced `filled` keeps none of Material's rules, its error and its
 * unselected toggle's colours included. A button that asks a colour its
 * variant has no rule for says so in the console, as a name the recipe does
 * not have does.
 *
 * A FAB's corners are the shape `fab`, which no button asks for by name and no
 * default changes: a project gives its own (`variants: { shape: { fab: cut } }`)
 * to the FAB and to the extended FAB at once, or tells the two apart with a
 * rule (`{ shape: "fab", isExtended: true, class }`). Its value may read the
 * FAB's corner, which the size sets (`rounded-(--fab-corner)`: 12, 16 or 28dp
 * in Material's `small`, `medium` and `large`). Corners written in a
 * project's variant `fab` lose to that shape.
 *
 * A size of the project's own (`variants.size.small`) keeps the size's
 * corner measures and 48dp target, which are rules of the recipe.
 */
export function extendButtonRecipe(
  extension: ButtonRecipeExtension,
  from: ButtonRecipe = buttonRecipe,
): ButtonRecipe {
  return extendRecipe("Button", from, extension);
}

/** A recipe for the buttons under it alone. It wins over `RecipesProvider`,
    the usual way, wherever each one sits; empty where none is given. */
export const ButtonRecipeContext = React.createContext<ButtonRecipe | null>(null);

const useButtonRecipe = () => useRecipe("button", ButtonRecipeContext, buttonRecipe);

/** What a recipe is called with, where a name may be a project's own. */
type Look = Parameters<ButtonRecipe>[0];

type Named = { variant?: string; size?: string; shape?: string; color?: string };

/** The recipe's default on each axis: what a button takes where it names none. */
const defaultsOf = (recipe: ButtonRecipe) => configOf(recipe).defaultVariants as Required<Named>;

/** The colour Material draws with no rule of its own: `primary`. */
const materialColor = defaultsOf(buttonRecipe).color;

/**
 * Says, as an error in the console and once each, a name the recipe does not
 * have, and a variant of the project's asked a colour it has no rule for:
 * either draws a button with classes missing, in silence otherwise.
 */
function checkLook(recipe: ButtonRecipe, look: Named) {
  sayUnknownNames("Button", recipe, look);
  // Material's rules for a colour name Material's variants, and a variant of
  // the project's, new or replaced, has its own, for every colour but the one
  // Material draws plain. A colour the project replaced says what it is itself.
  const { variant, color } = look;
  if (!variant || !color || color === materialColor) return;
  const { variants, compoundVariants } = configOf(recipe);
  const isMaterials = (axis: string, name: string) =>
    variants[axis]?.[name] === configOf(buttonRecipe).variants[axis]?.[name];
  if (isMaterials("variant", variant) || !isMaterials("color", color)) return;
  const names = (rule: Record<string, unknown>, axis: string, name: string) =>
    ([] as unknown[]).concat(rule[axis]).includes(name);
  if (!compoundVariants.some((rule) => names(rule, "variant", variant) && names(rule, "color", color))) {
    sayOnce(
      `Button: the variant "${variant}" has no rule for color "${color}". Add { variant: "${variant}", color: "${color}", class } to the recipe's compoundVariants.`,
    );
  }
}

/** `md.comp.fab.*.icon.size`, for the plain FAB and the closed button of
 *  `FabMenu`. An extended FAB's icon is 24dp at every size. */
export const fabIconSizes: Record<FabSize, number> = { small: 24, medium: 24, large: 36 };

/** `md.comp.button.<size>.icon.size`. */
const iconSizes: Record<ButtonSize, number> = {
  xsmall: 20,
  small: 20,
  medium: 24,
  large: 32,
  xlarge: 40,
};

/**
 * The names `shape` takes: Material's two. A project that adds a shape to its
 * recipe adds its name here (`extendButtonRecipe` shows how).
 */
export interface ButtonShapes {
  round: true;
  square: true;
}

/** The names `variant` takes, the FAB aside: Material's five, open as `ButtonShapes` is. */
export interface ButtonVariants {
  filled: true;
  outlined: true;
  text: true;
  elevated: true;
  tonal: true;
}

type ShapeName = keyof ButtonShapes;

/** The colour roles a button is drawn in. */
type ButtonColor = "primary" | "error";
/** What a press does to the whole button (the recipe's `press` axis). */
type ButtonPress = "dip" | "none";
/** What a button is as a toggle: `none` where it is not one. */
type ButtonSelection = "none" | "unselected" | "selected";

/**
 * A shape a project draws for itself: the corner classes of the button at
 * rest and in each state, as whole class names (Tailwind reads only those).
 * They take the place of Material's (`rounded-shape-*`, and what a press and
 * a selection turn them into), so what is left out does not happen: corners
 * with no `data-pressed:` class keep their shape under a press.
 *
 *   const cut = defineButtonShape(
 *     "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel] " +
 *     "data-pressed:rounded-tr-[6px] data-pressed:rounded-bl-[6px]",
 *   );
 *
 * The focus ring, the outlined variant's line, the elevation and the state
 * layer follow a shape made of `border-radius` and `corner-shape`. A shape
 * made with `clip-path` cuts the ring and the shadow off: not this seam's.
 */
export type CustomButtonShape = { corners: string };

/** Names a project's shape: see `CustomButtonShape`. */
export const defineButtonShape = (corners: string): CustomButtonShape => ({ corners });

type ButtonShape = ShapeName | CustomButtonShape;

/** The shape as `data-shape` says it. */
const shapeName = (shape: ButtonShape | undefined, recipe: ButtonRecipe) =>
  typeof shape === "object" ? "custom" : (shape ?? defaultsOf(recipe).shape);
type CommonVariant = keyof ButtonVariants;
type FabSize = "small" | "medium" | "large";

/** The interaction states the button styles read — common to React Aria's
 *  `Button` and `Link` render props, so one `className` fits both. */
type ButtonRenderProps = Pick<
  AriaButtonRenderProps,
  "isHovered" | "isPressed" | "isFocused" | "isFocusVisible" | "isDisabled"
>;

type BaseButtonProps = {
  children?: React.ReactNode;
  /** Leading icon component, e.g. any lucide-react icon. With no children
   *  the button draws the icon alone, and takes an `aria-label`. */
  icon?: IconComponent;
  /** The action this button started is running: a round arc, or the glyph the
   *  project chose, takes the icon's place, and the button refuses every
   *  press until it is false again: the pointer, the keyboard, a click from
   *  code, and what a trigger around it (a menu, a select, a file trigger)
   *  would open. Tab and Escape still work. It keeps its look, its place in
   *  the tab order and the focus, and `isDisabled` is ignored meanwhile. A
   *  submit button stays one and sends nothing, by Enter in a field either.
   *  Its form can still be sent another way, by a second submit button or by
   *  `form.requestSubmit()`: guard `onSubmit` where it has one.
   *  That holds for a button; a link (`href`) and a toggle (`isToggle`)
   *  draw the glyph and still act. The glyph and its words are chosen once,
   *  with `extendLoadingButtonRecipe`. */
  isLoading?: boolean;
  /** What a screen reader hears when the button starts loading while it
   *  holds the focus: the project's words (`extendLoadingButtonRecipe`), or
   *  "Loading". Say what is happening ("Saving") and in the page's language.
   *  What comes of it is the page's to say, in a snackbar or a
   *  `role="status"` line. */
  loadingLabel?: string;
  /**
   * `round` (default) or `square`, Material's two shapes, or one the project
   * named in its recipe (`extendButtonRecipe`), or one drawn for this button
   * alone (`defineButtonShape`). Left out, it is the recipe's default:
   * `round` in Material's. A FAB keeps its own corners, and a button of a
   * connected group its group's (`extendButtonGroupRecipe`).
   */
  shape?: ButtonShape;
  color?: ButtonColor;
  /** Classes for the named parts. */
  classNames?: { icon?: string; label?: string };
};

type CommonSizing =
  | {
      variant?: CommonVariant;
      /**
       * Material's five sizes: 32, 40, 56, 96 and 136 pixels tall. Default
       * `small` (40), Material's, or the size of the group the button is in.
       */
      size?: ButtonSize;
    }
  | {
      variant: "fab";
      /** The FAB's three sizes: 40, 56 (default) and 96 pixels square. */
      size?: FabSize;
    };

type StandardButtonProps = BaseButtonProps &
  CommonSizing &
  Omit<AriaButtonProps, "className" | "children"> &
  Pick<AriaLinkProps, "href" | "target" | "rel" | "routerOptions" | "download"> & {
    isToggle?: false;
    className?: string | ((renderProps: ButtonRenderProps) => string);
  };

type ToggleButtonProps = Omit<BaseButtonProps, "color"> &
  Omit<AriaToggleButtonProps, "className" | "children"> & {
    /** A toggle: `isSelected`/`defaultSelected`, `onChange`. A text button
     *  cannot toggle (Material gives it no selected state). */
    isToggle: true;
    variant?: Exclude<CommonVariant, "text">;
    size?: ButtonSize;
    className?:
      | string
      | ((renderProps: ButtonRenderProps & { isSelected: boolean }) => string);
  };

export type ButtonProps = StandardButtonProps | ToggleButtonProps;

/** React Aria's `render` for a link that always has its `href`: the props
 *  are an anchor's, never those of the `<span>` a link with no address is. */
export type LinkRender = (
  props: React.DetailedHTMLProps<
    React.AnchorHTMLAttributes<HTMLAnchorElement>,
    HTMLAnchorElement
  >,
  renderProps: Parameters<NonNullable<AriaLinkProps["render"]>>[1],
) => React.ReactElement;

type OmitFromEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/**
 * The props of a button that is a link. Its `render` is the link's: it draws
 * the anchor, so a router's own link takes its place.
 *
 *   <Button href="/about" render={(props) => <NextLink {...props} />}>
 */
export type ButtonLinkProps = OmitFromEach<StandardButtonProps, "href" | "render"> & {
  href: string;
  render?: LinkRender;
};

/** `Button` as it is called: with `href` and the link's `render`, or as
 *  `ButtonProps` says. */
type ButtonComponent = {
  (props: ButtonLinkProps & React.RefAttributes<HTMLButtonElement>): React.ReactNode;
  (props: ButtonProps & React.RefAttributes<HTMLButtonElement>): React.ReactNode;
  displayName?: string;
};

/**
 * MD3 common button, in Material's five colour styles (`variant`: filled,
 * outlined, text, elevated, tonal), five sizes (`size`) and two shapes
 * (`shape`), as a button, a link with `href`, or a toggle with `isToggle`.
 * Those names and their defaults are Material's recipe (`buttonRecipe`); a
 * project adds its own shapes and variants, changes a default or a pressed
 * shape, and turns the dip off, with `extendButtonRecipe` and
 * `RecipesProvider` (`docs/theming.md`, "A component's recipe").
 * `variant="fab"` is the FAB, and with children the extended FAB; its corners
 * are the recipe's shape `fab`: 12dp, 16dp or 28dp at `small`, `medium` or
 * `large`, and 16dp extended. Its icon is 24dp, and 36dp in a `large` FAB with
 * no label.
 * `color="error"` is the destructive button (see the styles).
 *
 * | `size` | height | side padding | icon | icon–label | label | outline |
 * | --- | --- | --- | --- | --- | --- | --- |
 * | `xsmall` | 32dp | 12dp | 20dp | 4dp | label-large | 1dp |
 * | `small` (default) | 40dp | 16dp | 20dp | 8dp | label-large | 1dp |
 * | `medium` | 56dp | 24dp | 24dp | 8dp | title-medium | 1dp |
 * | `large` | 96dp | 48dp | 32dp | 12dp | headline-small | 2dp |
 * | `xlarge` | 136dp | 64dp | 40dp | 16dp | headline-large | 3dp |
 *
 * Corners, which bounce from one to the next (`DESIGN.md`, "Motion"):
 * `round` is full; `square` is 12/12/16/28/28dp. Pressed, both
 * shapes take 8/8/12/16/16dp; selected, a round toggle turns square and a
 * square one round. `square` and the FAB wear the corner shape the project's
 * DESIGN.md gives (`--md3-corner-shape`), but never on a full corner. Toggle colours are Material's per style: filled
 * unselected `surface-container` on `on-surface-variant`, selected
 * `primary`; tonal selected `secondary`; outlined selected `inverse-surface`;
 * elevated selected `primary`. Disabled, the content is `on-surface` at
 * 38 %, a drawn container `on-surface` at 10 %, an outline at 12 %.
 *
 * **Target.** `xsmall` and `small` are drawn under Material's 48dp target, so
 * each answers over an invisible area 48 pixels tall (and at least 48 wide)
 * centred on it. Leave that much room around it.
 *
 * With `href` it is React Aria's `Link`, and takes what a router's own link
 * hands the component it wraps: its hover, focus and touch handlers,
 * `aria-current` and any `data-*`; its `render` draws the anchor, so a
 * router's own link takes its place (`ButtonLinkProps`). What only a button
 * takes (`type`, the `form*` props, `isPending`) stays off the link.
 *
 * Loading (`isLoading`), it refuses every press and draws the wait in the
 * icon's place, at the icon's size and in the content's colour: the glyph the
 * project gave its loading buttons (`extendLoadingButtonRecipe`), else the
 * shapes it gave its loading indicator (`extendLoadingIndicatorRecipe`), else
 * a round arc. No `LoadingIndicator` is placed in it by hand.
 *
 * In a `ButtonGroup` it takes the group's size where it sets none, and the
 * group's corners and pressed width.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `icon`
 * (`button-icon`), `label` (`button-label`). The root is
 * `data-slot="button"` with `data-variant`, `data-size` and `data-shape`,
 * and takes `className`.
 *
 * Deviations, by name:
 * - **Press.** A pressed button dips to 97 % (`DESIGN.md`, "Motion"), which
 *   Material does not ask for. It stays dipped while a menu or a popover it
 *   opened is open. In a standard `ButtonGroup` it widens, as Material's
 *   does, and does not dip. The dip is the recipe's `press` axis (`dip`,
 *   the default, or `none`). It and the area that keeps the press are the
 *   button's `scale`, `transition` and `::before`: a `className` that sets
 *   one of these replaces the kit's.
 * - **Full corner.** A full corner is written as three quarters of the
 *   size's height, or the theme's `full` where that is smaller
 *   (`--button-corner-full`), so that its bounce is seen. A `className` that
 *   draws the button more than 1.5 times its size's height sets it too.
 * - **Widths.** Material's narrow, default and wide widths for icon-only
 *   buttons are not built; an icon-only button is as wide as its padding.
 *
 * Spec: https://m3.material.io/components/buttons/{overview,specs,guidelines,accessibility};
 * the `fab` variant:
 * https://m3.material.io/components/floating-action-button/{overview,specs,guidelines,accessibility}
 * and https://m3.material.io/components/extended-fab/{overview,specs,guidelines,accessibility}
 */
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (props, ref) => {
    if (props.isToggle) return <ToggleCommonButton {...props} ref={ref} />;
    return <StandardButton {...props} ref={ref} />;
  },
) as ButtonComponent;

Button.displayName = "Button";

/** The size, shape and press a button draws with, by its group: a FAB is in
 *  none, a connected group gives its buttons their corners, and a standard
 *  one widens the button that is pressed instead of dipping it. */
function useButtonLayout(
  recipe: ButtonRecipe,
  variant: string,
  sizeProp: ButtonSize | undefined,
  shape: ButtonShape | undefined,
) {
  const isFab = variant === "fab";
  const inGroup = useButtonGroup();
  const group = isFab ? null : inGroup;
  const size =
    sizeProp ?? (isFab ? "medium" : (group?.size ?? (defaultsOf(recipe).size as ButtonSize)));
  const isCustom = typeof shape === "object";
  // The corners the recipe does not draw: a group's, or those drawn for this
  // button alone.
  const own = isCustom && !group?.givesCorners && !isFab ? shape.corners : "";
  const corners = `${own} ${group?.classes("button", size) ?? ""}`;
  // The area that keeps the press under the pointer: the two smaller sizes
  // draw the 48dp target (the recipe's), the others their own box.
  const area = group?.takesPress || size === "xsmall" || size === "small" ? "" : pressArea.box;
  // The shape the recipe draws: a FAB's own, none where the corners are a
  // group's or drawn for this button alone, else the name (the recipe's
  // default where none is given).
  const recipeShape = isFab ? "fab" : group?.givesCorners || isCustom ? "none" : shape;
  // Left out, the press is the recipe's default.
  const press = group?.takesPress ? ("none" as const) : undefined;
  return { size, layout: `${corners} ${area}`, recipeShape, press };
}

type ContentProps = {
  styleProps: Look;
  size: ButtonSize;
  icon?: IconComponent;
  isLoading?: boolean;
  isFab: boolean;
  isExtendedFab: boolean;
  children?: React.ReactNode;
  classNames?: BaseButtonProps["classNames"];
};

function ButtonContent({
  styleProps,
  size,
  icon: Icon,
  isLoading,
  isFab,
  isExtendedFab,
  children,
  classNames,
}: ContentProps) {
  const recipe = useButtonRecipe();
  const { stateLayer, content, icon, label } = recipe(styleProps);
  const iconSize = isExtendedFab ? 24 : isFab ? fabIconSizes[size as FabSize] : iconSizes[size];
  const hasLabel = isExtendedFab || (!isFab && children !== undefined);
  return (
    <>
      <div data-slot="state-layer" className={stateLayer()} />
      <div className={content()}>
        {isLoading ? (
          <LoadingGlyph size={iconSize} className={icon({ className: classNames?.icon })} />
        ) : (
          Icon && (
            <span data-slot="button-icon" className={icon({ className: `inline-flex ${classNames?.icon ?? ""}` })}>
              <Icon size={iconSize} />
            </span>
          )
        )}
        {hasLabel && (
          <span
            data-slot="button-label"
            className={label({ className: classNames?.label })}
          >
            {children}
          </span>
        )}
      </div>
    </>
  );
}

/** What only a `<button>` takes: a link given `href` submits no form and has
 *  no pending state. */
const buttonOnlyProps = [
  "type",
  "form",
  "formAction",
  "formEncType",
  "formMethod",
  "formNoValidate",
  "formTarget",
  "name",
  "value",
  "isPending",
  "preventFocusOnPress",
  "isToggle",
] as const;

/** The button's props less those only a `<button>` takes. */
function withoutButtonOnly<P extends object>(
  props: P,
): Omit<P, (typeof buttonOnlyProps)[number]> {
  const rest = { ...props } as Record<string, unknown>;
  for (const key of buttonOnlyProps) delete rest[key];
  return rest as Omit<P, (typeof buttonOnlyProps)[number]>;
}

const StandardButton = React.forwardRef<HTMLButtonElement, StandardButtonProps>(
  (props, ref) => {
    const {
      className,
      classNames,
      children,
      isLoading,
      loadingLabel,
      variant: variantProp,
      size: sizeProp,
      shape: shapeProp,
      color: colorProp,
      icon,
      href,
      target,
      rel,
      routerOptions,
      download,
      ...buttonProps
    } = props;

    // Held here too, and by one callback: a new one at each render would
    // take the element from the caller's and give it back.
    const own = React.useRef<HTMLButtonElement | null>(null);
    const hold = React.useCallback(
      (node: HTMLButtonElement | null) => {
        own.current = node;
        if (typeof ref === "function") return ref(node);
        if (ref) ref.current = node;
      },
      [ref],
    );
    // A link refuses nothing, and is given no handler to lose.
    const waiting = useLoadingPress(own, !!isLoading && href === undefined, loadingLabel);

    const recipe = useButtonRecipe();
    // No axis is defaulted here: what a button leaves out is the recipe's.
    const variant = variantProp ?? defaultsOf(recipe).variant;
    const color = colorProp ?? defaultsOf(recipe).color;
    const isFab = variant === "fab";
    const isExtendedFab = isFab && children !== undefined;
    const shape = shapeProp;
    const { size, layout, recipeShape, press } = useButtonLayout(recipe, variant, sizeProp, shape);
    checkLook(recipe, { variant, size, color, shape: recipeShape });

    const baseStyles = composeRenderProps(
      className,
      (className, renderProps: ButtonRenderProps) =>
        recipe({
          variant,
          size,
          color,
          shape: recipeShape,
          press,
          isDisabled: renderProps.isDisabled,
          isExtended: isExtendedFab,
        } as Look).base({ className: [layout, className] }),
    );

    const content = (renderProps: ButtonRenderProps) => (
      <ButtonContent
        styleProps={{
          variant,
          size,
          color,
          shape: recipeShape,
          press,
          isDisabled: renderProps.isDisabled,
          isExtended: isExtendedFab,
        } as Look}
        size={size}
        icon={icon}
        isLoading={isLoading}
        isFab={isFab}
        isExtendedFab={isExtendedFab}
        classNames={classNames}
      >
        {children}
      </ButtonContent>
    );

    const dataProps = {
      "data-slot": "button",
      "data-variant": variant,
      "data-size": size,
      "data-shape": isFab ? undefined : shapeName(shape, recipe),
      "data-color": color,
    };

    if (href !== undefined) {
      // What only a button takes stays off the link: it submits no form and
      // has no pending state. The rest is the link's own (its press, hover,
      // focus and keyboard handlers, `aria-*`, `data-*`, the DOM events a
      // router's link passes, such as `onMouseEnter` to preload), and React
      // Aria's `Link` keeps of it what an anchor takes (`filterDOMProps`).
      // `render` is the link's here (`ButtonLinkProps`): it draws the anchor.
      const linkProps = withoutButtonOnly(buttonProps);
      return (
        <AriaLink
          {...dataProps}
          // The handlers are typed on the button's element, as the ref is;
          // the anchor is the element they are given when `href` is set.
          {...(linkProps as unknown as Omit<AriaLinkProps, "className" | "children">)}
          href={href}
          target={target}
          rel={rel}
          routerOptions={routerOptions}
          download={download}
          className={baseStyles}
          // The public ref type stays the button's; an anchor is what lands
          // in it when `href` is set.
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
        ref={hold}
      >
        {content}
      </AriaButton>
    );
  },
);

StandardButton.displayName = "StandardButton";

const ToggleCommonButton = React.forwardRef<HTMLButtonElement, ToggleButtonProps>(
  (props, ref) => {
    const {
      className,
      classNames,
      children,
      isLoading,
      variant: variantProp,
      size: sizeProp,
      shape: shapeProp,
      icon,
      isSelected,
      ...toggleProps
    } = props;
    const shape = shapeProp;
    const recipe = useButtonRecipe();
    const variant = variantProp ?? defaultsOf(recipe).variant;
    const { size, layout, recipeShape, press } = useButtonLayout(recipe, variant, sizeProp, shape);
    checkLook(recipe, { variant, size, shape: recipeShape });

    const baseStyles = composeRenderProps(
      className,
      (className, renderProps) =>
        recipe({
          variant,
          size,
          // A toggle has one colour, whatever the recipe's default.
          color: materialColor,
          shape: recipeShape,
          press,
          isDisabled: renderProps.isDisabled,
          selection: renderProps.isSelected ? "selected" : "unselected",
        } as Look).base({ className: [layout, className] }),
    );

    return (
      <AriaToggleButton
        data-slot="button"
        data-variant={variant}
        data-size={size}
        data-shape={shapeName(shape, recipe)}
        {...toggleProps}
        // Only a controlled toggle hands `isSelected` on: `undefined` would
        // be read as uncontrolled anyway, and `false` must not be invented.
        {...(isSelected !== undefined ? { isSelected } : {})}
        className={baseStyles}
        ref={ref}
      >
        {(renderProps) => (
          <ButtonContent
            styleProps={{
              variant,
              size,
              color: materialColor,
              shape: recipeShape,
              press,
              isDisabled: renderProps.isDisabled,
              selection: renderProps.isSelected ? "selected" : "unselected",
            } as Look}
            size={size}
            icon={icon}
            isLoading={isLoading}
            isFab={false}
            isExtendedFab={false}
            classNames={classNames}
          >
            {children}
          </ButtonContent>
        )}
      </AriaToggleButton>
    );
  },
);

ToggleCommonButton.displayName = "ToggleCommonButton";

export default Button;
export { Button };
export type { ButtonSize };
