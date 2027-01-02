"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import { createPortal } from "react-dom";

import { Body, Headline } from "../primitives/Typography";
import { extendRecipe, type RecipeExtension, sayOnce } from "../recipe";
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
    base: "[--md3-field-notch:var(--md-sys-color-surface-container-high)] bg-surface-container-high rounded-shape-extra-large [corner-shape:var(--md3-corner-shape)] p-6 min-w-[280px] max-w-[560px] w-full shadow-elevation-3 outline-hidden relative overflow-hidden",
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
  /** `actions="content"`: the foot is drawn for `DialogActions` to fill. */
  isFootOpen?: boolean;
  children?: ReactNode;
};

/** The foot of the dialog around, for the `DialogActions` among its content:
 *  `null` until it is drawn, `undefined` where no dialog gives one. */
const DialogFootContext = createContext<HTMLElement | null | undefined>(undefined);

export type DialogActionsProps = {
  /** The buttons, in reading order: the one that confirms is last. */
  children?: ReactNode;
};

/**
 * The actions of a dialog, written among its content and drawn in its foot:
 * for a form, a deck or a wizard that knows itself which buttons it needs and
 * what they do. The dialog around says `actions="content"`:
 *
 *   <ModalDialog title="Rename" actions="content" isOpen={isOpen} onClose={close}>
 *     <RenameForm />
 *   </ModalDialog>
 *
 *   function RenameForm() {
 *     return (
 *       <form id="rename" onSubmit={save}>
 *         <TextField label="Name" />
 *         <DialogActions>
 *           <Button variant="text" onPress={close}>Cancel</Button>
 *           <Button type="submit" form="rename">Rename</Button>
 *         </DialogActions>
 *       </form>
 *     );
 *   }
 *
 * The buttons are in the foot in the page too, after the content, and so are
 * reached after it by Tab. They are therefore outside the form they are
 * written in: **a submit button names its form** (`form`, the form's `id`).
 *
 * The foot is not drawn while nothing fills it. Under no such dialog the
 * actions are not drawn, and the console says so.
 */
export function DialogActions({ children }: DialogActionsProps) {
  const foot = useContext(DialogFootContext);
  if (foot === undefined) {
    sayOnce('DialogActions: no dialog around it has actions="content", so its actions are not drawn.');
  }
  return foot ? createPortal(children, foot) : null;
}

/** `DialogContent`, drawn: its icon and its actions are already elements. */
export function DialogContentView({
  title,
  icon,
  supportingText,
  actions,
  isFootOpen = false,
  children,
  className,
  classNames,
}: DialogContentViewProps) {
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  const recipe = useRecipe("dialogContent", DialogContentRecipeContext, dialogContentRecipe);
  const s = recipe({ hasIcon: !!icon });

  return (
    // Given by every dialog, or one inside another would hand its content's
    // actions to the foot of the dialog around it.
    <DialogFootContext.Provider value={isFootOpen ? foot : undefined}>
      <div data-slot="dialog-content" className={s.base({ className })}>
        {children !== undefined && !actions && !isFootOpen ? (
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
            {isFootOpen && (
              <div
                ref={setFoot}
                data-slot="dialog-content-actions"
                className={s.actions({ className: ["empty:hidden", classNames?.actions] })}
              />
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
    </DialogFootContext.Provider>
  );
}
