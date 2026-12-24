"use client";

import { createContext } from "react";
import {
  ModalOverlay,
  Modal as AriaModal,
  type ModalOverlayProps as AriaModalOverlayProps,
  composeRenderProps,
} from "react-aria-components";
import { MorphLayer, morphOrFade, scrimMotion, zoomMotion } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * Material's modal, as a recipe: its parts, `overlay` (the scrim) and `base` (the
 * panel), and no axis. It is the one drawn where neither `ModalRecipeContext`
 * nor `RecipesProvider` gives one; a project's own is `extendModalRecipe`.
 */
export const modalRecipe = tv({
  slots: {
    overlay: [
      "fixed inset-0 z-50 flex items-center justify-center",
      "bg-scrim/50 backdrop-blur-sm",
      scrimMotion,
    ],
    base: ["relative", morphOrFade],
  },
  variants: {
    isAnimated: {
      true: { base: zoomMotion },
      false: {},
    },
  },
  defaultVariants: { isAnimated: true },
});

/** The type of a modal's recipe: the kit's, or a project's extension of it. */
export type ModalRecipe = typeof modalRecipe;

/** What a project adds to a modal's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type ModalRecipeExtension = RecipeExtension<
  "overlay" | "base",
  Record<never, never>,
  { isAnimated?: boolean }
>;

declare module "../recipes-provider" {
  interface Recipes {
    modal: ModalRecipe;
  }
}

/**
 * A project's modal: a recipe (Material's unless another is given) with the
 * project's classes added to its parts. Given to `RecipesProvider` as `modal`,
 * every modal under it is drawn with it.
 *
 *   const modal = extendModalRecipe({
 *     slots: { overlay: "bg-inverse-surface/60 backdrop-blur-none" },
 *   });
 *
 * It has no axis. The panel is a bare box that is centred and moves: the
 * surface of a `ModalDialog` is `DialogContent`'s, whose recipe
 * (`dialogContent`) gives its colour and its corners. **The scrim is also that
 * of the date and time pickers' dialogs**, which stand in a `Modal`; a sheet's
 * and a drawer's are their own. A rule may name `isAnimated`. How the panel
 * comes and goes is the kit's.
 */
export function extendModalRecipe(
  extension: ModalRecipeExtension,
  from: ModalRecipe = modalRecipe,
): ModalRecipe {
  return extendRecipe("Modal", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const ModalRecipeContext = createContext<ModalRecipe | null>(null);

export type ModalProps = AriaModalOverlayProps & {
  className?: string;
  /** Classes for the scrim. */
  classNames?: { overlay?: string };
  /** With no control to grow from, whether the panel also scales slightly as
      it fades in. It changes nothing of a panel that grows from its control.
      Default true. */
  isAnimated?: boolean;
};

/**
 * Scrim + centering layer for dialogs.
 *
 * The panel grows out of the control that opened it, over 300 ms, and shrinks
 * back into it over 200. The kit finds that control by itself (`motion.ts`):
 * the one being pressed as the modal opens, or pressed at most 300 ms before,
 * by the pointer or by Enter or Space; for an item of a `Menu` or a `FabMenu`,
 * the button that opened the menu. With none (a timer, a shortcut, a context
 * menu, a slow request) the panel fades in where it stands. Closed while its
 * control is gone, hidden or out of view, it fades out where it stands. Under
 * reduced motion it is drawn and removed at once.
 *
 * It is pure CSS: transitions on React Aria's `data-entering` and
 * `data-exiting`. React Aria keeps the overlay mounted until the exit has
 * played, so no animation library and no `<AnimatePresence>` wrapper are
 * needed: render `<Modal isOpen>` and let it unmount normally.
 *
 * Deviation, recorded: Material grows a full-screen dialog from its FAB (a
 * container transform) and gives a basic dialog a plain enter and exit. Here
 * a basic dialog grows from its control too.
 *
 * Its look is a recipe (`modalRecipe`): a project gives its own classes to a part
 * with `extendModalRecipe` and `RecipesProvider`. The root is the panel,
 * `data-slot="modal"`, which takes `className`; its other part is `overlay`
 * (`modal-overlay`), a key of `classNames`.
 *
 * Spec (the scrim and where a dialog sits):
 * https://m3.material.io/components/dialogs/{specs,guidelines}
 */
export function Modal(props: ModalProps) {
  const {
    children,
    className,
    classNames,
    isDismissable = true,
    isAnimated = true,
    ...modalProps
  } = props;

  const recipe = useRecipe("modal", ModalRecipeContext, modalRecipe);
  const s = recipe({ isAnimated });

  return (
    <ModalOverlay
      data-slot="modal-overlay"
      {...modalProps}
      isDismissable={isDismissable}
      className={s.overlay({ className: classNames?.overlay })}
    >
      <AriaModal
        data-slot="modal"
        className={s.base({ className })}
      >
        {composeRenderProps(children, (content, { isEntering, isExiting }) => (
          <>
            <MorphLayer isEntering={isEntering} isExiting={isExiting} />
            {content}
          </>
        ))}
      </AriaModal>
    </ModalOverlay>
  );
}

export default Modal;
