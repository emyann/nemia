"use client";

import { createContext, type ReactNode } from "react";

import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * The kit's skeleton, as a recipe: one part (`base`) and the values of
 * `shape`. It is the one drawn where neither `SkeletonRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendSkeletonRecipe`.
 */
export const skeletonRecipe = tv({
  slots: {
    base: "bg-on-surface/12 block motion-safe:animate-pulse",
  },
  variants: {
    shape: {
      text: { base: "rounded-shape-extra-small my-[0.25lh] h-[0.5lh] w-full" },
      rectangle: { base: "rounded-shape-medium w-full" },
      circle: { base: "rounded-shape-full shrink-0" },
    },
  },
  defaultVariants: { shape: "text" },
});

/** The type of a skeleton's recipe: the kit's, or a project's extension of it. */
export type SkeletonRecipe = typeof skeletonRecipe;

/** The names `shape` takes: the kit's three. A project that adds one to its
 *  recipe adds its name here (`extendSkeletonRecipe` shows how). */
export interface SkeletonShapes {
  text: true;
  rectangle: true;
  circle: true;
}

type SkeletonShape = keyof SkeletonShapes;

/** What the recipe is called with, where a name may be a project's own. */
type Look = Parameters<SkeletonRecipe>[0];

/** What a project adds to a skeleton's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type SkeletonRecipeExtension = RecipeExtension<"base", { shape: SkeletonShape }, object>;

declare module "../recipes-provider" {
  interface Recipes {
    skeleton: SkeletonRecipe;
  }
}

/**
 * A project's skeleton: a recipe (the kit's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `skeleton`, every skeleton under it is drawn with it.
 *
 *   const skeleton = extendSkeletonRecipe({
 *     slots: { base: "motion-safe:animate-none" },
 *     variants: { shape: { button: "h-10 w-24 rounded-none rounded-tr-[12px]" } },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Skeleton" {
 *     interface SkeletonShapes { button: true }
 *   }
 *
 * The pulse and the colour are the part's, for every shape:
 * `motion-safe:animate-none` leaves the pulse out. An animation of the
 * project's is written under `motion-safe:` too, so that it stops for a
 * person who asked for reduced motion.
 */
export function extendSkeletonRecipe(
  extension: SkeletonRecipeExtension,
  from: SkeletonRecipe = skeletonRecipe,
): SkeletonRecipe {
  return extendRecipe("Skeleton", from, extension);
}

/** A recipe for the skeletons under it alone. It wins over `RecipesProvider`,
    the usual way; empty where none is given. */
export const SkeletonRecipeContext = createContext<SkeletonRecipe | null>(null);

export type SkeletonProps = {
  /**
   * What the placeholder stands for: `text` is one line of text, as tall as
   * the line it replaces; `rectangle` is a block (a picture, a card, a
   * chart); `circle` is an avatar or an icon; or one the project named in its
   * recipe. Its size is a `className`. Left out, it is the recipe's default:
   * `text` in the kit's.
   */
  shape?: SkeletonShape;
  className?: string;
};

/**
 * A placeholder for content that is loading: a quiet block the size and
 * shape of what will take its place, so the page does not jump when it
 * arrives. Size it with `className` (`w-40`, `h-48`, `size-10`).
 *
 *   <SkeletonGroup label="Loading orders" className="flex flex-col gap-3">
 *     <Skeleton className="w-1/2" />
 *     <Skeleton shape="rectangle" className="h-32" />
 *     <Skeleton shape="circle" className="size-10" />
 *   </SkeletonGroup>
 *
 * A `text` skeleton is one line: it takes the line height of the text
 * around it and draws a bar the height of its letters, so it stands where
 * the line will. Put it inside the type primitive it replaces
 * (`<Title component="div"><Skeleton className="w-32" /></Title>`) and the
 * row keeps its height: as a `div`, since a heading that holds only a
 * placeholder is an empty heading. `rectangle` takes the medium corner, `circle` is round; another
 * corner is a `className` too: `rounded-shape-full` for what stands for a
 * button or a tag, `rounded-none` for a picture that runs to a card's edges.
 *
 * It is hidden from a screen reader: a row of grey bars says nothing. Wrap
 * the placeholders of one region in `SkeletonGroup`, which says "Loading"
 * once. The pulse stops for a person who asked for reduced motion. Use it
 * where the shape of what loads is known; where it is not, or for an action
 * in progress, use `LoadingIndicator` or `ProgressIndicator`.
 *
 * Its look is a recipe (`skeletonRecipe`): a project adds a shape, changes the
 * default, or leaves the pulse out, with `extendSkeletonRecipe` and
 * `RecipesProvider`. The root is its one part: `data-slot="skeleton"` with
 * `data-shape`, taking `className`. It is a client part that a server page
 * may draw.
 *
 * Material 3 does not describe this component. Its colour is `on-surface`
 * at 12%, the kit's choice: a quiet fill that reads on `surface` and on
 * every surface container, a filled `Card` among them.
 */
export function Skeleton({ shape, className }: SkeletonProps) {
  const recipe = useRecipe("skeleton", SkeletonRecipeContext, skeletonRecipe);
  sayUnknownNames("Skeleton", recipe, { shape });
  return (
    <span
      data-slot="skeleton"
      data-shape={shape ?? (configOf(recipe).defaultVariants.shape as SkeletonShape)}
      aria-hidden="true"
      className={recipe({ shape } as Look).base({ className })}
    />
  );
}

export type SkeletonGroupProps = {
  /** What a screen reader hears once for the region. @default "Loading" */
  label?: string;
  className?: string;
  children: ReactNode;
};

/**
 * The placeholders of one region that is loading. It is a `status` that
 * says its `label` once ("Loading" unless you name what loads), and lays
 * out nothing: give it the layout of the content it stands for. Replace the
 * whole group with the content when it arrives.
 *
 * Material 3 does not describe this component.
 */
export function SkeletonGroup({
  label = "Loading",
  className,
  children,
}: SkeletonGroupProps) {
  return (
    <div data-slot="skeleton-group" role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export default Skeleton;
