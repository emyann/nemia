"use client";

import { createContext } from "react";

import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { fieldRecipe } from "./field-styles";

/**
 * What a project needs around the shared field's recipe (`fieldRecipe`,
 * `./field-styles.ts`, which holds no React so that a server component may
 * import it): `extendFieldRecipe`, the key `field` of `RecipesProvider`, and
 * the hook every field of the kit is drawn with. One recipe, given once,
 * restyles `TextField`, `NumberField`, `PhoneField`, `Select`, `ComboBox`,
 * `DatePicker`, `DateRangePicker` and `TimePicker`.
 */

/** The type of a field recipe: Material's, or a project's extension of it. */
export type FieldRecipe = typeof fieldRecipe;

/**
 * The names `shape` takes: `round`, Material's corners. A project that adds a
 * shape to its recipe adds its name here (`extendFieldRecipe` shows how).
 */
export interface FieldShapes {
  round: true;
}

/** The names `variant` takes: Material's two, open as `FieldShapes` is. */
export interface FieldVariants {
  filled: true;
  outlined: true;
}

type FieldVariant = keyof FieldVariants;
type FieldShape = keyof FieldShapes;
type FieldKind = "text" | "composite" | "segmented" | "trigger";
/** The fields a rule may be for alone (the recipe's `component` axis). */
export type FieldComponent =
  | "textField"
  | "numberField"
  | "phoneField"
  | "select"
  | "comboBox"
  | "datePicker"
  | "timePicker";

/** The recipe's parts, each a key of `classNames` but the root's. */
type FieldPart = Exclude<keyof ReturnType<FieldRecipe>, "base">;

/** The two axes every field takes as props. */
export type FieldLook = {
  /** Material's two, or a variant the project named in its field recipe.
   *  Left out, it is the recipe's default: `outlined` in Material's. */
  variant?: FieldVariant;
  /** `round`, Material's corners, or a shape the project named in its field
   *  recipe (`extendFieldRecipe`). Left out, it is the recipe's default. */
  shape?: FieldShape;
};

/** Classes for a field's named parts, on one field alone. */
export type FieldClassNames = Partial<Record<Exclude<FieldPart, "segment">, string>>;

/** What a project adds to the field's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. The structure (`kind`, an
 *  icon or an affix beside the text) is not replaceable: a rule names it. */
export type FieldRecipeExtension = RecipeExtension<
  "base" | FieldPart,
  { variant: FieldVariant; shape: FieldShape },
  {
    kind?: FieldKind | FieldKind[];
    component?: FieldComponent | FieldComponent[];
    hasLeadingIcon?: boolean;
    hasTrailingIcon?: boolean;
    hasPrefix?: boolean;
    hasSuffix?: boolean;
    multiline?: boolean;
  }
>;

declare module "../recipes-provider" {
  interface Recipes {
    /** The box of every field: `extendFieldRecipe`. */
    field: FieldRecipe;
  }
}

