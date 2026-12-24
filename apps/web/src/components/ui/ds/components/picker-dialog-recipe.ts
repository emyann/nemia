"use client";

import { createContext } from "react";

import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { pickerDialogRecipe } from "./picker-dialog-styles";

/**
 * What a project needs around the pickers' dialog recipe
 * (`pickerDialogRecipe`, `./picker-dialog-styles.ts`, which holds no React):
 * `extendPickerDialogRecipe`, the key `pickerDialog` of `RecipesProvider`, and
 * the hook `DatePicker`, `DateRangePicker` and `TimePicker` read it with.
 */

/** The type of a picker dialog recipe: Material's, or an extension of it. */
export type PickerDialogRecipe = typeof pickerDialogRecipe;

type PickerDialogKind = "date" | "input" | "time" | "docked";
type PickerDialogLayout = "dialog" | "fullscreen";

/** What a project adds to the pickers' dialog: classes on a part (`slots`),
 *  and rules for one kind or layout of it (`compoundVariants`). Its axes say
 *  which dialog is drawn, so they take no value of a project's. */
export type PickerDialogRecipeExtension = RecipeExtension<
  keyof ReturnType<PickerDialogRecipe>,
  Record<never, never>,
  {
    kind?: PickerDialogKind | PickerDialogKind[];
    layout?: PickerDialogLayout | PickerDialogLayout[];
  }
>;

declare module "../recipes-provider" {
  interface Recipes {
    /** The dialog of the date and time pickers. */
    pickerDialog: PickerDialogRecipe;
  }
}

/**
 * A project's picker dialog: a recipe (Material's unless another is given)
 * with the project's classes after the kit's. Given to `RecipesProvider` as
 * `pickerDialog`, every picker's dialog under it is drawn with it.
 *
 *   const pickerDialog = extendPickerDialogRecipe({
 *     slots: { headline: "text-on-surface" },
 *     compoundVariants: [
 *       {
 *         layout: "dialog",
 *         class: { container: "rounded-none rounded-tr-[24px] [corner-shape:bevel] shadow-none" },
 *       },
 *     ],
 *   });
 *
 * A class in `slots` gives way to a kind's or a layout's own (a full-screen
 * dialog keeps its square corners); a rule comes after them.
 */
export function extendPickerDialogRecipe(
  extension: PickerDialogRecipeExtension,
  from: PickerDialogRecipe = pickerDialogRecipe,
): PickerDialogRecipe {
  return extendRecipe("PickerDialog", from, extension);
}

/** A recipe for the pickers' dialogs under it alone. It wins over
    `RecipesProvider`; empty where none is given. */
export const PickerDialogRecipeContext = createContext<PickerDialogRecipe | null>(null);

/** The recipe a picker's dialog is drawn with. */
export const usePickerDialogRecipe = () =>
  useRecipe("pickerDialog", PickerDialogRecipeContext, pickerDialogRecipe);
