"use client";

import {
  createContext,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Button as AriaButton,
  Dialog as AriaDialog,
  Modal as AriaModal,
  ModalOverlay,
} from "react-aria-components";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import { ChevronDownIcon, XIcon } from "../icons";
import { scrimMotion, slideMotion, useSwipe } from "../motion";
import IconButton from "./IconButton";
import { Body, Title } from "../primitives/Typography";

/**
 * Material's bottom sheet, as a recipe: its parts (`slots`), and no axis. It is
 * the one drawn where neither `BottomSheetRecipeContext` nor `RecipesProvider`
 * gives one; a project's own is `extendBottomSheetRecipe`.
 *
 * Where the sheet stands and how high it is (`variant`, `height`, `hasHandle`,
 * `isOpen`) is not its look: only a rule names it.
 */
export const bottomSheetRecipe = tv({
  slots: {
    // Full window width up to 640dp; above a 640dp window, 56dp side margins.
    base: [
      // An outlined field's label is cut into its outline with the colour
      // of what is behind it: here, the sheet's.
      "[--md3-field-notch:var(--md-sys-color-surface-container-low)] bg-surface-container-low shadow-elevation-1 rounded-t-shape-extra-large",
      "mx-auto flex w-full max-w-[640px] flex-col min-[641px]:w-[calc(100%-112px)]",
      "outline-hidden",
    ],
    // The top 48dp is the handle's: a 4dp pill with 22dp above and below.
    dragHandle: [
      "group/handle flex h-12 w-full shrink-0 cursor-grab touch-none items-center justify-center",
      "outline-none active:cursor-grabbing",
    ],
    dragHandlePill: [
      "bg-on-surface-variant/40 rounded-shape-full h-1 w-8",
      // `focusRing`'s outline, drawn on the pill the handle shows rather than
      // on the full-width hit area.
      "outline-ring outline-3 outline-offset-2 outline-none group-data-focus-visible/handle:outline-solid",
    ],
    header: "flex shrink-0 items-center justify-between gap-2 px-6 pb-2",
    content: "min-h-0 grow overflow-y-auto px-6 pb-6",
    // The modal sheet's two: what darkens the page, and the box that slides.
    scrim: ["bg-scrim/50 fixed inset-0 z-50", scrimMotion],
    panel: ["fixed inset-x-0 bottom-0 flex flex-col", slideMotion.bottom],
  },
  variants: {
    variant: {
      standard: {
        base: "absolute inset-x-0 bottom-0 z-10 transition-[translate,visibility] duration-[var(--swipe-ms,var(--md3-duration-medium-2))] ease-[var(--swipe-ease,var(--md-sys-motion-easing-emphasized))] motion-reduce:transition-none",
      },
      modal: {},
    },
    height: {
      partial: {},
      expanded: {},
    },
    hasHandle: {
      true: {},
      false: { base: "pt-6" },
    },
    isOpen: { true: {}, false: {} },
  },
  compoundVariants: [
    // A modal sheet opens at most half the screen high, and pulls up to the
    // top margin: 72dp, or 56dp above a 640dp window.
    {
      variant: "modal",
      height: "partial",
      class: { base: "max-h-[50dvh]" },
    },
    {
      variant: "modal",
      height: "expanded",
      class: {
        base: "h-[calc(100dvh-72px)] min-[641px]:h-[calc(100dvh-56px)]",
      },
    },
    // A standard sheet measures against the container it is anchored in.
    {
      variant: "standard",
      height: "partial",
      class: { base: "max-h-1/2" },
    },
    {
      variant: "standard",
      height: "expanded",
      class: { base: "h-[calc(100%-72px)] min-[641px]:h-[calc(100%-56px)]" },
    },
    // Closed, a standard sheet is still there, below its container.
    {
      variant: "standard",
      isOpen: true,
      class: { base: "visible [translate:var(--swipe)]" },
    },
    {
      variant: "standard",
      isOpen: false,
      class: { base: "invisible translate-y-full" },
    },
  ],
  defaultVariants: {
    variant: "standard",
    height: "partial",
    hasHandle: true,
    isOpen: true,
  },
});

