"use client";

import { createContext } from "react";
import {
  DropZone as AriaDropZone,
  type DropZoneProps as AriaDropZoneProps,
} from "react-aria-components";

import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { tv } from "../utils";

/**
 * The kit's drop zone, as a recipe. A project's own is
 * `extendDropZoneRecipe`.
 */
export const dropZoneRecipe = tv({
  slots: {
    base: [
      "transition-colors motion-reduce:transition-none duration-short-4",
      // React Aria puts an unseen button in the zone, for a paste or a drop by
      // the keyboard: when Tab stops on it, the zone shows the ring.
      "outline-3 outline-offset-2 outline-ring outline-none data-focus-visible:outline-solid",
      "data-disabled:pointer-events-none data-disabled:opacity-38",
    ],
  },
  variants: {
    // Each look whole: at rest, and while something it accepts is over it.
    variant: {
      // The box that is drawn, where files are dropped.
      outlined: {
        base: [
          "flex flex-col items-center justify-center gap-3 rounded-shape-medium border-2 border-dashed border-outline-variant bg-surface-container-low p-6 text-center text-body-medium font-body-medium text-on-surface-variant",
          "data-drop-target:border-primary data-drop-target:bg-primary/8",
        ],
      },
      // No box: an area of the page that already has its look (a list, a
      // pane) and only shows itself while files are over it.
      bare: {
        base: [
          "block border-2 border-dashed border-transparent bg-transparent text-start text-body-medium font-body-medium text-inherit",
          "data-drop-target:border-primary data-drop-target:bg-primary/8",
        ],
      },
    },
  },
  defaultVariants: { variant: "outlined" },
});

/** The type of a drop zone recipe: the kit's, or a project's extension of it. */
export type DropZoneRecipe = typeof dropZoneRecipe;

/** The names `variant` takes: the kit's two. A project that adds one to its
 *  recipe adds its name here (`extendDropZoneRecipe` shows how). */
export interface DropZoneVariants {
  outlined: true;
  bare: true;
}

type DropZoneVariant = keyof DropZoneVariants;

/** What a project adds to a drop zone's recipe, or puts in place of a value
 *  of it: `RecipeExtension` says what each part does. */
export type DropZoneRecipeExtension = RecipeExtension<
  "base",
  { variant: DropZoneVariant },
  Record<never, never>
>;

declare module "../recipes-provider" {
  interface Recipes {
    dropZone: DropZoneRecipe;
  }
}

/**
 * A project's drop zone: a recipe (the kit's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `dropZone`.
 *
 *   const dropZone = extendDropZoneRecipe({
 *     variants: {
 *       variant: { tray: "bg-surface-container p-4 data-drop-target:bg-tertiary-container" },
 *     },
 *     defaultVariants: { variant: "tray" },
 *   });
 *
 *   declare module "@/components/ui/ds/components/DropZone" {
 *     interface DropZoneVariants { tray: true }
 *   }
 *
 * A variant is whole: its box, its text, and what it becomes while something
 * is over it (`data-drop-target:`), which it may leave out. The keyboard's
 * ring and the 38 % of a disabled zone are the recipe's own.
 */
export function extendDropZoneRecipe(
  extension: DropZoneRecipeExtension,
  from: DropZoneRecipe = dropZoneRecipe,
): DropZoneRecipe {
  return extendRecipe("DropZone", from, extension);
}

/** A recipe for the drop zones under it alone. It wins over
    `RecipesProvider`; empty where none is given. */
export const DropZoneRecipeContext = createContext<DropZoneRecipe | null>(null);

export type DropZoneProps = Omit<AriaDropZoneProps, "className"> & {
  /** `outlined` draws the dashed box. `bare` draws nothing at rest: for an
   *  area that has its own look, such as a list files are dropped onto, which
   *  then shows the `primary` outline and tint only while something is over
   *  it. Or one the project named in its recipe. Left out, it is the recipe's
   *  default: `outlined` in the kit's. */
  variant?: DropZoneVariant;
  className?: string;
};

/**
 * An area files, or anything dragged, are dropped onto: from the computer,
 * or from another part of the page. On React Aria `DropZone`.
 *
 *   <DropZone
 *     aria-label="Upload files"
 *     onDrop={async (e) => {
 *       const files = await Promise.all(
 *         e.items.filter(isFileDropItem).map((item) => item.getFile()),
 *       );
 *       upload(files);
 *     }}
 *   >
 *     <UploadIcon size={40} />
 *     Drop files here, or
 *     <FileTrigger onSelect={(list) => upload([...(list ?? [])])} allowsMultiple>
 *       <Button variant="tonal">Choose files</Button>
 *     </FileTrigger>
 *   </DropZone>
 *
 * It needs a name (`aria-label` or `aria-labelledby`): it is a button to a
 * screen reader, which is how a file copied to the clipboard is pasted into
 * it by the keyboard. Dropping is never the only way in: put a
 * `FileTrigger` in it, or beside it. `onDrop` gives the items;
 * `getDropOperation` refuses what the zone does not take (return `"cancel"`
 * for types it does not want); `isFileDropItem` is React Aria's.
 * `isDisabled` draws it at 38%. While something it accepts is over it, it
 * takes the `primary` outline and an 8% `primary` tint. A project gives it a
 * look of its own with `extendDropZoneRecipe`.
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The container**: https://m3.material.io/components/cards/specs — an
 *   outlined card's: the medium corner on `surface-container-low`, its
 *   outline dashed to say something is put here.
 * - **The state**: https://m3.material.io/foundations/interaction/states —
 *   the dragged-over state is a state layer of `primary` at the hover
 *   opacity, with the outline in `primary`.
 * - **The text**: https://m3.material.io/styles/typography/type-scale-tokens
 *   — body-medium on `on-surface-variant`.
 */
export function DropZone({ variant: variantProp, className, ...props }: DropZoneProps) {
  const recipe = useRecipe("dropZone", DropZoneRecipeContext, dropZoneRecipe);
  const variant =
    variantProp ?? (configOf(recipe).defaultVariants.variant as DropZoneVariant);
  sayUnknownNames("DropZone", recipe, { variant });
  return (
    <AriaDropZone
      data-slot="drop-zone"
      data-variant={variant}
      {...props}
      className={composeTailwindRenderProps(
        className,
        recipe({ variant } as Parameters<DropZoneRecipe>[0]).base(),
      )}
    />
  );
}
