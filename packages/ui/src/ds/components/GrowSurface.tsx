"use client";

import * as React from "react";
import {
  Dialog as AriaDialog,
  DialogTrigger,
  type DialogTriggerProps,
  Heading,
  OverlayTriggerStateContext,
  Popover as AriaPopover,
  PopoverContext,
  useSlottedContext,
} from "react-aria-components";

import { XIcon } from "../icons";
import { GrowLayer, growMotion, restingBox } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import IconButton from "./IconButton";

/**
 * The surface a control grows into, as a recipe: its parts (`slots`). It is
 * the one drawn where neither `GrowSurfaceRecipeContext` nor `RecipesProvider`
 * gives one; a project's own is `extendGrowSurfaceRecipe`.
 */
export const growSurfaceRecipe = tv({
  slots: {
    // Where it stands is measured (`usePlace`), over what React Aria writes on
    // the element: hence the importance. Until then it is fixed, at the
    // window's corner, so that a field that takes the focus scrolls nothing.
    base: [
      "fixed! data-in-page:absolute! top-(--grow-y,0px)! left-(--grow-x,0px)! right-auto! bottom-auto!",
      "flex w-max min-w-(--grow-least) max-w-[min(35rem,var(--grow-room-x,100vw))] max-h-(--grow-room-y,100dvh)! flex-col",
      "text-on-surface [--md3-field-notch:var(--md-sys-color-surface-container-high)]",
      growMotion.panel,
    ],
    // The look, at rest and as it grows: drawn under everything else. It has no
    // outline: transparent, that of an outlined trigger fades into it.
    surface:
      "rounded-shape-large border-transparent bg-surface-container-high shadow-elevation-3",
    head: "flex min-h-14 shrink-0 items-center",
    close: "",
    title: "min-w-0",
    body: `min-h-0 overflow-y-auto px-4 pb-4 text-body-medium font-body-medium ${growMotion.content}`,
  },
  variants: {
    // What the head is, named by rules alone: the trigger's own row, or a
    // title over the content.
    head: { trigger: {}, title: {} },
  },
  compoundVariants: [
    {
      head: "trigger",
      class: {
        // An extended FAB's measures: its icon 16dp in, its label 8dp on, in
        // its own type.
        head: `ps-2 pe-4 ${growMotion.head}`,
        title: `text-label-large font-label-large ${growMotion.title}`,
      },
    },
    {
      head: "title",
      class: {
        head: "px-4 pt-2",
        title: `text-title-medium font-title-medium ${growMotion.content}`,
      },
    },
  ],
  defaultVariants: { head: "trigger" },
});

/** The type of a grow surface's recipe: the kit's, or a project's extension of it. */
export type GrowSurfaceRecipe = typeof growSurfaceRecipe;

type GrowSurfaceHead = "trigger" | "title";

/** What a project adds to a grow surface's recipe: `RecipeExtension` says what
 *  each part does. */
export type GrowSurfaceRecipeExtension = RecipeExtension<
  "base" | "surface" | "head" | "close" | "title" | "body",
  Record<never, never>,
  { head?: GrowSurfaceHead }
>;

declare module "../recipes-provider" {
  interface Recipes {
    growSurface: GrowSurfaceRecipe;
  }
}

/**
 * A project's grow surface: a recipe (the kit's unless another is given) with
 * the project's classes added to its parts. Given to `RecipesProvider` as
 * `growSurface`, with the project's other recipes, every grow surface under it
 * is drawn with it.
 *
 *   const growSurface = extendGrowSurfaceRecipe({
 *     slots: {
 *       base: "[--md3-field-notch:var(--md-sys-color-surface-container)]",
 *       surface:
 *         "rounded-none rounded-tr-[16px] [corner-shape:bevel] border border-outline bg-surface-container shadow-none",
 *     },
 *   });
 *
 * **The look goes on `surface`, never on `base`**: its corners, `corner-shape`,
 * colour, outline (`border`) and shadow. It is what grows, from the trigger's
 * own to these, so a corner, a colour or an outline on `base` would be there
 * at full size from the start. An outline under a field's label takes the
 * ground's colour from `--md3-field-notch`, on `base`: a surface of another
 * colour says it there.
 *
 * There is no axis. A rule may name `head`, `trigger` or `title`, for what a
 * part is under each (`{ head: "title", class: { title: "uppercase" } }`).
 */
