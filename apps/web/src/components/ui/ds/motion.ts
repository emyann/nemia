"use client";

import { createElement, useLayoutEffect, useRef } from "react";

/**
 * How the kit's overlays come and go, and how its compact controls answer a
 * press. A dialog and a modal side sheet grow out of the control that opened
 * them and shrink back into it, a pop-up unrolls from the edge that touches
 * its trigger, and the other overlays slide or fade; a button, a chip or a
 * segment dips while it is pressed. The rule every part follows is
 * `DESIGN.md`, "Motion".
 *
 * It is all CSS transitions, an overlay's on React Aria's `data-entering` and
 * `data-exiting`, which also keep it mounted until its exit has played. Every
 * class of an overlay is under `motion-safe:`, the start states included, so
 * that reduced motion draws each overlay at once and removes it at once.
 *
 * What this file holds, in order: which control opened a dialog, the layer
 * and the measures of the morph, the classes the overlays share, and the
 * press's.
 */

const classes = (...parts: string[]) => parts.join(" ");

/* ---- which control opened it ------------------------------------------- */

const CONTROL = "[data-react-aria-pressable],button,a[href]";
/** A press that ended longer ago than this opened nothing. */
const RECENT_MS = 300;

/** The last press, or the last key. `control` is null where it landed on
    none, `endedAt` while the key or the pointer is still down. */
let press: { control: HTMLElement | null; endedAt: number | null } | null =
  null;

const recentPress = () =>
  press &&
  (press.endedAt === null || performance.now() - press.endedAt <= RECENT_MS)
    ? press
    : null;

/** The control that stands for `el` once the menu around it has closed: the
    button that opened the menu, or none for a context menu. Asked at the
    press, while the menu is still there. */
function standIn(el: HTMLElement | null): HTMLElement | null {
  let control = el;
  for (;;) {
    const menu: Element | null | undefined = control?.closest(
      '[role="menu"],[data-slot="fab-menu-list"]',
    );
    if (!menu) return control;
    if (menu.getAttribute("role") === "menu") {
      const id = menu.getAttribute("aria-labelledby")?.split(" ")[0];
      control = id ? document.getElementById(id) : null;
    } else {
      control = document.querySelector<HTMLElement>(
        `[aria-controls="${CSS.escape(menu.id)}"]`,
      );
    }
  }
}

/** The control `target` is in. A switch, a checkbox and a radio are drawn by
    their pressable label, while the key and assistive technology press the
    hidden input in it: the label is the control. */
function controlAt(target: EventTarget | null) {
  if (!(target instanceof Element)) return null;
  const control = target.closest<HTMLElement>(CONTROL);
  return control instanceof HTMLInputElement
    ? (control.closest<HTMLElement>("label[data-react-aria-pressable]") ??
        control)
    : control;
}

const start = (target: EventTarget | null) => {
  const control = controlAt(target);
  press = { control: standIn(control), endedAt: null };
};
const end = () => {
  if (press) press.endedAt ??= performance.now();
};
const clear = () => {
  press = null;
};

// Listened for from the moment the file loads: a caller may mount the dialog
// only once it is pressed for. In the capture phase and at the press's start,
// since React Aria calls `onPress` before there is a `click`.
if (typeof document !== "undefined") {
  const on = (type: string, listener: (e: Event) => void) =>
    document.addEventListener(type, listener, true);
  on("pointerdown", (e) => start(e.target));
  on("pointerup", end);
  on("pointercancel", clear);
  on("keydown", (e) => {
    const { key, repeat } = e as KeyboardEvent;
    if (repeat) return;
    // Any other key presses no control: what a shortcut opens has no trigger.
    if (key === "Enter" || key === " ") start(document.activeElement);
    else press = { control: null, endedAt: null };
  });
  on("keyup", end);
  // A click with no pointer and no key before it is assistive technology's.
  // One just after a key is the browser's own, on a form's submit button when
  // Enter is pressed in a field: the field was pressed, not the button.
  on("click", (e) => {
    if (recentPress()) return;
    start(e.target);
    end();
  });
  window.addEventListener("blur", clear);
}

/** Some of `el` is on screen: shown, in the window, and not scrolled out of
    what clips it. */
