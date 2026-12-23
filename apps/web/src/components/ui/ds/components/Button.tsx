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
import { pressArea, pressMotion } from "../motion";
import { announce, focusRing, tv } from "../utils";
import { type IconComponent, SpinnerIcon } from "../icons";
import {
  ButtonGroupContext,
  type ButtonSize,
  connectedItemStyles,
  splitItemStyles,
  standardPressedButtonStyles,
} from "./ButtonGroup";

/**
 * Material's button, as a recipe: its parts (`slots`), and on each axis
 * (`variant`, `size`, `shape`, `color`) the values Material names. It is the
 * one drawn where `ButtonRecipeContext` gives none; a project's own is
 * `extendButtonRecipe`.
 */
export const buttonRecipe = tv({
  slots: {
    base: [
      focusRing(),
      // The root does not clip, so that the target of the two smaller sizes
      // may reach beyond it: the state layer takes the rounding itself.
      "group/button relative inline-flex shrink-0 items-center justify-center transition-all motion-reduce:transition-none duration-short-4 ease-standard",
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
        base: "bg-primary text-on-primary shadow-elevation-3 rounded-shape-full hover:shadow-elevation-4",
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
    // shape that names no pressed corners does not move. `none` is a button
    // whose corners are its group's, a FAB's or drawn for it alone.
    shape: {
      round:
        "rounded-shape-full data-pressed:rounded-(--button-corner-pressed) data-selected:not-data-pressed:rounded-(--button-corner-square)",
      square:
        "rounded-(--button-corner-square) data-pressed:rounded-(--button-corner-pressed) data-selected:not-data-pressed:rounded-shape-full",
      none: {},
    },
    // What a press does to the whole button. `dip` is the kit's 97 %
    // (`DESIGN.md`, "Motion"); `none` leaves it still, as a button of a
    // standard group is, which widens instead.
    // The dip comes with the growth of the `::before` that keeps the press
    // under the pointer (`motion.ts`, `pressArea`): a dip of a project's own
    // at another depth writes its own.
    press: {
      dip: `${pressMotion.all} ${pressArea.target}`,
      none: {},
    },
  },
  compoundVariants: [
    // What a size gives a shape and the pointer, kept apart from its value so
    // that a project's own height and padding do not lose them: the two
    // corner measures a shape may read, and the 48dp target of the two
    // smaller sizes. They read Material's shape tokens where the button is,
    // so a part of a page that sets those tokens is followed.
    { size: "xsmall", class: { base: "[--button-corner-square:var(--md-sys-shape-corner-medium)] [--button-corner-pressed:var(--md-sys-shape-corner-small)] before:absolute before:inset-[min(50%-1.5rem,-1*var(--press-outline,0px))] before:content-['']" } },
    { size: "small", class: { base: "[--button-corner-square:var(--md-sys-shape-corner-medium)] [--button-corner-pressed:var(--md-sys-shape-corner-small)] before:absolute before:inset-[min(50%-1.5rem,-1*var(--press-outline,0px))] before:content-['']" } },
    { size: "medium", class: { base: "[--button-corner-square:var(--md-sys-shape-corner-large)] [--button-corner-pressed:var(--md-sys-shape-corner-medium)]" } },
    { size: "large", class: { base: "[--button-corner-square:var(--md-sys-shape-corner-extra-large)] [--button-corner-pressed:var(--md-sys-shape-corner-large)]" } },
    { size: "xlarge", class: { base: "[--button-corner-square:var(--md-sys-shape-corner-extra-large)] [--button-corner-pressed:var(--md-sys-shape-corner-large)]" } },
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
    color: "primary",
    shape: "round",
    press: "dip",
  },
});

/** The type of a button recipe: Material's, or a project's extension of it. */
export type ButtonRecipe = typeof buttonRecipe;

type Slot = "base" | "stateLayer" | "content" | "icon" | "label";
/** A value's classes: for the root, or for the parts it names. */
type SlotClasses = string | Partial<Record<Slot, string>>;
type OneOrMore<T> = T | T[];

/**
 * What a project adds to a recipe, or puts in place of a value of it.
 *
 * - `slots`: classes added to a part before its values, for what no value
 *   sets (`uppercase` on the label). A value that sets the same property
 *   wins: change the value instead.
 * - `variants`: values on an axis. A new name is added; **a name the recipe
 *   already has is replaced whole**, so a project's `round` has no corner of
 *   Material's left, nor its press.
 * - `compoundVariants`: rules for values together (`{ variant: "quiet",
 *   color: "error", class }`). They come after the recipe's own, and win
 *   where they set the same property.
 * - `defaultVariants`: which value a button takes where it names none.
 *
 * A name that is not the recipe's (a part, an axis, a value a rule or a
 * default names) is an error when the recipe is made.
 */
export type ButtonRecipeExtension = {
  slots?: Partial<Record<Slot, string>>;
  variants?: {
    variant?: Partial<Record<keyof ButtonVariants | "fab", SlotClasses>>;
    shape?: Partial<Record<keyof ButtonShapes | "none", SlotClasses>>;
    size?: Partial<Record<ButtonSize, SlotClasses>>;
    color?: Partial<Record<ButtonColor, SlotClasses>>;
    press?: Partial<Record<ButtonPress, SlotClasses>>;
  };
  compoundVariants?: Array<{
    variant?: OneOrMore<keyof ButtonVariants | "fab">;
    shape?: OneOrMore<keyof ButtonShapes | "none">;
    size?: OneOrMore<ButtonSize>;
    color?: OneOrMore<ButtonColor>;
    press?: OneOrMore<ButtonPress>;
    selection?: OneOrMore<"none" | "unselected" | "selected">;
    isDisabled?: boolean;
    class: SlotClasses;
  }>;
  defaultVariants?: {
    variant?: keyof ButtonVariants;
    shape?: keyof ButtonShapes;
    size?: ButtonSize;
    color?: ButtonColor;
    press?: ButtonPress;
  };
};

type RecipeConfig = {
  slots: Record<string, unknown>;
  variants: Record<string, Record<string, unknown>>;
  compoundVariants: Array<Record<string, unknown>>;
  defaultVariants: Record<string, unknown>;
};

const configOf = (recipe: ButtonRecipe) => recipe as unknown as RecipeConfig;

/** Refuses a name the recipe does not have, saying which it has. */
function known(what: string, name: string, names: string[]) {
  if (!names.includes(name)) {
    throw new Error(
      `Button recipe: ${what} "${name}" is not one of ${names.map((n) => `"${n}"`).join(", ")}.`,
    );
  }
}

/**
 * A project's button: a recipe (Material's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `ButtonRecipeContext`, every button under it is drawn with it.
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
 * is open, which is how a value tells that from a press), and the size's two
 * corner measures (`rounded-(--button-corner-square)`,
 * `rounded-(--button-corner-pressed)`).
 *
 * A variant of the project's says what it is in `color="error"` with a rule
 * of its own, as above: a button that asks a colour its variant has no rule
 * for says so in the console, as a name the recipe does not have does.
 *
 * A size of the project's own (`variants.size.small`) keeps the size's
 * corner measures and 48dp target, which are rules of the recipe.
 */
export function extendButtonRecipe(
  extension: ButtonRecipeExtension,
  from: ButtonRecipe = buttonRecipe,
): ButtonRecipe {
  const base = configOf(from);
  const slots = Object.keys(base.slots);
  const axes = Object.keys(base.variants);
  const classes = (value: unknown, where: string) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const slot of Object.keys(value)) known(`the part of ${where}`, slot, slots);
    }
  };

  for (const slot of Object.keys(extension.slots ?? {})) known("the part", slot, slots);
  const variants: RecipeConfig["variants"] = { ...base.variants };
  for (const [axis, values] of Object.entries(extension.variants ?? {})) {
    known("the axis", axis, axes);
    for (const [name, value] of Object.entries(values ?? {})) classes(value, `${axis} "${name}"`);
    variants[axis] = { ...base.variants[axis], ...values };
  }
  const named = (axis: string, name: unknown, where: string) => {
    known(`the axis of ${where}`, axis, axes);
    for (const one of Array.isArray(name) ? name : [name]) {
      known(`the ${axis} of ${where}`, String(one), Object.keys(variants[axis] ?? {}));
    }
  };
  for (const rule of extension.compoundVariants ?? []) {
    for (const [axis, name] of Object.entries(rule)) {
      if (axis === "class" || axis === "className") classes(name, "a rule");
      else named(axis, name, "a rule");
    }
  }
  for (const [axis, name] of Object.entries(extension.defaultVariants ?? {})) {
    if (name !== undefined) named(axis, name, "the defaults");
  }

  // Not `tv({ extend })`: that merges a value into the one of the same name,
  // which leaves Material's pressed corners on a project's `round`.
  return tv({
    slots: Object.fromEntries(
      slots.map((slot) => [
        slot,
        [base.slots[slot], extension.slots?.[slot as Slot]],
      ]),
    ),
    variants,
    compoundVariants: [...base.compoundVariants, ...(extension.compoundVariants ?? [])],
    defaultVariants: { ...base.defaultVariants, ...extension.defaultVariants },
  } as never) as unknown as ButtonRecipe;
}