/**
 * A project's fields: a recipe (Material's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `field`, every field under it is drawn with it.
 *
 *   const field = extendFieldRecipe({
 *     variants: {
 *       shape: {
 *         cut: { container: "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel]" },
 *       },
 *       variant: {
 *         quiet: {
 *           container: "bg-surface-container-high outline-2 -outline-offset-2 outline-transparent group-data-invalid/tf:outline-error",
 *         },
 *       },
 *     },
 *     compoundVariants: [
 *       // Focus, said once for each way a field learns of it.
 *       {
 *         variant: "quiet",
 *         kind: ["text", "composite", "segmented"],
 *         class: { container: "focus-within:outline-primary" },
 *       },
 *       {
 *         variant: "quiet",
 *         kind: "trigger",
 *         class: { container: "outline-solid data-focus-visible:outline-primary group-data-open/tf:outline-primary" },
 *       },
 *       // One component that differs.
 *       { component: "select", class: { container: "bg-surface-container-low" } },
 *     ],
 *     defaultVariants: { shape: "cut" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/field-recipe" {
 *     interface FieldShapes { cut: true }
 *     interface FieldVariants { quiet: true }
 *   }
 *
 * **One component that differs** is a rule that names it (`component`), in
 * this same recipe. It comes after the shared values and wins over them. It
 * changes classes, not a default: for another `variant` on one component
 * everywhere, set the prop or wrap the component. What a component draws
 * beside the field (a select's menu, a number field's steppers) has a recipe
 * of its own, under that component's key.
 *
 * **What a variant owes**, new or in the place of one of Material's. It gets
 * the padding and the floating label from the recipe's structure, and nothing
 * else: it says its colours, its lines, and what they are when the field is
 * - focused: `focus-within:` for the kinds `text`, `composite` and
 *   `segmented`, `data-focus-visible:` for `trigger`, a rule each. Without
 *   them only the label's colour and the caret show the focus;
 * - invalid (`group-data-invalid/tf:`), open (`group-data-open/tf:`) and
 *   disabled (`group-data-disabled/tf:`);
 * - and, if it draws a line the label floats onto, the label's background:
 *   `label: "bg-[var(--md3-field-notch,var(--md-sys-color-surface))]"`.
 * A variant that floats its label inside the box, as `filled` does, sets the
 * measures `field-styles.ts` lists (`[--field-label-top:0.5rem]`, …). Nothing
 * warns of what is left out.
 *
 * **A shape** with a wide corner sets `[--field-inset:…]` on `container`: the
 * text and the label's notch then start past it. The field's lines follow a
 * shape's corners. A corner given as a class on Material's `round` (a
 * `component` rule, `classNames`) is given to the filled field's line too:
 * `indicator: "rounded-[inherit]"`.
 *
 * **A press or an open list.** React Aria marks a trigger pressed for as long
 * as its list, calendar or dialog is open. `group-data-open/tf:` is open, and
 * `group-data-pressed/tfc:not-group-data-open/tf:` a press on a closed one
 * (on `container` itself, `data-pressed:not-group-data-open/tf:`).
 */
export function extendFieldRecipe(
  extension: FieldRecipeExtension,
  from: FieldRecipe = fieldRecipe,
): FieldRecipe {
  return extendRecipe("Field", from, extension);
}

/** A recipe for the fields under it alone. It wins over `RecipesProvider`,
    the usual way, wherever each one sits; empty where none is given. */
export const FieldRecipeContext = createContext<FieldRecipe | null>(null);

/** What a recipe is called with, where a name may be a project's own. */
type Look = Parameters<FieldRecipe>[0];

/**
 * How a field is drawn: the shared recipe asked with one look for every part,
 * and the caller's `classNames` after it. No axis is defaulted here: what a
 * field leaves out is the recipe's.
 */
export function useFieldStyles(
  component: FieldComponent,
  look: FieldLook & {
    kind?: FieldKind;
    hasLeadingIcon?: boolean;
    hasTrailingIcon?: boolean;
    hasPrefix?: boolean;
    hasSuffix?: boolean;
    multiline?: boolean;
  },
  classNames?: Partial<Record<FieldPart, string>>,
) {
  const recipe = useRecipe("field", FieldRecipeContext, fieldRecipe);
  const defaults = configOf(recipe).defaultVariants as Required<FieldLook>;
  const variant = look.variant ?? defaults.variant;
  const shape = look.shape ?? defaults.shape;
  sayUnknownNames("Field", recipe, { variant, shape });
  const parts = recipe({ ...look, component, variant, shape } as Look);
  const part =
    (name: FieldPart) =>
    (own?: { className?: string }) =>
      parts[name]({ className: [own?.className, classNames?.[name]] });
  return {
    base: parts.base,
    container: part("container"),
    input: part("input"),
    label: part("label"),
    leadingIcon: part("leadingIcon"),
    trailingIcon: part("trailingIcon"),
    affix: part("affix"),
    prefix: part("prefix"),
    suffix: part("suffix"),
    indicator: part("indicator"),
    stateLayer: part("stateLayer"),
    supporting: part("supporting"),
    supportingText: part("supportingText"),
    counter: part("counter"),
    segment: part("segment"),
    /** On the root, beside its `data-slot`. */
    dataProps: { "data-variant": variant, "data-shape": shape },
  };
}

/** The parts of one field, each a function that gives its classes. */
export type FieldStyles = ReturnType<typeof useFieldStyles>;
