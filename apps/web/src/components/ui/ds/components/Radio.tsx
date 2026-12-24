"use client";

import { createContext, type ReactNode } from "react";
import {
  composeRenderProps,
  FieldError,
  Label,
  Radio as AriaRadio,
  RadioGroup as AriaRadioGroup,
  type RadioGroupProps as AriaRadioGroupProps,
  type RadioProps as AriaRadioProps,
  Text,
  type ValidationResult,
} from "react-aria-components";

import { configOf, extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { tv } from "../utils";

/**
 * Material's radio button, as a recipe: its parts (`slots`), and what
 * `selection` makes of them. It is the one drawn where neither
 * `RadioRecipeContext` nor `RecipesProvider` gives one; a project's own is
 * `extendRadioRecipe`.
 */
export const radioRecipe = tv({
  slots: {
    base: [
      // min-h-12 = the 48dp touch target (spec); the state layer stays 40dp.
      "group/rd inline-flex min-h-12 items-center gap-2 text-body-medium font-body-medium text-on-surface",
      "data-disabled:text-on-surface/38 data-disabled:pointer-events-none",
    ],
    // Every part is a fixed circle (`rounded-full`), not the shape scale's
    // `rounded-shape-full`: Material gives the radio button no shape token
    // (its icon is a 20dp circle, its state layer 40dp), so a theme that
    // squares its corners must not square a radio into a checkbox.
    target:
      "relative flex size-10 shrink-0 -m-2.5 items-center justify-center rounded-full",
    // It takes the target's shape: that is where the focus shows.
    stateLayer: [
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] opacity-0 transition-opacity motion-reduce:transition-none",
      "group-hover/rd:state-opacity-hover group-data-focus-visible/rd:state-opacity-focus group-data-pressed/rd:state-opacity-pressed",
    ],
    ring: "flex size-5 items-center justify-center rounded-full border-2 transition-colors motion-reduce:transition-none duration-short-2",
    dot: "size-2.5 rounded-full transition-transform motion-reduce:transition-none duration-short-2 ease-standard",
  },
  variants: {
    selection: {
      unselected: {
        ring: "border-on-surface-variant group-data-invalid/rd:border-error group-data-disabled/rd:border-on-surface/38",
        stateLayer:
          "bg-on-surface group-data-invalid/rd:bg-error group-data-pressed/rd:bg-[color:var(--md-comp-radio-button-selected-icon-color,var(--md-sys-color-primary))]",
        dot: "scale-0",
      },
      selected: {
        ring: "border-[color:var(--md-comp-radio-button-selected-icon-color,var(--md-sys-color-primary))] group-data-invalid/rd:border-error group-data-disabled/rd:border-on-surface/38",
        stateLayer:
          "bg-[color:var(--md-comp-radio-button-selected-icon-color,var(--md-sys-color-primary))] group-data-invalid/rd:bg-error group-data-pressed/rd:bg-on-surface",
        dot: "scale-100 bg-[color:var(--md-comp-radio-button-selected-icon-color,var(--md-sys-color-primary))] group-data-invalid/rd:bg-error group-data-disabled/rd:bg-on-surface/38",
      },
    },
  },
  defaultVariants: { selection: "unselected" },
});

/** The type of a radio button's recipe: Material's, or a project's extension of it. */
export type RadioRecipe = typeof radioRecipe;

type RadioPart = "target" | "stateLayer" | "ring" | "dot";

/** What a project adds to a radio button's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type RadioRecipeExtension = RecipeExtension<
  "base" | RadioPart,
  { selection: "unselected" | "selected" },
  object,
  Record<never, never>
>;

/**
 * A project's radio button: a recipe (Material's unless another is given) with
 * the project's values in place of those of the same name. Given to
 * `RecipesProvider` as `radio`, every radio under it is drawn with it.
 *
 *   const radio = extendRadioRecipe({
 *     variants: {
 *       selection: {
 *         // The dot grows in: `unselected` holds it at `scale-0`.
 *         selected: { ring: "border-tertiary", dot: "scale-100 bg-tertiary", stateLayer: "bg-tertiary" },
 *       },
 *     },
 *   });
 *
 * The keyboard's focus shows as the state layer, which takes the shape of
 * `target`: shape that part, and keep the layer. A `selected` of the
 * project's says itself what it is invalid (`group-data-invalid/rd:`) and
 * disabled (`group-data-disabled/rd:`). To change the colour alone, the
 * component token (`--md-comp-radio-button-selected-icon-color`) is enough.
 */
