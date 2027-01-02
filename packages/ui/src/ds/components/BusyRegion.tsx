"use client";

import { createContext, type HTMLAttributes, type ReactNode, useId } from "react";

import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import { ProgressIndicator } from "./ProgressIndicator";

/**
 * The kit's busy region, as a recipe: its parts (`base`, `indicator`,
 * `content`), and no axis. It is the one drawn where neither
 * `BusyRegionRecipeContext` nor `RecipesProvider` gives one; a project's own
 * is `extendBusyRegionRecipe`.
 */
export const busyRegionRecipe = tv({
  slots: {
    base: "relative min-w-0",
    // Over the content and out of the flow, so nothing moves as it comes.
    indicator: "pointer-events-none absolute inset-x-0 top-0 z-10",
    content: "min-w-0",
  },
});

/** The type of a busy region's recipe: the kit's, or a project's extension of it. */
export type BusyRegionRecipe = typeof busyRegionRecipe;

/** What a project adds to a busy region's recipe: `RecipeExtension` says what
 *  each part does. */
export type BusyRegionRecipeExtension = RecipeExtension<
  "base" | "indicator" | "content",
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    busyRegion: BusyRegionRecipe;
  }
}

/**
 * A project's busy region: a recipe (the kit's unless another is given) with
 * the project's classes added to its parts. Given to `RecipesProvider` as
 * `busyRegion`, every one under it is drawn with it.
 *
 *   const busyRegion = extendBusyRegionRecipe({
 *     slots: { indicator: "inset-x-4" },
 *   });
 *
 * The line's colour and shape are the progress indicator's own
 * (`extendProgressIndicatorRecipe`), and a busy region follows them: where
 * `wavy` is the project's default, its line is 10dp high and not 4dp.
 */
export function extendBusyRegionRecipe(
  extension: BusyRegionRecipeExtension,
  from: BusyRegionRecipe = busyRegionRecipe,
): BusyRegionRecipe {
  return extendRecipe("BusyRegion", from, extension);
}

/** A recipe for the busy regions under it alone. It wins over
    `RecipesProvider`, the usual way; empty where none is given. */
export const BusyRegionRecipeContext = createContext<BusyRegionRecipe | null>(null);

export type BusyRegionProps = Omit<HTMLAttributes<HTMLDivElement>, "aria-busy"> & {
  /** Whether the content is being read again. */
  isBusy: boolean;
  /** What is being read, the line's name to a screen reader: "Updating the
   *  orders". */
  label: string;
  /** The content, as it was last read. */
  children: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: { indicator?: string; content?: string };
};

/**
 * Content that is read again while it stays on the page: it keeps its place,
 * its size and its colours, is marked busy, and has a thin progress line over
 * its top edge.
 *
 *   <BusyRegion isBusy={isFetching} label="Updating the orders">
 *     <Table aria-label="Orders">…</Table>
 *   </BusyRegion>
 *
 * Keep it around the content all along, and turn `isBusy` on and off: the
 * content is never mounted again, so a field in it keeps its words and the
 * focus. Nothing in it is dimmed or disabled. For a first read, with nothing
 * yet to keep, take `Skeleton` or `LoadingLine`.
 *
 * While it is busy the content is `aria-busy` and described by the line, a
 * `progressbar` named `label` which stands outside it. Some assistive
 * technology leaves out what is marked busy until the wait ends.
 *
 * Its look is a recipe (`busyRegionRecipe`), with no axis: a project gives its
 * own classes to a part with `extendBusyRegionRecipe` and `RecipesProvider`.
 * The line is the project's `ProgressIndicator`.
 *
 * The root is `data-slot="busy-region"` and takes `className`. Its parts are
 * `indicator` (`busy-region-indicator`, there only while it is busy) and
 * `content` (`busy-region-content`), the keys of `classNames`.
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The line and its place**:
 *   https://m3.material.io/components/progress-indicators/guidelines — a
 *   linear indicator "along the edge of a container that's loading", with no
 *   known value.
 * - **Its name**:
 *   https://m3.material.io/components/progress-indicators/accessibility — a
 *   label that says what is loading.
 */
export function BusyRegion({
  isBusy,
  label,
  children,
  className,
  classNames,
  ...rest
}: BusyRegionProps) {
  const s = useRecipe("busyRegion", BusyRegionRecipeContext, busyRegionRecipe)();
  const indicatorId = useId();

  return (
    <div data-slot="busy-region" {...rest} className={s.base({ className })}>
      {isBusy && (
        <div
          data-slot="busy-region-indicator"
          className={s.indicator({ className: classNames?.indicator })}
        >
          <ProgressIndicator id={indicatorId} isIndeterminate aria-label={label} />
        </div>
      )}
      <div
        data-slot="busy-region-content"
        aria-busy={isBusy || undefined}
        aria-describedby={isBusy ? indicatorId : undefined}
        className={s.content({ className: classNames?.content })}
      >
        {children}
      </div>
    </div>
  );
}

export default BusyRegion;
