"use client";

import { createContext } from "react";

import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import type { BadgeColor, BadgeProps } from "./Badge";

/**
 * The client part of `Badge.tsx`, which is the file to import from: a recipe
 * reaches a component through a React context, and `Badge.tsx` stays
 * server-safe for a page that calls its functions.
 */

/**
 * Material's badge, as a recipe: its parts (`base`, `text`) and the values of
 * `color`. It is the one drawn where neither `BadgeRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendBadgeRecipe`.
 */
export const badgeRecipe = tv({
  slots: {
    base: [
      "pointer-events-none inline-flex shrink-0 items-center justify-center rounded-shape-full",
      // Inert until a host marks its cleared badge. The transition is there only
      // then: a badge that comes back is whole at once.
      "motion-safe:data-exiting:transition-[opacity,scale] motion-safe:data-exiting:duration-short-4 motion-safe:data-exiting:ease-emphasized-accelerate",
      "motion-safe:data-exiting:opacity-0 motion-safe:data-exiting:scale-0",
    ],
    text: "",
  },
  variants: {
    // `md.comp.badge.color` is `error`, `…large.label-text.color` `on-error`:
    // the default. The other roles are a project's, each on its own `on-`.
    color: {
      primary: { base: "bg-primary text-on-primary" },
      secondary: { base: "bg-secondary text-on-secondary" },
      tertiary: { base: "bg-tertiary text-on-tertiary" },
      error: { base: "bg-error text-on-error" },
    },
    // The dot, or the count: what the badge holds says which.
    size: {
      // `md.comp.badge.size`
      small: { base: "size-1.5" },
      // `md.comp.badge.large.size`, 16 to 34dp wide, 4dp beside the text.
      large: {
        base: "h-4 min-w-4 max-w-8.5 px-1 text-label-small font-label-small whitespace-nowrap",
      },
    },
    anchored: { true: { base: "absolute" }, false: {} },
  },
  compoundVariants: [
    // Bottom leading corner 6×6dp from the icon's top trailing corner.
    { size: "small", anchored: true, class: { base: "top-0 start-[calc(100%-6px)]" } },
    // Bottom leading corner 14dp down and 12dp in: the top is 2dp above.
    { size: "large", anchored: true, class: { base: "-top-0.5 start-[calc(100%-12px)]" } },
  ],
  defaultVariants: { color: "error", size: "small", anchored: false },
});

/** The type of a badge's recipe: Material's, or a project's extension of it. */
export type BadgeRecipe = typeof badgeRecipe;

/** What the recipe is called with, where a name may be a project's own. */
type Look = Parameters<BadgeRecipe>[0];

/** What a project adds to a badge's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type BadgeRecipeExtension = RecipeExtension<
  "base" | "text",
  { color: BadgeColor },
  { size?: "small" | "large"; anchored?: boolean }
>;

declare module "../recipes-provider" {
  interface Recipes {
    badge: BadgeRecipe;
  }
}

/**
 * A project's badge: a recipe (Material's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `badge`, every badge under it is drawn with it, those
 * on an icon button, a tab or a destination included.
 *
 *   const badge = extendBadgeRecipe({
 *     variants: { color: { waiting: "bg-tertiary-container text-on-tertiary-container" } },
 *     defaultVariants: { color: "waiting" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Badge" {
 *     interface BadgeColors { waiting: true }
 *   }
 *
 * A colour says the fill and the text on it. A rule may name `size` (`small`,
 * the dot, or `large`, with text) and `anchored`:
 * `{ size: "large", class: "rounded-shape-extra-small" }`.
 */
export function extendBadgeRecipe(
  extension: BadgeRecipeExtension,
  from: BadgeRecipe = badgeRecipe,
): BadgeRecipe {
  return extendRecipe("Badge", from, extension);
}

/** A recipe for the badges under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const BadgeRecipeContext = createContext<BadgeRecipe | null>(null);

/** `Badge`, drawn: `text` is what a large badge shows, left out for the dot. */
export function BadgeView({
  text,
  anchored = false,
  color,
  className,
  classNames,
  ...rest
}: Omit<BadgeProps, "value" | "max"> & { text?: string }) {
  const recipe = useRecipe("badge", BadgeRecipeContext, badgeRecipe);
  sayUnknownNames("Badge", recipe, { color });
  const size = text === undefined ? "small" : "large";
  const s = recipe({ color, size, anchored } as Look);

  return (
    <span
      data-slot="badge"
      data-size={size}
      data-color={color ?? (configOf(recipe).defaultVariants.color as BadgeColor)}
      aria-hidden="true"
      {...rest}
      className={s.base({ className })}
    >
      {/* A count reads left to right in any page ("999+", never "+999"),
          so the text alone is isolated as such: the box keeps the page's
          direction, which is what moves it to the other corner. */}
      {text === undefined ? null : (
        <bdi
          dir="ltr"
          data-slot="badge-text"
          className={s.text({ className: classNames?.text }) || undefined}
        >
          {text}
        </bdi>
      )}
    </span>
  );
}
