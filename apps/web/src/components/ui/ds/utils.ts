import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import { createTV } from "tailwind-variants";

/**
 * Every custom utility scale this kit adds to the Tailwind theme must be
 * registered in its tailwind-merge class group. Without this, twMerge cannot
 * tell that `text-title-medium` conflicts with `text-body-small`, or that
 * `rounded-lg` should override `rounded-shape-full` — caller `className`
 * overrides would silently produce two competing classes and let stylesheet
 * order decide. `shadow-elevation-*` is the sharpest case: unregistered,
 * tailwind-merge reads it as a shadow *color* and drops the elevation.
 *
 * Consumers with their own `cn()` (e.g. a shadcn setup) should build it from
 * this same config so every merge in the app behaves identically:
 *
 *   const twMerge = extendTailwindMerge(twMergeConfig);
 *   export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
 */
export const twMergeConfig = {
  extend: {
    classGroups: {
      "font-size": [
        "text-display-large",
        "text-display-medium",
        "text-display-small",
        "text-headline-large",
        "text-headline-medium",
        "text-headline-small",
        "text-title-large",
        "text-title-medium",
        "text-title-small",
        "text-label-large",
        "text-label-medium",
        "text-label-small",
        "text-body-large",
        "text-body-medium",
        "text-body-small",
      ],
      // MD3's two faces (theme.v4.css) — `font-brand` for display/headline/
      // title, `font-plain` for body/label — and a family per type role,
      // `font-<role>`, written beside `text-<role>`. Registering them as
      // font-family, and `font-regular` as the font-weight it is, is what
      // lets a caller's `font-regular` merge as a weight beside a
      // primitive's family: tailwind-merge's stock config reads any unknown
      // `font-*` as a family, so `font-brand font-regular` would otherwise
      // collapse to `font-regular` and lose the face.
      "font-family": [{ font: ["brand", "plain", ...typeRoles()] }],
      "font-weight": [{ font: ["regular"] }],
      // State-layer opacities (theme.v4.css `@utility state-opacity-*`). In
      // the `opacity` group so they override — and are overridden by — a plain
      // `opacity-*` instead of stacking with it and letting source order win.
      opacity: [
        {
          "state-opacity": ["hover", "focus", "pressed", "dragged"],
        },
      ],
      shadow: [
        {
          shadow: [
            "elevation-1",
            "elevation-2",
            "elevation-3",
            "elevation-4",
            "elevation-5",
          ],
        },
      ],
      rounded: [{ rounded: shapeScale() }],
      "rounded-l": [{ "rounded-l": shapeScale() }],
      "rounded-r": [{ "rounded-r": shapeScale() }],
      "rounded-s": [{ "rounded-s": shapeScale() }],
      "rounded-e": [{ "rounded-e": shapeScale() }],
      "rounded-t": [{ "rounded-t": shapeScale() }],
      "rounded-b": [{ "rounded-b": shapeScale() }],
      duration: [
        {
          duration: [
            "short-1",
            "short-2",
            "short-3",
            "short-4",
            "medium-1",
            "medium-2",
            "medium-3",
            "medium-4",
            "long-1",
            "long-2",
            "long-3",
            "long-4",
          ],
        },
      ],
      ease: [
        {
          ease: [
            "standard",
            "standard-accelerate",
            "standard-decelerate",
            "emphasized",
            "emphasized-accelerate",
            "emphasized-decelerate",
            "expressive-fast-spatial",
          ],
        },
      ],
    },
  },
};

function typeRoles() {
  return ["display", "headline", "title", "body", "label"].flatMap((group) =>
    ["large", "medium", "small"].map((size) => `${group}-${size}`),
  );
}

function shapeScale() {
  return [
    "shape-extra-small",
    "shape-small",
    "shape-medium",
    "shape-large",
    "shape-large-increased",
    "shape-extra-large",
    "shape-full",
  ];
}

const twMerge = extendTailwindMerge(twMergeConfig);

/** `clsx` + the MD3-aware `twMerge`. Use this instead of bare `twMerge`. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** `tailwind-variants` bound to the MD3 merge config. Use for all kit styles.
    It is given the merge function `cn` uses, so a class is merged the same
    way whether a component writes it through `tv` or through `cn`.
    (`tailwind-variants` 4 takes a function here; through 3 it took the
    config, as `createTV({ twMergeConfig })`.) */
export const tv = createTV({ twMerge });

/** The MD3 focus indicator — a 3px `secondary` ring offset 2px (Material's
    md.comp.focus-ring) — extended or inlined by every control. Drawn as an
    `outline` with an offset, so the 2px gap is not painted: it shows whatever
    ground the control stands on (the page, a card, a table, a sheet), and the
    ring stays visible in forced-colours mode, where a box-shadow is dropped.
    The width, the offset and the colour are constant and only the style
    flips on focus (`none` to `solid`), so nothing interpolates under a
    control's `transition-all`: an outline whose colour or offset is
    transitioned never settles on React Aria buttons in Chromium. An ancestor
    that clips (`overflow-hidden`, `overflow-clip`) cuts an outline, so a part
    that fills such a box draws its ring inside with `-outline-offset-2`, as
    the table's cells do. `ring` resolves to the MD3 secondary role in
    theme.v4.css.
    It is made with the kit's `tv`, so classes given beside it
    (`focusRing({ className })`) are merged as the kit merges: a type class
    and a colour class (`text-body-large`, `text-primary`) both stay.
    `composeTailwindRenderProps` lives in ./render-props (client-only). */
export const focusRing = tv({
  base: "outline-none outline-3 outline-offset-2 outline-ring focus-visible:outline-solid",
});

export type { VariantProps } from "tailwind-variants";

let liveRegion: HTMLElement | undefined;
let liveTimer: ReturnType<typeof setTimeout> | undefined;

/** Says `message` to a screen reader and draws nothing: one polite live
    region for the page, made at the first call. For what has no element of
    its own to say it, as a button that starts loading. A message with a
    place on the page belongs there, in a `role="status"` element. */
export function announce(message: string) {
  if (typeof document === "undefined") return;
  if (!liveRegion?.isConnected) {
    liveRegion = document.createElement("div");
    liveRegion.setAttribute("role", "status");
    liveRegion.setAttribute("aria-live", "polite");
    liveRegion.setAttribute("data-slot", "announcer");
    // An open modal hides the rest of the page from a screen reader, this
    // region with it; React Aria leaves alone what carries this mark.
    liveRegion.setAttribute("data-live-announcer", "true");
    liveRegion.className = "sr-only";
    document.body.append(liveRegion);
  }
  const region = liveRegion;
  // Emptied, then filled a moment later: a region filled as it is made, or
  // given the words it already holds, is not read.
  region.textContent = "";
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    region.textContent = message;
    liveTimer = setTimeout(() => {
      region.textContent = "";
    }, 7000);
  }, 100);
}