export type BottomSheetHeight = "partial" | "expanded";

/** The type of a bottom sheet's recipe: the kit's, or a project's extension of it. */
export type BottomSheetRecipe = typeof bottomSheetRecipe;

type BottomSheetPart =
  | "dragHandle"
  | "dragHandlePill"
  | "header"
  | "content"
  | "scrim"
  | "panel";

/** What a project adds to a bottom sheet's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type BottomSheetRecipeExtension = RecipeExtension<
  "base" | BottomSheetPart,
  Record<never, never>,
  {
    variant?: "standard" | "modal";
    height?: BottomSheetHeight;
    hasHandle?: boolean;
    isOpen?: boolean;
  }
>;

declare module "../recipes-provider" {
  interface Recipes {
    bottomSheet: BottomSheetRecipe;
  }
}

/**
 * A project's bottom sheet: a recipe (Material's unless another is given) with
 * the project's classes added to its parts. Given to `RecipesProvider` as
 * `bottomSheet`, every bottom sheet under it is drawn with it.
 *
 *   const bottomSheet = extendBottomSheetRecipe({
 *     slots: { base: "rounded-t-none", dragHandlePill: "bg-primary" },
 *     compoundVariants: [{ variant: "modal", class: { base: "border-t-4 border-primary" } }],
 *   });
 *
 * It has no axis. A rule may name `variant` (`standard`, `modal`), `height`
 * (`partial`, `expanded`), `hasHandle` and `isOpen`: that is how the modal sheet
 * alone is restyled. Its rule comes after Material's and wins where both set
 * the same property, so leave the heights and the place out of it. A base of
 * another colour sets `--md3-field-notch` to it too, which is what an outlined
 * field's label is cut out with. `scrim` and `panel`, the box that slides, are
 * the modal sheet's, and their motion is the kit's.
 */