/** The recipe every button under it is drawn with: Material's by default. */
export const ButtonRecipeContext = React.createContext<ButtonRecipe | null>(null);

/** The recipe a button is drawn with: the one given above it, else Material's.
    The context is empty where none is given, so that "none given here" can be
    told apart from Material's own. */
const useButtonRecipe = () => React.useContext(ButtonRecipeContext) ?? buttonRecipe;

/** What a recipe is called with, where a name may be a project's own. */
type Look = Parameters<ButtonRecipe>[0];

type Named = { variant?: string; size?: string; shape?: string; color?: string };

/** The recipe's default on each axis: what a button takes where it names none. */
const defaultsOf = (recipe: ButtonRecipe) => configOf(recipe).defaultVariants as Required<Named>;

const materialVariants = Object.keys(configOf(buttonRecipe).variants.variant ?? {});
/** The colour Material draws with no rule of its own: `primary`. */
const materialColor = defaultsOf(buttonRecipe).color;

const said = new Set<string>();

/**
 * Says, as an error in the console and once each, a name the recipe does not
 * have, and a variant of the project's asked a colour it has no rule for:
 * either draws a button with classes missing, in silence otherwise. It does
 * not throw: a page already live is not taken down by a name.
 */
function checkLook(recipe: ButtonRecipe, look: Named) {
  const config = configOf(recipe);
  const say = (message: string) => {
    if (said.has(message)) return;
    said.add(message);
    console.error(message);
  };
  for (const axis of ["variant", "size", "shape", "color"] as const) {
    const name = look[axis];
    const names = Object.keys(config.variants[axis] ?? {});
    if (name !== undefined && !names.includes(name)) {
      say(`Button: ${axis} "${name}" is not in the recipe, which has ${names.map((n) => `"${n}"`).join(", ")}.`);
    }
  }
  // Material's rules for a colour name Material's variants: a variant of the
  // project's has its own, for every colour but the one Material draws plain.
  const { variant, color } = look;
  if (!variant || !color || color === materialColor || materialVariants.includes(variant)) return;
  const names = (rule: Record<string, unknown>, axis: string, name: string) =>
    ([] as unknown[]).concat(rule[axis]).includes(name);
  if (!config.compoundVariants.some((rule) => names(rule, "variant", variant) && names(rule, "color", color))) {
    say(
      `Button: the variant "${variant}" has no rule for color "${color}". Add { variant: "${variant}", color: "${color}", class } to the recipe's compoundVariants.`,
    );
  }
}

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
  /** The action this button started is running: a spinner takes the icon's
   *  place, and the button takes no press and is no longer a submit button
   *  until it is false again. It stays in the tab order and keeps its look.
   *  That holds for a button; a link (`href`) and a toggle (`isToggle`)
   *  draw the spinner and still act. A form with one text field is still
   *  submitted by Enter in that field: guard `onSubmit` there. */
  isLoading?: boolean;
  /** What a screen reader hears when the button starts loading while it
   *  holds the focus: "Loading" by default. Say what is happening
   *  ("Saving") and in the page's language. What comes of it is the page's
   *  to say, in a snackbar or a `role="status"` line. */
  loadingLabel?: string;
  /**
   * `round` (default) or `square`, Material's two shapes, or one the project
   * named in its recipe (`extendButtonRecipe`), or one drawn for this button
   * alone (`defineButtonShape`). Left out, it is the recipe's default:
   * `round` in Material's. A FAB keeps its own corners, and a button of a
   * connected or split group its group's.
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
type LinkRender = (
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
 * `ButtonRecipeContext` (`docs/theming.md`, "A component's recipe").
 * `variant="fab"` is the FAB, and with children the extended FAB.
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
 * Corners: `round` is full; `square` is 12/12/16/28/28dp. Pressed, both
 * shapes take 8/8/12/16/16dp; selected, a round toggle turns square and a
 * square one round. Toggle colours are Material's per style: filled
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
 * - **Shape motion.** Material morphs corners on a spring (stiffness 1400,
 *   damping 0.9); here they ease with `ease-standard` over
 *   `duration-short-4`.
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

/** The size, shape and press a button draws with, by its group: a FAB and a
 *  button of a connected or split group keep their own corners, and a
 *  standard group widens the button that is pressed instead of dipping it. */
