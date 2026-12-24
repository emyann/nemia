"use client";

import { createContext } from "react";
import {
  Dialog as AriaDialog,
  type DialogProps as AriaDialogProps,
  DialogTrigger,
  type DialogTriggerProps,
  Popover as AriaPopover,
  type PopoverProps as AriaPopoverProps,
} from "react-aria-components";

import { popUpMotion } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * The kit's popover, as a recipe: its parts, `base` (the surface) and `content`
 * (the dialog in it), and no axis. It is the one drawn where neither
 * `PopoverRecipeContext` nor `RecipesProvider` gives one; a project's own is
 * `extendPopoverRecipe`.
 */
export const popoverRecipe = tv({
  slots: {
    base: [
      "max-w-[calc(100vw-2rem)] rounded-shape-medium [--md3-field-notch:var(--md-sys-color-surface-container)] bg-surface-container text-body-medium font-body-medium text-on-surface shadow-elevation-2",
      popUpMotion,
    ],
    content: "p-4 outline-hidden",
  },
});

/** The type of a popover's recipe: the kit's, or a project's extension of it. */
export type PopoverRecipe = typeof popoverRecipe;

/** What a project adds to a popover's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type PopoverRecipeExtension = RecipeExtension<"base" | "content", Record<never, never>, object>;

declare module "../recipes-provider" {
  interface Recipes {
    popover: PopoverRecipe;
  }
}

/**
 * A project's popover: a recipe (the kit's unless another is given) with the
 * project's classes added to its parts. Given to `RecipesProvider` as
 * `popover`, every popover under it is drawn with it.
 *
 *   const popover = extendPopoverRecipe({
 *     slots: { base: "rounded-none border border-outline shadow-none", content: "p-6" },
 *   });
 *
 * It has no axis. The colour, the corner and the elevation are `base`'s, the
 * padding `content`'s. A base of another colour sets `--md3-field-notch` to it
 * too, which is what an outlined field's label is cut out with. The popover
 * unrolls from the edge that touches its trigger, and that motion is the
 * kit's.
 */
export function extendPopoverRecipe(
  extension: PopoverRecipeExtension,
  from: PopoverRecipe = popoverRecipe,
): PopoverRecipe {
  return extendRecipe("Popover", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const PopoverRecipeContext = createContext<PopoverRecipe | null>(null);

export type PopoverTriggerProps = DialogTriggerProps;

/**
 * What opens a `Popover`: a pressable kit component (a `Button`, an
 * `IconButton`, a `Chip`) and the `Popover`, side by side. React Aria's
 * `DialogTrigger`: it opens on press and on Enter or Space, names the
 * trigger as having a popup, and gives the focus back to it on close. Open
 * state is its own, or yours with `isOpen` and `onOpenChange`.
 *
 * Material 3 does not describe this component; `Popover` says what it is
 * built from instead.
 */
export function PopoverTrigger(props: PopoverTriggerProps) {
  return <DialogTrigger {...props} />;
}

export type PopoverProps = Omit<AriaPopoverProps, "children" | "className"> &
  Pick<AriaDialogProps, "aria-label" | "aria-labelledby" | "children"> & {
    /** Classes for the content, the part of that name: its width, which is the
        surface's too, and its padding. */
    className?: string;
  };

/**
 * A surface that opens beside its trigger and holds anything: a filter's
 * controls, a list of notifications, a colour picker, a short form. On React
 * Aria `Popover` and `Dialog`, so it is a dialog that is not modal: the
 * focus moves into it and stays in it, Escape or a press outside closes it,
 * and the page behind it is still there.
 *
 *   <PopoverTrigger>
 *     <Button variant="outlined">Filters</Button>
 *     <Popover aria-label="Filters" placement="bottom start">
 *       <CheckboxGroup label="Status">…</CheckboxGroup>
 *     </Popover>
 *   </PopoverTrigger>
 *
 * It needs a name: `aria-label`, or `aria-labelledby` the id of a heading in
 * it. `children` is its content, or a function given `close` for a button
 * that closes it. `placement` (`"bottom"` by default), `offset` (8, the gap
 * to the trigger), `crossOffset` and `shouldFlip` are React Aria's.
 * `className` is the content's (`popover-content`), and so the surface's width
 * (it is as wide as its content, to the screen's edge less 16dp at most) and
 * padding (16dp).
 *
 * Its look is a recipe (`popoverRecipe`): a project gives its own classes to the
 * surface, `base` (`data-slot="popover"`), and to the `content` with
 * `extendPopoverRecipe` and `RecipesProvider`.
 *
 * It unrolls from the edge that touches its trigger, on whichever side it was
 * placed, and rolls back up into it.
 *
 * For a list of actions use `Menu`; for a word of help on hover, `Tooltip`;
 * for something that must be answered before going on, `ModalDialog`.
 *
 * Material 3 does not describe this component. It has menus and tooltips,
 * and no surface for any content beside a trigger. What this one borrows:
 *
 * - **The container**: https://m3.material.io/components/tooltips/specs —
 *   the rich tooltip's: `surface-container`, the medium corner, elevation
 *   level 2, and its 16dp at the sides, here on every side.
 * - **The content's colour and type**:
 *   https://m3.material.io/styles/color/roles — `on-surface`, in
 *   body-medium.
 */
export function Popover({
  className,
  children,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  offset = 8,
  ...props
}: PopoverProps) {
  const s = useRecipe("popover", PopoverRecipeContext, popoverRecipe)();

  return (
    <AriaPopover
      data-slot="popover"
      offset={offset}
      {...props}
      className={s.base()}
    >
      <AriaDialog
        data-slot="popover-content"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        className={s.content({ className })}
      >
        {children}
      </AriaDialog>
    </AriaPopover>
  );
}