function isInView(el: HTMLElement) {
  if (!el.isConnected || !el.checkVisibility({ visibilityProperty: true }))
    return false;
  const box = el.getBoundingClientRect();
  let { left, top, right, bottom } = box;
  const clip = (l: number, t: number, r: number, b: number) => {
    left = Math.max(left, l);
    top = Math.max(top, t);
    right = Math.min(right, r);
    bottom = Math.min(bottom, b);
  };
  clip(0, 0, window.innerWidth, window.innerHeight);
  let at = el;
  // A fixed element is the window's: nothing above it scrolls or clips it.
  while (getComputedStyle(at).position !== "fixed") {
    const parent = at.parentElement;
    if (!parent || parent === document.body) break;
    at = parent;
    if (getComputedStyle(at).overflow === "visible") continue;
    const c = at.getBoundingClientRect();
    clip(c.left, c.top, c.right, c.bottom);
  }
  return right > left && bottom > top;
}

/* ---- the morph --------------------------------------------------------- */

const CORNERS = [
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomRightRadius",
  "borderBottomLeftRadius",
] as const;

const isPainted = (el: Element) =>
  !["rgba(0, 0, 0, 0)", "transparent"].includes(
    getComputedStyle(el).backgroundColor,
  );

/** What draws the panel's surface: itself, or the first painted thing it
    holds. Not its first child: a dismissable modal puts a hidden button
    there. */
function surfaceOf(panel: HTMLElement, layer: HTMLElement) {
  if (isPainted(panel)) return panel;
  return [...panel.querySelectorAll("*")].find(
    (el) => el !== layer && isPainted(el),
  );
}

/** Writes on the panel where it starts from and ends at: `control`'s box,
    with its corners and its colour. */
function writeFrom(
  panel: HTMLElement,
  layer: HTMLElement,
  control: HTMLElement,
) {
  const box = control.getBoundingClientRect();
  // The control's resting size about its centre, so that one drawn smaller
  // while it is pressed does not shrink the start. `offset*` rounds to whole
  // pixels, so by half of one at most: a control drawn that close to it is at
  // its own size, and keeps its exact one.
  const resting = (offset: number, drawn: number) =>
    offset && Math.abs(offset - drawn) > 0.5 ? offset : drawn;
  const w = resting(control.offsetWidth, box.width);
  const h = resting(control.offsetHeight, box.height);
  // The panel's by `offset*`, which its own transform does not change.
  const x = box.left + box.width / 2 - w / 2 - panel.offsetLeft;
  const y = box.top + box.height / 2 - h / 2 - panel.offsetTop;
  const sx = w / panel.offsetWidth;
  const sy = h / panel.offsetHeight;
  const style = getComputedStyle(control);
  // Divided by the scale the corner is drawn under, or a pill opens square.
  const radii = CORNERS.map((corner) =>
    Math.min(parseFloat(style[corner]) || 0, w / 2, h / 2),
  );
  const under = (scale: number) =>
    radii.map((radius) => `${radius / scale}px`).join(" ");
  const surface = surfaceOf(panel, layer);
  const drawn = surface ? getComputedStyle(surface) : null;
  const vars = {
    "--motion-from": `translate(${x}px, ${y}px) scale(${sx}, ${sy})`,
    "--motion-from-radius": `${under(sx)} / ${under(sy)}`,
    "--motion-from-color": style.backgroundColor,
    "--motion-surface-radius": drawn?.borderRadius ?? "0px",
    "--motion-surface-color": drawn?.backgroundColor ?? "transparent",
  };
  for (const [name, value] of Object.entries(vars))
    panel.style.setProperty(name, value);
  panel.setAttribute("data-morph", "");
}

/**
 * The surface a morphing panel is drawn on while its content is not: the
 * panel's own colour with the opening control's over it. Render it as the
 * panel's own child, before the content, and give the panel `morphOrFade` or
 * `morphOrSlide`:
 *
 *   <AriaModal className={cn("relative", morphOrFade)}>
 *     {composeRenderProps(children, (children, { isEntering, isExiting }) => (
 *       <>
 *         <MorphLayer isEntering={isEntering} isExiting={isExiting} />
 *         {children}
 *       </>
 *     ))}
 *   </AriaModal>
 *
 * It also decides whether the panel morphs. As the panel enters it takes the
 * control that was just pressed, and as the panel leaves it looks for that
 * control again: with one in view the panel carries `data-morph`, and without
 * one the panel plays its plain entrance or exit.
 */
