"use client";

import { createContext, type HTMLAttributes, type ReactNode, useId } from "react";

import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import { LoadingIndicator } from "./LoadingIndicator";

/**
 * The kit's loading line, as a recipe: its parts (`base`, `indicator`,
 * `label`), and no axis. It is the one drawn where neither
 * `LoadingLineRecipeContext` nor `RecipesProvider` gives one; a project's own
 * is `extendLoadingLineRecipe`.
 */
export const loadingLineRecipe = tv({
  slots: {
    base: "flex min-w-0 items-start gap-2",
    indicator: "flex shrink-0",
    // 2dp above and below a 20dp line: its first line is the indicator's 24dp.
    label: "min-w-0 py-0.5 text-body-medium font-body-medium wrap-anywhere",
  },
});

/** The type of a loading line's recipe: the kit's, or a project's extension of it. */
export type LoadingLineRecipe = typeof loadingLineRecipe;

/** What a project adds to a loading line's recipe: `RecipeExtension` says what
 *  each part does. */
export type LoadingLineRecipeExtension = RecipeExtension<
  "base" | "indicator" | "label",
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    loadingLine: LoadingLineRecipe;
  }
}

/**
 * A project's loading line: a recipe (the kit's unless another is given) with
 * the project's classes added to its parts. Given to `RecipesProvider` as
 * `loadingLine`, every one under it is drawn with it.
 *
 *   const loadingLine = extendLoadingLineRecipe({
 *     slots: { label: "text-on-surface-variant" },
 *   });
 *
 * The glyph's shapes and colour are the loading indicator's own
 * (`extendLoadingIndicatorRecipe`), and a loading line follows them.
 */
export function extendLoadingLineRecipe(
  extension: LoadingLineRecipeExtension,
  from: LoadingLineRecipe = loadingLineRecipe,
): LoadingLineRecipe {
  return extendRecipe("LoadingLine", from, extension);
}

/** A recipe for the loading lines under it alone. It wins over
    `RecipesProvider`, the usual way; empty where none is given. */
export const LoadingLineRecipeContext = createContext<LoadingLineRecipe | null>(null);

/** The smallest loading indicator Material allows, in dp. */
const INDICATOR_SIZE = 24;

export type LoadingLineProps = Omit<HTMLAttributes<HTMLDivElement>, "role"> & {
  /** What is under way, in a few words: "Loading your orders…". */
  children: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: { indicator?: string; label?: string };
};

/**
 * A wait that says what loads: the loading indicator with words beside it.
 *
 *   <LoadingLine>Loading your orders…</LoadingLine>
 *
 * It is a `role="status"`: its words are announced when the person is idle,
 * and it takes no focus. A status that is added to the page with its words
 * already in it is not announced by every screen reader: for a wait that must
 * be heard, keep a `role="status"` element of your own on the page, and draw
 * the words in it.
 *
 * Which wait takes what, by Material's own table
 * (https://m3.material.io/components/loading-indicator/guidelines): under
 * 200ms, nothing; up to 5s, a loading indicator, so this line; longer, or
 * where the progress is known, `ProgressIndicator`. Where the shape of what
 * comes is known, `Skeleton`; where it is already on the page and is read
 * again, `BusyRegion`; for the action of a button, its `isLoading`.
 *
 * Its look is a recipe (`loadingLineRecipe`), with no axis: a project gives
 * its own classes to a part with `extendLoadingLineRecipe` and
 * `RecipesProvider`. The glyph is the project's `LoadingIndicator`, its
 * shapes included.
 *
 * The root is `data-slot="loading-line"` and takes `className`. Its parts are
 * `indicator` (`loading-line-indicator`) and `label` (`loading-line-label`),
 * the keys of `classNames`.
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The indicator**: https://m3.material.io/components/loading-indicator/specs
 *   — at 24dp, the smallest size its guidelines allow.
 * - **The words**: https://m3.material.io/styles/typography — body-medium, in
 *   the colour around them; they wrap beside the indicator, which stays on
 *   their first line.
 *
 * One deviation: https://m3.material.io/components/loading-indicator/accessibility
 * gives the indicator the progress bar role and a label. Here it is hidden
 * from assistive technology and the status carries the words, which a
 * progress bar would say a second time and would not announce.
 */
export function LoadingLine({ children, className, classNames, ...rest }: LoadingLineProps) {
  const s = useRecipe("loadingLine", LoadingLineRecipeContext, loadingLineRecipe)();
  const labelId = useId();

  return (
    <div data-slot="loading-line" {...rest} role="status" className={s.base({ className })}>
      <div
        aria-hidden="true"
        data-slot="loading-line-indicator"
        className={s.indicator({ className: classNames?.indicator })}
      >
        <LoadingIndicator size={INDICATOR_SIZE} aria-labelledby={labelId} />
      </div>
      <div
        id={labelId}
        data-slot="loading-line-label"
        className={s.label({ className: classNames?.label })}
      >
        {children}
      </div>
    </div>
  );
}

export default LoadingLine;
