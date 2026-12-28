"use client";

import { createContext, type ReactNode } from "react";
import {
  Popover,
  PreviewTrigger as AriaPreviewTrigger,
  type Placement,
  type PreviewTriggerProps as AriaPreviewTriggerProps,
} from "react-aria-components";

import { popUpMotion } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * The kit's preview card, as a recipe: its one part, `base`, and no axis. It is
 * the one drawn where neither `PreviewCardRecipeContext` nor `RecipesProvider`
 * gives one; a project's own is `extendPreviewCardRecipe`.
 */
export const previewCardRecipe = tv({
  slots: {
    base: [
      "bg-surface-container-high text-on-surface rounded-shape-medium shadow-elevation-2",
      "max-w-[min(28rem,calc(100vw-2rem))] p-4 outline-hidden",
      popUpMotion,
    ],
  },
});

/** The type of a preview card's recipe: the kit's, or a project's extension of it. */
export type PreviewCardRecipe = typeof previewCardRecipe;

/** What a project adds to a preview card's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type PreviewCardRecipeExtension = RecipeExtension<"base", Record<never, never>, object>;

declare module "../recipes-provider" {
  interface Recipes {
    previewCard: PreviewCardRecipe;
  }
}

/**
 * A project's preview card: a recipe (the kit's unless another is given) with
 * the project's classes added to its surface. Given to `RecipesProvider` as
 * `previewCard`, every preview under it is drawn with it.
 *
 *   const previewCard = extendPreviewCardRecipe({
 *     slots: { base: "rounded-none border border-outline shadow-none" },
 *   });
 *
 * It has no axis. The card unrolls from the edge that touches its trigger, and
 * that motion is the kit's.
 */
export function extendPreviewCardRecipe(
  extension: PreviewCardRecipeExtension,
  from: PreviewCardRecipe = previewCardRecipe,
): PreviewCardRecipe {
  return extendRecipe("PreviewCard", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const PreviewCardRecipeContext = createContext<PreviewCardRecipe | null>(null);

export type PreviewTriggerProps = AriaPreviewTriggerProps;

/**
 * A preview: a non-modal popover that opens on hover, on focus and on long
 * press, and — unlike a tooltip — may hold interactive content.
 *
 *   <PreviewTrigger>
 *     <Link href="/products">12 products</Link>
 *     <PreviewCard className="w-96">…</PreviewCard>
 *   </PreviewTrigger>
 *
 * **Material 3 does not describe this component.** MD3 covers tooltips (plain
 * and rich) and menus; a hover-opened card of arbitrary content is not in the
 * system, so there is nothing to cite and `npm run md3 -- page …` will not
 * find it. The surface is drawn as a Material *container* rather than
 * invented: `surface-container-high` at `rounded-shape-medium` with
 * `shadow-elevation-2`, which is what the kit's `Menu` popover already uses,
 * and it unrolls from the edge that touches its trigger, as every pop-up of
 * the kit does (`motion.ts`). The nearest thing MD3 *does* define is the **rich tooltip**
 * (https://m3.material.io/components/tooltips/guidelines) — reach for the
 * kit's `Tooltip variant="rich"` when the content is only read (a title, a
 * paragraph, rows of label and value), and for this when the reader operates
 * it: a link, a button, a form.
 *
 * Behaviour is React Aria's `PreviewTrigger`, which is the whole reason to
 * prefer it over a hand-rolled hover card: it opens on **focus** as well as
 * hover, so a keyboard reader gets the preview at all, and it long-presses on
 * touch, where hover does not exist. The trigger must be focusable — a link or
 * a button, not a `<span>`.
 *
 * Deviation: MD3's motion for an overlay of this kind is unspecified, so the
 * card takes a menu's: 200 ms in (`short-4`), 150 ms out (`short-3`).
 *
 * It wraps exactly two children: a focusable trigger, then a `PreviewCard`,
 * whose look is a recipe (`previewCardRecipe`): a project gives it its own
 * classes with `extendPreviewCardRecipe` and `RecipesProvider`.
 */
export function PreviewTrigger(props: PreviewTriggerProps) {
  return <AriaPreviewTrigger {...props} />;
}

export type PreviewCardProps = {
  children: ReactNode;
  /** Side of the trigger to open on. Default `bottom`. */
  placement?: Placement;
  /** Gap between trigger and card, in px. Default 8 (MD3's smallest space). */
  offset?: number;
  className?: string;
  /** The card is a dialog and takes a name: what it previews ("Ada Martin",
   *  "3 products"). "Preview" where none is given. */
  "aria-label"?: string;
};

/** The popover surface. Must be the second child of a `PreviewTrigger`. */
export function PreviewCard({
  children,
  placement = "bottom",
  offset = 8,
  className,
  "aria-label": ariaLabel = "Preview",
}: PreviewCardProps) {
  const s = useRecipe("previewCard", PreviewCardRecipeContext, previewCardRecipe)();
  return (
    <Popover
      data-slot="preview-card"
      placement={placement}
      offset={offset}
      aria-label={ariaLabel}
      className={s.base({ className })}
    >
      {children}
    </Popover>
  );
}

export default PreviewTrigger;
