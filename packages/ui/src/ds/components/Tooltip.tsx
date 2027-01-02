"use client";

import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Focusable as AriaFocusable,
  Tooltip as AriaTooltip,
  TooltipTrigger as AriaTooltipTrigger,
  OverlayArrow,
  TooltipContext,
  TooltipTriggerStateContext,
  useSlottedContext,
  type TooltipProps as AriaTooltipProps,
  type TooltipTriggerComponentProps as AriaTooltipTriggerProps,
} from "react-aria-components";
import { tooltipMotion } from "../motion";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import { Body, Title } from "../primitives/Typography";

/**
 * Material's tooltip, as a recipe: its parts (`slots`) and the values of
 * `variant`. It is the one drawn where neither `TooltipRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendTooltipRecipe`.
 */
export const tooltipRecipe = tv({
  slots: {
    base: ["relative outline-hidden transform-gpu", tooltipMotion],
    content: "",
    headline: "block",
    supportingText: "",
    // React Aria places the arrow on the side facing the trigger and along
    // it; the kit only turns the drawing to point at the trigger.
    arrow: [
      "[&>svg]:block",
      "data-[placement=bottom]:[&>svg]:rotate-180 data-[placement=left]:[&>svg]:-rotate-90 data-[placement=right]:[&>svg]:rotate-90",
    ],
  },
  variants: {
    variant: {
      plain: {
        base: "rounded-shape-extra-small px-2 py-1 max-w-[150px] bg-inverse-surface text-inverse-on-surface",
        arrow: "fill-inverse-surface",
      },
      rich: {
        base: "rounded-shape-medium shadow-elevation-2 px-4 pt-3 pb-2 max-w-[280px] bg-surface-container text-on-surface-variant",
        content: "flex flex-col gap-1",
        arrow: "fill-surface-container",
      },
    },
  },
  defaultVariants: {
    variant: "plain",
  },
});

/** The type of a tooltip's recipe: the kit's, or a project's extension of it. */
export type TooltipRecipe = typeof tooltipRecipe;

type TooltipVariant = "plain" | "rich";

/** What a project adds to a tooltip's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type TooltipRecipeExtension = RecipeExtension<
  "base" | "content" | "headline" | "supportingText" | "arrow",
  { variant: TooltipVariant },
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    tooltip: TooltipRecipe;
  }
}

/**
 * A project's tooltip: a recipe (Material's unless another is given) with the
 * project's values put in place of those of the same name. Given to
 * `RecipesProvider` as `tooltip`, every tooltip under it is drawn with it.
 *
 *   const tooltip = extendTooltipRecipe({
 *     variants: {
 *       variant: {
 *         plain: {
 *           base: "rounded-none px-2 py-1 max-w-[240px] bg-tertiary text-on-tertiary",
 *           arrow: "fill-tertiary",
 *         },
 *       },
 *     },
 *   });
 *
 * `variant` takes no new name: `plain` holds one text, and `rich` a headline
 * and a supporting text too. A value says its surface, its padding, its
 * greatest width and its arrow's colour. The default is what a tooltip with no
 * `headline`, no `supportingText` and no `variant` is. A variant also decides
 * where the tooltip opens and the size of its text, which are not the recipe's.
 */