function useButtonLayout(
  recipe: ButtonRecipe,
  variant: string,
  sizeProp: ButtonSize | undefined,
  shape: ButtonShape | undefined,
) {
  const group = React.useContext(ButtonGroupContext);
  const isFab = variant === "fab";
  const size = sizeProp ?? (isFab ? "medium" : group?.size ?? (defaultsOf(recipe).size as ButtonSize));
  const widens = group?.variant === "standard" && !isFab;
  const corners = isFab
    ? ""
    : group?.variant === "connected"
      ? connectedItemStyles[size]
      : group?.variant === "split"
        ? splitItemStyles[size]
        : `${typeof shape === "object" ? shape.corners : ""} ${
          widens ? standardPressedButtonStyles[size] : ""
        }`;
  // The area that keeps the press under the pointer: the two smaller sizes
  // draw the 48dp target (the recipe's), the others their own box.
  const area = widens || size === "xsmall" || size === "small" ? "" : pressArea.box;
  // The shape the recipe draws: none where the corners are a FAB's, a
  // group's or drawn for this button alone, else the name (the recipe's
  // default where none is given).
  const own = isFab || group?.variant === "connected" || group?.variant === "split";
  const recipeShape = own || typeof shape === "object" ? "none" : shape;
  // Left out, the press is the recipe's default.
  const press = widens ? ("none" as const) : undefined;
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
  const iconSize = isFab ? 24 : iconSizes[size];
  const hasLabel = isExtendedFab || (!isFab && children !== undefined);
  return (
    <>
      <div data-slot="state-layer" className={stateLayer()} />
      <div className={content({ className: isExtendedFab ? "gap-2" : "" })}>
        {isLoading ? (
          // Named for the motion rule: one of the four parts that may repeat.
          <span data-slot="button-spinner" className="inline-flex shrink-0">
            <SpinnerIcon
              className={icon({
                className: `animate-spin motion-reduce:animate-none ${classNames?.icon ?? ""}`,
              })}
              size={iconSize}
            />
          </span>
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
            className={label({
              className: `${isExtendedFab ? "text-label-large font-label-large" : ""} ${classNames?.label ?? ""}`,
            })}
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
      loadingLabel = "Loading",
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

    // The spinner says nothing: say that the action runs, when it starts
    // under the focus (the press that started it left the focus here).
    const own = React.useRef<HTMLButtonElement | null>(null);
    const wasLoading = React.useRef(false);
    React.useEffect(() => {
      if (isLoading && !wasLoading.current && own.current?.contains(document.activeElement)) {
        announce(loadingLabel);
      }
      wasLoading.current = !!isLoading;
    }, [isLoading, loadingLabel]);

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
        } as Look).base({
          className: [
            layout,
            isExtendedFab
              ? "rounded-shape-large w-auto h-auto min-h-14 px-4 py-2"
              : "",
            className,
          ],
        }),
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
        // Loading: the button keeps its place in the tab order and its look,
        // and takes no press and submits no form. (React Aria's `isPending`
        // does the same and leaves an unnamed announcer in the page.)
        {...(isLoading
          ? {
              onPress: undefined,
              onPressStart: undefined,
              onPressEnd: undefined,
              type: "button" as const,
              "aria-disabled": true,
            }
          : {})}
        className={baseStyles}
        ref={(node) => {
          own.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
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
