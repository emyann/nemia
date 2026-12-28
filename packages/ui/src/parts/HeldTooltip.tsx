'use client';

import { useContext, useEffectEvent, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import { TooltipContext, TooltipTriggerStateContext } from 'react-aria-components';
import { Focusable, Tooltip, TooltipTrigger, type TooltipProps } from '../ds/index.ts';
import { cn, focusRing } from '../ds/utils.ts';

/** Where a trigger stands on the page: its box in the window, or none where it has left the page or is drawn nowhere. */
const standing = (trigger: Element | null | undefined) => {
  if (!trigger?.isConnected) return null;
  const box = trigger.getBoundingClientRect();
  return box.width > 0 && box.height > 0 ? box : null;
};

/** Whether `trigger`'s text is cut: what it holds is wider or taller than its box, by more than the rounding of a fraction of a pixel. */
const cut = (trigger: Element) => trigger.scrollWidth - trigger.clientWidth > 1 || trigger.scrollHeight - trigger.clientHeight > 1;

/**
 * Where `trigger`, standing at `box` in the window, stands in what scrolls it: its box with every scroll around it added back, the
 * window's and each ancestor's, so a scroll moves the box in the window and leaves this where it was.
 * @param trigger The trigger.
 * @param box Its box in the window.
 */
const placed = (trigger: Element, box: DOMRect) => {
  let left = box.left + window.scrollX;
  let top = box.top + window.scrollY;
  for (let around = trigger.parentElement; around; around = around.parentElement) {
    left += around.scrollLeft;
    top += around.scrollTop;
  }
  return new DOMRect(left, top, box.width, box.height);
};

/** Whether a box covers any of the box `at`. */
const overlaps = (box: DOMRect, at: DOMRect) => box.left < at.right && box.right > at.left && box.top < at.bottom && box.bottom > at.top;

/** Whether a box stands where `at` stood, to the pixel. */
const stays = (box: DOMRect, at: DOMRect) =>
  Math.abs(box.left - at.left) <= 1 && Math.abs(box.top - at.top) <= 1 && Math.abs(box.width - at.width) <= 1;

/**
 * The frames in a row a trigger stands still before its tooltip is drawn. A scroll that follows the focus, as a React Aria grid's that
 * brings its focused cell into view a frame after the focus, fires its scroll event a frame after it moved the trigger, and React Aria
 * closes a drawn tooltip on any scroll around its trigger: two still frames let that event pass before the tooltip is drawn. No frame
 * counts while a font is still loading, since the trigger's text is laid out again as the font arrives. A scroll waits so; a trigger moved
 * off where it opened in what scrolls it, as a row is when a row comes in above it, closes its tooltip in those frames too.
 */
const SETTLED = 2;

/**
 * Watches the trigger `triggerRef` holds each frame: calls `settled` once it has stood still for `SETTLED` frames, then `lost` once it
 * moves again; `lost` before it settles where it moves off where it opened, other than by a scroll around it; and `lost` at any frame
 * where it is no longer `trigger` or has left the page. Answers what stops the watch.
 * @param triggerRef The ref React Aria keeps of the trigger.
 * @param trigger The trigger as it was when the tooltip opened.
 * @param at Its box then.
 * @param settled What draws the tooltip.
 * @param lost What closes the tooltip.
 */
const watch = (triggerRef: RefObject<Element | null>, trigger: Element, at: DOMRect, settled: () => void, lost: () => void) => {
  let frame = 0;
  let last = at;
  const origin = placed(trigger, at);
  let still = 0;
  const look = () => {
    const box = standing(triggerRef.current);
    if (!box || triggerRef.current !== trigger) {
      lost();
      return;
    }
    const moved = !stays(box, last);
    if (moved && (still >= SETTLED || !overlaps(placed(trigger, box), origin))) {
      lost();
      return;
    }
    if (still < SETTLED) {
      still = moved || document.fonts.status === 'loading' ? 0 : still + 1;
      last = box;
      if (still === SETTLED) settled();
    }
    frame = requestAnimationFrame(look);
  };
  frame = requestAnimationFrame(look);
  return () => cancelAnimationFrame(frame);
};

/**
 * The kit's `Tooltip`, held to its trigger, inside the kit's `TooltipTrigger` in its place: it is drawn only once its trigger was found
 * on the page as it opened and has then stood still for two frames, and it closes when the trigger leaves the page or moves after, or
 * moves off where it opened in those frames other than by a scroll. A trigger the focus reaches out of view, which its box scrolls to
 * just after (a runs table's Clock reached by the arrows at a phone's width), opens a tooltip that stays: drawn at once, the scroll would
 * close it. React
 * Aria places a tooltip whose trigger it cannot measure, one drawn nowhere or off the page as it opens, at the window's top-left corner;
 * this one never draws there. A tooltip closed
 * at once, as React Aria closes one when the pointer reaches the next trigger, is taken off the page with its state: React Aria keeps it
 * waiting on the exit it skipped, and would draw it again, unplaced, at that corner when it next ends one. With `repeats`, for a tooltip
 * that only says again the text its trigger shows, it opens only while that text is cut, measured as it opens. It takes the kit
 * tooltip's props besides.
 */
export function HeldTooltip({ repeats = false, ...props }: TooltipProps & { repeats?: boolean }) {
  const state = useContext(TooltipTriggerStateContext);
  const triggerRef = (useContext(TooltipContext) as { triggerRef?: RefObject<Element | null> } | null)?.triggerRef;
  const open = state?.isOpen ?? false;
  const close = useEffectEvent(() => state?.close(true));
  const [held, setHeld] = useState(false);
  useLayoutEffect(() => {
    if (!open || !triggerRef) return;
    const trigger = triggerRef.current;
    const at = standing(trigger);
    if (!at || !trigger || (repeats && !cut(trigger))) {
      close();
      return;
    }
    const stop = watch(
      triggerRef,
      trigger,
      at,
      () => setHeld(true),
      () => close(),
    );
    return () => {
      stop();
      setHeld(false);
      if (!standing(trigger)) close();
    };
  }, [open, triggerRef, repeats]);
  if (open ? !held : state?.shouldSkipAnimation) return null;
  return <Tooltip {...props} />;
}

/**
 * A node of a graph not wrapped: a focusable mark whose words the kit's tooltip says, on hover and on focus.
 * @param props.said The words.
 * @param props.children The mark.
 */
export function Told({ said, children }: { said: string; children: ReactNode }) {
  return (
    <TooltipTrigger delay={300}>
      <Focusable>
        <span
          role="img"
          aria-label={said}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard opens the step's tooltip by focusing it
          tabIndex={0}
          className={cn('grid size-full place-items-center outline-none', focusRing())}
        >
          {children}
        </span>
      </Focusable>
      <HeldTooltip>{said}</HeldTooltip>
    </TooltipTrigger>
  );
}
