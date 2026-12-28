"use client";

import { createContext, type ReactNode } from "react";
import {
  Label,
  ProgressBar as AriaProgressBar,
  type ProgressBarProps as AriaProgressBarProps,
} from "react-aria-components";

import { configOf, extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { tv } from "../utils";

/**
 * Material's progress indicator, as a recipe: its parts (`slots`), and no axis.
 * It is the one drawn where neither `ProgressIndicatorRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is
 * `extendProgressIndicatorRecipe`.
 *
 * What it draws (`variant`, `shape`, `isIndeterminate`) decides its anatomy:
 * only a rule names it.
 */
export const progressIndicatorRecipe = tv({
  slots: {
    base: "flex w-full flex-col gap-2",
    header: "flex items-baseline justify-between gap-2",
    label: "text-label-large font-label-large text-on-surface",
    value: "text-label-medium font-label-medium text-on-surface-variant tabular-nums",
    // Mirrored whole in a right-to-left page, as the guidelines ask of the
    // line and not of the circle: everything inside is placed from the left.
    track: "relative w-full rtl:-scale-x-100",
    activeIndicator:
      "absolute inset-y-0 left-0 rounded-shape-full bg-primary transition-[width] motion-reduce:transition-none duration-medium-2 ease-standard",
    remainingTrack:
      "absolute inset-y-0 rounded-shape-full bg-secondary-container",
    stopIndicator:
      "absolute top-1/2 right-0 -translate-y-1/2 rounded-shape-full bg-primary",
    circle: "shrink-0",
    // The line itself where it is a stroke: both circles, and the wave.
    activeStroke: "stroke-primary",
    remainingStroke: "stroke-secondary-container",
  },
  variants: {
    variant: {
      linear: {},
      circular: { base: "inline-flex w-auto flex-col items-center" },
    },
    shape: {
      flat: { track: "overflow-hidden rounded-shape-full" },
      // The wave is taller than the track, so each part clips itself.
      wavy: {
        activeIndicator: "overflow-hidden rounded-none bg-transparent",
      },
    },
    isIndeterminate: {
      true: { circle: "animate-spin motion-reduce:animate-none" },
      false: {},
    },
  },
  compoundVariants: [
    // The sweeping segment lies on the track, with no gap beside it.
    {
      shape: "flat",
      isIndeterminate: true,
      class: {
        track: "bg-secondary-container",
        activeIndicator: "md3-progress-linear-sweep transition-none",
      },
    },
    // A box around it cuts the sweeping wave.
    {
      shape: "wavy",
      isIndeterminate: true,
      class: { activeIndicator: "md3-progress-linear-sweep overflow-visible transition-none" },
    },
    // The track stays flat, in the middle of the wave's height.
    {
      shape: "wavy",
      isIndeterminate: false,
      class: { remainingTrack: "inset-y-auto top-1/2 -translate-y-1/2 overflow-hidden" },
    },
  ],
  defaultVariants: { variant: "linear", shape: "flat", isIndeterminate: false },
});

/** The type of a progress indicator's recipe: the kit's, or a project's extension of it. */
export type ProgressIndicatorRecipe = typeof progressIndicatorRecipe;

type ProgressIndicatorShape = "flat" | "wavy";
type ProgressIndicatorPart =
  | "header"
  | "label"
  | "value"
  | "track"
  | "activeIndicator"
  | "remainingTrack"
  | "stopIndicator"
  | "circle"
  | "activeStroke"
  | "remainingStroke";
/** The parts of one indicator, each a function of the caller's class. */
type Parts = ReturnType<ProgressIndicatorRecipe>;
type PartClassNames = Partial<Record<ProgressIndicatorPart, string>>;

/** What a project adds to a progress indicator's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type ProgressIndicatorRecipeExtension = RecipeExtension<
  "base" | ProgressIndicatorPart,
  Record<never, never>,
  { variant?: "linear" | "circular"; shape?: ProgressIndicatorShape; isIndeterminate?: boolean },
  { shape: ProgressIndicatorShape }
>;

declare module "../recipes-provider" {
  interface Recipes {
    progressIndicator: ProgressIndicatorRecipe;
  }
}

/**
 * A project's progress indicator: a recipe (Material's unless another is given)
 * with the project's classes added to its parts. Given to `RecipesProvider` as
 * `progressIndicator`, every one under it is drawn with it.
 *
 *   const progressIndicator = extendProgressIndicatorRecipe({
 *     slots: {
 *       activeIndicator: "bg-tertiary",
 *       activeStroke: "stroke-tertiary",
 *       stopIndicator: "bg-tertiary",
 *     },
 *     defaultVariants: { shape: "wavy" },
 *   });
 *
 * It has no axis. The flat line is a box, coloured by `bg-…` on the parts
 * `activeIndicator` and `remainingTrack`; the circles and the wave are strokes,
 * coloured by `stroke-…` on `activeStroke` and `remainingStroke`. The flat line
 * that sweeps has no `remainingTrack`: its colour behind is the part `track`'s,
 * by a rule: `{ shape: "flat", isIndeterminate: true, class: { track: "bg-…" } }`.
 *
 * A rule may name `variant` (`linear`, `circular`), `shape` (`flat`, `wavy`)
 * and `isIndeterminate`. The default of `shape` alone may be changed: the
 * others are what the indicator says.
 */
export function extendProgressIndicatorRecipe(
  extension: ProgressIndicatorRecipeExtension,
  from: ProgressIndicatorRecipe = progressIndicatorRecipe,
): ProgressIndicatorRecipe {
  return extendRecipe("ProgressIndicator", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const ProgressIndicatorRecipeContext = createContext<ProgressIndicatorRecipe | null>(null);

/** The one keyframe the kit cannot express in Tailwind's own utilities.
    Rendered with `href` + `precedence` so React hoists it into `<head>` and
    emits it once however many indicators are on the page. */
const SWEEP_STYLE = `
@keyframes md3-progress-linear-sweep {
  from { transform: translateX(-100%); }
  to   { transform: translateX(400%); }
}
.md3-progress-linear-sweep {
  animation: md3-progress-linear-sweep 1500ms
    var(--md-sys-motion-easing-standard, cubic-bezier(0.2, 0, 0, 1)) infinite;
}
@media (prefers-reduced-motion: reduce) {
  .md3-progress-linear-sweep { animation: none; width: 100%; }
}
`;

/** MD3 baseline: 4dp track and active-indicator thickness. */
const THICKNESS = 4;
/** MD3 baseline: 4dp between the active indicator and the track. */
const GAP = 4;
/** MD3 baseline: a 40dp circle. */
const CIRCLE_SIZE = 40;
/** The share of the circumference the indeterminate arc occupies. */
const ARC = 0.25;
/** The share of the track the indeterminate linear segment occupies. */
const SEGMENT = 0.25;

/** Material's measures of the wavy form, in dp, in this one place. A wave's
    amplitude is from its middle to its peak, and its wavelength from one peak
    to the next. */
const WAVE = {
  linear: {
    amplitude: 3,
    wavelength: 40,
    indeterminateWavelength: 20,
  },
  /** At the default `size`; the wave scales with the circle. */
  circular: { size: 48, amplitude: 1.6, wavelength: 15 },
};
/** How far the line's wave is drawn, in px: past any bar's width. */
const WAVE_REACH = 5120;
/** The straight pieces one wave is drawn with, on the line and on the circle:
    enough to look round. Not curves: a browser measures a dash along a curve
    by a few chords of its own, and the error adds up over a long line until
    the round end is cut off. Along straight pieces the length is exact. */
const PIECES = 16;

/** The line's wave, piece by piece, and its length over its width. */
function lineWave(wavelength: number, reach: number) {
  const dx = wavelength / PIECES;
  // Up first, in steps from one height to the next.
  const y = (i: number) =>
    -WAVE.linear.amplitude * Math.sin((2 * Math.PI * i) / PIECES);
  const steps = Array.from({ length: PIECES }, (_, i) =>
    Number((y(i + 1) - y(i)).toFixed(2)),
  );
  return {
    path: steps
      .map((dy) => `${dx} ${dy} `)
      .join("")
      .repeat(Math.ceil(reach / wavelength)),
    perWidth:
      steps.reduce((sum, dy) => sum + Math.hypot(dx, dy), 0) / wavelength,
  };
}
const LINE_WAVE = lineWave(WAVE.linear.wavelength, WAVE_REACH);
/** Only as long as the segment that sweeps. */
const SWEEPING_WAVE = lineWave(
  WAVE.linear.indeterminateWavelength,
  WAVE_REACH * SEGMENT,
);

export type ProgressIndicatorProps = Omit<AriaProgressBarProps, "children"> & {
  /** `linear` (default) fills the width it is given; `circular` is a ring. */
  variant?: "linear" | "circular";
  /** The active indicator's shape: `flat`, or `wavy`, Material 3 Expressive's
      wave. Left out, it is the recipe's default: `flat` in Material's. */
  shape?: ProgressIndicatorShape;
  /** A visible label. Prefer it over `aria-label` where there is room — the
      spec asks the label to name what is loading. */
  label?: ReactNode;
  /** Show the formatted value beside the label (determinate linear only). */
  showValue?: boolean;
  /** Circle diameter in px. Spec range 24–240; default 40, or 48 when
      `wavy`. Circular only. */
  size?: number;
  /** Track and active-indicator thickness in px; default 4. */
  thickness?: number;
  className?: string;
  /** Classes for the named parts. */
  classNames?: PartClassNames;
};

/**
 * Progress indicators — the linear bar and the circular ring, each determinate
 * or indeterminate, on React Aria's `ProgressBar` so the `progressbar` role,
 * `aria-valuenow` / `aria-valuetext` and the locale-formatted value label come
 * from the behaviour layer.
 *
 *   <ProgressIndicator label="Uploading menu" value={62} showValue />
 *   <ProgressIndicator label="Loading activity" isIndeterminate />
 *   <ProgressIndicator variant="circular" label="Saving" value={40} />
 *   <ProgressIndicator variant="circular" aria-label="Loading" isIndeterminate size={24} />
 *   <ProgressIndicator shape="wavy" label="Uploading menu" value={62} />
 *
 * Spec: https://m3.material.io/components/progress-indicators/overview ·
 * .../specs · .../guidelines · .../accessibility
 *
 * Anatomy is the spec's three parts — active indicator, track, stop indicator.
 * The active indicator and the stop indicator are `primary`
 * (`md.comp.progress-indicator.active-indicator.color`,
 * `…stop-indicator.color`), the track is `secondary-container`
 * (`…track.color`), and every end is `rounded-shape-full`
 * (`…active-indicator.shape` = circular). Defaults are the baseline tokens:
 * 4dp thickness (`…linear.track.thickness`, `…circular.active-indicator.
 * thickness`), a 4dp gap between the active indicator and the track
 * (`…track-active-indicator-space`), a 4dp stop indicator flush with the
 * trailing end (`…linear.stop-indicator.size`, trailing space 0dp), and a 40dp
 * circle (`…circular.size`). `size` and `thickness` are props because the spec
 * makes both configurable — circles range 24–240dp — so a 20dp spinner fits
 * inside a button and a 240dp one fits a desktop empty state.
 *
 * The **stop indicator** is drawn on the determinate linear indicator only, as
 * the spec requires: it marks the end of the track, and it is not used for
 * indeterminate or circular indicators.
 *
 * Accessibility: this is a visual cue, so it needs a name that says what is
 * loading — "Loading news article", not "Loading". Pass `label` for a visible
 * one (a React Aria `Label`, wired through `aria-labelledby`) or `aria-label`
 * when the surrounding copy already says it. Without either, the role has no
 * accessible name and axe fails the story.
 *
 * **Wavy** (`shape="wavy"`) is the expressive form of all four, with Material's
 * measures: on the line an amplitude of 3dp and a wavelength of 40dp, or 20dp
 * with no known value (`…linear.active-indicator.wave.amplitude`,
 * `.wavelength`, `…linear.indeterminate.active-indicator.wave.wavelength`), so
 * the line is 10dp high at 4dp thick and 14dp at 8dp
 * (`…linear.with-wave.height`); on the circle 1.6dp and 15dp at its default of
 * 48dp (`…circular.with-wave.size`), and in proportion at any other `size`.
 * The track stays flat. Keep a very small circle, as in a button, `flat`: the
 * guidelines note the wave is hard to see there.
 *
 * Right to left, the line fills from the right; the circle is not mirrored.
 *
 * Deviations from the spec. The first keeps the kit's motion rule, the second
 * keeps the wave one still shape, and the last two keep the component one file
 * that carries its own motion:
 *
 * - **With a known value the wave stands still**, where Material's Compose
 *   moves it by one wavelength a second: only an indicator with no value may
 *   repeat.
 * - **The wave keeps its height at every value**, where Compose flattens it at
 *   10 % and under and at 95 % and over.
 * - **The indeterminate circle rotates at a constant sweep angle** instead of
 *   growing and shrinking as it turns. The grow/shrink cycle needs keyframes
 *   parameterised by each instance's circumference; a constant arc on
 *   Tailwind's own `animate-spin` reads the same and costs no CSS.
 * - **The indeterminate linear sweep is one segment**, not the spec's two, and
 *   it is the one thing here that needs a keyframe. It ships as a `<style>`
 *   element inside this file rather than a token or a dependency, so a copied
 *   component carries its own motion; React de-duplicates it by `href`, so a
 *   page with twenty progress bars still emits one rule. Both animations
 *   respect `prefers-reduced-motion`.
 *
 * Its look is a recipe (`progressIndicatorRecipe`): a project gives its own
 * classes to a part, or makes `wavy` its default, with
 * `extendProgressIndicatorRecipe` and `RecipesProvider`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `header`
 * (`progress-header`), `label` (`progress-label`), `value` (`progress-value`),
 * `track` (`progress-track`), `activeIndicator` (`progress-active-indicator`),
 * `remainingTrack` (`progress-remaining-track`), `stopIndicator`
 * (`progress-stop-indicator`) and `circle` (`progress-circle`). Two are strokes:
 * `activeStroke`, which is `progress-active-indicator` in a circle and
 * `progress-active-stroke` in a wavy line, and `remainingStroke`, a circle's
 * `progress-remaining-track`. The root is `data-slot="progress-indicator"` with
 * `data-variant` and `data-shape`, and takes `className`.
 */
export function ProgressIndicator({
  variant = "linear",
  shape: shapeProp,
  label,
  showValue = false,
  size: sizeProp,
  thickness = THICKNESS,
  className,
  classNames,
  ...props
}: ProgressIndicatorProps) {
  const recipe = useRecipe(
    "progressIndicator",
    ProgressIndicatorRecipeContext,
    progressIndicatorRecipe,
  );
  const shape =
    shapeProp ?? (configOf(recipe).defaultVariants.shape as ProgressIndicatorShape);
  const size = sizeProp ?? (shape === "wavy" ? WAVE.circular.size : CIRCLE_SIZE);
  const s = recipe({ variant, shape, isIndeterminate: props.isIndeterminate ?? false });
  const Ring = shape === "wavy" ? WavyCircle : Circle;
  const Line = shape === "wavy" ? WavyBar : Bar;

  return (
    <AriaProgressBar
      data-slot="progress-indicator"
      data-variant={variant}
      data-shape={shape}
      {...props}
      className={composeTailwindRenderProps(className, s.base())}
    >
      {({ percentage, valueText, isIndeterminate }) => (
        <>
          <style href="md3-progress-indicator" precedence="medium">
            {SWEEP_STYLE}
          </style>
          {variant === "circular" ? (
            <>
              <Ring
                classes={s}
                classNames={classNames}
                size={size}
                thickness={thickness}
                percentage={isIndeterminate ? undefined : (percentage ?? 0)}
              />
              {label ? (
                <Label
                  data-slot="progress-label"
                  className={s.label({ className: classNames?.label })}
                >
                  {label}
                </Label>
              ) : null}
            </>
          ) : (
            <>
              {(label || (showValue && !isIndeterminate)) && (
                <div
                  data-slot="progress-header"
                  className={s.header({ className: classNames?.header })}
                >
                  {label ? (
                    <Label
                      data-slot="progress-label"
                      className={s.label({ className: classNames?.label })}
                    >
                      {label}
                    </Label>
                  ) : (
                    <span />
                  )}
                  {showValue && !isIndeterminate && (
                    <span
                      data-slot="progress-value"
                      className={s.value({ className: classNames?.value })}
                    >
                      {valueText}
                    </span>
                  )}
                </div>
              )}
              <Line
                classes={s}
                classNames={classNames}
                thickness={thickness}
                percentage={isIndeterminate ? undefined : (percentage ?? 0)}
              />
            </>
          )}
        </>
      )}
    </AriaProgressBar>
  );
}

/** The linear track: active indicator, a 4dp gap, the remaining track, and —
    determinate only — the stop indicator flush with the trailing end. */
function Bar({
  classes,
  classNames,
  thickness,
  percentage,
}: {
  classes: Parts;
  classNames?: PartClassNames;
  thickness: number;
  percentage: number | undefined;
}) {
  const indeterminate = percentage === undefined;

  return (
    <div
      data-slot="progress-track"
      className={classes.track({ className: classNames?.track })}
      style={{ height: thickness }}
    >
      {indeterminate ? (
        <div
          data-slot="progress-active-indicator"
          className={classes.activeIndicator({ className: classNames?.activeIndicator })}
          style={{ width: `${SEGMENT * 100}%` }}
        />
      ) : (
        <>
          <div
            data-slot="progress-active-indicator"
            className={classes.activeIndicator({ className: classNames?.activeIndicator })}
            style={{ width: `${percentage}%` }}
          />
          <div
            data-slot="progress-remaining-track"
            className={classes.remainingTrack({ className: classNames?.remainingTrack })}
            // The 4dp gap only exists once there is an active indicator to be
            // separated from; at 0 % the track runs edge to edge.
            style={{
              left: percentage > 0 ? `calc(${percentage}% + ${GAP}px)` : 0,
              right: 0,
            }}
          />
          <div
            data-slot="progress-stop-indicator"
            className={classes.stopIndicator({ className: classNames?.stopIndicator })}
            style={{ height: thickness, width: thickness }}
          />
        </>
      )}
    </div>
  );
}

/** The wavy line: the flat line's parts, with the active indicator a box that
    is as wide as the value and shows the wave inside it. */
function WavyBar({
  classes,
  classNames,
  thickness,
  percentage,
}: {
  classes: Parts;
  classNames?: PartClassNames;
  thickness: number;
  percentage: number | undefined;
}) {
  const height = thickness + WAVE.linear.amplitude * 2;

  if (percentage === undefined) {
    // The track and the wave are clipped apart, the one to its own height and
    // round ends, so each has a box on the same sweep: they keep step.
    const sweeping = { width: `${SEGMENT * 100}%` };
    return (
      <div
        data-slot="progress-track"
        className={classes.track({ className: classNames?.track })}
        style={{ height }}
      >
        <div
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-shape-full"
          style={{ height: thickness }}
        >
          <div
            className="md3-progress-linear-sweep absolute inset-y-0 left-0"
            style={sweeping}
          >
            {/* Each piece is longer than the whole track, whose ends cut it. */}
            <div
              data-slot="progress-remaining-track"
              className={classes.remainingTrack({ className: classNames?.remainingTrack })}
              style={{ right: `calc(100% + ${GAP}px)`, width: "500%" }}
            />
            <div
              data-slot="progress-remaining-track"
              className={classes.remainingTrack({ className: classNames?.remainingTrack })}
              style={{ left: `calc(100% + ${GAP}px)`, width: "500%" }}
            />
          </div>
        </div>
        <div className="absolute inset-0 overflow-hidden">
          <div
            data-slot="progress-active-indicator"
            className={classes.activeIndicator({ className: classNames?.activeIndicator })}
            style={sweeping}
          >
            <LineWave
              className={classes.activeStroke({ className: classNames?.activeStroke })}
              thickness={thickness}
              wave={SWEEPING_WAVE}
            />
          </div>
        </div>
      </div>
    );
  }

  // Never narrower than a dot, so the first percent shows.
  const width = percentage > 0 ? `max(${percentage}%, ${thickness}px)` : "0%";
  return (
    <div
      data-slot="progress-track"
      className={classes.track({ className: classNames?.track })}
      style={{ height }}
    >
      <div
        data-slot="progress-active-indicator"
        className={classes.activeIndicator({ className: classNames?.activeIndicator })}
        style={{ width }}
      >
        <LineWave
          className={classes.activeStroke({ className: classNames?.activeStroke })}
          thickness={thickness}
          wave={LINE_WAVE}
        />
      </div>
      <div
        data-slot="progress-remaining-track"
        className={classes.remainingTrack({ className: classNames?.remainingTrack })}
        style={{
          height: thickness,
          left: percentage > 0 ? `calc(${width} + ${GAP}px)` : 0,
          right: 0,
        }}
      >
        {/* Inside the track, so it is cut away as the track runs out. */}
        <div
          data-slot="progress-stop-indicator"
          className={classes.stopIndicator({ className: classNames?.stopIndicator })}
          style={{ height: thickness, width: thickness }}
        />
      </div>
    </div>
  );
}

/** A wave as wide as the box it is in, with round ends, at any width and with
    no measuring: its path is longer than any bar, and a dash cuts it. */
function LineWave({
  className,
  thickness,
  wave: { path, perWidth },
}: {
  className: string;
  thickness: number;
  wave: ReturnType<typeof lineWave>;
}) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      className="absolute top-1/2 left-0 h-px w-full overflow-visible"
    >
      <path
        data-slot="progress-active-stroke"
        d={`M${thickness / 2} 0l${path}`}
        className={className}
        strokeWidth={thickness}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          // A percentage of a dash is of the viewport's diagonal over √2,
          // which in a box 1px high is its width over √2. The dash leaves the
          // two round ends their room, and half a pixel more keeps the last
          // one inside the box. A browser that takes no percentage here draws
          // the wave whole, and the box cuts it straight at the same value.
          strokeDasharray: `calc(${(100 * Math.SQRT2 * perWidth).toFixed(3)}% - ${(thickness * perWidth + 0.5).toFixed(3)}px) 99999px`,
        }}
      />
    </svg>
  );
}