export function extendTooltipRecipe(
  extension: TooltipRecipeExtension,
  from: TooltipRecipe = tooltipRecipe,
): TooltipRecipe {
  return extendRecipe("Tooltip", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const TooltipRecipeContext = createContext<TooltipRecipe | null>(null);

export type TooltipProps = {
  /**
   * `plain` labels its trigger in a few words; `rich` explains it. Left out,
   * a tooltip is rich when it is handed a `headline` or a `supportingText`,
   * and otherwise the recipe's default: plain in Material's.
   */
  variant?: TooltipVariant;
  /** Rich: the subhead, one line. */
  headline?: ReactNode;
  /** Rich: the supporting text. A plain tooltip draws it when it has no children. */
  supportingText?: ReactNode;
  /**
   * What the tooltip says. In a rich tooltip, any content that is only read,
   * drawn under the headline and the supporting text.
   */
  children?: ReactNode;
  /**
   * A side (`"top"`, `"bottom"`, `"left"`, `"right"`, `"start"`, `"end"`) or
   * a side and where along it (`"bottom start"`, `"top end"`, `"right top"`).
   * Material's defaults: `"top"` for a plain tooltip, `"bottom start"` for a
   * rich one. The tooltip flips to stay on screen.
   */
  placement?: AriaTooltipProps["placement"];
  /**
   * The distance to the trigger, in pixels. Material's defaults: 4 for a plain
   * tooltip, its distance to a trigger with a visible boundary such as a
   * button (pass 8 for one with none, such as text), and 8 for a rich one.
   */
  offset?: number;
  /** Draws an arrow pointing at the trigger. Material's tooltip has none. */
  showArrow?: boolean;
  /**
   * Standalone, with no `TooltipTrigger`: the element the tooltip is placed
   * against. Pass it with `isOpen`.
   */
  triggerRef?: RefObject<Element | null>;
  /** Standalone: whether the tooltip shows. The caller decides when. */
  isOpen?: boolean;
  /**
   * Standalone: what the tooltip itself asks for. Three things call it: the
   * pointer coming onto the tooltip (`true`, so it stays while it is read),
   * the pointer leaving it (`false`), and the page scrolling under it
   * (`false`). Nothing else does. Escape is the caller's to handle, as are
   * the pointer and the focus on the trigger: React Aria listens for those
   * in `TooltipTrigger`, and a standalone tooltip has none.
   */
  onOpenChange?: (isOpen: boolean) => void;
  /** Classes for the tooltip's container. */
  className?: string;
  /** Classes for the named parts. */
  classNames?: {
    content?: string;
    headline?: string;
    supportingText?: string;
    arrow?: string;
  };
};

/** A trigger's box in the window; none where it is off the page or drawn nowhere. */
function boxOf(trigger: Element | null | undefined) {
  if (!trigger?.isConnected) return null;
  const box = trigger.getBoundingClientRect();
  return box.width > 0 && box.height > 0 ? box : null;
}

/** By half a pixel or more: less is the rounding of a page that is still. */
const hasMoved = (a: DOMRect, b: DOMRect) =>
  Math.abs(a.left - b.left) >= 0.5 || Math.abs(a.top - b.top) >= 0.5;

/** The frames a trigger stands still before its tooltip comes, and those after
    which it comes to one that never does. */
const STILL = 2;
const LONGEST = 30;

/**
 * Whether an open tooltip may be drawn yet, and the `crossOffset` that keeps it
 * at its trigger.
 *
 * React Aria places a tooltip as it is mounted, and again when the window, the
 * size of either box or a placement prop changes, but not when the trigger
 * moves. It also closes it on a scroll around the trigger, which the focus that
 * opens it may itself have started. So the trigger's box is read at each frame:
 * the tooltip is mounted once it stands still, and `crossOffset` changes by a
 * hundredth of a pixel each time it has moved since, which has it placed again.
 */
function useStandingTrigger({
  triggerRef: ownRef,
  isOpen: ownIsOpen,
  onOpenChange,
}: Pick<TooltipProps, "triggerRef" | "isOpen" | "onOpenChange">) {
  const around = useContext(TooltipTriggerStateContext);
  const given = useSlottedContext(TooltipContext)?.triggerRef;
  const triggerRef = ownRef ?? given;
  const isOpen = ownIsOpen ?? around?.isOpen ?? false;

  const [isDrawn, setDrawn] = useState(false);
  const [isNudged, setNudged] = useState(false);
  // Each opening waits anew. A closed tooltip stays mounted, to play its exit.
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) setDrawn(false);
  }

  const close = useRef<() => void>(undefined);
  useEffect(() => {
    close.current =
      ownIsOpen === undefined ? () => around?.close(true) : () => onOpenChange?.(false);
  });

  useEffect(() => {
    if (!isOpen) return;
    let frame = 0;
    let last: DOMRect | null = null;
    let still = 0;
    let waited = 0;
    let isShown = false;
    let isAsked = false;
    const look = () => {
      frame = requestAnimationFrame(look);
      const box = boxOf(triggerRef?.current);
      if (!box) {
        // Nowhere to stand. A tooltip its caller holds open comes back with
        // the trigger.
        last = null;
        still = waited = 0;
        isShown = false;
        setDrawn(false);
        if (!isAsked) close.current?.();
        isAsked = true;
        return;
      }
      isAsked = false;
      const moved = !last || hasMoved(box, last);
      if (isShown) {
        if (!moved) return;
        setNudged((is) => !is);
      } else {
        still = moved ? 0 : still + 1;
        isShown = still >= STILL || waited >= LONGEST;
        waited += 1;
        if (isShown) setDrawn(true);
      }
      // Where it stood when the tooltip was last placed, or not yet.
      last = box;
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [isOpen, triggerRef]);

  return { isDrawn, crossOffset: isNudged ? 0.01 : 0 };
}

/**
 * MD3 tooltip: plain (a short label for its trigger) or rich (a headline,
 * supporting text, and any content that is only read). Wrap it and its trigger
 * in a `TooltipTrigger`. The trigger is a kit button, or anything focusable
 * wrapped in `Focusable`:
 *
 *     <TooltipTrigger>
 *       <Focusable>
 *         <span role="img" aria-label="1,284 visits" tabIndex={0}>1,284</span>
 *       </Focusable>
 *       <Tooltip variant="rich" headline="Visits">
 *         <dl>…</dl>
 *       </Tooltip>
 *     </TooltipTrigger>
 *
 * `Focusable`'s child must take focus (`tabIndex={0}` on an element that is
 * not focusable by itself) and carry a role a description is announced on.
 *
 * Standalone, with no `TooltipTrigger`, it takes `triggerRef`, `isOpen` and
 * `onOpenChange`: the caller says when it shows and against what, and nothing
 * is described to the trigger. `Table`'s cut cell shows its whole text so.
 *
 * It is drawn once its trigger has stood still for two frames, so that one the
 * focus scrolls into view has its tooltip there, and it follows its trigger
 * when the page moves under it. A scroll by the person closes it. While its
 * trigger is drawn nowhere (`display: none`, or off the page), neither is it.
 *
 * **A rich tooltip takes any content that is only read**: text, rows of label
 * and value (a `<dl>`), a short list, an icon, a figure. It takes nothing that
 * is operated or takes focus (a link, a button, a field): a tooltip is
 * described to its trigger (`role="tooltip"`, `aria-describedby`), never
 * takes focus itself and closes when its trigger loses it, so a control
 * inside it could not be reached from the keyboard. Content the reader
 * operates goes in a `PreviewTrigger`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `content`
 * (`tooltip-content`), `headline` (`tooltip-headline`), `supportingText`
 * (`tooltip-supporting-text`), `arrow` (`tooltip-arrow`). The root is
 * `data-slot="tooltip"` with `data-variant`, and takes `className`. Its look is
 * a recipe (`tooltipRecipe`), which a project changes with
 * `extendTooltipRecipe` and `RecipesProvider`.
 *
 * Gaps against Material's pages, by name:
 * - **Rich tooltip buttons**: Material's rich tooltip can end with up to two
 *   text buttons, and hold a link. Not built, for the reason above.
 * - **Persistent rich tooltip**: one that opens on a press or at page load
 *   and stays until another element is used. Not built; every tooltip here is
 *   transient, and closes 1.5 seconds after its trigger is left.
 * - **Dynamic positioning in steps of 8dp**: the tooltip flips and shifts to
 *   stay on screen as React Aria computes it, not by Material's increments.
 *
 * Not Material's: `showArrow`, and the maximum widths (150 and 280 pixels;
 * Material's pages give none).
 *
 * Spec: https://m3.material.io/components/tooltips/{overview,specs,guidelines,accessibility}
 */
export function Tooltip({
  variant: variantProp,
  children,
  headline,
  supportingText,
  placement,
  offset,
  showArrow = false,
  triggerRef,
  isOpen,
  onOpenChange,
  className,
  classNames,
}: TooltipProps) {
  const recipe = useRecipe("tooltip", TooltipRecipeContext, tooltipRecipe);
  sayUnknownNames("Tooltip", recipe, { variant: variantProp });
  const variant =
    variantProp ??
    (headline || supportingText
      ? "rich"
      : (configOf(recipe).defaultVariants.variant as TooltipVariant));
  const isRich = variant === "rich";
  const s = recipe({ variant });
  const { isDrawn, crossOffset } = useStandingTrigger({ triggerRef, isOpen, onOpenChange });

  const tooltip = isDrawn && (
    <AriaTooltip
      data-slot="tooltip"
      data-variant={variant}
      className={s.base({ className })}
      placement={placement ?? (isRich ? "bottom start" : "top")}
      offset={offset ?? (isRich ? 8 : 4)}
      crossOffset={crossOffset}
      triggerRef={triggerRef}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
    >
      {showArrow && (
        <OverlayArrow
          data-slot="tooltip-arrow"
          className={s.arrow({ className: classNames?.arrow })}
        >
          {/* A square box with the triangle in its near half: turned about
              its centre, the triangle's base stays on the tooltip's edge on
              all four sides. */}
          <svg width={8} height={8} viewBox="0 0 8 8" aria-hidden="true">
            <path d="M0 0 L4 4 L8 0" />
          </svg>
        </OverlayArrow>
      )}
      <Body
        size={isRich ? "medium" : "small"}
        component="div"
        data-slot="tooltip-content"
        className={s.content({ className: classNames?.content })}
      >
        {isRich ? (
          <>
            {headline && (
              <Title
                size="small"
                component="span"
                data-slot="tooltip-headline"
                className={s.headline({ className: classNames?.headline })}
              >
                {headline}
              </Title>
            )}
            {supportingText && (
              <span
                data-slot="tooltip-supporting-text"
                className={s.supportingText({
                  className: classNames?.supportingText,
                })}
              >
                {supportingText}
              </span>
            )}
            {children}
          </>
        ) : (
          (children ?? supportingText)
        )}
      </Body>
    </AriaTooltip>
  );

  // React Aria's tooltip reads its state from the trigger around it. With
  // none, the kit hands it the caller's.
  if (isOpen === undefined) return tooltip;
  return (
    <TooltipTriggerStateContext.Provider
      value={{
        isOpen,
        open: () => onOpenChange?.(true),
        close: () => onOpenChange?.(false),
        shouldSkipAnimation: false,
      }}
    >
      {tooltip}
    </TooltipTriggerStateContext.Provider>
  );
}

export type TooltipTriggerProps = AriaTooltipTriggerProps;

/**
 * React Aria's `TooltipTrigger` at Material's timing: wraps a trigger (a
 * button, or a `Focusable` child) and its `Tooltip`, and shows the tooltip
 * 300 ms after the pointer rests on the trigger, or at once when the
 * keyboard focuses it, and puts it away 1.5 seconds after the pointer
 * leaves, as Material's guidelines ask. `delay` and `closeDelay` still
 * take other values; everything else is React Aria's (`isOpen`,
 * `onOpenChange`, `trigger="focus"`, `isDisabled`).
 *
 * Spec: https://m3.material.io/components/tooltips/{overview,specs,guidelines,accessibility}
 */
export function TooltipTrigger(props: TooltipTriggerProps) {
  const {
    children,
    delay = 300,
    closeDelay = 1500,
    ...tooltipTriggerProps
  } = props;
  return (
    <AriaTooltipTrigger
      delay={delay}
      closeDelay={closeDelay}
      {...tooltipTriggerProps}
    >
      {children}
    </AriaTooltipTrigger>
  );
}

/**
 * React Aria's `Focusable`: makes its one child a tooltip trigger when that
 * child is no button. The child must take focus and carry a role.
 */
export const Focusable = AriaFocusable;