export function MorphLayer({
  isEntering,
  isExiting,
}: {
  isEntering: boolean;
  isExiting: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  // A child's layout effect runs before React Aria reads which transitions
  // the panel is to wait for, and before the panel's own ref is set: the
  // panel is reached as this element's parent.
  useLayoutEffect(() => {
    const layer = ref.current;
    const panel = layer?.parentElement;
    if (!layer || !panel || (!isEntering && !isExiting)) return;
    if (isEntering) opener.current = recentPress()?.control ?? null;
    if (opener.current && isInView(opener.current))
      writeFrom(panel, layer, opener.current);
    else panel.removeAttribute("data-morph");
  }, [isEntering, isExiting]);
  // eslint-disable-next-line react-hooks/refs -- the ref is handed on, never read here: the rule knows JSX's `ref` and not createElement's.
  return createElement("span", {
    ref,
    "aria-hidden": true,
    "data-slot": "morph-layer",
    className: morphLayer,
  });
}

/* ---- the classes ------------------------------------------------------- */

/** `medium-2` in and `short-4` out, for what React Aria marks. Nothing
    transitions while it enters: the start is written then. */
const inAndOut = classes(
  "motion-safe:duration-medium-2 motion-safe:ease-emphasized-decelerate",
  "motion-safe:data-entering:transition-none",
  "motion-safe:data-exiting:duration-short-4 motion-safe:data-exiting:ease-emphasized-accelerate",
);

/** A scrim, by its colour and blur: its opacity would hide the panel on it. */
export const scrimMotion = classes(
  "motion-safe:transition-[background-color,backdrop-filter]",
  inAndOut,
  "motion-safe:data-entering:bg-transparent motion-safe:data-entering:backdrop-blur-none",
  "motion-safe:data-exiting:bg-transparent motion-safe:data-exiting:backdrop-blur-none",
);

/** An overlay that appears where it is. */
export const fadeMotion = classes(
  "motion-safe:transition-opacity",
  inAndOut,
  "motion-safe:data-entering:opacity-0 motion-safe:data-exiting:opacity-0",
);

/** An overlay that comes from an edge of the window. */
export const slideMotion = {
  left: classes(
    "motion-safe:transition-[translate]",
    inAndOut,
    "motion-safe:data-entering:-translate-x-full motion-safe:data-exiting:-translate-x-full",
  ),
  bottom: classes(
    "motion-safe:transition-[translate]",
    inAndOut,
    "motion-safe:data-entering:translate-y-full motion-safe:data-exiting:translate-y-full",
  ),
};

// With `data-morph` the panel's transform runs from the control's box. Its
// content waits a fifth of the way in, then fades in, and fades out in the
// first half of the way back.
const morph = classes(
  "group/morph isolate data-morph:origin-top-left",
  "motion-safe:transition-[transform,translate,scale,opacity]",
  inAndOut,
  "motion-safe:data-morph:data-entering:[transform:var(--motion-from)]",
  "motion-safe:data-morph:data-exiting:[transform:var(--motion-from)]",
  "motion-safe:data-morph:[&>:not([data-slot=morph-layer])]:[transition:opacity_calc(var(--md3-duration-medium-2)*0.8)_linear_calc(var(--md3-duration-medium-2)*0.2)]",
  "motion-safe:data-morph:data-entering:[&>:not([data-slot=morph-layer])]:[transition:none]",
  "motion-safe:data-morph:data-entering:[&>:not([data-slot=morph-layer])]:opacity-0",
  "motion-safe:data-morph:data-exiting:[&>:not([data-slot=morph-layer])]:[transition:opacity_calc(var(--md3-duration-short-4)*0.5)_linear]",
  "motion-safe:data-morph:data-exiting:[&>:not([data-slot=morph-layer])]:opacity-0",
);

/** A panel that grows from its control, or fades with none. */
export const morphOrFade = classes(
  morph,
  "motion-safe:not-data-morph:data-entering:opacity-0 motion-safe:not-data-morph:data-exiting:opacity-0",
);

/** Beside `morphOrFade`: the fade also scales the panel slightly. */
export const zoomMotion =
  "motion-safe:not-data-morph:data-entering:scale-95 motion-safe:not-data-morph:data-exiting:scale-95";

/** A panel that grows from its control, or slides from its edge with none. */
export const morphOrSlide = {
  left: classes(
    morph,
    "motion-safe:not-data-morph:data-entering:-translate-x-full motion-safe:not-data-morph:data-exiting:-translate-x-full",
  ),
  right: classes(
    morph,
    "motion-safe:not-data-morph:data-entering:translate-x-full motion-safe:not-data-morph:data-exiting:translate-x-full",
  ),
};

// Under the content, in the panel's own stacking context: over it, the
// dialog's corners would stick out of a pill. The surface is drawn until the
// content has faded in over it. The control's colour, its `::before`, is gone
// by the first quarter and is back in the last quarter of the way out.
const morphLayer = classes(
  "pointer-events-none absolute inset-0 -z-10 rounded-(--motion-surface-radius) bg-(--motion-surface-color) opacity-0",
  "before:absolute before:inset-0 before:rounded-[inherit] before:bg-(--motion-from-color) before:opacity-0",
  "motion-safe:[transition:opacity_0s_linear_var(--md3-duration-medium-2),border-radius_var(--md3-duration-medium-2)_var(--md-sys-motion-easing-emphasized-decelerate)]",
  "motion-safe:before:[transition:opacity_calc(var(--md3-duration-medium-2)*0.25)_linear]",
  "motion-safe:group-data-morph/morph:group-data-entering/morph:rounded-(--motion-from-radius)",
  "motion-safe:group-data-morph/morph:group-data-entering/morph:opacity-100",
  "motion-safe:group-data-morph/morph:group-data-entering/morph:before:opacity-100",
  "motion-safe:group-data-entering/morph:[transition:none]",
  "motion-safe:group-data-entering/morph:before:[transition:none]",
  "motion-safe:group-data-morph/morph:group-data-exiting/morph:rounded-(--motion-from-radius)",
  "motion-safe:group-data-morph/morph:group-data-exiting/morph:opacity-100",
  "motion-safe:group-data-morph/morph:group-data-exiting/morph:before:opacity-100",
  "motion-safe:group-data-exiting/morph:[transition:border-radius_var(--md3-duration-short-4)_var(--md-sys-motion-easing-emphasized-accelerate)]",
  "motion-safe:group-data-exiting/morph:before:[transition:opacity_calc(var(--md3-duration-short-4)*0.25)_linear_calc(var(--md3-duration-short-4)*0.75)]",
);

/** A snackbar rises 8 px into place. React Aria's Toast has no entering
    state, so its start is CSS's own (`@starting-style`). */
export const snackbarMotion = classes(
  "motion-safe:transition-[opacity,translate] motion-safe:duration-medium-2 motion-safe:ease-emphasized-decelerate",
  "motion-safe:starting:opacity-0 motion-safe:starting:translate-y-2",
);

/** A tooltip comes 8 px from its trigger. The side is the one React Aria
    placed it on, so a flipped tooltip comes from the right side too. */
export const tooltipMotion = classes(
  "motion-safe:transition-[opacity,scale,translate] motion-safe:duration-short-3 motion-safe:ease-standard",
  "motion-safe:data-entering:transition-none",
  "motion-safe:data-entering:opacity-0 motion-safe:data-entering:scale-95",
  "motion-safe:data-exiting:opacity-0 motion-safe:data-exiting:scale-95",
  "motion-safe:data-[placement=top]:data-entering:translate-y-2 motion-safe:data-[placement=top]:data-exiting:translate-y-2",
  "motion-safe:data-[placement=bottom]:data-entering:-translate-y-2 motion-safe:data-[placement=bottom]:data-exiting:-translate-y-2",
  "motion-safe:data-[placement=left]:data-entering:translate-x-2 motion-safe:data-[placement=left]:data-exiting:translate-x-2",
  "motion-safe:data-[placement=right]:data-entering:-translate-x-2 motion-safe:data-[placement=right]:data-exiting:-translate-x-2",
);

/** How far a pop-up is rolled up, from 0 to 1. It is registered as a number
    so that a transition runs through it, and it is what moves, not the clip:
    a menu is placed before its items are in it, and may be flipped once they
    are. A clip under way would go on from the first side. */
const ROLLED = "--motion-rolled";
// Neither a server nor every jsdom has a `CSS`: a pop-up only fades there.
if (typeof CSS !== "undefined" && "registerProperty" in CSS) {
  try {
    CSS.registerProperty({
      name: ROLLED,
      syntax: "<number>",
      inherits: false,
      initialValue: "0",
    });
  } catch {
    // This file was loaded before, as a hot reload does: it is registered.
  }
}

/** What opens beside its trigger, a menu, a list, a card, unrolls from the
    edge that touches it, and rolls back up into it. The side is the one React
    Aria placed it on, so a flipped pop-up unrolls the other way.

    It is uncovered and not scaled: a scale squeezes the text, and Material
    avoids it. At rest the clip is 2rem outside the pop-up, and a shadow that
    reaches further is cut. One that is leaving is still drawn, and takes no
    pointer. */
export const popUpMotion = classes(
  "motion-safe:transition-[--motion-rolled,opacity] motion-safe:duration-short-4 motion-safe:ease-emphasized-decelerate",
  "motion-safe:data-entering:transition-none",
  "motion-safe:data-exiting:duration-short-3 motion-safe:data-exiting:ease-emphasized-accelerate",
  "motion-safe:data-entering:[--motion-rolled:1] motion-safe:data-exiting:[--motion-rolled:1]",
  "motion-safe:data-entering:opacity-0 motion-safe:data-exiting:opacity-0 data-exiting:pointer-events-none",
  "motion-safe:data-[placement=bottom]:[clip-path:inset(-2rem_-2rem_calc((100%+2rem)*var(--motion-rolled)-2rem))]",
  "motion-safe:data-[placement=top]:[clip-path:inset(calc((100%+2rem)*var(--motion-rolled)-2rem)_-2rem_-2rem)]",
  "motion-safe:data-[placement=right]:[clip-path:inset(-2rem_calc((100%+2rem)*var(--motion-rolled)-2rem)_-2rem_-2rem)]",
  "motion-safe:data-[placement=left]:[clip-path:inset(-2rem_-2rem_-2rem_calc((100%+2rem)*var(--motion-rolled)-2rem))]",
);

/* ---- the press --------------------------------------------------------- */

// What says that a control is down is written in these three lines and
// nowhere else. It is React Aria's `data-pressed`, as for the state layer: a
// menu's button keeps it, and so stays dipped, for as long as its menu is
// open.
const dip = "motion-safe:data-pressed:scale-[0.97]";
const undip = "motion-safe:data-pressed:before:scale-[calc(1/0.97)]";
const rounding = "motion-safe:data-pressed:before:-m-[0.25px]";

/**
 * A compact control dips to 97 % while it is pressed, in `short-2`. Each is
 * the control's whole transition: `scale` has its own time beside what the
 * control already moves in `short-4`, and comes last, since the last mention
 * of a property wins (`all` holds it too). Take the one that names what the
 * control moves, and `pressArea` with it.
 */
export const pressMotion = {
  all: classes(
    "transition-[all,scale] motion-reduce:transition-none ease-standard",
    "duration-[var(--md3-duration-short-4),var(--md3-duration-short-2)]",
    dip,
  ),
  shadow: classes(
    "transition-[box-shadow,scale] motion-reduce:transition-none ease-standard",
    "duration-[var(--md3-duration-short-4),var(--md3-duration-short-2)]",
    dip,
  ),
  colors: classes(
    "transition-[color,background-color,border-color,scale] motion-reduce:transition-none ease-standard",
    "duration-[var(--md3-duration-short-4),var(--md3-duration-short-4),var(--md3-duration-short-4),var(--md3-duration-short-2)]",
    dip,
  ),
  /** For a control that moves nothing else. */
  alone: classes(
    "transition-[scale] motion-reduce:transition-none ease-standard duration-short-2",
    dip,
  ),
};

const counter = classes(
  "motion-safe:before:transition-[scale] motion-safe:before:duration-short-2 motion-safe:before:ease-standard",
  undip,
);

/**
 * The area that keeps the press. A control that shrinks slides out from under
 * a pointer at its edge, and React Aria then drops the press. So its
 * `::before` grows as the control shrinks, over the same time and curve, and
 * what answers stays on the resting box at every moment and at any width.
 * A quarter of a pixel is added: a browser snaps a box to whole pixels at
 * rest, and otherwise while it is scaled. Half of one could add a scrollbar.
 *
 * - `own`: the control answers over its own box, and this draws the
 *   `::before`. It is laid out inside the outline: a control with one says
 *   how wide it is, in `--press-outline`, beside its border class.
 * - `target`: the control already draws a `::before` for the 48 px target,
 *   by its `inset` alone and at least as large as the control's own box,
 *   outline included.
 *
 * The control does not clip, or its `::before` is cut at the dipped edge.
 */
const box =
  "before:absolute before:-inset-[var(--press-outline,0px)] before:rounded-[inherit] before:content-['']";

export const pressArea = {
  own: classes(box, counter, rounding),
  target: classes(counter, rounding),
  /** `own`'s `::before` alone, for a control whose dip, and the growth that
      answers it (`target`), are a value of its recipe. */
  box,
};
