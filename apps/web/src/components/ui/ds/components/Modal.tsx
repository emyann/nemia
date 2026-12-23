"use client";

import {
  ModalOverlay,
  Modal as AriaModal,
  type ModalOverlayProps as AriaModalOverlayProps,
  composeRenderProps,
} from "react-aria-components";
import { MorphLayer, morphOrFade, scrimMotion, zoomMotion } from "../motion";
import { cn } from "../utils";

export type ModalProps = AriaModalOverlayProps & {
  className?: string;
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
 * Spec (the scrim and where a dialog sits):
 * https://m3.material.io/components/dialogs/{specs,guidelines}
 */
export function Modal(props: ModalProps) {
  const {
    children,
    className,
    isDismissable = true,
    isAnimated = true,
    ...modalProps
  } = props;

  return (
    <ModalOverlay
      data-slot="modal-overlay"
      {...modalProps}
      isDismissable={isDismissable}
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center",
        "bg-scrim/50 backdrop-blur-sm",
        scrimMotion,
      )}
    >
      <AriaModal
        data-slot="modal"
        className={cn(
          "relative",
          morphOrFade,
          isAnimated && zoomMotion,
          className,
        )}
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
