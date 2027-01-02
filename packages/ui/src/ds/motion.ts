"use client";

import {
  createElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

/**
 * How the kit's overlays come and go, and how its compact controls answer a
 * press. A dialog and a modal side sheet grow out of the control that opened
 * them and shrink back into it, a surface that grows in place spreads from its
 * trigger's box to its own, a pop-up unrolls from the edge that touches its
 * trigger, and the other overlays slide or fade; a bottom sheet and a
 * modal navigation drawer also follow a swipe; a button, a chip or a segment
 * dips while it is pressed. The rule every part follows is `DESIGN.md`,
 * "Motion".
 *
 * What leaves animates out too: a closed snackbar, a cleared badge and the
 * items of a closed FAB menu, which also come in one after another as its FAB
 * turns into the close button.
 *
 * It is all CSS transitions, an overlay's on React Aria's `data-entering` and
 * `data-exiting`, which also keep it mounted until its exit has played. Every
 * class of an overlay is under `motion-safe:`, the start states included, so
 * that reduced motion draws each overlay at once and removes it at once.
 *
 * What this file holds, in order: which control opened a dialog, the layer
 * and the measures of the morph, the growth in place, what stays on the page until it has left, the
 * classes the overlays share, the press's, the FAB menu's, and the swipe.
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

/** `control`'s own box in the window: at rest, whatever it is drawn at now. */
export function restingBox(control: HTMLElement) {
  const box = control.getBoundingClientRect();
  // The control's resting size about its centre, so that one drawn smaller
  // while it is pressed does not shrink the start. `offset*` rounds to whole
  // pixels, so by half of one at most: a control drawn that close to it is at
  // its own size, and keeps its exact one.
  const resting = (offset: number, drawn: number) =>
    offset && Math.abs(offset - drawn) > 0.5 ? offset : drawn;
  const width = resting(control.offsetWidth, box.width);
  const height = resting(control.offsetHeight, box.height);
  return {
    left: box.left + box.width / 2 - width / 2,
    top: box.top + box.height / 2 - height / 2,
    width,
    height,
  };
}

/** Its corners in px, none larger than half its side. */
const cornersOf = (
  style: CSSStyleDeclaration,
  { width, height }: { width: number; height: number },
) =>
  CORNERS.map((corner) =>
    Math.min(parseFloat(style[corner]) || 0, width / 2, height / 2),
  );

/** How the corners are drawn, a cut say. A browser without `corner-shape`
    draws them round. */
const cornerShapeOf = (style: CSSStyleDeclaration | null) =>
  style?.getPropertyValue("corner-shape") || "round";

function write(panel: HTMLElement, vars: Record<string, string>) {
  for (const [name, value] of Object.entries(vars))
    panel.style.setProperty(name, value);
}

/** Writes on the panel where it starts from and ends at: `control`'s box,
    with its corners and its colour. */
function writeFrom(
  panel: HTMLElement,
  layer: HTMLElement,
  control: HTMLElement,
) {
  const rest = restingBox(control);
  const { left, top, width, height } = rest;
  const style = getComputedStyle(control);
  const radii = cornersOf(style, rest);
  // The panel's by `offset*`, which its own transform does not change.
  const x = left - panel.offsetLeft;
  const y = top - panel.offsetTop;
  const sx = width / panel.offsetWidth;
  const sy = height / panel.offsetHeight;
  // Divided by the scale the corner is drawn under, or a pill opens square.
  const under = (scale: number) =>
    radii.map((radius) => `${radius / scale}px`).join(" ");
  const surface = surfaceOf(panel, layer);
  const drawn = surface ? getComputedStyle(surface) : null;
  write(panel, {
    "--motion-from": `translate(${x}px, ${y}px) scale(${sx}, ${sy})`,
    "--motion-from-radius": `${under(sx)} / ${under(sy)}`,
    "--motion-from-corner-shape": cornerShapeOf(style),
    "--motion-from-color": style.backgroundColor,
    "--motion-surface-radius": drawn?.borderRadius ?? "0px",
    "--motion-surface-corner-shape": cornerShapeOf(drawn),
    "--motion-surface-color": drawn?.backgroundColor ?? "transparent",
  });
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

/* ---- the growth in place ----------------------------------------------- */

/** The box of the words `el` shows, or null where it shows none. */
function wordsOf(el: Element) {
  // From its first word to its last: a range over the element would take the
  // boxes in it too, a state layer's among them.
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let isFound = false;
  while (texts.nextNode()) {
    const text = texts.currentNode as Text;
    if (!text.data.trim()) continue;
    if (!isFound) range.setStart(text, 0);
    range.setEnd(text, text.length);
    isFound = true;
  }
  return isFound ? range.getBoundingClientRect() : null;
}

/** How far the head's title starts from its own place, once its row is at the
    control's, for its words to start where the control's label does. */
function titleShift(panel: HTMLElement, control: HTMLElement, isRtl: boolean) {
  const title = panel.querySelector('[data-slot="grow-surface-title"]');
  const head = title?.parentElement;
  const [words, label] = [title && wordsOf(title), wordsOf(control)];
  if (!title || !head || !words || !label) return 0;
  const [row, box] = [head.getBoundingClientRect(), control.getBoundingClientRect()];
  // Folded back before it had come to its place, it is still off it.
  const off = parseFloat(getComputedStyle(title).translate) || 0;
  // A pressed control is drawn smaller, its label with it.
  const scale = box.width / restingBox(control).width || 1;
  return isRtl
    ? (label.right - box.right) / scale - (words.right - row.right - off)
    : (label.left - box.left) / scale - (words.left - row.left - off);
}

/** Writes on the panel what its layer and its head start from: `control`'s
    box within the panel, and how the control is drawn. */
function writeGrowth(panel: HTMLElement, control: HTMLElement) {
  const rest = restingBox(control);
  const { left, top, width, height } = rest;
  const style = getComputedStyle(control);
  const box = panel.getBoundingClientRect();
  const start = left - box.left;
  const above = top - box.top;
  const end = box.width - start - width;
  const outlined = parseFloat(style.borderTopWidth) > 0;
  const isRtl = getComputedStyle(panel).direction === "rtl";
  const hasIcon = control.querySelector("svg,img") !== null;
  write(panel, {
    "--grow-from-inset": `${above}px ${end}px ${box.height - above - height}px ${start}px`,
    "--grow-from-radius": cornersOf(style, rest)
      .map((radius) => `${radius}px`)
      .join(" "),
    "--grow-from-corner-shape": cornerShapeOf(style),
    "--grow-from-color": style.backgroundColor,
    "--grow-from-border-width": style.borderTopWidth,
    // With no outline, the surface's own comes out of the control's ground.
    "--grow-from-border-color": outlined
      ? style.borderTopColor
      : style.backgroundColor,
    "--grow-from-shadow": style.boxShadow,
    "--grow-from-ink": style.color,
    // The head's row starts at the control's own start edge, and centred on
    // it: the rest of that sum is the head's height, which the class knows.
    "--grow-from-x": `${isRtl ? -end : start}px`,
    "--grow-from-y": `${above + height / 2}px`,
    "--grow-from-title": `${titleShift(panel, control, isRtl)}px`,
    // The cross comes out of the icon's turn. With no icon it only fades in.
    "--grow-from-turn": hasIcon ? "45deg" : "0deg",
  });
  // An icon alone: the head's title has no label to come from.
  panel.toggleAttribute("data-bare", !control.textContent?.trim());
  // A label alone: the cross has no icon to come from.
  panel.toggleAttribute("data-iconless", !hasIcon);
  panel.setAttribute("data-morph", "");
}

/**
 * The surface of a panel that grows, in place, out of `control`: drawn under
 * the content at rest too, `className` being its look (its corners, colour,
 * outline and shadow). Render it as the panel's own child, before the content,
 * and give the panel and its parts `growMotion`. The panel stands over its
 * control before this measures: what places it runs in an earlier effect.
 *
 * `MorphLayer` scales a dialog's panel, which crosses the page. Here the layer
 * alone changes size: a scale would stretch an outline and squeeze the row the
 * head keeps from its control.
 *
 * The panel carries `data-morph` where it grows from its control or shrinks
 * into it, and fades where the control is out of view.
 */
export function GrowLayer({
  isEntering,
  isExiting,
  control,
  className,
}: {
  isEntering: boolean;
  isExiting: boolean;
  control: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  // In a child's layout effect, for `MorphLayer`'s reason.
  useLayoutEffect(() => {
    const panel = ref.current?.parentElement;
    if (!panel || (!isEntering && !isExiting)) return;
    if (control.current && isInView(control.current))
      writeGrowth(panel, control.current);
    else panel.removeAttribute("data-morph");
  }, [isEntering, isExiting, control]);
  // eslint-disable-next-line react-hooks/refs -- as in MorphLayer: the ref is handed on, never read here.
  return createElement("span", {
    ref,
    "aria-hidden": true,
    "data-slot": "grow-surface-surface",
    className: classes(
      "pointer-events-none absolute inset-0 -z-10",
      growLayer,
      className ?? "",
    ),
  });
}

/* ---- what stays until it has left -------------------------------------- */

/** Settles once the transitions `el` has just started are over, or undefined
    where it started none: under reduced motion, where it is not drawn, and in
    a jsdom, which has no `getAnimations`. What leaves is then gone at once.
    `subtree`: those of everything in `el` too, where its parts leave one after
    another. */
export function transitionsEnd(
  el: Element | null,
  options?: { subtree?: boolean },
) {
  const running = (el?.getAnimations?.(options) ?? []).filter(
    // A project's own endless animation would hold it for ever.
    (animation) => "transitionProperty" in animation,
  );
  if (!running.length) return undefined;
  // Each promise is taken now: read after a cancel, `finished` is a new one,
  // which never settles.
  return Promise.allSettled(running.map((animation) => animation.finished));
}

/**
 * Keeps the last value of something its host still draws while it leaves: a
 * cleared badge. `shown` is `now`, or the last value until the element's exit
 * has played, then undefined. Give the element `leaving`, its ref and its
 * `data-exiting`, and its exit classes under `motion-safe:data-exiting:`, the
 * transition included, so that one that comes back is whole at once.
 *
 *   const { shown, leaving } = useLeaving(hasBadge(badge) ? badge : undefined);
 *   {shown !== undefined ? <Badge {...leaving} value={shown} /> : null}
 *
 * `now` is a primitive or a prop handed on as it came, never an object built
 * in the same render: it would differ at each and never settle. Call it in
 * the component that draws the element, not in one React Aria reads its
 * collection from.
 *
 * With `subtree`, the element is a list whose parts leave one after another,
 * and it waits for them all.
 */
export function useLeaving<T, E extends HTMLElement = HTMLSpanElement>(
  now: T | undefined,
  { subtree = false }: { subtree?: boolean } = {},
) {
  const [last, setLast] = useState(now);
  if (now !== undefined && !Object.is(now, last)) setLast(now);
  const isLeaving = now === undefined && last !== undefined;
  const ref = useRef<E>(null);

  useLayoutEffect(() => {
    if (!isLeaving) return;
    // An exit cut short by a value that came back takes nothing away, nor does
    // it end the next one.
    let isSuperseded = false;
    const drop = () => {
      if (!isSuperseded) setLast(undefined);
    };
    const end = transitionsEnd(ref.current, { subtree });
    if (end) void end.then(drop);
    else drop();
    return () => {
      isSuperseded = true;
    };
  }, [isLeaving, subtree]);

  return {
    shown: now ?? last,
    leaving: { ref, "data-exiting": isLeaving || undefined },
  };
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

// Where a swipe left the panel, and the time and curve it is let go with
// (`useSwipe`). Unset, the panel rests in place and takes the written times.
const swiped = classes(
  "[translate:var(--swipe)]",
  "motion-safe:transition-[translate]",
  "motion-safe:duration-[var(--swipe-ms,var(--md3-duration-medium-2))]",
  "motion-safe:ease-[var(--swipe-ease,var(--md-sys-motion-easing-emphasized-decelerate))]",
  "motion-safe:data-entering:transition-none",
  "motion-safe:data-exiting:duration-[var(--swipe-ms,var(--md3-duration-short-4))]",
  "motion-safe:data-exiting:ease-[var(--swipe-ease,var(--md-sys-motion-easing-emphasized-accelerate))]",
);

/** An overlay that comes from an edge of the window. */
export const slideMotion = {
  left: classes(
    swiped,
    "motion-safe:data-entering:-translate-x-full motion-safe:data-exiting:-translate-x-full",
  ),
  bottom: classes(
    swiped,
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
  "pointer-events-none absolute inset-0 -z-10 rounded-(--motion-surface-radius) [corner-shape:var(--motion-surface-corner-shape)] bg-(--motion-surface-color) opacity-0",
  "before:absolute before:inset-0 before:rounded-[inherit] before:[corner-shape:inherit] before:bg-(--motion-from-color) before:opacity-0",
  "motion-safe:[transition:opacity_0s_linear_var(--md3-duration-medium-2),border-radius_var(--md3-duration-medium-2)_var(--md-sys-motion-easing-emphasized-decelerate),corner-shape_var(--md3-duration-medium-2)_var(--md-sys-motion-easing-emphasized-decelerate)]",
  "motion-safe:before:[transition:opacity_calc(var(--md3-duration-medium-2)*0.25)_linear]",
  "motion-safe:group-data-morph/morph:group-data-entering/morph:rounded-(--motion-from-radius)",
  "motion-safe:group-data-morph/morph:group-data-entering/morph:[corner-shape:var(--motion-from-corner-shape)]",
  "motion-safe:group-data-morph/morph:group-data-entering/morph:opacity-100",
  "motion-safe:group-data-morph/morph:group-data-entering/morph:before:opacity-100",
  "motion-safe:group-data-entering/morph:[transition:none]",
  "motion-safe:group-data-entering/morph:before:[transition:none]",
  "motion-safe:group-data-morph/morph:group-data-exiting/morph:rounded-(--motion-from-radius)",
  "motion-safe:group-data-morph/morph:group-data-exiting/morph:[corner-shape:var(--motion-from-corner-shape)]",
  "motion-safe:group-data-morph/morph:group-data-exiting/morph:opacity-100",
  "motion-safe:group-data-morph/morph:group-data-exiting/morph:before:opacity-100",
  "motion-safe:group-data-exiting/morph:[transition:border-radius_var(--md3-duration-short-4)_var(--md-sys-motion-easing-emphasized-accelerate),corner-shape_var(--md3-duration-short-4)_var(--md-sys-motion-easing-emphasized-accelerate)]",
  "motion-safe:group-data-exiting/morph:before:[transition:opacity_calc(var(--md3-duration-short-4)*0.25)_linear_calc(var(--md3-duration-short-4)*0.75)]",
);

// What moves in a panel that grows in place, on the panel's own state: `in`
// over medium-2 and out over short-4, on the curves of `inAndOut`.
const growsInAndOut = classes(
  "motion-safe:duration-medium-2 motion-safe:ease-emphasized-decelerate",
  "motion-safe:group-data-entering/grow:transition-none",
  "motion-safe:group-data-exiting/grow:duration-short-4 motion-safe:group-data-exiting/grow:ease-emphasized-accelerate",
);

const growLayer = classes(
  "motion-safe:transition-[inset,border-radius,corner-shape,background-color,border-color,border-width,box-shadow]",
  growsInAndOut,
  "motion-safe:group-data-morph/grow:group-data-entering/grow:[inset:var(--grow-from-inset)] motion-safe:group-data-morph/grow:group-data-exiting/grow:[inset:var(--grow-from-inset)]",
  "motion-safe:group-data-morph/grow:group-data-entering/grow:[border-radius:var(--grow-from-radius)] motion-safe:group-data-morph/grow:group-data-exiting/grow:[border-radius:var(--grow-from-radius)]",
  "motion-safe:group-data-morph/grow:group-data-entering/grow:[corner-shape:var(--grow-from-corner-shape)] motion-safe:group-data-morph/grow:group-data-exiting/grow:[corner-shape:var(--grow-from-corner-shape)]",
  "motion-safe:group-data-morph/grow:group-data-entering/grow:[background-color:var(--grow-from-color)] motion-safe:group-data-morph/grow:group-data-exiting/grow:[background-color:var(--grow-from-color)]",
  "motion-safe:group-data-morph/grow:group-data-entering/grow:[border-width:var(--grow-from-border-width)] motion-safe:group-data-morph/grow:group-data-exiting/grow:[border-width:var(--grow-from-border-width)]",
  "motion-safe:group-data-morph/grow:group-data-entering/grow:[border-color:var(--grow-from-border-color)] motion-safe:group-data-morph/grow:group-data-exiting/grow:[border-color:var(--grow-from-border-color)]",
  "motion-safe:group-data-morph/grow:group-data-entering/grow:[box-shadow:var(--grow-from-shadow)] motion-safe:group-data-morph/grow:group-data-exiting/grow:[box-shadow:var(--grow-from-shadow)]",
);

/**
 * A panel that grows in place, with `GrowLayer` under its content.
 *
 * - `panel`: the panel. React Aria waits for the element it marks and not for
 *   what is in it, so the panel runs a number of its own (`--motion-rolled`,
 *   which draws nothing here) for as long as its parts move. With no control
 *   to come from it fades.
 * - `head`: the row the control becomes. It comes from the control's place in
 *   the control's colour.
 * - `content`: what the shape makes room for. It waits for half of the way in,
 *   when the shape all but holds it, and is gone by half of the way out.
 * - `title`: the head's title. It comes from the control's label, and waits
 *   with the content where the control is an icon alone.
 * - `cross`: the head's cross. The control's icon turns into it, and it waits
 *   with the content where the control has none.
 */
export const growMotion = {
  panel: classes(
    "group/grow isolate data-exiting:pointer-events-none",
    "motion-safe:transition-[--motion-rolled,opacity]",
    inAndOut,
    "motion-safe:data-entering:[--motion-rolled:1] motion-safe:data-exiting:[--motion-rolled:1]",
    "motion-safe:not-data-morph:data-entering:opacity-0 motion-safe:not-data-morph:data-exiting:opacity-0",
  ),
  head: classes(
    "motion-safe:transition-[translate,color]",
    growsInAndOut,
    "motion-safe:group-data-morph/grow:group-data-entering/grow:[translate:var(--grow-from-x)_calc(var(--grow-from-y)-50%)] motion-safe:group-data-morph/grow:group-data-exiting/grow:[translate:var(--grow-from-x)_calc(var(--grow-from-y)-50%)]",
    "motion-safe:group-data-morph/grow:group-data-entering/grow:text-(--grow-from-ink) motion-safe:group-data-morph/grow:group-data-exiting/grow:text-(--grow-from-ink)",
  ),
  content: classes(
    "motion-safe:group-data-morph/grow:[transition:opacity_calc(var(--md3-duration-medium-2)*0.5)_linear_calc(var(--md3-duration-medium-2)*0.5)]",
    "motion-safe:group-data-morph/grow:group-data-entering/grow:[transition:none] motion-safe:group-data-morph/grow:group-data-entering/grow:opacity-0",
    "motion-safe:group-data-morph/grow:group-data-exiting/grow:[transition:opacity_calc(var(--md3-duration-short-4)*0.5)_linear] motion-safe:group-data-morph/grow:group-data-exiting/grow:opacity-0",
  ),
  title: classes(
    "motion-safe:transition-[translate]",
    growsInAndOut,
    "motion-safe:group-data-morph/grow:group-data-entering/grow:[translate:var(--grow-from-title)] motion-safe:group-data-morph/grow:group-data-exiting/grow:[translate:var(--grow-from-title)]",
    "motion-safe:group-data-bare/grow:[transition:opacity_calc(var(--md3-duration-medium-2)*0.5)_linear_calc(var(--md3-duration-medium-2)*0.5)]",
    "motion-safe:group-data-bare/grow:group-data-entering/grow:[transition:none] motion-safe:group-data-bare/grow:group-data-entering/grow:opacity-0",
    "motion-safe:group-data-bare/grow:group-data-exiting/grow:[transition:opacity_calc(var(--md3-duration-short-4)*0.5)_linear] motion-safe:group-data-bare/grow:group-data-exiting/grow:opacity-0",
  ),
  cross: classes(
    "motion-safe:transition-[rotate]",
    growsInAndOut,
    "motion-safe:group-data-morph/grow:group-data-entering/grow:rotate-(--grow-from-turn) motion-safe:group-data-morph/grow:group-data-exiting/grow:rotate-(--grow-from-turn)",
    "motion-safe:group-data-iconless/grow:[transition:opacity_calc(var(--md3-duration-medium-2)*0.5)_linear_calc(var(--md3-duration-medium-2)*0.5)]",
    "motion-safe:group-data-iconless/grow:group-data-entering/grow:[transition:none] motion-safe:group-data-iconless/grow:group-data-entering/grow:opacity-0",
    "motion-safe:group-data-iconless/grow:group-data-exiting/grow:[transition:opacity_calc(var(--md3-duration-short-4)*0.5)_linear] motion-safe:group-data-iconless/grow:group-data-exiting/grow:opacity-0",
  ),
};

/** A snackbar rises 8 px into place and drops 8 px as it fades out. React
    Aria's Toast has neither state: its start is CSS's own (`@starting-style`),
    and what leaves is a copy that `Snackbar.tsx` marks `data-exiting`. */
export const snackbarMotion = classes(
  "motion-safe:transition-[opacity,translate] motion-safe:duration-medium-2 motion-safe:ease-emphasized-decelerate",
  "motion-safe:starting:opacity-0 motion-safe:starting:translate-y-2",
  "motion-safe:data-exiting:duration-short-4 motion-safe:data-exiting:ease-emphasized-accelerate",
  "motion-safe:data-exiting:opacity-0 motion-safe:data-exiting:translate-y-2",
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
  /** The transition of a control that moves its colours, without the dip, which
      is a value of its recipe. */
  colorsTime: classes(
    "transition-[color,background-color,border-color,scale] motion-reduce:transition-none ease-standard",
    "duration-[var(--md3-duration-short-4),var(--md3-duration-short-4),var(--md3-duration-short-4),var(--md3-duration-short-2)]",
  ),
  /** The dip without a transition, for a control that times it apart: by
      `bounceMotion`, or by `colorsTime`. */
  dip,
  /** For a control that moves nothing else. */
  alone: classes(
    "transition-[scale] motion-reduce:transition-none ease-standard duration-short-2",
    dip,
  ),
};

/**
 * The whole transition of a button and an icon button, in a group or not.
 * Its corners and its width pass their end and come back, on the theme's
 * bounce curve over `medium-3`; its colours and its shadow ease; and the dip,
 * where it has one (`pressMotion.dip`), keeps the press's own time. Each
 * property is named, never `all`, or its colours would bounce too.
 *
 * The shape of the corners (`corner-shape`) changes at once, unless a class
 * gives it a time, `--corner-shape-time`: a full corner that turns into a
 * small one of another shape (a cut, say) stays round until it is small, or a
 * pill is seen cut on the way.
 *
 * What bounces comes last: a project's class that names another property and
 * no curve (`transition-[scale]`) takes the first of each list.
 */
export const bounceMotion = classes(
  "transition-[color,background-color,border-color,box-shadow,scale,corner-shape,border-radius,width,padding-inline] motion-reduce:transition-none",
  "duration-[var(--md3-duration-short-4),var(--md3-duration-short-4),var(--md3-duration-short-4),var(--md3-duration-short-4),var(--md3-duration-short-2),var(--corner-shape-time,0s),var(--md3-duration-medium-3),var(--md3-duration-medium-3),var(--md3-duration-medium-3)]",
  "ease-[var(--md-sys-motion-easing-standard),var(--md-sys-motion-easing-standard),var(--md-sys-motion-easing-standard),var(--md-sys-motion-easing-standard),var(--md-sys-motion-easing-standard),var(--md-sys-motion-easing-standard-accelerate),var(--md-sys-motion-easing-expressive-fast-spatial),var(--md-sys-motion-easing-expressive-fast-spatial),var(--md-sys-motion-easing-expressive-fast-spatial)]",
);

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

/* ---- the FAB menu ------------------------------------------------------ */

/**
 * A FAB menu's own moves, each the control's whole transition but its dip,
 * which the recipe's `press` axis adds (`pressMotion.dip`, with
 * `pressArea.target`) and these time.
 *
 * - `fab`: the FAB turns into the close button and back. Its size and its
 *   corners bounce.
 * - `icon`: its two icons, one fading out as the other fades in.
 * - `item`: an item comes up from one height below its place and leaves the
 *   same way, on one transition, so that a menu reopened half-way turns round
 *   where it is. It waits for its turn: `short-2` times `--fab-menu-rank`,
 *   from 0 for the item nearest the FAB to 1 for the furthest, so that the
 *   whole ends at 350 ms however many there are.
 * - `itemStart`: where an item comes from. Left out of a menu that is open
 *   from the start, which then does not play.
 * - `still`: the FAB and an item of a menu that opens and closes at once. Only
 *   the shadow and the dip are timed.
 */
export const fabMenuMotion = {
  fab: classes(
    "transition-[width,height,border-radius,box-shadow,scale] motion-reduce:transition-none",
    "duration-[var(--md3-duration-medium-3),var(--md3-duration-medium-3),var(--md3-duration-medium-3),var(--md3-duration-short-4),var(--md3-duration-short-2)]",
    "ease-[var(--md-sys-motion-easing-expressive-fast-spatial),var(--md-sys-motion-easing-expressive-fast-spatial),var(--md-sys-motion-easing-expressive-fast-spatial),var(--md-sys-motion-easing-standard),var(--md-sys-motion-easing-standard)]",
  ),
  icon: "transition-opacity motion-reduce:transition-none duration-short-4 ease-standard",
  item: classes(
    "transition-[translate,opacity,box-shadow,scale] motion-reduce:transition-none",
    "duration-[var(--md3-duration-medium-1),var(--md3-duration-short-3),var(--md3-duration-short-4),var(--md3-duration-short-2)]",
    "ease-[var(--md-sys-motion-easing-expressive-fast-spatial),var(--md-sys-motion-easing-standard),var(--md-sys-motion-easing-standard),var(--md-sys-motion-easing-standard)]",
    "delay-[calc(var(--md3-duration-short-2)*var(--fab-menu-rank)),calc(var(--md3-duration-short-2)*var(--fab-menu-rank)),0s,0s]",
    "motion-safe:data-exiting:translate-y-full motion-safe:data-exiting:opacity-0",
  ),
  itemStart:
    "motion-safe:starting:translate-y-full motion-safe:starting:opacity-0",
  still: classes(
    "transition-[box-shadow,scale] motion-reduce:transition-none ease-standard",
    "duration-[var(--md3-duration-short-4),var(--md3-duration-short-2)]",
  ),
};

/* ---- the swipe --------------------------------------------------------- */

/** Movement under this, in px, is still a press, and stays the control's. */
const SWIPE_SLOP = 8;
/** px/ms from which letting go is a flick: Compose's drawer takes 400 dp/s. */
const FLICK = 0.4;
/** The speed is that of the last 100 ms: a finger that stops has none. */
const SPEED_MS = 100;
/** What answers a drag itself, or holds text a drag selects. */
const DRAGS_ITSELF = "input,textarea,select,[contenteditable],[role=slider]";

/** A slider's track says that it answers every touch by its `touch-action`. */
function dragsItself(target: Element, panel: Element) {
  if (target.closest(DRAGS_ITSELF)) return true;
  for (let el: Element | null = target; el && el !== panel; el = el.parentElement)
    if (getComputedStyle(el).touchAction === "none") return true;
  return false;
}

/** Text of `panel` is selected: the drag is the selection's. */
function holdsSelection(panel: Element) {
  const selection = document.getSelection();
  return (
    !!selection && !selection.isCollapsed && panel.contains(selection.anchorNode)
  );
}

const heightOf = (el: Element) => el.getBoundingClientRect().height;

/** Holds the box at `height`, past its own maximum, or gives it back. */
function holdHeight(box: HTMLElement | null | undefined, height: number | null) {
  if (!box) return;
  box.style.height = height === null ? "" : `${height}px`;
  box.style.maxHeight = height === null ? "" : "none";
}

/**
 * Writes the time and the curve of a panel let go `left` px from its end, at
 * `speed` px/ms towards it.
 *
 * The curve is `cubic-bezier(1/3, y1, 2/3, y2)`, whose slope starts at
 * 3 × y1: the finger's speed, as a share of the way a millisecond. A panel
 * that leaves never slows down, one that settles ends still. A fast one takes
 * less time rather than a steeper curve, so both y stay within 0 and 1 and
 * nothing passes its end.
 */
function writePace(
  el: HTMLElement,
  left: number,
  speed: number,
  leaves: boolean,
) {
  const value = getComputedStyle(el)
    .getPropertyValue(
      leaves ? "--md3-duration-short-4" : "--md3-duration-medium-2",
    )
    .trim();
  const longest = parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
  const steepest = leaves ? 1 : 3;
  const towards = Math.max(speed, 0);
  const ms =
    towards > 0 ? Math.min(longest, (steepest * left) / towards) : longest;
  const slope = left > 0 ? Math.min((towards * ms) / left, steepest) : 0;
  el.style.setProperty("--swipe-ms", `${ms}ms`);
  el.style.setProperty(
    "--swipe-ease",
    `cubic-bezier(0.3333, ${slope / 3}, 0.6667, ${leaves ? (1 + slope) / 3 : 1})`,
  );
}

/**
 * Lets a finger move an overlay of `slideMotion` off its edge, and lets it go
 * at the finger's speed. Returns the handler to put in
 * `onPointerDownCapture` of what a swipe may start on.
 *
 * - **The capture phase**, because React Aria's `usePress` stops
 *   `pointerdown` from bubbling: a handler around one of its buttons never
 *   hears it. It also gives back the capture a touch has by itself, so the
 *   rest is heard on `document`.
 * - **The panel takes the pointer** only once it moved `SWIPE_SLOP` the
 *   panel's way. That cancels the press under it; a press that did not move,
 *   or a scroll, is left alone.
 * - **The place is a variable**, `--swipe`, that the panel's resting class
 *   reads. When the component closes, the `data-exiting` class overrides it
 *   and the browser goes from the finger's place to the edge. An inline
 *   `translate` would win over that class, and React Aria, seeing no
 *   transition, would remove the panel at once.
 * - **Nothing touches a transition that takes the panel out.** React Aria
 *   waits for that very one, and could wait for ever for one restarted.
 *
 * A panel its component keeps open goes back to its place, or to the place
 * of its new height: `sized` is the box whose height a swipe may change. It
 * grows when pulled past its place, is never squashed, and a box that becomes
 * lower keeps its height until the rest has slid out of sight.
 */
export function useSwipe({
  edge,
  panel,
  sized,
  isOpen,
  distance,
  touchOnly = false,
  onSwipe,
}: {
  edge: "bottom" | "left";
  /** What moves: it carries `slideMotion`, or reads `--swipe` itself. */
  panel: RefObject<HTMLElement | null>;
  sized?: RefObject<HTMLElement | null>;
  isOpen: boolean;
  /** How far a slow drag goes before it counts, for a panel of this size. */
  distance: (size: number) => number;
  /** Leaves the mouse alone, and what in the panel answers a drag itself. */
  touchOnly?: boolean;
  /** A swipe that counts: `away` towards the edge, or `back` from it. */
  onSwipe: (way: "away" | "back") => void;
}) {
  const latest = useRef({ isOpen, onSwipe });
  useLayoutEffect(() => {
    latest.current = { isOpen, onSwipe };
  });
  /** Stops listening; null while no finger is down. */
  const stop = useRef<(() => void) | null>(null);
  /** The gesture whose end is under way: a new one takes over from it. */
  const gesture = useRef(0);
  useEffect(() => () => stop.current?.(), []);

  const sizeOf = (el: HTMLElement) =>
    edge === "bottom" ? el.offsetHeight : el.offsetWidth;
  const put = (el: HTMLElement, offset: number) =>
    el.style.setProperty(
      "--swipe",
      edge === "bottom" ? `0 ${offset}px` : `${-offset}px 0`,
    );
  /** Stops the panel where it is drawn, and says how far off its place that
      is. Its box is read, not its `translate`, which is a percentage for as
      long as it comes in. */
  const take = (el: HTMLElement) => {
    const drawn = el.getBoundingClientRect();
    el.style.transition = "none";
    put(el, 0);
    const rest = el.getBoundingClientRect();
    return edge === "bottom" ? drawn.bottom - rest.bottom : rest.left - drawn.left;
  };
  const clear = (el: HTMLElement) => {
    el.style.transition = "none";
    for (const name of ["--swipe", "--swipe-ms", "--swipe-ease"])
      el.style.removeProperty(name);
    holdHeight(sized?.current, null);
    void el.offsetHeight;
    el.style.transition = "";
  };
  const clearOnceStill = async (el: HTMLElement, id: number) => {
    for (;;) {
      const moving = el
        .getAnimations()
        .filter((a) => a instanceof CSSTransition);
      if (!moving.length) break;
      await Promise.allSettled(moving.map((a) => a.finished));
    }
    if (gesture.current === id) clear(el);
  };

  /** From where the panel is to its place, at the finger's speed. */
  const settle = (
    el: HTMLElement,
    offset: number,
    drawn: number,
    speed: number,
  ) => {
    const box = sized?.current;
    let from = offset;
    let to = 0;
    if (box) {
      holdHeight(box, null);
      const rest = heightOf(box);
      if (rest >= drawn) from = offset + rest - drawn;
      else {
        holdHeight(box, drawn);
        to = drawn - rest;
      }
    }
    el.style.transition = "none";
    put(el, from);
    void el.offsetHeight;
    writePace(el, Math.abs(to - from), to > from ? speed : -speed, false);
    el.style.transition = "";
    put(el, to);
  };

  const letGo = (
    el: HTMLElement,
    offset: number,
    way: "away" | "back" | null,
    speed: number,
  ) => {
    const id = ++gesture.current;
    const drawn = sized?.current ? heightOf(sized.current) : 0;
    // Written before the component is told: its exit may start in this task.
    writePace(el, sizeOf(el) - offset, speed, true);
    el.style.transition = "";
    if (way) latest.current.onSwipe(way);
    // By the next frame React has drawn the component's answer, and nothing
    // was painted meanwhile.
    requestAnimationFrame(() => {
      if (gesture.current !== id || !el.isConnected) return;
      if (latest.current.isOpen) settle(el, offset, drawn, speed);
      // Leaving, the exit's class has the place. One opened again on its way
      // out comes back to its own.
      else el.style.removeProperty("--swipe");
      void clearOnceStill(el, id);
    });
  };

  return (e: ReactPointerEvent<HTMLElement>) => {
    const target = e.target as Element;
    if (
      stop.current ||
      !isOpen ||
      e.button !== 0 ||
      !e.isPrimary ||
      // React's events also come from what is drawn elsewhere, in a portal.
      !e.currentTarget.contains(target) ||
      (touchOnly &&
        (e.pointerType === "mouse" || dragsItself(target, e.currentTarget)))
    )
      return;

    const { pointerId, clientX, clientY } = e;
    /** The panel as the finger took it; null until it did. */
    let taken: { offset: number; height: number } | null = null;
    /** How far off its place it was last put. */
    let offset = 0;
    let samples = [{ at: 0, time: e.timeStamp }];
    const along = (m: PointerEvent) =>
      edge === "bottom" ? m.clientY - clientY : clientX - m.clientX;
    const across = (m: PointerEvent) =>
      edge === "bottom" ? m.clientX - clientX : m.clientY - clientY;
    const sample = (m: PointerEvent) => {
      samples.push({ at: along(m), time: m.timeStamp });
      samples = samples.filter((s) => m.timeStamp - s.time <= SPEED_MS);
    };

    const move = (m: PointerEvent) => {
      const el = panel.current;
      if (m.pointerId !== pointerId || !el || !latest.current.isOpen) return;
      sample(m);
      const by = along(m);
      const box = sized?.current;
      if (!taken) {
        if (Math.hypot(by, across(m)) < SWIPE_SLOP) return;
        if (
          Math.abs(across(m)) > Math.abs(by) ||
          (touchOnly && holdsSelection(el))
        )
          return stop.current?.();
        gesture.current++;
        taken = { offset: take(el), height: box ? heightOf(box) : 0 };
        try {
          el.setPointerCapture(pointerId);
        } catch {
          // The pointer is gone already: its end is heard all the same.
        }
      }
      const at = taken.offset + by;
      offset = Math.max(at, 0);
      put(el, offset);
      // Pulled past its place the box grows, up to what holds it. One caught
      // on its way to another height keeps the height it is drawn at.
      if (box && (at < 0 || box.style.height)) {
        const room = (el.offsetParent ?? document.documentElement).clientHeight;
        holdHeight(box, Math.min(taken.height + Math.max(-at, 0), room));
      }
    };

    const end = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      stop.current?.();
      const el = panel.current;
      if (!taken || !el) return;
      sample(m);
      const first = samples[0]!;
      const last = samples.at(-1)!;
      const cancelled = m.type === "pointercancel";
      const speed =
        cancelled || last.time === first.time
          ? 0
          : (last.at - first.at) / (last.time - first.time);
      const by = along(m);
      const counts =
        !cancelled &&
        latest.current.isOpen &&
        (Math.abs(speed) >= FLICK
          ? speed > 0 === by > 0
          : Math.abs(by) >= distance(sizeOf(el)));
      letGo(el, offset, counts ? (by > 0 ? "away" : "back") : null, speed);
    };

    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
    stop.current = () => {
      stop.current = null;
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
    };
  };
}