/** The circular ring. The `-90°` turn lives on a `<g>` rather than the `<svg>`
    so `animate-spin` owns the element's own transform. */
function Circle({
  classes,
  classNames,
  size,
  thickness,
  percentage,
}: {
  classes: Parts;
  classNames?: PartClassNames;
  size: number;
  thickness: number;
  percentage: number | undefined;
}) {
  const indeterminate = percentage === undefined;
  const center = size / 2;
  const radius = Math.max((size - thickness) / 2, 0);
  const circumference = 2 * Math.PI * radius;

  const activeLength = indeterminate
    ? circumference * ARC
    : (circumference * percentage) / 100;
  // The same 4dp track/active-indicator space as the linear bar, taken off
  // both ends of the remaining arc.
  const trackLength = Math.max(circumference - activeLength - GAP * 2, 0);

  return (
    <svg
      data-slot="progress-circle"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      fill="none"
      aria-hidden="true"
      className={classes.circle({ className: classNames?.circle })}
    >
      <g transform={`rotate(-90 ${center} ${center})`}>
        {!indeterminate && (
          <circle
            data-slot="progress-remaining-track"
            cx={center}
            cy={center}
            r={radius}
            className={classes.remainingStroke({ className: classNames?.remainingStroke })}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${trackLength} ${Math.max(circumference - trackLength, 0)}`}
            strokeDashoffset={-(activeLength + GAP)}
          />
        )}
        <circle
          data-slot="progress-active-indicator"
          cx={center}
          cy={center}
          r={radius}
          className={classes.activeStroke({ className: classNames?.activeStroke })}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${activeLength} ${Math.max(circumference - activeLength, 0)}`}
        />
      </g>
    </svg>
  );
}

/** How many waves go round the circle: Material's wavelength at its default
    size, and the same number at every size, so the proportions hold. */
const CIRCLE_WAVES = Math.round(
  (2 *
    Math.PI *
    (WAVE.circular.size / 2 - THICKNESS / 2 - WAVE.circular.amplitude)) /
    WAVE.circular.wavelength,
);

/** The wavy ring: the wave closes on itself, and a dash cuts it at the value.
    Lengths along both rings are in percent (`pathLength`). */
function WavyCircle({
  classes,
  classNames,
  size,
  thickness,
  percentage,
}: {
  classes: Parts;
  classNames?: PartClassNames;
  size: number;
  thickness: number;
  percentage: number | undefined;
}) {
  const indeterminate = percentage === undefined;
  const center = size / 2;
  const amplitude = (WAVE.circular.amplitude * size) / WAVE.circular.size;
  const radius = Math.max(center - thickness / 2 - amplitude, 0);

  // Clockwise from the top.
  const points = Array.from({ length: CIRCLE_WAVES * PIECES }, (_, i) => {
    const angle = (2 * Math.PI * i) / (CIRCLE_WAVES * PIECES);
    const r = radius + amplitude * Math.cos(CIRCLE_WAVES * angle);
    return `${(center + r * Math.sin(angle)).toFixed(2)} ${(center - r * Math.cos(angle)).toFixed(2)}`;
  });

  const active = indeterminate ? ARC * 100 : percentage;
  // Between the round ends, which each reach half a thickness further.
  const gap =
    active > 0 && radius > 0
      ? ((GAP + thickness) / (2 * Math.PI * radius)) * 100
      : 0;
  const track = 100 - active - gap * 2;

  return (
    <svg
      data-slot="progress-circle"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      fill="none"
      aria-hidden="true"
      className={classes.circle({ className: classNames?.circle })}
    >
      {!indeterminate && track > 0 && (
        <circle
          data-slot="progress-remaining-track"
          cx={center}
          cy={center}
          r={radius}
          pathLength={100}
          transform={`rotate(-90 ${center} ${center})`}
          className={classes.remainingStroke({ className: classNames?.remainingStroke })}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${track} 100`}
          strokeDashoffset={-(active + gap)}
        />
      )}
      {active > 0 && (
        <path
          data-slot="progress-active-indicator"
          d={`M${points.join("L")}Z`}
          pathLength={100}
          className={classes.activeStroke({ className: classNames?.activeStroke })}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${active} 100`}
        />
      )}
    </svg>
  );
}

export default ProgressIndicator;