export function extendGrowSurfaceRecipe(
  extension: GrowSurfaceRecipeExtension,
  from: GrowSurfaceRecipe = growSurfaceRecipe,
): GrowSurfaceRecipe {
  return extendRecipe("GrowSurface", from, extension);
}

/** A recipe for the grow surfaces under it alone. It wins over
    `RecipesProvider`, wherever each one sits; empty where none is given. */
export const GrowSurfaceRecipeContext =
  React.createContext<GrowSurfaceRecipe | null>(null);

export type GrowTriggerProps = DialogTriggerProps;

/**
 * What grows into a `GrowSurface`: a `Button` of any variant, a FAB or an
 * extended FAB, and the `GrowSurface`, side by side. React Aria's
 * `DialogTrigger`: it opens on press and on Enter or Space, names the trigger
 * as having a popup, and gives the focus back to it. Open state is its own, or
 * yours with `isOpen`, `defaultOpen` and `onOpenChange`.
 *
 * Material's page of it is the FAB's, as `GrowSurface` says:
 * https://m3.material.io/components/floating-action-button/guidelines
 */
export function GrowTrigger(props: GrowTriggerProps) {
  return <DialogTrigger {...props} />;
}

/** The way it grows and the edge that stays: from the trigger's top start
    corner, `bottom start`. Mirrored right-to-left. */
export type GrowSurfacePlacement =
  | "bottom start"
  | "bottom end"
  | "top start"
  | "top end";

export type GrowSurfaceProps = {
  /** Its name, and the title it shows. */
  title: string;
  /**
   * - `trigger` (the default): the trigger's own row stays as the head, its
   *   icon turned into a cross that closes. For a FAB that becomes a form.
   * - `title`: the title alone, over the content. The children then hold what
   *   closes it, a `Button` with `slot="close"`. For a confirmation.
   */
  head?: GrowSurfaceHead;
  /** The cross's name. Default "Close". */
  closeLabel?: string;
  /** Default `bottom start`: down and towards the end, from the trigger. */
  placement?: GrowSurfacePlacement;
  /** The form or the question; or a function given `close`, in a client
      file. */
  children?: React.ReactNode | ((state: { close: () => void }) => React.ReactNode);
  /** Classes for the panel: its width (`w-115`). Its look is `surface`'s. */
  className?: string;
  /** Classes for the named parts. */
  classNames?: {
    surface?: string;
    head?: string;
    close?: string;
    title?: string;
    body?: string;
  };
};

/** Kept clear on each side of the window, in px. */
const MARGIN = 16;
/** A surface just opened takes no pointer for this long, in ms: what it asks
    may stand where the trigger was, and the second press of a double click
    would answer it. */
const GUARD_MS = 500;

/** The window a person sees, less the margins: without what an on-screen
    keyboard covers, and whole when it is only zoomed into. */
function room() {
  const { clientWidth, clientHeight } = document.documentElement;
  const seen = window.visualViewport;
  const box =
    seen?.scale === 1
      ? { x: seen.offsetLeft, y: seen.offsetTop, w: seen.width, h: seen.height }
      : { x: 0, y: 0, w: clientWidth, h: clientHeight };
  return {
    left: box.x + MARGIN,
    top: box.y + MARGIN,
    width: box.w - 2 * MARGIN,
    height: box.h - 2 * MARGIN,
  };
}

/** `size` px from `at`, moved inside `length` px from `from`. */
const within = (at: number, size: number, from: number, length: number) =>
  Math.max(from, Math.min(at, from + length - size));

/** It or something around it is fixed: it keeps its place as the page scrolls. */
function isFixed(el: HTMLElement) {
  for (let at: HTMLElement | null = el; at; at = at.parentElement)
    if (getComputedStyle(at).position === "fixed") return true;
  return false;
}

/**
 * Stands the panel over its trigger. React Aria's own placing puts a pop-up
 * beside its trigger, and closes one that is not modal when the page scrolls.
 *
 * How far the panel is from the trigger is worked out as it opens, and again
 * when the window or the panel changes size. As the page, or a box that holds
 * the trigger, scrolls, that distance is kept.
 */
