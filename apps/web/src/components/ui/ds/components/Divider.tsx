"use client";

import { createContext, type HTMLAttributes } from "react";

import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * Material's divider, as a recipe: one part (`base`) and the values of
 * `variant`. It is the one drawn where neither `DividerRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendDividerRecipe`.
 */
export const dividerRecipe = tv({
  slots: {
    base: "shrink-0 bg-outline-variant forced-colors:bg-[ButtonBorder]",
  },
  variants: {
    orientation: {
      horizontal: { base: "h-px w-full" },
      vertical: { base: "w-px self-stretch" },
    },
    // The insets are margins, on a side the orientation says: the rules below.
    variant: {
      "full-width": {},
      inset: {},
      "middle-inset": {},
    },
  },
  compoundVariants: [
    // 16dp leading inset; the trailing edge stays flush (spec: right margin 0).
    { orientation: "horizontal", variant: "inset", class: { base: "ms-4 w-auto" } },
    { orientation: "horizontal", variant: "middle-inset", class: { base: "mx-4 w-auto" } },
    { orientation: "vertical", variant: "inset", class: { base: "mt-4 self-auto" } },
    { orientation: "vertical", variant: "middle-inset", class: { base: "my-4 self-auto" } },
  ],
  defaultVariants: { orientation: "horizontal", variant: "full-width" },
});

/** The type of a divider's recipe: Material's, or a project's extension of it. */
export type DividerRecipe = typeof dividerRecipe;

/** The names `variant` takes: Material's three. A project that adds one to its
 *  recipe adds its name here (`extendDividerRecipe` shows how). */
export interface DividerVariants {
  "full-width": true;
  inset: true;
  "middle-inset": true;
}

type DividerVariant = keyof DividerVariants;
type DividerOrientation = "horizontal" | "vertical";

/** What the recipe is called with, where a name may be a project's own. */
type Look = Parameters<DividerRecipe>[0];

/** What a project adds to a divider's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type DividerRecipeExtension = RecipeExtension<
  "base",
  { variant: DividerVariant },
  { orientation?: DividerOrientation }
>;

declare module "../recipes-provider" {
  interface Recipes {
    divider: DividerRecipe;
  }
}

/**
 * A project's divider: a recipe (Material's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `divider`, every divider under it is drawn with it.
 *
 *   const divider = extendDividerRecipe({
 *     variants: { variant: { strong: "bg-outline" } },
 *     compoundVariants: [
 *       { variant: "strong", orientation: "horizontal", class: "h-0.5" },
 *       { variant: "strong", orientation: "vertical", class: "w-0.5" },
 *     ],
 *     defaultVariants: { variant: "strong" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Divider" {
 *     interface DividerVariants { strong: true }
 *   }
 *
 * What a variant draws one way in a row and another in a column (its
 * thickness, its margins) is a rule for each `orientation`.
 */
export function extendDividerRecipe(
  extension: DividerRecipeExtension,
  from: DividerRecipe = dividerRecipe,
): DividerRecipe {
  return extendRecipe("Divider", from, extension);
}

/** A recipe for the dividers under it alone. It wins over `RecipesProvider`,
    the usual way; empty where none is given. */
export const DividerRecipeContext = createContext<DividerRecipe | null>(null);

export type DividerProps = Omit<HTMLAttributes<HTMLDivElement>, "role" | "children"> & {
  /** `full-width`, `inset`, `middle-inset`, or one the project named in its
   *  recipe. Left out, it is the recipe's default: `full-width`, Material's. */
  variant?: DividerVariant;
  /** Default `horizontal`. */
  orientation?: DividerOrientation;
  /** Hidden from assistive technology (the MD3 default). Set `false` where
      the line is the only boundary marker and should be a `separator`. */
  decorative?: boolean;
  className?: string;
};

/**
 * A divider — the 1dp `outline-variant` line that groups content and implies
 * hierarchy.
 *
 *   <Divider />                            full-width, the section separator
 *   <Divider variant="inset" />            16dp leading inset, for list rows
 *   <Divider variant="middle-inset" />     16dp both sides, inside a block
 *   <Divider orientation="vertical" />     between side-by-side content
 *
 * Spec: https://m3.material.io/components/divider/overview ·
 * .../specs · .../guidelines · .../accessibility
 *
 * Anatomy is the whole component — "a divider is a simple line": 1dp thick
 * (`md.comp.divider.thickness`) in `outline-variant`
 * (`md.comp.divider.color`), drawn as a background on a 1px box rather than a
 * border so the inset variants are plain margins. The three variants are
 * Material's own: **full-width** separates unrelated sections and interactive
 * from non-interactive areas; **inset** (16dp leading, 0 trailing) separates
 * related items in a list and aligns with the leading edge of their anchoring
 * icon or avatar; **middle-inset** (16dp both) separates elements inside one
 * block. Vertical dividers arrange content side by side on wide screens; they
 * stretch to the height of their flex row, so give the row a height or let its
 * content set one.
 *
 * Accessibility: dividers are decorative and have no contrast minimum, so the
 * default is `decorative` — `role="presentation"`, hidden from assistive
 * technology, because the type styles and spacing around it already convey the
 * grouping. Pass `decorative={false}` where the line is the *only* thing
 * marking a boundary (a menu's section break) to get `role="separator"` with
 * the matching `aria-orientation`.
 *
 * Its look is a recipe (`dividerRecipe`): a project adds a variant, or changes
 * the default, with `extendDividerRecipe` and `RecipesProvider`. The root is
 * its one part: `data-slot="divider"` with `data-variant` and
 * `data-orientation`, taking `className`. It is a client part that a server
 * page may draw.
 *
 * Deviation: Material's spec also lists 8dp right/bottom margins for a divider
 * used as a component's own trailing rule. The kit leaves spacing to the
 * layout — every other component here does — so a caller adds `my-2` rather
 * than the divider asserting margin it cannot know is wanted.
 */
export function Divider({
  orientation = "horizontal",
  variant,
  decorative = true,
  className,
  ...rest
}: DividerProps) {
  const recipe = useRecipe("divider", DividerRecipeContext, dividerRecipe);
  sayUnknownNames("Divider", recipe, { variant });
  return (
    <div
      data-slot="divider"
      data-orientation={orientation}
      data-variant={variant ?? (configOf(recipe).defaultVariants.variant as DividerVariant)}
      {...(decorative
        ? { role: "presentation", "aria-hidden": true }
        : { role: "separator", "aria-orientation": orientation })}
      {...rest}
      className={recipe({ orientation, variant } as Look).base({ className })}
    />
  );
}

export default Divider;