export function extendRadioRecipe(
  extension: RadioRecipeExtension,
  from: RadioRecipe = radioRecipe,
): RadioRecipe {
  return extendRecipe("Radio", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const RadioRecipeContext = createContext<RadioRecipe | null>(null);

declare module "../recipes-provider" {
  interface Recipes {
    radio: RadioRecipe;
    radioGroup: RadioGroupRecipe;
  }
}

export type RadioProps = Omit<AriaRadioProps, "className" | "children"> & {
  children?: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<RadioPart, string>>;
};

/**
 * MD3 radio button: a 20dp ring with a 10dp dot when selected, a 40dp state
 * layer inside a 48dp touch target. `RadioGroup` carries the label,
 * supporting text, error message and orientation. The ring, the dot and the
 * state layer are circles in every theme: Material's radio button has no
 * shape token, so a theme's corner scale (`--md-sys-shape-corner-full: 0`
 * included) never squares them.
 *
 * The look is a recipe (`radioRecipe`, `extendRadioRecipe`). Parts, each with
 * its key in `classNames`: `target` (`data-slot="radio-target"`),
 * `stateLayer` (`state-layer`), `ring` (`radio-ring`) and `dot`
 * (`radio-dot`).
 *
 * Spec: https://m3.material.io/components/radio-button/{overview,specs,guidelines,accessibility}
 * The guidelines caution against horizontal lists and recommend one option
 * pre-selected and five or fewer options; `orientation="horizontal"` exists
 * for the rare compact case, not as a default.
 */
export function Radio({ children, className, classNames, ...props }: RadioProps) {
  const recipe = useRecipe("radio", RadioRecipeContext, radioRecipe);
  const partsOf = (isSelected: boolean) =>
    recipe({ selection: isSelected ? "selected" : "unselected" });
  return (
    <AriaRadio
      data-slot="radio"
      {...props}
      className={({ isSelected }) => partsOf(isSelected).base({ className })}
    >
      {composeRenderProps(children, (children, { isSelected }) => {
        const s = partsOf(isSelected);
        return (
          <>
            <span data-slot="radio-target" className={s.target({ className: classNames?.target })}>
              <span
                data-slot="state-layer"
                className={s.stateLayer({ className: classNames?.stateLayer })}
              />
              <span data-slot="radio-ring" className={s.ring({ className: classNames?.ring })}>
                <span data-slot="radio-dot" className={s.dot({ className: classNames?.dot })} />
              </span>
            </span>
            {children}
          </>
        );
      })}
    </AriaRadio>
  );
}

/**
 * Material's set of radio buttons, as a recipe: its parts, and its
 * `orientation`. A project's own is `extendRadioGroupRecipe`.
 */
export const radioGroupRecipe = tv({
  slots: {
    base: "group/rdg flex data-disabled:text-on-surface/38",
    label:
      "text-title-small font-title-small text-on-surface group-data-disabled/rdg:text-on-surface/38 w-full",
    supportingText:
      "text-body-small font-body-small text-on-surface-variant w-full group-data-invalid/rdg:hidden",
    error: "text-body-small font-body-small text-error w-full",
  },
  variants: {
    orientation: {
      vertical: { base: "flex-col gap-3" },
      horizontal: { base: "flex-row flex-wrap items-center gap-x-6 gap-y-3" },
    },
  },
  defaultVariants: { orientation: "vertical" },
});

/** The type of a radio group's recipe: Material's, or a project's extension of it. */
export type RadioGroupRecipe = typeof radioGroupRecipe;

type RadioGroupPart = "label" | "supportingText" | "error";

/** What a project adds to a radio group's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type RadioGroupRecipeExtension = RecipeExtension<
  "base" | RadioGroupPart,
  { orientation: "vertical" | "horizontal" },
  object
>;

/**
 * A project's set of radio buttons: a recipe (Material's unless another is
 * given) with the project's values in place of those of the same name. Given
 * to `RecipesProvider` as `radioGroup`.
 *
 *   const radioGroup = extendRadioGroupRecipe({
 *     slots: { label: "uppercase" },
 *     variants: { orientation: { vertical: { base: "flex-col gap-1" } } },
 *   });
 */
export function extendRadioGroupRecipe(
  extension: RadioGroupRecipeExtension,
  from: RadioGroupRecipe = radioGroupRecipe,
): RadioGroupRecipe {
  return extendRecipe("RadioGroup", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const RadioGroupRecipeContext = createContext<RadioGroupRecipe | null>(null);

export type RadioGroupProps = Omit<
  AriaRadioGroupProps,
  "className" | "children"
> & {
  label?: string;
  supportingText?: ReactNode;
  errorMessage?: string | ((validation: ValidationResult) => string);
  children?: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<RadioGroupPart, string>>;
};

/**
 * The one choice among `Radio`s: React Aria's `RadioGroup`, which makes the
 * set one tab stop whose arrow keys move the selection. It draws the group's
 * `label` (`title-small`) and, after the options, the `supportingText`
 * (`body-small`, `on-surface-variant`), which the `errorMessage` replaces
 * while the group is invalid. `orientation` is `vertical` by default, the
 * options 12dp apart; `horizontal` wraps them in a row, for the rare compact
 * case Material's guidelines allow and caution against. Disabling the group
 * disables every option and fades the label to 38 %.
 *
 * The look is a recipe (`radioGroupRecipe`, `extendRadioGroupRecipe`), whose
 * default `orientation` a project may change. Parts, each with its key in
 * `classNames`: `label` (`data-slot="radio-group-label"`), `supportingText`
 * (`radio-group-supporting-text`) and `error` (`radio-group-error`).
 *
 * Spec: https://m3.material.io/components/radio-button/{overview,specs,guidelines,accessibility}
 */
export function RadioGroup({
  label,
  supportingText,
  errorMessage,
  children,
  className,
  classNames,
  orientation: orientationProp,
  ...props
}: RadioGroupProps) {
  const recipe = useRecipe("radioGroup", RadioGroupRecipeContext, radioGroupRecipe);
  // React Aria is told too: the arrow keys and what is announced follow it.
  const orientation =
    orientationProp ??
    (configOf(recipe).defaultVariants.orientation as "vertical" | "horizontal");
  const parts = recipe({ orientation });
  return (
    <AriaRadioGroup
      data-slot="radio-group"
      orientation={orientation}
      {...props}
      className={composeTailwindRenderProps(className, parts.base())}
    >
      {label && (
        <Label
          data-slot="radio-group-label"
          className={parts.label({ className: classNames?.label })}
        >
          {label}
        </Label>
      )}
      {children}
      {supportingText && (
        <Text
          slot="description"
          data-slot="radio-group-supporting-text"
          className={parts.supportingText({ className: classNames?.supportingText })}
        >
          {supportingText}
        </Text>
      )}
      <FieldError
        data-slot="radio-group-error"
        className={parts.error({ className: classNames?.error })}
      >
        {errorMessage}
      </FieldError>
    </AriaRadioGroup>
  );
}

export default Radio;
