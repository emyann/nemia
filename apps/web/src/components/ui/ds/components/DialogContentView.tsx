"use client";

import { createContext, type ReactNode } from "react";

import { Body, Headline } from "../primitives/Typography";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import type { DialogContentProps } from "./DialogContent";

/**
 * The client part of `DialogContent.tsx`, which is the file to import from: a
 * recipe reaches a component through a React context, and `DialogContent.tsx`
 * stays server-safe for a page that passes it an icon component.
 */

/**
 * What Material's basic dialog holds, as a recipe: its parts (`slots`), and no
 * axis. It is the one drawn where neither `DialogContentRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendDialogContentRecipe`.
 */
export const dialogContentRecipe = tv({
  slots: {
    // Material's basic dialog: at least 280dp wide, at most 560dp.
    // An outlined field's label is cut into its outline with the colour of
    // what is behind it: here, the dialog's.
    base: "[--md3-field-notch:var(--md-sys-color-surface-container-high)] bg-surface-container-high rounded-shape-extra-large p-6 min-w-[280px] max-w-[560px] w-full shadow-elevation-3 outline-hidden relative overflow-hidden",
    header: "mb-4",
    icon: "text-secondary",
    // No weight here: the headline this styles is `Headline`, and its weight
    // is its role's, from the theme (MD3's regular unless the project's
    // DESIGN.md says otherwise). A weight class written here would win over
    // the theme's.
    title: "text-on-surface",
    supportingText: "text-on-surface-variant",
    body: "mt-4",
    actions: "mt-6 flex justify-end space-x-2",
  },
  variants: {
    hasIcon: {
      true: { header: "flex items-center space-x-4" },
      false: {},
    },
  },
  defaultVariants: { hasIcon: false },
});

/** The type of a dialog content's recipe: Material's, or a project's extension
 *  of it. */
export type DialogContentRecipe = typeof dialogContentRecipe;

/** What a project adds to a dialog content's recipe: `RecipeExtension` says
 *  what each part does. */
export type DialogContentRecipeExtension = RecipeExtension<
  "base" | "header" | "icon" | "title" | "supportingText" | "body" | "actions",
  Record<never, never>,
  { hasIcon?: boolean }
>;

declare module "../recipes-provider" {
  interface Recipes {
    dialogContent: DialogContentRecipe;
  }
}

/**
 * A project's dialog content: a recipe (Material's unless another is given)
 * with the project's classes added to its parts. Given to `RecipesProvider` as
 * `dialogContent`, every `Dialog` and `ModalDialog` under it is drawn with it.
 *
 *   const dialogContent = extendDialogContentRecipe({
 *     slots: {
 *       base: "rounded-none rounded-tr-[24px] [corner-shape:bevel] shadow-none",
 *       title: "text-primary",
 *     },
 *   });
 *
 * It has no axis. A class added to a part wins over Material's of the same
 * property. A base of another colour sets `--md3-field-notch` to it too, which
 * is what an outlined field's label is cut out with. A rule may name `hasIcon`:
 * `{ hasIcon: true, class: { header: "flex-col items-center space-x-0" } }`.
 */
export function extendDialogContentRecipe(
  extension: DialogContentRecipeExtension,
  from: DialogContentRecipe = dialogContentRecipe,
): DialogContentRecipe {
  return extendRecipe("DialogContent", from, extension);
}

/** A recipe for the dialogs under it alone. It wins over `RecipesProvider`,
    the usual way; empty where none is given. */
export const DialogContentRecipeContext = createContext<DialogContentRecipe | null>(null);

type DialogContentViewProps = Pick<
  DialogContentProps,
  "title" | "className" | "classNames"
> & {
  icon?: ReactNode;
  supportingText?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
};

/** `DialogContent`, drawn: its icon and its actions are already elements. */
export function DialogContentView({
  title,
  icon,
  supportingText,
  actions,
  children,
  className,
  classNames,
}: DialogContentViewProps) {
  const recipe = useRecipe("dialogContent", DialogContentRecipeContext, dialogContentRecipe);
  const s = recipe({ hasIcon: !!icon });

  return (
    <div data-slot="dialog-content" className={s.base({ className })}>
      {children !== undefined && !actions ? (
        children
      ) : (
        <>
          <div
            data-slot="dialog-content-header"
            className={s.header({ className: classNames?.header })}
          >
            {icon && (
              <div
                data-slot="dialog-content-icon"
                className={s.icon({ className: classNames?.icon })}
              >
                {icon}
              </div>
            )}
            <Headline
              size="medium"
              data-slot="dialog-content-title"
              className={s.title({ className: classNames?.title })}
            >
              {title}
            </Headline>
          </div>
          {supportingText && (
            <Body
              data-slot="dialog-content-supporting-text"
              className={s.supportingText({ className: classNames?.supportingText })}
            >
              {supportingText}
            </Body>
          )}
          {children !== undefined && (
            <div data-slot="dialog-body" className={s.body({ className: classNames?.body })}>
              {children}
            </div>
          )}
          {actions && (
            <div
              data-slot="dialog-content-actions"
              className={s.actions({ className: classNames?.actions })}
            >
              {actions}
            </div>
          )}
        </>
      )}
    </div>
  );
}