export function extendBottomSheetRecipe(
  extension: BottomSheetRecipeExtension,
  from: BottomSheetRecipe = bottomSheetRecipe,
): BottomSheetRecipe {
  return extendRecipe("BottomSheet", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const BottomSheetRecipeContext = createContext<BottomSheetRecipe | null>(null);

/** How far, in px, a slow drag of the handle has to travel to move the sheet
    to another height, or to close it. A flick needs no distance. */
const DRAG_THRESHOLD = 48;

export type BottomSheetProps = {
  children: ReactNode;
  /** `standard` sits over the page without a scrim and leaves it usable;
      `modal` floats over a scrim and holds focus until dismissed. */
  variant?: "standard" | "modal";
  isOpen: boolean;
  /** Called when the sheet asks to close: the scrim, Escape, the close
      button, a swipe below its lowest height, or the handle of a sheet with a
      single height. */
  onClose?: () => void;
  /** A header row above the content. A string also names the modal sheet. */
  title?: ReactNode;
  /**
   * Modal only: the dialog's accessible name when `title` is not the right
   * one, or there is no `title`. It wins over `title` when both are given.
   */
  "aria-label"?: string;
  modalProps?: {
    /** Whether a press on the scrim, or a swipe down, closes the sheet.
        Default true. */
    isDismissable?: boolean;
  };
  /** Show the drag handle. Default true. A swipe starts on the handle: a
      sheet without one cannot be swiped. */
  showDragHandle?: boolean;
  /** The drag handle's accessible name. Default "Drag handle". */
  dragHandleLabel?: string;
  /** The preset heights the handle cycles through, lowest first. Default
      both; with one, the handle closes the sheet instead. */
  heights?: readonly BottomSheetHeight[];
  /** The current height, controlled. */
  height?: BottomSheetHeight;
  /** The height the sheet opens at, uncontrolled, each time it opens.
      Default the first of `heights`. */
  defaultHeight?: BottomSheetHeight;
  onHeightChange?: (height: BottomSheetHeight) => void;
  className?: string;
  /** Classes for the parts, keyed by slot. */
  classNames?: Partial<Record<BottomSheetPart, string>>;
};

const DEFAULT_HEIGHTS: readonly BottomSheetHeight[] = ["partial", "expanded"];

/**
 * MD3 bottom sheet, in Material's two variants:
 *  - `standard` co-exists with the page: no scrim, the page behind stays
 *    usable, and it is anchored `absolute inset-x-0 bottom-0` inside the
 *    caller's positioned container (pass `className="fixed"` to anchor it to
 *    the viewport instead). Closed, it slides below and is `inert`, so
 *    nothing in it stays reachable by Tab, as `SideSheet`'s standard form;
 *  - `modal` floats over a scrim on a React Aria `ModalOverlay` + `Modal` +
 *    `Dialog`, the three `SideSheet`'s modal form is built from. The dialog is
 *    the sheet: it gives it the `dialog` role and a name (a string `title`, or
 *    `aria-label`), moves focus in on open, contains Tab, closes on Escape and
 *    on a press on the scrim or a swipe down (unless
 *    `modalProps.isDismissable` is false), and returns focus to the trigger.
 *    It slides up from the window's bottom edge with `emphasized-decelerate`
 *    over `medium-2` and back down with `emphasized-accelerate` over
 *    `short-4`, whatever opened it; neither moves under reduced motion. No
 *    animation library.
 *
 *   <BottomSheet variant="modal" isOpen={open} onClose={close} title="Share">…</BottomSheet>
 *   <BottomSheet isOpen={playing} aria-label="Now playing">…</BottomSheet>
 *
 * Spec: https://m3.material.io/components/bottom-sheets/overview ·
 * .../specs · .../guidelines · .../accessibility (pages updated 2026-07-28,
 * token table revision 2026-05-27, read 2026-10-14).
 *
 * Tokens: the container is `surface-container-low`
 * (`md.comp.sheet.bottom.docked.container.color`) with the extra-large top
 * corners (`…container.shape` = `corner.extra-large.top`) at elevation 1 in
 * both variants (`…standard/modal.container.elevation`). The drag handle is a
 * 32×4dp `on-surface-variant` pill at 0.4 opacity (`…drag-handle.width`,
 * `.height`, `.color`, `.opacity`), centred with 22dp above and below, so the
 * sheet's top 48dp is its target. Its focus indicator is `secondary`, 3dp,
 * offset 2dp (`md.comp.sheet.bottom.focus.indicator.*`): `focusRing`'s values,
 * drawn around the pill. Measurements: full window width up to 640dp; above a
 * 640dp window, 56dp side and top margins; otherwise a 72dp top margin.
 *
 * Heights. `partial` is the sheet at its content's height, capped at half the
 * screen (Material: a modal sheet opens "capped at 50% of the screen
 * height"); `expanded` reaches the top margin, and the content scrolls inside
 * the sheet. Pressing the drag handle, or Space or Enter on it, cycles
 * `heights`, which is the single-pointer alternative to dragging Material
 * requires; with one height it closes the sheet. Expanded, a modal sheet shows
 * a close button and a standard one a collapse button, as Material asks of a
 * full-screen sheet.
 *
 * Swipe. The sheet follows a finger, a pen or a mouse on the drag handle, the
 * full width of its top 48dp: it slides down at its height, and grows when
 * pulled up. A flick takes it to the next height that way, over however short
 * a distance, and a slow drag does from 48px; below the lowest height, it
 * closes. Let go too early, or cancelled, it returns. It goes on at the
 * finger's speed, without a bounce, over 200 ms at most to leave and 300 to
 * settle, and at once under reduced motion (`useSwipe`, `motion.ts`). With
 * `modalProps.isDismissable` false no swipe closes a modal sheet. A sheet
 * with `showDragHandle` false cannot be swiped: its content scrolls and its
 * text is selected, as anywhere.
 *
 * Accessibility: the drag handle is a button named by `dragHandleLabel`
 * ("Drag handle" by default), the sheet's first tab stop. With two heights
 * it carries `aria-expanded`, so the height it moved the sheet to is said.
 *
 * Deviations, each recorded:
 *
 * - **The modal sheet is a named dialog.** Material says to label only the
 *   drag handle; on the web a modal surface that takes focus is a dialog,
 *   and a dialog needs a name.
 * - **No `minimized` state.** Material's token table has
 *   `md.comp.sheet.bottom.docked.minimized.container.shape` (corner none),
 *   but no page describes the state or its behaviour, so the kit does not
 *   invent one.
 * - **No predictive back**: it is an Android system gesture.
 * - **The standard sheet is `absolute`** in the caller's container, so a
 *   page lays it out where it belongs; `className="fixed"` pins it to the
 *   window.
 *
 * Parts, each reachable through `classNames` and by `data-slot`:
 * `dragHandle` (`bottom-sheet-drag-handle`), `dragHandlePill`
 * (`bottom-sheet-drag-handle-pill`), `header` (`bottom-sheet-header`) and
 * `content` (`bottom-sheet-content`); of a modal sheet, `scrim`
 * (`bottom-sheet-overlay`) and `panel` (`bottom-sheet-panel`) too. The root
 * carries `data-slot="bottom-sheet"`, `data-variant` and `data-height`, and
 * takes `className`.
 *
 * Its look is a recipe (`bottomSheetRecipe`): a project gives its own classes to
 * a part with `extendBottomSheetRecipe` and `RecipesProvider`.
 */
export default function BottomSheet(props: BottomSheetProps) {
  const {
    children,
    variant = "standard",
    isOpen,
    onClose,
    title,
    "aria-label": ariaLabel,
    modalProps,
    showDragHandle = true,
    dragHandleLabel = "Drag handle",
    heights = DEFAULT_HEIGHTS,
    height: controlledHeight,
    defaultHeight,
    onHeightChange,
    className,
    classNames,
  } = props;

  const openingHeight = defaultHeight ?? heights[0] ?? "partial";
  const [ownHeight, setOwnHeight] = useState<BottomSheetHeight>(openingHeight);
  // The sheet stays mounted while closed, so an uncontrolled height would
  // otherwise survive a close: each opening starts again at the opening
  // height (a modal sheet capped at half the screen). Reset on open rather
  // than on close, so the sheet leaves at the height it was seen at.
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setOwnHeight(openingHeight);
  }
  const height = controlledHeight ?? ownHeight;
  const setHeight = (next: BottomSheetHeight) => {
    if (controlledHeight === undefined) setOwnHeight(next);
    onHeightChange?.(next);
  };
  const index = Math.max(heights.indexOf(height), 0);

  /** A press on the handle: the next height, round to the first; with only
      one height, close. */
  const cycle = () => {
    if (heights.length < 2) onClose?.();
    else setHeight(heights[(index + 1) % heights.length]!);
  };

  const isModal = variant === "modal";
  const canSwipeClosed = !isModal || (modalProps?.isDismissable ?? true);
  const sheetRef = useRef<HTMLElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const startSwipe = useSwipe({
    edge: "bottom",
    panel: isModal ? modalRef : sheetRef,
    sized: sheetRef,
    isOpen,
    distance: () => DRAG_THRESHOLD,
    onSwipe: (way) => {
      const next = heights[index + (way === "away" ? -1 : 1)];
      if (next) setHeight(next);
      else if (way === "away" && canSwipeClosed) onClose?.();
    },
  });

  const recipe = useRecipe("bottomSheet", BottomSheetRecipeContext, bottomSheetRecipe);
  const s = recipe({ variant, height, hasHandle: showDragHandle, isOpen });
  const titleId = useId();
  // The modal stays mounted while it animates out; a caller that drops its
  // content on close leaves a nameless dialog for that long. Name that one
  // generically, as SideSheet does; an open sheet with no name still warns.
  const exitingLabel = !title && !isOpen ? "Bottom sheet" : undefined;
  const expanded = height === "expanded";
  const showClose = isModal && expanded;
  const showCollapse = variant === "standard" && expanded && heights.length > 1;

  const body = (
    <>
      {showDragHandle && (
        <div onPointerDownCapture={startSwipe} className="shrink-0">
          <AriaButton
            data-slot="bottom-sheet-drag-handle"
            aria-label={dragHandleLabel}
            // With two heights the handle is what moves between them, and
            // says which one the sheet is at.
            aria-expanded={heights.length > 1 ? expanded : undefined}
            onPress={cycle}
            className={s.dragHandle({ className: classNames?.dragHandle })}
          >
            <span
              data-slot="bottom-sheet-drag-handle-pill"
              aria-hidden="true"
              className={s.dragHandlePill({ className: classNames?.dragHandlePill })}
            />
          </AriaButton>
        </div>
      )}
      {(title || showClose || showCollapse) && (
        <div
          data-slot="bottom-sheet-header"
          className={s.header({ className: classNames?.header })}
        >
          {typeof title === "string" ? (
            <Title id={titleId} component="h2">
              {title}
            </Title>
          ) : title ? (
            // `contents` keeps a caller's title markup a direct flex child;
            // the wrapper only carries the id the dialog is labelled by.
            <div id={titleId} className="contents">
              {title}
            </div>
          ) : (
            <span />
          )}
          {showClose && (
            <IconButton
              variant="standard"
              aria-label="Close"
              icon={XIcon}
              onPress={onClose}
            />
          )}
          {showCollapse && (
            <IconButton
              variant="standard"
              aria-label="Collapse"
              icon={ChevronDownIcon}
              onPress={() => setHeight(heights[0]!)}
            />
          )}
        </div>
      )}
      <Body
        data-slot="bottom-sheet-content"
        className={s.content({ className: classNames?.content })}
        component="div"
      >
        {children}
      </Body>
    </>
  );

  if (isModal) {
    return (
      <ModalOverlay
        data-slot="bottom-sheet-overlay"
        isOpen={isOpen}
        isDismissable={modalProps?.isDismissable ?? true}
        onOpenChange={(open) => {
          if (!open) onClose?.();
        }}
        className={s.scrim({ className: classNames?.scrim })}
      >
        <AriaModal
          ref={modalRef}
          data-slot="bottom-sheet-panel"
          className={s.panel({ className: classNames?.panel })}
        >
          <AriaDialog
            ref={(el) => {
              sheetRef.current = el;
            }}
            data-slot="bottom-sheet"
            data-variant="modal"
            data-height={height}
            aria-label={ariaLabel ?? exitingLabel}
            aria-labelledby={!ariaLabel && title ? titleId : undefined}
            className={s.base({ className })}
          >
            {body}
          </AriaDialog>
        </AriaModal>
      </ModalOverlay>
    );
  }

  return (
    <div
      ref={(el) => {
        sheetRef.current = el;
      }}
      data-slot="bottom-sheet"
      data-variant="standard"
      data-height={height}
      aria-label={ariaLabel}
      role={ariaLabel ? "region" : undefined}
      aria-hidden={!isOpen}
      // Closed, the sheet is still in the DOM (it slides), so `aria-hidden`
      // alone would leave its controls in the tab order; `inert` takes the
      // subtree out of both.
      inert={!isOpen}
      className={s.base({ className })}
    >
      {body}
    </div>
  );
}

export { BottomSheet };