function usePlace(
  panel: React.RefObject<HTMLElement | null>,
  trigger: React.RefObject<HTMLElement | null>,
  placement: GrowSurfacePlacement,
  { isEntering, isExiting }: { isEntering: boolean; isExiting: boolean },
) {
  const away = React.useRef<{ x: number; y: number } | null>(null);
  const place = React.useCallback(
    (isAfresh: boolean) => {
      const el = panel.current;
      const from = trigger.current;
      if (!el || !from) return;
      // A trigger that is no longer drawn has no place to follow.
      if (!from.checkVisibility()) return;
      el.toggleAttribute("data-in-page", !isFixed(from));
      const { left, top, width, height } = restingBox(from);
      const write = (name: string, px: number) =>
        el.style.setProperty(name, `${px}px`);
      if (isAfresh || !away.current) {
        const free = room();
        write("--grow-room-x", free.width);
        write("--grow-room-y", free.height);
        write("--grow-least", Math.min(width, free.width));
        const [way, edge] = placement.split(" ");
        const isRtl = getComputedStyle(from).direction === "rtl";
        const x =
          (edge === "end") !== isRtl ? left + width - el.offsetWidth : left;
        const y = way === "top" ? top + height - el.offsetHeight : top;
        away.current = {
          x: within(x, el.offsetWidth, free.left, free.width) - left,
          y: within(y, el.offsetHeight, free.top, free.height) - top,
        };
      }
      // From where the panel's own 0 is: the page's, the window's, or that of
      // whatever it is drawn in.
      const drawn = el.getBoundingClientRect();
      const at = (name: string) =>
        parseFloat(el.style.getPropertyValue(name)) || 0;
      write("--grow-x", at("--grow-x") + left + away.current.x - drawn.left);
      write("--grow-y", at("--grow-y") + top + away.current.y - drawn.top);
    },
    [panel, trigger, placement],
  );

  React.useLayoutEffect(() => {
    // Leaving, it keeps its distance: the window may have scrolled.
    if (isEntering || isExiting) place(isEntering);
  }, [isEntering, isExiting, place]);

  React.useEffect(() => {
    const el = panel.current;
    if (!el || isExiting) return;
    const onScroll = (event: Event) => {
      const box = event.target;
      if (box instanceof Node && box.contains(trigger.current)) place(false);
    };
    const onResize = () => place(true);
    const sized = new ResizeObserver(onResize);
    sized.observe(el);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      sized.disconnect();
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, [panel, trigger, isExiting, place]);
}

/** The surfaces that are open, each with what closes it. */
const open = new Map<object, () => void>();
/** Those a surface is drawn in, itself the last. */
const Around = React.createContext<readonly object[]>([]);

/**
 * One is open at a time: each keeps the focus inside, so that of two only the
 * last could be typed in, and a press outside closes neither. The surfaces one
 * was opened from inside of stay.
 */
function useAlone(isOpen: boolean) {
  const around = React.useContext(Around);
  const state = React.useContext(OverlayTriggerStateContext);
  const close = React.useRef<() => void>(undefined);
  React.useLayoutEffect(() => {
    close.current = () => state?.close();
  });
  React.useEffect(() => {
    const self = around.at(-1);
    if (!isOpen || !self) return;
    for (const [other, fold] of open) if (!around.includes(other)) fold();
    open.set(self, () => close.current?.());
    return () => {
      open.delete(self);
    };
  }, [isOpen, around]);
}

/** The panel's place and its drawn surface. Two components in this order, since
    the surface measures in its effect what the place's has written. */
function Place({
  panel,
  trigger,
  placement,
  isEntering,
  isExiting,
}: {
  panel: React.RefObject<HTMLElement | null>;
  trigger: React.RefObject<HTMLElement | null>;
  placement: GrowSurfacePlacement;
  isEntering: boolean;
  isExiting: boolean;
}) {
  usePlace(panel, trigger, placement, { isEntering, isExiting });
  useAlone(!isExiting);
  // The surface is the trigger while it is open. By its opacity: hidden
  // otherwise, it could not take the focus back, nor be measured as in view.
  React.useLayoutEffect(() => {
    const el = trigger.current;
    if (!el || isExiting) return;
    const own = el.style.getPropertyValue("opacity");
    el.style.setProperty("opacity", "0");
    return () => {
      el.style.setProperty("opacity", own);
    };
  }, [trigger, isExiting]);
  return null;
}

/** What the panel holds. It takes no pointer at first: the panel does, so that
    the press reaches neither a button of the surface nor the page. */
function Content({
  trigger,
  isExiting,
  children,
}: Pick<React.ComponentProps<typeof AriaDialog>, "children"> & {
  trigger: React.RefObject<HTMLElement | null>;
  isExiting: boolean;
}) {
  const dialog = React.useRef<HTMLElement>(null);
  const [isGuarded, setIsGuarded] = React.useState(true);
  React.useEffect(() => {
    const el = dialog.current;
    if (isExiting) {
      // React Aria gives the focus back to what had it as this opened. Where
      // this folded another surface, that was the other's, or its trigger.
      if (el?.contains(document.activeElement))
        trigger.current?.focus({ preventScroll: true });
      return;
    }
    // Opened again as it folded back, it is still the same dialog, which React
    // Aria gave the focus when it was first drawn: the trigger has it now.
    if (el && !el.contains(document.activeElement)) el.focus();
    const timer = setTimeout(() => setIsGuarded(false), GUARD_MS);
    return () => {
      clearTimeout(timer);
      setIsGuarded(true);
    };
  }, [trigger, isExiting]);
  return (
    <AriaDialog
      ref={dialog}
      // Clipped sideways: the head's row travels at its full width, from the
      // trigger's edge, and would widen the page. The drawn surface, with its
      // shadow, is beside this and is not cut.
      className={`flex min-h-0 flex-col overflow-x-clip outline-hidden ${isGuarded ? "pointer-events-none" : ""}`}
    >
      {children}
    </AriaDialog>
  );
}

/**
 * A surface a control grows into, where it stands: a form of one or two
 * fields, or a short confirmation. The page behind stays as it is, with no
 * scrim and no blur, and can be read, scrolled and pressed.
 *
 *   <GrowTrigger>
 *     <Button variant="fab" icon={Plus} className="fixed bottom-4 end-4">
 *       Add a catalog
 *     </Button>
 *     <GrowSurface title="Add a catalog" placement="top end" className="w-115">
 *       <form className="flex flex-col gap-4" onSubmit={add}>
 *         <TextField label="Source" autoFocus />
 *         <div className="flex justify-end gap-2">
 *           <Button variant="text" slot="close">Cancel</Button>
 *           <Button type="submit">Add</Button>
 *         </div>
 *       </form>
 *     </GrowSurface>
 *   </GrowTrigger>
 *
 *   <GrowTrigger>
 *     <Button variant="outlined">Remove</Button>
 *     <GrowSurface head="title" title="Remove repolore?" className="w-95">
 *       <p>Its plugin stays installed. Add the catalog again to get it back.</p>
 *       <div className="mt-4 flex justify-end gap-2">
 *         <Button variant="text" slot="close">Cancel</Button>
 *         <Button variant="text" color="error" slot="close" onPress={remove}>
 *           Remove
 *         </Button>
 *       </div>
 *     </GrowSurface>
 *   </GrowTrigger>
 *
 * **When.** For what can be undone or done again, asked where the control
 * stands. A decision that cannot be taken back, or that must stop the page, is
 * a `ModalDialog`; what opens beside a control that stays is a `Popover`; two
 * to six actions are a `FabMenu`, and one action is never a menu.
 *
 * **Closing.** Escape, the head's cross, any kit button with `slot="close"`, or
 * `close` where `children` is a function. The focus goes back to the trigger.
 * A form that has been sent closes through `isOpen` on `GrowTrigger`.
 *
 * **Behaviour.** React Aria `Popover`, not modal, and `Dialog`: a dialog named
 * by `title`, which takes the focus and keeps Tab within it. It opens over its
 * trigger, towards `placement`, at least as wide, and stays 16dp inside the
 * window; what does not fit scrolls. It is as wide as its content up to 560dp:
 * another width is a `className`. It follows its trigger as the page scrolls.
 * For its first half second it takes no pointer, so that a double click on the
 * trigger does not answer the question that has taken its place.
 *
 * **While it is open** a field of the page cannot be typed in, nor its text
 * stay selected: the focus comes back to the surface. Beside
 * what must be typed in, take a standard `SideSheet`. One is open at a time: opening another folds
 * it, unless that other was opened from inside it.
 *
 * **Look.** A recipe (`growSurfaceRecipe`), which a project extends
 * (`extendGrowSurfaceRecipe`): `surface-container-high`, the large corner of an
 * extended FAB and a FAB's elevation, level 3. It grows from whatever the
 * trigger is drawn as, corners and `corner-shape` included.
 *
 * The root is `data-slot="grow-surface"` and takes `className`. Parts, each
 * with its `data-slot` and its key in `classNames`: `surface`
 * (`grow-surface-surface`), `head` (`grow-surface-head`), `close`
 * (`grow-surface-close`, with `head="trigger"`), `title`
 * (`grow-surface-title`), `body` (`grow-surface-body`).
 *
 * Material: a FAB and an extended FAB "can expand and adapt to any shape using
 * a container transform", "a surface that's part of the app structure" among
 * them. Deviations, by name:
 * - **Any button** grows, not a FAB alone.
 * - **No bounce.** It takes a dialog's times and curves: 300 ms in, 200 ms out
 *   (`DESIGN.md`, "Motion").
 * - **Not modal.** A dialog of Material's stops the page. This one does not.
 * - **A press outside does not close it.** The page stays in use, and what was
 *   typed is not lost to a stray press.
 *
 * Spec: https://m3.material.io/components/floating-action-button/guidelines
 * and https://m3.material.io/components/extended-fab/guidelines
 */
export function GrowSurface({
  title,
  head = "trigger",
  closeLabel = "Close",
  placement = "bottom start",
  children,
  className,
  classNames,
}: GrowSurfaceProps) {
  const context = useSlottedContext(PopoverContext);
  if (!context?.triggerRef)
    throw new Error("GrowSurface is drawn beside its trigger, in a GrowTrigger");
  const trigger = context.triggerRef as React.RefObject<HTMLElement | null>;
  const panel = React.useRef<HTMLElement>(null);
  // What React Aria is given for a trigger: an element that is on no page. It
  // is in no box that scrolls, and React Aria closes a popover that is not
  // modal when a box holding its trigger does. Its placing, from that element,
  // is overridden by `usePlace`; that it was placed is what lets it enter.
  const [nowhere] = React.useState(() => ({
    current: typeof document === "undefined" ? null : document.createElement("span"),
  }));
  const outer = React.useContext(Around);
  const around = React.useMemo(() => [...outer, {}], [outer]);
  const recipe = useRecipe("growSurface", GrowSurfaceRecipeContext, growSurfaceRecipe);
  const s = recipe({ head });

  return (
    <AriaPopover
      ref={panel}
      data-slot="grow-surface"
      isNonModal
      triggerRef={nowhere}
      // Neither a press on the page nor the focus going there closes it.
      shouldCloseOnInteractOutside={() => false}
      className={s.base({ className })}
    >
      {({ isEntering, isExiting }) => (
        <Around value={around}>
          <Place
            panel={panel}
            trigger={trigger}
            placement={placement}
            isEntering={isEntering}
            isExiting={isExiting}
          />
          <GrowLayer
            isEntering={isEntering}
            isExiting={isExiting}
            control={trigger}
            className={s.surface({ className: classNames?.surface })}
          />
          <Content trigger={trigger} isExiting={isExiting}>
            {({ close }) => (
              <>
                <div
                  data-slot="grow-surface-head"
                  className={s.head({ className: classNames?.head })}
                >
                  {head === "trigger" && (
                    <IconButton
                      slot="close"
                      data-slot="grow-surface-close"
                      variant="standard"
                      icon={XIcon}
                      aria-label={closeLabel}
                      className={s.close({ className: classNames?.close })}
                      // In the row's colour, which comes from the trigger's.
                      classNames={{ icon: `text-inherit ${growMotion.cross}` }}
                    />
                  )}
                  <Heading
                    slot="title"
                    level={2}
                    data-slot="grow-surface-title"
                    className={s.title({ className: classNames?.title })}
                  >
                    {title}
                  </Heading>
                </div>
                <div
                  data-slot="grow-surface-body"
                  className={s.body({ className: classNames?.body })}
                >
                  {typeof children === "function" ? children({ close }) : children}
                </div>
              </>
            )}
          </Content>
        </Around>
      )}
    </AriaPopover>
  );
}

export default GrowSurface;
