"use client";

import { createContext, type ReactNode } from "react";

import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * What the components that draw a project's loading indicator share: the names
 * of its shapes, its classes, its recipe's type, the key `loadingIndicator` of
 * `RecipesProvider`, the context, and the hook `./loading-button.tsx` asks for
 * a loading button's glyph. It holds no outline: those are in
 * `./LoadingIndicator.tsx`, which a button never imports, so a project that
 * chooses no shapes does not carry them.
 */

/** One of the seven shapes the loading indicator can draw, by name. */
export type LoadingIndicatorShape =
  | "soft-burst"
  | "9-sided-cookie"
  | "pentagon"
  | "pill"
  | "sunny"
  | "4-sided-cookie"
  | "oval";

/** The shapes drawn, in order: one at least. */
export type LoadingIndicatorShapes = readonly [LoadingIndicatorShape, ...LoadingIndicatorShape[]];

/**
 * The classes of Material's loading indicator: the field `look` of its recipe
 * (`loadingIndicatorRecipe`), whose shapes are data. Marked pure, so that a
 * button, which does not read them, does not carry them.
 */
export const loadingIndicatorLook = /*#__PURE__*/ tv({
  slots: {
    base: "inline-flex shrink-0 items-center justify-center align-middle",
    svg: "md3-loading-indicator-spin block overflow-visible",
    container: "fill-primary-container",
    activeIndicator: "md3-loading-indicator-morph fill-primary",
  },
  variants: {
    variant: {
      default: {},
      contained: { activeIndicator: "fill-on-primary-container" },
    },
  },
  defaultVariants: { variant: "default" },
});

/**
 * What a project chooses of the loading indicator: `shapes`, the ones it
 * draws, in the order it morphs through them, which is data, since which
 * outlines are drawn is not a class; and `look`, its classes, a `tv` as another
 * component's recipe is.
 *
 * `draw` is made with it (`extendLoadingIndicatorRecipe`), never written by
 * hand: those shapes as a bare, silent svg in the text's colour, `size` px
 * wide, for a component that shows its own wait and has its own name. A glyph
 * of the project's own is given to its loading buttons instead
 * (`extendLoadingButtonRecipe`).
 */
export type LoadingIndicatorRecipe = {
  readonly shapes: LoadingIndicatorShapes;
  readonly look: typeof loadingIndicatorLook;
  readonly draw: (props: { size: number; className?: string }) => ReactNode;
};

declare module "../recipes-provider" {
  interface Recipes {
    loadingIndicator: LoadingIndicatorRecipe;
  }
}

/** A recipe for the loading indicators and the loading buttons under it alone.
    It wins over `RecipesProvider`, wherever each one sits; empty where none is
    given. */
export const LoadingIndicatorRecipeContext = createContext<LoadingIndicatorRecipe | null>(null);

/** The loading indicator the project chose, or null where it chose none. */
export const useChosenLoadingIndicator = () =>
  useRecipe("loadingIndicator", LoadingIndicatorRecipeContext, null);
