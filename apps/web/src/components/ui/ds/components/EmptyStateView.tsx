"use client";

import { createContext, type ReactNode } from "react";

import { Body, Headline } from "../primitives/Typography";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import type { EmptyStateProps, EmptyStateSizes } from "./EmptyState";

/**
 * The client part of `EmptyState.tsx`, which is the file to import from: a
 * recipe reaches a component through a React context, and `EmptyState.tsx`
 * stays server-safe for a page that passes it an icon component.
 */

/**
 * The kit's empty state, as a recipe: its parts (`slots`) and the values of
 * `size`. It is the one drawn where neither `EmptyStateRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendEmptyStateRecipe`.
 */
export const emptyStateRecipe = tv({
  slots: {
    base: "m-auto bg-surface-container-highest border border-outline rounded-shape-medium flex flex-col items-center w-full max-w-lg",
    content: "flex flex-col items-center text-center",
    mediaContainer: "flex items-center justify-center",
    // The box the drawing fills, whose size and colour are its own.
    media: "text-primary",
    textContainer: "",
    title: "mb-4",
    description: "mb-6 text-on-surface-variant",
    // The two actions sit 8dp apart, and stack where they do not fit.
    actionsContainer: "w-full flex flex-wrap justify-center gap-2",
  },
  variants: {
    size: {
      sm: { base: "p-6", media: "size-16", mediaContainer: "mb-6", textContainer: "mb-6" },
      md: { base: "p-8", media: "size-32", mediaContainer: "mb-8", textContainer: "mb-8" },
      lg: { base: "p-10", media: "size-48", mediaContainer: "mb-10", textContainer: "mb-10" },
    },
  },
  defaultVariants: { size: "md" },
});

/** The type of an empty state's recipe: the kit's, or a project's extension
 *  of it. */
export type EmptyStateRecipe = typeof emptyStateRecipe;

type EmptyStateSize = keyof EmptyStateSizes;

/** What the recipe is called with, where a name may be a project's own. */
type Look = Parameters<EmptyStateRecipe>[0];

/** What a project adds to an empty state's recipe, or puts in place of a value
 *  of it: `RecipeExtension` says what each part does. */
export type EmptyStateRecipeExtension = RecipeExtension<
  | "base"
  | "content"
  | "mediaContainer"
  | "media"
  | "textContainer"
  | "title"
  | "description"
  | "actionsContainer",
  { size: EmptyStateSize },
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    emptyState: EmptyStateRecipe;
  }
}

/**
 * A project's empty state: a recipe (the kit's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `emptyState`, every empty state under it is drawn
 * with it.
 *
 *   const emptyState = extendEmptyStateRecipe({
 *     slots: { base: "border-0 bg-transparent", media: "text-tertiary" },
 *     variants: { size: { tiny: { base: "p-2", media: "size-10", mediaContainer: "mb-2" } } },
 *     defaultVariants: { size: "tiny" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/EmptyState" {
 *     interface EmptyStateSizes { tiny: true }
 *   }
 *
 * A size says the padding, the size of the drawing (`media`) and the space
 * under it and under the text.
 */
export function extendEmptyStateRecipe(
  extension: EmptyStateRecipeExtension,
  from: EmptyStateRecipe = emptyStateRecipe,
): EmptyStateRecipe {
  return extendRecipe("EmptyState", from, extension);
}

/** A recipe for the empty states under it alone. It wins over
    `RecipesProvider`, the usual way; empty where none is given. */
export const EmptyStateRecipeContext = createContext<EmptyStateRecipe | null>(null);

/** `EmptyState`, drawn: `media` is the drawing, already an element. */
export function EmptyStateView({
  title,
  description,
  media,
  action,
  secondaryAction,
  size,
  className,
  classNames,
}: Omit<EmptyStateProps, "media"> & { media?: ReactNode }) {
  const recipe = useRecipe("emptyState", EmptyStateRecipeContext, emptyStateRecipe);
  sayUnknownNames("EmptyState", recipe, { size });
  const s = recipe({ size } as Look);

  return (
    <div
      data-slot="empty-state"
      data-size={size ?? (configOf(recipe).defaultVariants.size as EmptyStateSize)}
      className={s.base({ className })}
    >
      <div
        data-slot="empty-state-content"
        className={s.content({ className: classNames?.content })}
      >
        {media && (
          <div
            data-slot="empty-state-media-container"
            className={s.mediaContainer({ className: classNames?.mediaContainer })}
          >
            <div
              data-slot="empty-state-media"
              className={s.media({ className: classNames?.media })}
            >
              {media}
            </div>
          </div>
        )}
        <div
          data-slot="empty-state-text-container"
          className={s.textContainer({ className: classNames?.textContainer })}
        >
          <Headline
            size="medium"
            data-slot="empty-state-title"
            className={s.title({ className: classNames?.title })}
          >
            {title}
          </Headline>
          {description && (
            <Body
              data-slot="empty-state-description"
              className={s.description({ className: classNames?.description })}
            >
              {description}
            </Body>
          )}
        </div>
      </div>
      {(action || secondaryAction) && (
        <div
          data-slot="empty-state-actions-container"
          className={s.actionsContainer({ className: classNames?.actionsContainer })}
        >
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
